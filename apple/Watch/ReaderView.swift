import SwiftUI

struct ReaderView: View {
    @Environment(Shelf.self) private var shelf
    @Environment(\.dismiss) private var dismiss
    @AppStorage("textSize") private var textSize = 17.0
    let id: String

    @State private var book: WatchBook?
    @State private var parts: [Range<Int>] = []
    @State private var part = 0
    @State private var top: Int?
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
        .onChange(of: top) { if let top { shelf.save(id, at: top) } }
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
                    }
                    ending(book)
                }
                .scrollTargetLayout()
                .padding(.horizontal, 4)
            }
            .scrollPosition(id: $top, anchor: .top)
            .onAppear { if let top, top != range.lowerBound { scroller.scrollTo(top, anchor: .top) } }
        }
        .id(part) // a new part starts with a fresh scroll view
    }

    @ViewBuilder private func ending(_ book: WatchBook) -> some View {
        if part + 1 < parts.count {
            Button("Keep reading") { go(to: parts[part + 1].lowerBound) }
                .padding(.vertical, 10)
        } else {
            Button("Finish book") {
                shelf.save(id, at: book.chunks.count - 1)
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
                    let current = book.chapters.lastIndex { $0.start <= (top ?? 0) }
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
        go(to: place >= loaded.chunks.count - 1 ? 0 : place)
        book = loaded
    }

    private func go(to place: Int) {
        part = parts.firstIndex { $0.contains(place) } ?? 0
        top = place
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
