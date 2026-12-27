import XCTest

/// Runs the real iPhone app in the simulator: add a book, turn pages, quit, and return to the same place.
final class ReaderUITests: XCTestCase {
    func testBookAndPlaceSurviveRestart() throws {
        let file = try XCTUnwrap(Bundle(for: Self.self).url(forResource: "test", withExtension: "epub"))
        let app = XCUIApplication()
        app.launchEnvironment["TEST_BOOK_BASE64"] = try Data(contentsOf: file).base64EncodedString()
        app.launch()

        let book = app.links.containing(NSPredicate(format: "label CONTAINS 'The Lamp'")).firstMatch
        XCTAssertTrue(book.waitForExistence(timeout: 30), "The book was not added")
        book.tap()

        let slider = app.sliders["Place in book"]
        XCTAssertTrue(slider.waitForExistence(timeout: 30), "The book did not open")
        let paragraph = app.staticTexts.containing(NSPredicate(format: "label CONTAINS 'Paragraph'")).firstMatch
        XCTAssertTrue(paragraph.waitForExistence(timeout: 10), "The book has no visible text")
        let start = slider.value as? String
        for _ in 0..<4 {
            app.buttons["Next page"].tap()
            sleep(1)
        }
        let place = slider.value as? String
        XCTAssertNotEqual(place, start, "The page did not turn")
        attach(app, "reading")

        app.terminate()
        app.launchEnvironment = [:]
        app.launch()
        let resume = app.links.containing(NSPredicate(format: "label CONTAINS 'Continue reading'")).firstMatch
        XCTAssertTrue(resume.waitForExistence(timeout: 30), "The book was lost after a restart")
        sleep(2) // let the opening animation finish
        attach(app, "library")
        resume.tap()
        XCTAssertTrue(slider.waitForExistence(timeout: 30))
        let restored = expectation(for: NSPredicate(format: "value == %@", place ?? ""), evaluatedWith: slider)
        wait(for: [restored], timeout: 10)
    }

    private func attach(_ app: XCUIApplication, _ name: String) {
        let shot = XCTAttachment(screenshot: app.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }
}
