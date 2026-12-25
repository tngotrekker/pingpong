import SwiftUI

struct MatchHistoryView: View {
    @ObservedObject var viewModel: PingPongViewModel
    @State private var selectedMatch: MatchRecord?

    /// Most recent match at the top, whatever order they are stored in.
    private var newestFirst: [MatchRecord] {
        viewModel.matches.sorted { $0.timestamp > $1.timestamp }
    }

    var body: some View {
        NavigationStack {
            VStack {
                if viewModel.isLoading {
                    ProgressView()
                        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)
                } else if viewModel.matches.isEmpty {
                    VStack(spacing: 16) {
                        Image(systemName: "list.bullet.indent")
                            .font(.system(size: 48))
                            .foregroundColor(.gray)
                        Text("No matches recorded yet")
                            .font(.headline)
                        Text("Log your first match to get started!")
                            .font(.caption)
                            .foregroundColor(.gray)

                        Button(action: { viewModel.addSampleMatches() }) {
                            Text("Load Sample Data")
                                .padding()
                                .background(Color.blue)
                                .foregroundColor(.white)
                                .cornerRadius(8)
                        }
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)
                } else {
                    List {
                        ForEach(newestFirst) { match in
                            NavigationLink(destination: MatchDetailView(match: match)) {
                                MatchRowView(match: match)
                            }
                        }
                        .onDelete { indices in
                            let shown = newestFirst
                            for id in indices.map({ shown[$0].id }) {
                                viewModel.deleteMatch(id)
                            }
                        }
                    }
                }
            }
            .navigationTitle("Match History")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    EditButton()
                }
            }
        }
    }
}

struct MatchRowView: View {
    let match: MatchRecord

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 8) {
                        if match.winner == match.p1Name {
                            Image(systemName: "crown.fill")
                                .foregroundColor(.blue)
                        }
                        Text(match.p1Name)
                            .fontWeight(.semibold)
                    }
                    HStack(spacing: 8) {
                        if match.winner == match.p2Name {
                            Image(systemName: "crown.fill")
                                .foregroundColor(.orange)
                        }
                        Text(match.p2Name)
                            .fontWeight(.semibold)
                    }
                }

                Spacer()

                VStack(alignment: .trailing, spacing: 4) {
                    Text("\(match.p1Sets)-\(match.p2Sets)")
                        .font(.title3)
                        .fontWeight(.bold)
                    Text(match.timestamp.pacificFormatted(date: .abbreviated, time: .omitted))
                        .font(.caption)
                        .foregroundColor(.gray)
                }
            }

            HStack(spacing: 16) {
                StatBadge(label: "Games", value: "\(match.p1TotalGames)-\(match.p2TotalGames)")
                StatBadge(label: "Big Ones", value: "\(match.p1BigOnes)-\(match.p2BigOnes)")
            }
            .font(.caption2)
        }
        .padding(.vertical, 4)
    }
}

struct StatBadge: View {
    let label: String
    let value: String

    var body: some View {
        VStack(spacing: 2) {
            Text(label)
                .foregroundColor(.gray)
            Text(value)
                .fontWeight(.semibold)
        }
        .frame(maxWidth: .infinity)
        .padding(8)
        .background(Color(.systemGray6))
        .cornerRadius(6)
    }
}

struct MatchDetailView: View {
    let match: MatchRecord

    /// Last game played at the top.
    private var gamesNewestFirst: [GameRecord] {
        match.games.sorted { ($0.setNumber, $0.gameNumber) > ($1.setNumber, $1.gameNumber) }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                VStack(spacing: 16) {
                    HStack(spacing: 20) {
                        VStack(alignment: .center, spacing: 8) {
                            Text(match.p1Name)
                                .font(.headline)
                            Text("\(match.p1Sets)")
                                .font(.title)
                                .fontWeight(.bold)
                                .foregroundColor(.blue)
                            if match.winner == match.p1Name {
                                Text("Winner")
                                    .font(.caption)
                                    .foregroundColor(.green)
                            }
                        }
                        .frame(maxWidth: .infinity)

                        Divider()

                        VStack(alignment: .center, spacing: 8) {
                            Text(match.p2Name)
                                .font(.headline)
                            Text("\(match.p2Sets)")
                                .font(.title)
                                .fontWeight(.bold)
                                .foregroundColor(.orange)
                            if match.winner == match.p2Name {
                                Text("Winner")
                                    .font(.caption)
                                    .foregroundColor(.green)
                            }
                        }
                        .frame(maxWidth: .infinity)
                    }
                    .padding()
                    .background(Color(.systemGray6))
                    .cornerRadius(12)

                    Text(match.timestamp.pacificFormatted(date: .abbreviated, time: .shortened))
                        .font(.caption)
                        .foregroundColor(.gray)
                }

                VStack(alignment: .leading, spacing: 16) {
                    Text("Match Stats")
                        .font(.headline)

                    HStack(spacing: 12) {
                        StatCard(title: "Games", value1: "\(match.p1TotalGames)", value2: "\(match.p2TotalGames)")
                        StatCard(title: "Big Ones", value1: "\(match.p1BigOnes)", value2: "\(match.p2BigOnes)")
                    }
                }

                if !match.games.isEmpty {
                    VStack(alignment: .leading, spacing: 12) {
                        Text("Games Breakdown")
                            .font(.headline)

                        VStack(spacing: 8) {
                            ForEach(gamesNewestFirst) { game in
                                GameBreakdownRow(game: game, p1Name: match.p1Name, p2Name: match.p2Name)
                            }
                        }
                    }
                }

                Spacer()
            }
            .padding()
        }
        .navigationTitle("Match Details")
        .navigationBarTitleDisplayMode(.inline)
    }
}

struct StatCard: View {
    let title: String
    let value1: String
    let value2: String

    var body: some View {
        VStack(spacing: 8) {
            Text(title)
                .font(.caption)
                .foregroundColor(.gray)
            HStack {
                Text(value1)
                    .font(.title3)
                    .fontWeight(.bold)
                    .foregroundColor(.blue)
                Spacer()
                Text(value2)
                    .font(.title3)
                    .fontWeight(.bold)
                    .foregroundColor(.orange)
            }
        }
        .frame(maxWidth: .infinity)
        .padding()
        .background(Color(.systemGray6))
        .cornerRadius(8)
    }
}

struct GameBreakdownRow: View {
    let game: GameRecord
    let p1Name: String
    let p2Name: String

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Set \(game.setNumber) - Game \(game.gameNumber)")
                .font(.subheadline)
                .fontWeight(.semibold)

            HStack(spacing: 16) {
                VStack(alignment: .center, spacing: 4) {
                    Text("\(game.p1Points)")
                        .font(.headline)
                        .foregroundColor(.blue)
                    Text("pts")
                        .font(.caption2)
                        .foregroundColor(.gray)
                    Text("\(game.p1Games)")
                        .font(.caption)
                        .foregroundColor(.blue)
                }
                .frame(maxWidth: .infinity)

                Divider()

                VStack(alignment: .center, spacing: 4) {
                    Text("\(game.p2Points)")
                        .font(.headline)
                        .foregroundColor(.orange)
                    Text("pts")
                        .font(.caption2)
                        .foregroundColor(.gray)
                    Text("\(game.p2Games)")
                        .font(.caption)
                        .foregroundColor(.orange)
                }
                .frame(maxWidth: .infinity)
            }
        }
        .padding()
        .background(Color(.systemGray6))
        .cornerRadius(8)
    }
}

#Preview {
    MatchHistoryView(viewModel: PingPongViewModel(firebaseService: MockFirebaseService()))
}
