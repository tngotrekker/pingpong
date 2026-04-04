import Foundation

class StatsCalculator {
    static func calculateStats(for player: String, from matches: [MatchRecord], vs opponent: String = "") -> PlayerStats {
        let playerMatches = opponent.isEmpty
            ? matches.filter { $0.p1Name == player || $0.p2Name == player }
            : matches.filter { ($0.p1Name == player && $0.p2Name == opponent) ||
                               ($0.p1Name == opponent && $0.p2Name == player) }

        let wins = playerMatches.filter { $0.winner == player }.count
        let losses = playerMatches.count - wins
        let winRate = playerMatches.isEmpty ? 0.0 : Double(wins) / Double(playerMatches.count)

        let totalSets = playerMatches.reduce(0) { acc, match in
            let playerSets = match.p1Name == player ? match.p1Sets : match.p2Sets
            return acc + playerSets
        }

        let totalGames = playerMatches.reduce(0) { acc, match in
            let playerGames = match.games.reduce(0) { gameAcc, game in
                let playerGameWins = match.p1Name == player
                    ? (game.p1Games > game.p2Games ? 1 : 0)
                    : (game.p2Games > game.p1Games ? 1 : 0)
                return gameAcc + playerGameWins
            }
            return acc + playerGames
        }

        let bigOnes = playerMatches.reduce(0) { acc, match in
            let playerBigOnes = match.p1Name == player ? match.p1BigOnes : match.p2BigOnes
            return acc + playerBigOnes
        }

        let h2hWins = playerMatches.filter { $0.winner == player }.count
        let h2hLosses = playerMatches.count - h2hWins

        return PlayerStats(
            name: player,
            totalMatches: playerMatches.count,
            wins: wins,
            losses: losses,
            winRate: winRate,
            totalSets: totalSets,
            totalGames: totalGames,
            bigOnes: bigOnes,
            headToHeadVs: opponent,
            h2hWins: h2hWins,
            h2hLosses: h2hLosses,
            winStreak: calculateWinStreak(for: player, matches: playerMatches),
            recentMatches: Array(playerMatches.prefix(5))
        )
    }

    static func calculateWinStreak(for player: String, matches: [MatchRecord]) -> Int {
        var streak = 0
        for match in matches.sorted(by: { $0.timestamp > $1.timestamp }) {
            if match.winner == player {
                streak += 1
            } else {
                break
            }
        }
        return streak
    }

    static func generateTrendData(for player: String, from matches: [MatchRecord]) -> [MatchTrendData] {
        let playerMatches = matches.filter { $0.p1Name == player || $0.p2Name == player }
            .sorted { $0.timestamp < $1.timestamp }

        var trendData: [MatchTrendData] = []
        var cumulativeWins = 0
        var cumulativeMatches = 0

        for match in playerMatches {
            cumulativeMatches += 1
            if match.winner == player {
                cumulativeWins += 1
            }

            let trend = MatchTrendData(
                id: match.id,
                date: match.timestamp,
                playerName: player,
                cumulativeWins: cumulativeWins,
                cumulativeMatches: cumulativeMatches
            )
            trendData.append(trend)
        }

        return trendData
    }

    static func getHeadToHeadComparison(player1: String, player2: String, from matches: [MatchRecord]) -> (p1Wins: Int, p2Wins: Int, p1Sets: Int, p2Sets: Int) {
        let h2hMatches = matches.filter { match in
            (match.p1Name == player1 && match.p2Name == player2) ||
            (match.p1Name == player2 && match.p2Name == player1)
        }

        let p1Wins = h2hMatches.filter { $0.winner == player1 }.count
        let p2Wins = h2hMatches.filter { $0.winner == player2 }.count

        let p1Sets = h2hMatches.reduce(0) { acc, match in
            let sets = match.p1Name == player1 ? match.p1Sets : match.p2Sets
            return acc + sets
        }

        let p2Sets = h2hMatches.reduce(0) { acc, match in
            let sets = match.p1Name == player2 ? match.p1Sets : match.p2Sets
            return acc + sets
        }

        return (p1Wins, p2Wins, p1Sets, p2Sets)
    }

    static func getTopStats(from matches: [MatchRecord]) -> [String: Any] {
        guard !matches.isEmpty else { return [:] }

        let allPlayers = Set(matches.flatMap { [$0.p1Name, $0.p2Name] })
        var stats: [String: Any] = [:]

        for player in allPlayers {
            let playerStats = calculateStats(for: player, from: matches)
            stats[player] = playerStats
        }

        return stats
    }
}
