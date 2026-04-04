import Foundation
import Combine

@MainActor
class PingPongViewModel: ObservableObject {
    @Published var matches: [MatchRecord] = []
    @Published var tonyStats: PlayerStats = PlayerStats(
        name: "Tony", totalMatches: 0, wins: 0, losses: 0, winRate: 0,
        totalSets: 0, totalGames: 0, bigOnes: 0, headToHeadVs: "Ian",
        h2hWins: 0, h2hLosses: 0
    )
    @Published var ianStats: PlayerStats = PlayerStats(
        name: "Ian", totalMatches: 0, wins: 0, losses: 0, winRate: 0,
        totalSets: 0, totalGames: 0, bigOnes: 0, headToHeadVs: "Tony",
        h2hWins: 0, h2hLosses: 0
    )
    @Published var tonyTrend: [MatchTrendData] = []
    @Published var ianTrend: [MatchTrendData] = []
    @Published var isLoading = false
    @Published var errorMessage: String?

    private let firebaseService: FirebaseServiceProtocol
    private var cancellables = Set<AnyCancellable>()
    private var listenerID: String?

    init(firebaseService: FirebaseServiceProtocol = FirebaseService.shared) {
        self.firebaseService = firebaseService
        setupBindings()
        loadMatches()
    }

    private func setupBindings() {
        $matches
            .debounce(for: 0.3, scheduler: DispatchQueue.main)
            .sink { [weak self] _ in
                self?.updateStats()
            }
            .store(in: &cancellables)
    }

    func loadMatches() {
        isLoading = true
        Task {
            do {
                let allMatches = try await firebaseService.fetchAllMatches()
                self.matches = allMatches
                self.isLoading = false
            } catch {
                self.errorMessage = "Failed to load matches: \(error.localizedDescription)"
                self.isLoading = false
            }
        }
    }

    func startObservingMatches() {
        listenerID = firebaseService.observeMatches { [weak self] matches in
            self?.matches = matches
        }
    }

    func stopObservingMatches() {
        if let id = listenerID {
            firebaseService.stopObserving(id)
            listenerID = nil
        }
    }

    func saveMatch(p1Name: String, p2Name: String, p1Sets: Int, p2Sets: Int,
                   games: [GameRecord], p1BigOnes: Int, p2BigOnes: Int, winner: String) {
        Task {
            do {
                let match = MatchRecord(
                    id: UUID().uuidString,
                    timestamp: Date(),
                    p1Name: p1Name,
                    p2Name: p2Name,
                    games: games,
                    p1Sets: p1Sets,
                    p2Sets: p2Sets,
                    p1BigOnes: p1BigOnes,
                    p2BigOnes: p2BigOnes,
                    winner: winner
                )
                try await firebaseService.saveMatch(match)
                loadMatches()
            } catch {
                self.errorMessage = "Failed to save match: \(error.localizedDescription)"
            }
        }
    }

    func deleteMatch(_ id: String) {
        Task {
            do {
                try await firebaseService.deleteMatch(id)
                loadMatches()
            } catch {
                self.errorMessage = "Failed to delete match: \(error.localizedDescription)"
            }
        }
    }

    private func updateStats() {
        tonyStats = StatsCalculator.calculateStats(for: "Tony", from: matches, vs: "Ian")
        ianStats = StatsCalculator.calculateStats(for: "Ian", from: matches, vs: "Tony")

        tonyTrend = StatsCalculator.generateTrendData(for: "Tony", from: matches)
        ianTrend = StatsCalculator.generateTrendData(for: "Ian", from: matches)
    }

    func getHeadToHeadStats() -> (tonyWins: Int, ianWins: Int, tonySets: Int, ianSets: Int) {
        let (p1Wins, p2Wins, p1Sets, p2Sets) = StatsCalculator.getHeadToHeadComparison(
            player1: "Tony", player2: "Ian", from: matches
        )
        return (p1Wins, p2Wins, p1Sets, p2Sets)
    }

    func addSampleMatches() {
        let sampleMatches = FirebaseService.generateSampleMatches()
        Task {
            for match in sampleMatches {
                try await firebaseService.saveMatch(match)
            }
            loadMatches()
        }
    }
}
