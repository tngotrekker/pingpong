import Foundation

protocol FirebaseServiceProtocol {
    func saveMatch(_ match: MatchRecord) async throws
    func fetchAllMatches() async throws -> [MatchRecord]
    func fetchMatches(for player: String) async throws -> [MatchRecord]
    func deleteMatch(_ id: String) async throws
    func observeMatches(completion: @escaping ([MatchRecord]) -> Void) -> String
    func stopObserving(_ listenerID: String)
}

class FirebaseService: FirebaseServiceProtocol {
    static let shared = FirebaseService()

    private let userDefaults = UserDefaults.standard
    private let matchesKey = "ping_pong_matches"
    private var listeners: [String: (([MatchRecord]) -> Void)] = [:]

    func saveMatch(_ match: MatchRecord) async throws {
        var allMatches = try await fetchAllMatches()
        if let index = allMatches.firstIndex(where: { $0.id == match.id }) {
            allMatches[index] = match
        } else {
            allMatches.append(match)
        }

        let encoded = try JSONEncoder().encode(allMatches)
        userDefaults.set(encoded, forKey: matchesKey)

        notifyListeners(matches: allMatches)
    }

    func fetchAllMatches() async throws -> [MatchRecord] {
        guard let data = userDefaults.data(forKey: matchesKey) else { return [] }
        let matches = try JSONDecoder().decode([MatchRecord].self, from: data)
        return matches.sorted { $0.timestamp > $1.timestamp }
    }

    func fetchMatches(for player: String) async throws -> [MatchRecord] {
        let allMatches = try await fetchAllMatches()
        return allMatches.filter { $0.p1Name == player || $0.p2Name == player }
    }

    func deleteMatch(_ id: String) async throws {
        var allMatches = try await fetchAllMatches()
        allMatches.removeAll { $0.id == id }

        let encoded = try JSONEncoder().encode(allMatches)
        userDefaults.set(encoded, forKey: matchesKey)

        notifyListeners(matches: allMatches)
    }

    func observeMatches(completion: @escaping ([MatchRecord]) -> Void) -> String {
        let listenerID = UUID().uuidString
        listeners[listenerID] = completion

        Task {
            if let matches = try? await fetchAllMatches() {
                completion(matches)
            }
        }

        return listenerID
    }

    func stopObserving(_ listenerID: String) {
        listeners.removeValue(forKey: listenerID)
    }

    private func notifyListeners(matches: [MatchRecord]) {
        for completion in listeners.values {
            completion(matches)
        }
    }

    static func generateSampleMatches() -> [MatchRecord] {
        var calendar = Calendar.current
        calendar.timeZone = .pacific
        var matches: [MatchRecord] = []

        for i in 0..<20 {
            let date = calendar.date(byAdding: .day, value: -i, to: Date()) ?? Date()
            let isP1Win = Bool.random()
            let winner = isP1Win ? "Tony" : "Ian"

            let games = [
                GameRecord(id: UUID().uuidString, setNumber: 1, gameNumber: 1,
                          p1Points: isP1Win ? 11 : 9, p2Points: isP1Win ? 9 : 11,
                          p1Games: 1, p2Games: 0),
                GameRecord(id: UUID().uuidString, setNumber: 1, gameNumber: 2,
                          p1Points: isP1Win ? 11 : 8, p2Points: isP1Win ? 8 : 11,
                          p1Games: 2, p2Games: 0)
            ]

            let match = MatchRecord(
                id: UUID().uuidString,
                timestamp: date,
                p1Name: "Tony",
                p2Name: "Ian",
                games: games,
                p1Sets: isP1Win ? 1 : 0,
                p2Sets: isP1Win ? 0 : 1,
                p1BigOnes: Int.random(in: 0...3),
                p2BigOnes: Int.random(in: 0...3),
                winner: winner
            )
            matches.append(match)
        }

        return matches
    }
}

class MockFirebaseService: FirebaseServiceProtocol {
    var matches: [MatchRecord] = FirebaseService.generateSampleMatches()

    func saveMatch(_ match: MatchRecord) async throws {
        if let index = matches.firstIndex(where: { $0.id == match.id }) {
            matches[index] = match
        } else {
            matches.append(match)
        }
    }

    func fetchAllMatches() async throws -> [MatchRecord] {
        return matches.sorted { $0.timestamp > $1.timestamp }
    }

    func fetchMatches(for player: String) async throws -> [MatchRecord] {
        return matches.filter { $0.p1Name == player || $0.p2Name == player }
    }

    func deleteMatch(_ id: String) async throws {
        matches.removeAll { $0.id == id }
    }

    func observeMatches(completion: @escaping ([MatchRecord]) -> Void) -> String {
        completion(matches)
        return UUID().uuidString
    }

    func stopObserving(_ listenerID: String) {
    }
}
