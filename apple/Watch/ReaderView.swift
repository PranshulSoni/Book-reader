import SwiftUI

struct ReaderView: View {
    @Environment(Shelf.self) private var shelf
    @Environment(\.dismiss) private var dismiss
    @AppStorage("textSize") private var textSize = 17.0
    let id: String

    @State private var book: WatchBook?
    @State private var parts: [Range<Int>] = []
    @State private var part = 0
    @State private var top = 0
    @State private var visit = 0 // changes on every jump, to start with a fresh scroll view
    @State private var settled = false
    @State private var showingOptions = false

    private var percent: Int { shelf.entries.first { $0.id == id }?.percent ?? 0 }

    var body: some View {
        Group {
            if let book, parts.indices.contains(part) {
                VStack(spacing: 0) {
                    Color.clear.frame(height: 1) // stops lines from sliding under the buttons at the top
                    text(book, parts[part])
                }
            } else {
                ProgressView()
            }
        }
        .navigationTitle("\(percent)%")
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { showingOptions = true } label: {
                    Image(systemName: "textformat.size").foregroundStyle(.black) // sits on the gold tint
                }
                .accessibilityLabel("Options")
            }
        }
        .sheet(isPresented: $showingOptions) { options }
        .onAppear(perform: open)
    }

    private func text(_ book: WatchBook, _ range: Range<Int>) -> some View {
        ScrollViewReader { scroller in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: textSize * 0.6) {
                    ForEach(range, id: \.self) { i in
                        let chunk = book.chunks[i]
                        Text(chunk.t)
                            .font(.system(size: chunk.h == true ? textSize * 1.25 : textSize, design: .serif))
                            .fontWeight(chunk.h == true ? .bold : .regular)
                            .foregroundStyle(chunk.h == true ? Color.gold : Color.ivory)
                            .lineSpacing(textSize * 0.14)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .id(i)
                            // Only reports the place. A two-way scroll position froze the app at the end of a part.
                            .onGeometryChange(for: Bool.self) { [textSize] piece in
                                let frame = piece.frame(in: .scrollView)
                                return frame.minY <= 10 && frame.maxY + textSize * 0.6 > 10
                            } action: { isAtTop in
                                if isAtTop && settled { reach(i) }
                            }
                    }
                    ending(book)
                }
                .padding(.horizontal, 4)
            }
            .task {
                // The first jump can land short, because pieces above are not measured yet.
                for _ in 0..<2 where top != range.lowerBound {
                    scroller.scrollTo(top, anchor: .top)
                    try? await Task.sleep(for: .milliseconds(80))
                }
                settled = true
            }
        }
        .id(visit)
    }

    private func reach(_ place: Int) {
        top = place
        shelf.save(id, at: place)
    }

    @ViewBuilder private func ending(_ book: WatchBook) -> some View {
        if part + 1 < parts.count {
            Button("Keep reading") { go(to: parts[part + 1].lowerBound) }
                .padding(.vertical, 10)
        } else {
            Button("Finish book") {
                shelf.save(id, at: book.chunks.count) // past the last paragraph means finished
                dismiss()
            }
            .padding(.vertical, 10)
        }
    }

    private var options: some View {
        List {
            Section("Text size") {
                Stepper(value: $textSize, in: 13...27, step: 2) {
                    Text("Aa").font(.system(size: textSize, design: .serif))
                }
            }
            if let book, !book.chapters.isEmpty {
                Section("Chapters") {
                    let current = book.chapters.lastIndex { $0.start <= top }
                    ForEach(book.chapters.indices, id: \.self) { i in
                        Button {
                            showingOptions = false
                            go(to: book.chapters[i].start)
                        } label: {
                            Text(book.chapters[i].title)
                                .font(.system(.body, design: .serif))
                                .fontWeight(i == current ? .bold : .regular)
                                .foregroundStyle(i == current ? Color.gold : Color.ivory)
                        }
                    }
                }
            }
            Section {
                Button("Remove from Watch", role: .destructive) {
                    showingOptions = false
                    dismiss()
                    shelf.remove(id)
                }
            }
        }
    }

    private func open() {
        guard book == nil else { return }
        guard let loaded = shelf.book(id) else { return dismiss() }
        parts = Self.split(loaded)
        let place = shelf.entries.first { $0.id == id }?.at ?? 0
        // Reopening a finished book starts it again.
        go(to: place >= loaded.chunks.count ? 0 : place)
        book = loaded
    }

    private func go(to place: Int) {
        settled = false
        part = parts.firstIndex { $0.contains(place) } ?? 0
        visit += 1
        reach(place)
    }

    /// Chapters, cut further so that no single scroll view gets long enough to feel slow.
    static func split(_ book: WatchBook, longest: Int = 120) -> [Range<Int>] {
        let count = book.chunks.count
        let starts = Set([0] + book.chapters.map(\.start)).filter { $0 >= 0 && $0 < count }.sorted()
        return zip(starts, starts.dropFirst() + [count]).flatMap { start, end in
            stride(from: start, to: end, by: longest).map { $0..<min($0 + longest, end) }
        }
    }
}
