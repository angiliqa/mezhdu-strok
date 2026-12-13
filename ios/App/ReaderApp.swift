import UIKit
import UniformTypeIdentifiers
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication,
                     configurationForConnecting session: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let configuration = UISceneConfiguration(name: "Reader", sessionRole: session.role)
        configuration.delegateClass = SceneDelegate.self
        return configuration
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private let reader = ReaderController()

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession,
               options connectionOptions: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = reader
        self.window = window
        window.makeKeyAndVisible()
        if let item = connectionOptions.shortcutItem {
            _ = reader.enqueueShortcut(item.type)
        }
    }

    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem,
                     completionHandler: @escaping (Bool) -> Void) {
        completionHandler(reader.enqueueShortcut(shortcutItem.type))
    }
}

// A fixed local origin keeps the same shelf when iOS changes the installation directory.
private final class ReaderResource: NSObject, WKURLSchemeHandler {
    static let home = URL(string: "reader-app://localhost/Reader.html")!

    static func isHome(_ url: URL?) -> Bool {
        guard let url, var components = URLComponents(url: url, resolvingAgainstBaseURL: false) else { return false }
        components.fragment = nil
        return components.url == home
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url, Self.isHome(url),
              let resource = Bundle.main.url(forResource: "Reader", withExtension: "html") else {
            urlSchemeTask.didFailWithError(URLError(.fileDoesNotExist))
            return
        }
        do {
            let html = try Data(contentsOf: resource)
            let response = URLResponse(url: url, mimeType: "text/html",
                                       expectedContentLength: html.count, textEncodingName: "utf-8")
            urlSchemeTask.didReceive(response)
            urlSchemeTask.didReceive(html)
            urlSchemeTask.didFinish()
        } catch {
            urlSchemeTask.didFailWithError(URLError(.cannotOpenFile))
        }
    }

    // Tasks complete synchronously from the app bundle.
    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {}
}

private final class ReaderMessages: NSObject, WKScriptMessageHandler {
    weak var owner: ReaderController?

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, ReaderResource.isHome(message.frameInfo.request.url),
              let kind = message.body as? String else { return }
        owner?.receive(kind)
    }
}

private enum BackupFile {
    static let limit = 8 * 1024 * 1024

    static func read(_ url: URL) throws -> String {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        let file = try FileHandle(forReadingFrom: url)
        defer { try? file.close() }
        var data = Data()
        while let chunk = try file.read(upToCount: 65_536), !chunk.isEmpty {
            guard data.count + chunk.count <= limit else { throw CocoaError(.fileReadTooLarge) }
            data.append(chunk)
        }
        guard !data.isEmpty, let text = String(data: data, encoding: .utf8) else {
            throw CocoaError(.fileReadCorruptFile)
        }
        return text
    }
}

private final class ReaderController: UIViewController, WKNavigationDelegate, UIDocumentPickerDelegate {
    private let canvas = UIColor(red: 250/255, green: 247/255, blue: 241/255, alpha: 1)
    private var webView: WKWebView!
    private let reloadPanel = UIStackView()
    private var ready = false
    private var pendingShortcuts: [String] = []
    private var runningShortcut = false
    private var bootCheck: DispatchWorkItem?
    private var exportFolder: URL?
    #if DEBUG
    private var didApplyUITestFixture = false
    #endif

    override func viewDidLoad() {
        super.viewDidLoad()
        overrideUserInterfaceStyle = .light
        view.backgroundColor = canvas
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.setURLSchemeHandler(ReaderResource(), forURLScheme: "reader-app")
        let messages = ReaderMessages()
        messages.owner = self
        config.userContentController.add(messages, name: "reader")
        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.isOpaque = false
        webView.backgroundColor = canvas
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: safe.topAnchor),
            webView.bottomAnchor.constraint(equalTo: safe.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: safe.trailingAnchor)
        ])

        let label = UILabel()
        label.text = "Не удалось открыть дневник."
        label.font = .preferredFont(forTextStyle: .headline)
        label.adjustsFontForContentSizeCategory = true
        label.textAlignment = .center
        label.numberOfLines = 0
        let retry = UIButton(type: .system)
        retry.setTitle("Попробовать ещё раз", for: .normal)
        retry.addTarget(self, action: #selector(reloadReader), for: .touchUpInside)
        retry.heightAnchor.constraint(greaterThanOrEqualToConstant: 44).isActive = true
        reloadPanel.axis = .vertical
        reloadPanel.spacing = 12
        reloadPanel.addArrangedSubview(label)
        reloadPanel.addArrangedSubview(retry)
        reloadPanel.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(reloadPanel)
        NSLayoutConstraint.activate([
            reloadPanel.leadingAnchor.constraint(equalTo: safe.leadingAnchor, constant: 24),
            reloadPanel.trailingAnchor.constraint(equalTo: safe.trailingAnchor, constant: -24),
            reloadPanel.centerYAnchor.constraint(equalTo: safe.centerYAnchor)
        ])
        reloadReader()
    }

    @objc private func reloadReader() {
        ready = false
        bootCheck?.cancel()
        reloadPanel.isHidden = true
        webView.isHidden = false
        webView.load(URLRequest(url: ReaderResource.home))
    }

    private func showLoadError() {
        ready = false
        webView.isHidden = true
        reloadPanel.isHidden = false
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let trusted = navigationAction.targetFrame?.isMainFrame == true && ReaderResource.isHome(navigationAction.request.url)
        decisionHandler(trusted ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        bootCheck?.cancel()
        let check = DispatchWorkItem { [weak self] in
            guard let self, !self.ready else { return }
            self.showLoadError()
        }
        bootCheck = check
        DispatchQueue.main.asyncAfter(deadline: .now() + 5, execute: check)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { showLoadError() }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { showLoadError() }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        reloadReader()
    }

    func receive(_ kind: String) {
        switch kind {
        case "ready":
            #if DEBUG
            if !didApplyUITestFixture,
               let fixture = ProcessInfo.processInfo.environment["READER_UI_FIXTURE"], !fixture.isEmpty {
                didApplyUITestFixture = true
                webView.callAsyncJavaScript("return window.ReaderNative.importSnapshot(snapshot)",
                                            arguments: ["snapshot": fixture], in: nil, in: .page) { [weak self] _ in
                    self?.receive("ready")
                }
                return
            }
            #endif
            ready = true
            bootCheck?.cancel()
            reloadPanel.isHidden = true
            webView.isHidden = false
            deliverShortcuts()
        case "library":
            if ready && presentedViewController == nil { libraryMenu() }
        default: break
        }
    }

    func enqueueShortcut(_ type: String) -> Bool {
        let shortcut: String
        switch type {
        case "app.add": shortcut = "add"
        case "app.mark": shortcut = "mark"
        default: return false
        }
        pendingShortcuts.append(shortcut)
        deliverShortcuts()
        return true
    }

    private func deliverShortcuts() {
        guard ready, !runningShortcut, let action = pendingShortcuts.first else { return }
        runningShortcut = true
        webView.callAsyncJavaScript("return window.ReaderNative.quickAction(action)",
                                    arguments: ["action": action], in: nil, in: .page) { [weak self] result in
            guard let self else { return }
            self.runningShortcut = false
            if (try? result.get()) as? Bool == true {
                self.pendingShortcuts.removeFirst()
            } else if self.ready {
                self.pendingShortcuts.removeFirst()
                self.notice("Не удалось выполнить быстрое действие. Повтори его на полке.")
            }
            self.deliverShortcuts()
        }
    }

    // The document picker and action sheets can still be animating when their delegates run.
    private func afterClosing(_ controller: UIViewController?, perform action: @escaping () -> Void) {
        guard let controller, controller.presentingViewController != nil else { action(); return }
        if controller.isBeingDismissed, let coordinator = controller.transitionCoordinator,
           coordinator.animate(alongsideTransition: nil, completion: { _ in action() }) { return }
        controller.dismiss(animated: true, completion: action)
    }

    private func libraryMenu() {
        let menu = UIAlertController(title: "Моя библиотека", message: nil, preferredStyle: .actionSheet)
        menu.addAction(UIAlertAction(title: "Сохранить копию в «Файлы»", style: .default) { [weak self, weak menu] _ in
            self?.afterClosing(menu) { self?.exportBackup() }
        })
        menu.addAction(UIAlertAction(title: "Восстановить из копии", style: .default) { [weak self, weak menu] _ in
            self?.afterClosing(menu) { self?.pickBackup() }
        })
        menu.addAction(UIAlertAction(title: "Конфиденциальность", style: .default) { [weak self, weak menu] _ in
            self?.afterClosing(menu) { self?.showPrivacy() }
        })
        menu.addAction(UIAlertAction(title: "Отмена", style: .cancel))
        if let popover = menu.popoverPresentationController {
            popover.sourceView = view
            popover.sourceRect = CGRect(x: view.bounds.midX, y: view.safeAreaInsets.top, width: 1, height: 1)
        }
        present(menu, animated: true)
    }

    private func notice(_ message: String) {
        guard presentedViewController == nil else { return }
        let alert = UIAlertController(title: "Между строк", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Закрыть", style: .default))
        present(alert, animated: true)
    }

    private func exportBackup() {
        webView.callAsyncJavaScript("return window.ReaderNative.exportSnapshot()", arguments: [:], in: nil, in: .page) { [weak self] result in
            guard let self else { return }
            guard let json = (try? result.get()) as? String, json.utf8.count <= BackupFile.limit else {
                self.notice("Не удалось подготовить копию полки.")
                return
            }
            let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
            do {
                try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: false)
                self.exportFolder = folder
                let url = folder.appendingPathComponent("Между строк.json")
                try Data(json.utf8).write(to: url, options: [.atomic, .completeFileProtection])
                let picker = UIDocumentPickerViewController(forExporting: [url], asCopy: true)
                picker.delegate = self
                self.present(picker, animated: true)
            } catch {
                self.clearExport()
                self.notice("Не удалось сохранить копию. Проверь свободное место.")
            }
        }
    }

    private func pickBackup() {
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.json], asCopy: true)
        picker.delegate = self
        present(picker, animated: true)
    }

    private func clearExport() {
        if let folder = exportFolder { try? FileManager.default.removeItem(at: folder) }
        exportFolder = nil
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        clearExport()
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        if exportFolder != nil { clearExport(); return }
        guard let url = urls.first else { return }
        afterClosing(controller) { [weak self] in self?.readImport(url) }
    }

    private func readImport(_ url: URL) {
        Task { [weak self] in
            do {
                let text = try await Task.detached(priority: .userInitiated) { try BackupFile.read(url) }.value
                self?.validateImport(text)
            } catch let error as CocoaError where error.code == .fileReadTooLarge {
                self?.notice("Размер файла превышает 8 МБ.")
            } catch {
                self?.notice("Не удалось прочитать файл. Выбери копию «Между строк» в формате JSON.")
            }
        }
    }

    private func validateImport(_ text: String) {
        webView.callAsyncJavaScript("return window.ReaderNative.checkSnapshot(snapshot)",
                                    arguments: ["snapshot": text], in: nil, in: .page) { [weak self] result in
            guard let self else { return }
            guard let stats = (try? result.get()) as? [String: Any], let books = stats["books"] as? Int,
                  let days = stats["days"] as? Int else {
                self.notice("В этом файле нет корректной копии полки. Текущие записи сохранены.")
                return
            }
            let message = "Книг в копии: \(books). Дней с чтением: \(days). Восстановление заменит текущие книги и отметки."
            let confirm = UIAlertController(title: "Заменить библиотеку?", message: message, preferredStyle: .alert)
            confirm.addAction(UIAlertAction(title: "Отмена", style: .cancel))
            confirm.addAction(UIAlertAction(title: "Восстановить", style: .destructive) { [weak self, weak confirm] _ in
                self?.afterClosing(confirm) { self?.applyImport(text) }
            })
            self.present(confirm, animated: true)
        }
    }

    private func applyImport(_ text: String) {
        webView.callAsyncJavaScript("return window.ReaderNative.importSnapshot(snapshot)",
                                    arguments: ["snapshot": text], in: nil, in: .page) { [weak self] result in
            if (try? result.get()) as? Bool != true {
                self?.notice("Не удалось восстановить библиотеку. Проверь свободное место.")
            }
        }
    }

    private func showPrivacy() {
        guard let url = Bundle.main.url(forResource: "ReaderPrivacy", withExtension: "html") else {
            notice("Не удалось открыть политику конфиденциальности.")
            return
        }
        let privacy = PrivacyController(url: url)
        let nav = UINavigationController(rootViewController: privacy)
        nav.overrideUserInterfaceStyle = .light
        present(nav, animated: true)
    }
}

private final class PrivacyController: UIViewController, WKNavigationDelegate {
    private let url: URL

    init(url: URL) {
        self.url = url
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) { nil }

    override func viewDidLoad() {
        super.viewDidLoad()
        title = "Конфиденциальность"
        navigationItem.rightBarButtonItem = UIBarButtonItem(title: "Готово", style: .done, target: self, action: #selector(close))
        let config = WKWebViewConfiguration()
        config.defaultWebpagePreferences.allowsContentJavaScript = false
        config.websiteDataStore = .nonPersistent()
        let page = WKWebView(frame: .zero, configuration: config)
        page.navigationDelegate = self
        view = page
        page.loadFileURL(url, allowingReadAccessTo: url)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(navigationAction.targetFrame?.isMainFrame == true && navigationAction.request.url == url ? .allow : .cancel)
    }

    @objc private func close() { dismiss(animated: true) }
}
