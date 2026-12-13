import Foundation
import XCTest
import UIKit

final class ReaderUITests: XCTestCase {
    func testLibraryDiaryAndReadShelf() throws {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["-AppleLanguages", "(ru)", "-AppleLocale", "ru_RU"]
        app.launchEnvironment["READER_UI_FIXTURE"] = try exampleLibrary()
        app.launch()

        let book = app.webViews.buttons["Открыть книгу «Белые ночи»"].firstMatch
        XCTAssertTrue(book.waitForExistence(timeout: 25), app.debugDescription)
        waitForPaintedShelf()
        let journal = app.webViews.links["Дневник"].firstMatch
        journal.tap()
        let shelf = app.webViews.links["Моя полка"].firstMatch
        XCTAssertTrue(shelf.waitForExistence(timeout: 10))
        shelf.tap()
        let mark = app.webViews.buttons["Отметить чтение"].firstMatch
        let tappable = XCTNSPredicateExpectation(predicate: NSPredicate(format: "isHittable == true"), object: mark)
        XCTAssertEqual(XCTWaiter.wait(for: [tappable], timeout: 10), .completed)
        waitForPaintedShelf(saveScreenshot: true)

        mark.tap()
        XCTAssertTrue(app.webViews.buttons["Открыть дневник"].firstMatch.waitForExistence(timeout: 10))

        // Relaunch the app with its own stored data before taking the diary screenshot.
        app.terminate()
        app.launchEnvironment.removeValue(forKey: "READER_UI_FIXTURE")
        app.launch()
        waitForPaintedShelf()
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

    private func waitForPaintedShelf(saveScreenshot: Bool = false) {
        // WebKit can expose its accessibility tree before the first frame reaches the display.
        let deadline = Date().addingTimeInterval(20)
        repeat {
            let frame = XCUIScreen.main.screenshot()
            if let image = frame.image.cgImage, hasBookPanel(image) {
                if saveScreenshot { capture("01-shelf", frame: frame) }
                return
            }
            RunLoop.current.run(until: Date().addingTimeInterval(0.35))
        } while Date() < deadline
        XCTFail("На экране симулятора не появилась иллюстрированная панель чтения.")
    }

    private func hasBookPanel(_ image: CGImage) -> Bool {
        let side = 40
        var rgba = [UInt8](repeating: 0, count: side * side * 4)
        return rgba.withUnsafeMutableBytes { bytes in
            guard let canvas = CGContext(data: bytes.baseAddress, width: side, height: side,
                                         bitsPerComponent: 8, bytesPerRow: side * 4,
                                         space: CGColorSpaceCreateDeviceRGB(),
                                         bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
            else { return false }
            canvas.draw(image, in: CGRect(x: 0, y: 0, width: side, height: side))
            let colors = bytes.bindMemory(to: UInt8.self)
            var painted = 0
            for i in stride(from: 0, to: colors.count, by: 4) {
                let red = Int(colors[i]), green = Int(colors[i + 1])
                if red > green + 25 && green < 125 { painted += 1 }
            }
            return painted >= side * side / 20
        }
    }

    private func capture(_ name: String, frame: XCUIScreenshot? = nil) {
        let attachment = XCTAttachment(screenshot: frame ?? XCUIScreen.main.screenshot())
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
