import Foundation
import XCTest

final class ReaderUITests: XCTestCase {
    func testLibraryDiaryAndReadShelf() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(ru)", "-AppleLocale", "ru_RU"]
        app.launchEnvironment["READER_UI_FIXTURE"] = try exampleLibrary()
        app.launch()

        let book = app.webViews.buttons["Открыть книгу «Белые ночи»"].firstMatch
        XCTAssertTrue(book.waitForExistence(timeout: 25), app.debugDescription)
        capture("01-shelf")

        let mark = app.webViews.buttons["Отметить чтение"].firstMatch
        XCTAssertTrue(mark.exists)
        mark.tap()
        XCTAssertTrue(app.webViews.buttons["Открыть дневник"].firstMatch.waitForExistence(timeout: 10))

        // Relaunch the app with its own stored data before taking the diary screenshot.
        app.terminate()
        app.launchEnvironment.removeValue(forKey: "READER_UI_FIXTURE")
        app.launch()
        let journal = app.webViews.links["Дневник"].firstMatch
        XCTAssertTrue(journal.waitForExistence(timeout: 25))
        journal.tap()
        XCTAssertTrue(app.webViews.buttons["Снять отметку"].firstMatch.waitForExistence(timeout: 10))
        capture("02-diary")

        app.webViews.links["Прочитано"].firstMatch.tap()
        let readBook = app.webViews.buttons["Открыть книгу «Капитанская дочка»"].firstMatch
        XCTAssertTrue(readBook.waitForExistence(timeout: 10))
        capture("03-finished")

        app.webViews.buttons["Моя библиотека"].firstMatch.tap()
        let privacy = app.buttons["Конфиденциальность"].firstMatch
        XCTAssertTrue(privacy.waitForExistence(timeout: 10))
        XCTAssertTrue(app.buttons["Восстановить из копии"].firstMatch.exists)
        privacy.tap()
        XCTAssertTrue(app.navigationBars["Конфиденциальность"].waitForExistence(timeout: 10))
        app.buttons["Готово"].firstMatch.tap()
    }

    private func capture(_ name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    private func exampleLibrary() throws -> String {
        let calendar = Calendar(identifier: .gregorian)
        let formatter = DateFormatter()
        formatter.calendar = calendar
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = .current
        formatter.dateFormat = "yyyy-MM-dd"
        let now = Date()
        func day(_ offset: Int) -> String {
            formatter.string(from: calendar.date(byAdding: .day, value: offset, to: now)!)
        }
        let month = String(day(0).prefix(7))
        let books: [[String: Any]] = [
            ["id":"01", "title":"Белые ночи", "author":"Фёдор Достоевский", "plan":month, "cover":0, "finished":NSNull()],
            ["id":"02", "title":"Три сестры", "author":"Антон Чехов", "plan":String(month.prefix(4)), "cover":1, "finished":NSNull()],
            ["id":"03", "title":"Капитанская дочка", "author":"Александр Пушкин", "plan":month, "cover":2, "finished":day(-1)]
        ]
        let data = try JSONSerialization.data(withJSONObject: ["version":1, "books":books, "days":[day(-1), day(-2), day(-4)]])
        return String(decoding: data, as: UTF8.self)
    }
}
