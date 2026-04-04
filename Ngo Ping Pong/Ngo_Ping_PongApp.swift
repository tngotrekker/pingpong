//
//  Ngo_Ping_PongApp.swift
//  Ngo Ping Pong
//
//  Created by Tony Ngo on 4/3/26.
//

import SwiftUI
import SwiftData

@main
struct Ngo_Ping_PongApp: App {
    var sharedModelContainer: ModelContainer = {
        let schema = Schema([
            Item.self,
        ])
        let modelConfiguration = ModelConfiguration(schema: schema, isStoredInMemoryOnly: false)

        do {
            return try ModelContainer(for: schema, configurations: [modelConfiguration])
        } catch {
            fatalError("Could not create ModelContainer: \(error)")
        }
    }()

    var body: some Scene {
        WindowGroup {
            ContentView()
        }
        .modelContainer(sharedModelContainer)
    }
}
