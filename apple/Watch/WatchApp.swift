import SwiftUI
import WatchKit

@main
struct BookReaderWatchApp: App {
    @State private var shelf = Shelf()

    var body: some Scene {
        WindowGroup {
            ShelfView()
                .environment(shelf)
                .tint(.gold)
        }
    }
}

extension Color {
    static let gold = Color(red: 0.87, green: 0.71, blue: 0.38)
    static let ivory = Color(red: 0.96, green: 0.93, blue: 0.85)
    static let ribbon = Color(red: 0.88, green: 0.24, blue: 0.27)
}

/// One book per screen. The Digital Crown moves between them.
struct ShelfView: View {
    @Environment(Shelf.self) private var shelf
    @State private var path: [String] = []

    var body: some View {
        NavigationStack(path: $path) {
            Group {
                if shelf.entries.isEmpty {
                    ContentUnavailableView(
                        "No books yet", systemImage: "books.vertical",
                        description: Text("On your iPhone, tap Send to Watch under a book."))
                } else {
                    TabView {
                        ForEach(shelf.entries) { entry in
                            BookCard(entry: entry) { path = [entry.id] }
                                .containerBackground(for: .tabView) { Backdrop(id: entry.id) }
                        }
                    }
                    .tabViewStyle(.verticalPage)
                }
            }
            .navigationDestination(for: String.self) { ReaderView(id: $0) }
        }
        .onChange(of: path) { if path.isEmpty { shelf.sortByLastRead() } }
    }
}

struct BookCard: View {
    let entry: Entry
    let open: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack(alignment: .center) {
                CoverView(entry: entry)
                    .rotation3DEffect(.degrees(-16), axis: (x: 0, y: 1, z: 0), perspective: 0.6)
                    .shadow(color: .black.opacity(0.7), radius: 6, x: -3, y: 5)
                Spacer()
                ring
            }
            Text(entry.title)
                .font(.system(.headline, design: .serif))
                .foregroundStyle(Color.ivory)
                .lineLimit(2)
                .minimumScaleFactor(0.8)
                .fixedSize(horizontal: false, vertical: true)
            Button(action: open) {
                Text(entry.finished ? "Read again" : entry.at == 0 ? "Start reading" : "Continue")
                    .font(.body.bold())
                    .foregroundStyle(.black)
                    .frame(maxWidth: .infinity, minHeight: 38)
                    .background(
                        LinearGradient(
                            colors: [Color(red: 0.96, green: 0.85, blue: 0.6), .gold], startPoint: .top, endPoint: .bottom),
                        in: .capsule)
            }
            .buttonStyle(.plain)
            .primaryWristGesture()
        }
        .padding(.horizontal, 6)
    }

    private var ring: some View {
        ZStack {
            Circle().stroke(Color.ivory.opacity(0.22), lineWidth: 5)
            Circle()
                .trim(from: 0, to: entry.fraction)
                .stroke(Color.gold, style: StrokeStyle(lineWidth: 5, lineCap: .round))
                .rotationEffect(.degrees(-90))
            Text("\(entry.percent)")
                .font(.system(.title3, design: .serif).bold())
                .foregroundStyle(Color.ivory)
        }
        .frame(width: 50, height: 50)
        .accessibilityElement()
        .accessibilityLabel("\(entry.percent)% read")
        .accessibilityIdentifier("progress")
    }
}

struct CoverView: View {
    @Environment(Shelf.self) private var shelf
    let entry: Entry
    // The 40mm screen needs the room for a two-line title.
    private let height = WKInterfaceDevice.current().screenBounds.height < 200 ? 56.0 : 74.0

    var body: some View {
        picture
            .clipShape(.rect(topLeadingRadius: 2, bottomLeadingRadius: 2, bottomTrailingRadius: 4, topTrailingRadius: 4))
            .overlay(alignment: .leading) {
                LinearGradient(colors: [.black.opacity(0.4), .white.opacity(0.2), .clear], startPoint: .leading, endPoint: .trailing)
                    .frame(width: 7)
            }
            .overlay(alignment: .topTrailing) {
                if entry.at > 0 {
                    Ribbon()
                        .fill(Color.ribbon)
                        .frame(width: 7, height: 12 + entry.fraction * (height - 22))
                        .offset(x: -6, y: -3)
                }
            }
            .accessibilityHidden(true)
    }

    @ViewBuilder private var picture: some View {
        if let data = shelf.cover(entry.id), let image = UIImage(data: data) {
            Image(uiImage: image).resizable().scaledToFit().frame(maxWidth: 72, maxHeight: height)
        } else {
            Image("marble").resizable().scaledToFill().frame(width: height * 0.7, height: height)
                .overlay {
                    Rectangle()
                        .fill(Color(red: 0.95, green: 0.9, blue: 0.79))
                        .strokeBorder(Color(red: 0.49, green: 0.35, blue: 0.11), lineWidth: 1)
                        .frame(width: 34, height: 20)
                }
        }
    }
}

struct Ribbon: Shape {
    func path(in r: CGRect) -> Path {
        Path { p in
            p.addLines([
                CGPoint(x: r.minX, y: r.minY), CGPoint(x: r.maxX, y: r.minY), CGPoint(x: r.maxX, y: r.maxY),
                CGPoint(x: r.midX, y: r.maxY - 4), CGPoint(x: r.minX, y: r.maxY),
            ])
            p.closeSubpath()
        }
    }
}

/// The book's own colours, or marbled paper, dimmed so text stays readable.
struct Backdrop: View {
    @Environment(Shelf.self) private var shelf
    let id: String

    var body: some View {
        ZStack {
            if let data = shelf.cover(id), let image = UIImage(data: data) {
                Image(uiImage: image).resizable().scaledToFill().blur(radius: 22).saturation(1.4)
            } else {
                Image("marble").resizable().scaledToFill()
            }
            LinearGradient(colors: [.black.opacity(0.35), .black.opacity(0.86)], startPoint: .top, endPoint: .bottom)
        }
        .ignoresSafeArea()
    }
}

extension View {
    /// Double tap, on Watches that support it, such as the SE 3.
    @ViewBuilder func primaryWristGesture() -> some View {
        if #available(watchOS 11, *) { handGestureShortcut(.primaryAction) } else { self }
    }
}
