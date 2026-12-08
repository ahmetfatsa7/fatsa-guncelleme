import SwiftUI
import Capacitor

@main
struct CapacitorApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) var appDelegate

    var body: some Scene {
        WindowGroup {
            // Uygulama çentik ve alt çizginin dışında kalır (güvenli alan);
            // arka plan Fatsa'nın krem rengi.
            CapacitorView()
                .background(Color(red: 0xf6 / 255.0, green: 0xf0 / 255.0, blue: 0xe4 / 255.0).ignoresSafeArea())
                .onOpenURL { url in
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
                .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                    SceneDelegateProxy.shared.handle(userActivity: activity)
                }
        }
    }
}
