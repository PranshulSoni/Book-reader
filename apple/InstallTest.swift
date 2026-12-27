import SwiftUI

// Install test: one screen, compiled into both the iPhone and the Watch app.
// It answers three questions: does it launch, does data survive a refresh, does internet work.
@main
struct InstallTestApp: App {
    var body: some Scene {
        WindowGroup { InstallTestView() }
    }
}

struct InstallTestView: View {
    @AppStorage("savedTaps") private var savedTaps = 0
    @State private var network = "Not checked"
    @State private var checking = false

    #if os(watchOS)
    private let device = "Apple Watch"
    #else
    private let device = "iPhone"
    #endif

    private var build: String {
        Bundle.main.object(forInfoDictionaryKey: "CFBundleVersion") as? String ?? "?"
    }

    var body: some View {
        List {
            Section("Book Reader install test") {
                LabeledContent("Running on", value: device)
                LabeledContent("Build", value: build)
            }
            Section("Saved data") {
                LabeledContent("Saved taps", value: "\(savedTaps)")
                Button("Add a tap") { savedTaps += 1 }
            }
            Section("Internet") {
                Text(network)
                Button("Check connection") {
                    Task { await checkNetwork() }
                }
                .disabled(checking)
            }
        }
    }

    private func checkNetwork() async {
        checking = true
        network = "Checking…"
        defer { checking = false }
        do {
            var request = URLRequest(url: URL(string: "https://www.apple.com/library/test/success.html")!)
            request.cachePolicy = .reloadIgnoringLocalCacheData
            request.timeoutInterval = 20
            let (_, response) = try await URLSession.shared.data(for: request)
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            network = status == 200 ? "Connected" : "Server returned \(status)"
        } catch {
            network = "Failed: \(error.localizedDescription)"
        }
    }
}
