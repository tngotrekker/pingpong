import SwiftUI

@main
struct PingPongApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(\.timeZone, .pacific)  // chart date axes
        }
    }
}
