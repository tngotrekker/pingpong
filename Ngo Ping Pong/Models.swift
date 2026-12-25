import Foundation

// MARK: - Pacific Time

extension TimeZone {
    /// All dates in the app are shown in Pacific Time, whatever the device's zone.
    static let pacific = TimeZone(identifier: "America/Los_Angeles") ?? .current
}

extension Date {
    func pacificFormatted(date: Date.FormatStyle.DateStyle, time: Date.FormatStyle.TimeStyle) -> String {
        var style = Date.FormatStyle(date: date, time: time)
        style.timeZone = .pacific
        return formatted(style)
    }
}

// MARK: - Match Models

struct MatchRecord: Identifiable, Codable {
    let id: String
    let timestamp: Date
    let p1Name: String
    let p2Name: String
    let games: [GameRecord]
    let p1Sets: Int
    let p2Sets: Int
    let p1BigOnes: Int
    let p2BigOnes: Int
    let winner: String // P1 name or P2 name

    var p1TotalGames: Int { games.filter { $0.p1Games > $0.p2Games }.count }
    var p2TotalGames: Int { games.filter { $0.p2Games > $0.p1Games }.count }
}

struct GameRecord: Identifiable, Codable {
    let id: String
    let setNumber: Int
    let gameNumber: Int
    let p1Points: Int
    let p2Points: Int
    let p1Games: Int  // Games won in current set
    let p2Games: Int
}

// MARK: - Stats Models

struct PlayerStats {
    let name: String
    let totalMatches: Int
    let wins: Int
    let losses: Int
    let winRate: Double
    let totalSets: Int
    let totalGames: Int
    let bigOnes: Int
    let headToHeadVs: String  // opponent name
    let h2hWins: Int
    let h2hLosses: Int
    var h2hWinRate: Double {
        guard h2hWins + h2hLosses > 0 else { return 0 }
        return Double(h2hWins) / Double(h2hWins + h2hLosses)
    }

    var winStreak: Int = 0
    var recentMatches: [MatchRecord] = []
}

struct MatchTrendData: Identifiable {
    let id: String
    let date: Date
    let playerName: String
    let cumulativeWins: Int
    let cumulativeMatches: Int
    var winRate: Double {
        guard cumulativeMatches > 0 else { return 0 }
        return Double(cumulativeWins) / Double(cumulativeMatches)
    }
}

// MARK: - Form Input Model

struct MatchInput {
    var p1Name: String = "Tony"
    var p2Name: String = "Ian"
    var sets: [(p1Sets: Int, p2Sets: Int)] = [(0, 0)]
    var currentSetGames: (p1: Int, p2: Int) = (0, 0)
    var currentGamePoints: (p1: Int, p2: Int) = (0, 0)
    var bigOnes: (p1: Int, p2: Int) = (0, 0)

    var winner: String {
        // Determine winner based on sets
        if sets.count > 1 {
            let p1SetWins = sets.filter { $0.p1Sets > $0.p2Sets }.count
            let p2SetWins = sets.filter { $0.p2Sets > $0.p1Sets }.count
            if p1SetWins > p2SetWins { return p1Name }
            if p2SetWins > p1SetWins { return p2Name }
        }
        return ""
    }
}
