import Foundation
import Observation
import WatchConnectivity

struct Chunk: Codable {
    let t: String
    var h: Bool?
}

struct Chapter: Codable {
    let title: String
    let start: Int
}

/// A book as the iPhone sends it: plain text cut into wrist-sized pieces.
struct WatchBook: Codable {
    let id, title, author: String
    var cover: String?
    let chapters: [Chapter]
    let chunks: [Chunk]
    let start: Int
}

struct Entry: Codable, Identifiable, Hashable {
    let id, title, author: String
    let count: Int
    var at: Int
    var usedAt: Date

    var finished: Bool { at >= count }
    var fraction: Double { finished ? 1 : count < 2 ? 0 : Double(at) / Double(count - 1) }
    var percent: Int { Int((fraction * 100).rounded()) }
}

/// Books and reading places, stored on the Watch so it works without the iPhone.
@MainActor @Observable
final class Shelf: NSObject, WCSessionDelegate {
    private(set) var entries: [Entry] = []

    @ObservationIgnored private let folder = URL.documentsDirectory
    private var index: URL { folder.appending(path: "shelf.json") }

    override init() {
        super.init()
        if let data = try? Data(contentsOf: index), let saved = try? JSONDecoder().decode([Entry].self, from: data) {
            entries = saved
        }
        if entries.isEmpty { add(.guide) }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    func book(_ id: String) -> WatchBook? {
        guard let data = try? Data(contentsOf: file(id, "json")) else { return nil }
        return try? JSONDecoder().decode(WatchBook.self, from: data)
    }

    func cover(_ id: String) -> Data? { try? Data(contentsOf: file(id, "jpg")) }

    func save(_ id: String, at place: Int) {
        guard let i = entries.firstIndex(where: { $0.id == id }), entries[i].at != place else { return }
        entries[i].at = place
        entries[i].usedAt = .now
        writeIndex()
    }

    func remove(_ id: String) {
        entries.removeAll { $0.id == id }
        writeIndex()
        for type in ["json", "jpg"] { try? FileManager.default.removeItem(at: file(id, type)) }
    }

    func add(_ book: WatchBook) {
        guard !book.chunks.isEmpty, let data = try? JSONEncoder().encode(book) else { return }
        do { try data.write(to: file(book.id, "json"), options: .atomic) } catch { return }
        if let encoded = book.cover?.split(separator: ",").last, let image = Data(base64Encoded: String(encoded)) {
            try? image.write(to: file(book.id, "jpg"), options: .atomic)
        }
        entries.removeAll { $0.id == book.id }
        let place = min(max(0, book.start), book.chunks.count - 1)
        entries.insert(
            Entry(id: book.id, title: book.title, author: book.author, count: book.chunks.count, at: place, usedAt: .now),
            at: 0)
        writeIndex()
    }

    func sortByLastRead() { entries.sort { $0.usedAt > $1.usedAt } }

    private func writeIndex() {
        try? JSONEncoder().encode(entries).write(to: index, options: .atomic)
    }

    /// Book IDs come from outside the app, so only safe characters reach the file name.
    private func file(_ id: String, _ type: String) -> URL {
        folder.appending(path: "book-" + id.filter { $0.isASCII && ($0.isLetter || $0.isNumber) } + "." + type)
    }

    nonisolated func session(_ session: WCSession, didReceive file: WCSessionFile) {
        // The file is deleted as soon as this returns, so read it now.
        guard let data = try? Data(contentsOf: file.fileURL),
              let book = try? JSONDecoder().decode(WatchBook.self, from: data) else { return }
        Task { @MainActor in self.add(book) }
    }

    nonisolated func session(
        _ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?
    ) {}
}

extension WatchBook {
    static let guide = WatchBook(
        id: "guide", title: "A Small Book for a Small Screen", author: "Book Reader", cover: nil,
        chapters: [Chapter(title: "Reading here", start: 0), Chapter(title: "Your own books", start: 8)],
        chunks: [
            Chunk(t: "Reading here", h: true),
            Chunk(t: "Turn the Digital Crown to read. The text follows your finger too, if you would rather swipe."),
            Chunk(t: "There are no pages to turn. The words simply keep coming, a few lines at a time, which suits a queue, a lift or a kettle."),
            Chunk(t: "Lower your wrist whenever you like. Your place is saved as you go, down to the paragraph."),
            Chunk(t: "Tap the button in the corner to change the size of the text or to jump to another chapter."),
            Chunk(t: "The page is black on purpose. It is easier on your eyes at night, and it uses less battery."),
            Chunk(t: "On the shelf, the gold ring shows how far you have read, and the red ribbon hangs a little lower each time."),
            Chunk(t: "Turn the Crown on the shelf to move from one book to the next."),
            Chunk(t: "Your own books", h: true),
            Chunk(t: "Open Book Reader on your iPhone and find a book on the shelf. Tap Send to Watch beneath it."),
            Chunk(t: "Give it a minute. A whole novel is lighter than a single photo, but the Watch takes its time."),
            Chunk(t: "Once it arrives, the book lives here. You can leave your iPhone at home and keep reading."),
            Chunk(t: "It opens at the place you had reached on your iPhone. From then on, your Watch keeps its own place."),
            Chunk(t: "When you no longer need this little guide, open it, tap the corner button and choose Remove from Watch."),
        ],
        start: 0)
}
