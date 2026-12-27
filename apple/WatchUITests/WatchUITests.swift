import XCTest

/// Runs the real Watch app in the simulator: read, quit, and return to the same place.
final class WatchUITests: XCTestCase {
    func testReadsAndKeepsPlaceAfterRestart() {
        let app = XCUIApplication()
        app.launch()
        let start = app.buttons["Start reading"]
        XCTAssertTrue(start.waitForExistence(timeout: 30), "The shelf did not open")
        XCTAssertTrue(start.isHittable, "The button does not fit on this screen")
        attach(app, "1-shelf")
        start.tap()

        let options = app.buttons["Options"].firstMatch
        XCTAssertTrue(options.waitForExistence(timeout: 15), "The book did not open")
        XCTAssertTrue(app.staticTexts["Reading here"].isHittable, "The first line is hidden")
        attach(app, "2-reading")
        app.swipeUp()
        app.swipeUp()
        sleep(2)
        attach(app, "3-further")

        options.tap()
        XCTAssertTrue(app.staticTexts["Text size"].waitForExistence(timeout: 10))
        attach(app, "4-options")

        app.terminate()
        app.launch()
        XCTAssertTrue(app.buttons["Continue"].waitForExistence(timeout: 30), "The place was lost after a restart")
        XCTAssertNotEqual(app.descendants(matching: .any)["progress"].firstMatch.label, "0% read")
        attach(app, "5-shelf-again")
        app.buttons["Continue"].tap()
        XCTAssertTrue(options.waitForExistence(timeout: 15))
        sleep(2)
        XCTAssertFalse(app.staticTexts["Reading here"].isHittable, "The book opened at the start again")
        attach(app, "6-resumed")
    }

    private func attach(_ app: XCUIApplication, _ name: String) {
        let shot = XCTAttachment(screenshot: app.screenshot())
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
    }
}
