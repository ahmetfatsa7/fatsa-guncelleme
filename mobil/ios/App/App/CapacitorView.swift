import SwiftUI
import WebKit
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        FatsaViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// Claude'daki Fatsa İnşaat uygulamasını açan görünüm.
/// Her sayfa açılışında `public/fatsa-kabuk.js` (gezinme kilidi, Claude çerçevesini
/// gizleme, indirmeleri paylaş penceresine yönlendirme) üst çerçeveye eklenir.
class FatsaViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        guard let webView = webView else { return }
        if let yol = Bundle.main.url(forResource: "fatsa-kabuk", withExtension: "js", subdirectory: "public"),
           let betik = try? String(contentsOf: yol, encoding: .utf8) {
            let us = WKUserScript(source: betik, injectionTime: .atDocumentStart, forMainFrameOnly: true)
            webView.configuration.userContentController.addUserScript(us)
        }
        let krem = UIColor(red: 0xf6 / 255.0, green: 0xf0 / 255.0, blue: 0xe4 / 255.0, alpha: 1)
        webView.isOpaque = false
        webView.backgroundColor = krem
        webView.scrollView.backgroundColor = krem
        webView.scrollView.bounces = false
        view.backgroundColor = krem
    }
}
