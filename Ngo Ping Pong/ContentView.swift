import SwiftUI

struct ContentView: View {
    @StateObject private var viewModel = PingPongViewModel(firebaseService: MockFirebaseService())
    @State private var selectedTab: Tab = .dashboard

    enum Tab {
        case dashboard
        case logMatch
        case history
    }

    var body: some View {
        TabView(selection: $selectedTab) {
            StatsView(viewModel: viewModel)
                .tabItem {
                    Label("Stats", systemImage: "chart.bar.fill")
                }
                .tag(Tab.dashboard)

            MatchEntryView(viewModel: viewModel)
                .tabItem {
                    Label("Log Match", systemImage: "plus.circle.fill")
                }
                .tag(Tab.logMatch)

            MatchHistoryView(viewModel: viewModel)
                .tabItem {
                    Label("History", systemImage: "list.bullet")
                }
                .tag(Tab.history)
        }
        .onAppear {
            viewModel.startObservingMatches()
        }
        .onDisappear {
            viewModel.stopObservingMatches()
        }
    }
}

#Preview {
    ContentView()
}
