import SwiftUI
import UniformTypeIdentifiers
import WatchConnectivity
import WebKit

// The iPhone app is the same web reader as the laptop, bundled inside so it works offline.
@main
struct BookReaderApp: App {
    var body: some Scene {
        WindowGroup {
            ReaderView()
                .ignoresSafeArea()
                .statusBarHidden() // its colour cannot follow the page theme
        }
    }
}

struct ReaderView: UIViewRepresentable {
    // Never change this address: iOS stores books per address, so they would seem to vanish.
    private static let home = URL(string: "bookreader://app/index.html")!

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.setURLSchemeHandler(BundledFiles(), forURLScheme: "bookreader")
        configuration.userContentController.addScriptMessageHandler(WatchLink.shared, contentWorld: .page, name: "watch")
        let web = WKWebView(frame: .zero, configuration: configuration)
        web.navigationDelegate = context.coordinator
        web.uiDelegate = context.coordinator
        web.scrollView.contentInsetAdjustmentBehavior = .never // the page handles the notch itself
        web.isOpaque = false
        web.backgroundColor = UIColor(red: 0.05, green: 0.13, blue: 0.14, alpha: 1) // matches the library
        web.load(URLRequest(url: Self.home))
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        // iOS may stop the page in the background to free memory. Reloading returns to the saved place.
        func webViewWebContentProcessDidTerminate(_ web: WKWebView) { web.reload() }

        // Links to websites open in Safari, never inside the app.
        func webView(
            _ web: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
            for action: WKNavigationAction, windowFeatures: WKWindowFeatures
        ) -> WKWebView? {
            if let url = action.request.url, ["http", "https", "mailto"].contains(url.scheme) {
                UIApplication.shared.open(url)
            }
            return nil
        }

        func webView(_ web: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
            ["bookreader", "blob", "about"].contains(action.request.url?.scheme) || action.targetFrame == nil
                ? .allow : .cancel
        }

        #if DEBUG
        // Lets the simulator test add a book, because it cannot use the system file picker reliably.
        private var addedTestBook = false
        func webView(_ web: WKWebView, didFinish navigation: WKNavigation!) {
            guard !addedTestBook, let book = ProcessInfo.processInfo.environment["TEST_BOOK_BASE64"] else { return }
            addedTestBook = true
            web.callAsyncJavaScript(
                """
                const bytes = Uint8Array.from(atob(book), c => c.charCodeAt(0))
                const data = new DataTransfer()
                data.items.add(new File([bytes], 'test.epub'))
                let input
                while (!(input = document.querySelector('input[type=file]'))) await new Promise(r => setTimeout(r, 50))
                input.files = data.files
                input.dispatchEvent(new Event('change', { bubbles: true }))
                """,
                arguments: ["book": book], in: nil, in: .page)
        }
        #endif
    }
}

/// Passes a book's text from the web reader to the Watch app.
final class WatchLink: NSObject, WCSessionDelegate, WKScriptMessageHandlerWithReply {
    static let shared = WatchLink()

    override private init() {
        super.init()
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    func userContentController(
        _ controller: WKUserContentController, didReceive message: WKScriptMessage,
        replyHandler reply: @escaping (Any?, String?) -> Void
    ) {
        guard message.frameInfo.isMainFrame, let book = message.body as? String else {
            return reply(nil, "This book could not be sent.")
        }
        let session = WCSession.default
        guard WCSession.isSupported(), session.activationState == .activated else {
            return reply(nil, "Your Watch is not connected yet. Try again in a moment.")
        }
        guard session.isPaired else { return reply(nil, "No Apple Watch is paired with this iPhone.") }
        guard session.isWatchAppInstalled else {
            return reply(nil, "Install Book Reader on your Watch first.")
        }
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        do {
            try Data(book.utf8).write(to: file)
        } catch {
            return reply(nil, "There is not enough free space to send this book.")
        }
        session.transferFile(file, metadata: nil)
        reply("On its way. Open Book Reader on your Watch and give it a minute.", nil)
    }

    func session(_ session: WCSession, didFinish transfer: WCSessionFileTransfer, error: Error?) {
        try? FileManager.default.removeItem(at: transfer.file.fileURL)
    }

    func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {}
    func sessionDidBecomeInactive(_ session: WCSession) {}
    func sessionDidDeactivate(_ session: WCSession) { session.activate() } // the user switched Watches
}

/// Serves the built web app from inside the app package.
final class BundledFiles: NSObject, WKURLSchemeHandler {
    private let root = Bundle.main.resourceURL!.appendingPathComponent("dist").standardizedFileURL

    func webView(_ web: WKWebView, start task: WKURLSchemeTask) {
        let url = task.request.url!
        let file = root.appendingPathComponent(url.path).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
            task.didFailWithError(URLError(.fileDoesNotExist))
            return
        }
        // Scripts are refused unless they are labelled as JavaScript.
        let type = file.pathExtension == "js"
            ? "text/javascript"
            : UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        let headers = ["Content-Type": type, "Content-Length": "\(data.count)"]
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ web: WKWebView, stop task: WKURLSchemeTask) {} // start always finishes at once
}
