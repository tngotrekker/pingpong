import SwiftUI
import Charts

struct StatsView: View {
    @ObservedObject var viewModel: PingPongViewModel

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 20) {
                    VStack(alignment: .center, spacing: 8) {
                        Text("Ping Pong Stats")
                            .font(.title)
                            .fontWeight(.bold)
                        Text("Tony vs Ian")
                            .font(.subheadline)
                            .foregroundColor(.gray)
                    }
                    .padding()

                    HeadToHeadCard(viewModel: viewModel)
                        .padding(.horizontal)

                    HStack(spacing: 16) {
                        PlayerStatCard(stats: viewModel.tonyStats, accentColor: .blue)
                        PlayerStatCard(stats: viewModel.ianStats, accentColor: .orange)
                    }
                    .padding(.horizontal)

                    VStack(alignment: .leading, spacing: 8) {
                        Text("Win Rate Trend")
                            .font(.headline)
                            .padding(.horizontal)

                        WinRateTrendChart(tonyTrend: viewModel.tonyTrend, ianTrend: viewModel.ianTrend)
                            .frame(height: 250)
                            .padding()
                    }

                    VStack(alignment: .leading, spacing: 8) {
                        Text("Cumulative Wins")
                            .font(.headline)
                            .padding(.horizontal)

                        CumulativeWinsChart(tonyTrend: viewModel.tonyTrend, ianTrend: viewModel.ianTrend)
                            .frame(height: 250)
                            .padding()
                    }

                    VStack(alignment: .leading, spacing: 12) {
                        Text("Recent Matches")
                            .font(.headline)
                            .padding(.horizontal)

                        if viewModel.matches.isEmpty {
                            Text("No matches yet. Start logging!")
                                .foregroundColor(.gray)
                                .frame(maxWidth: .infinity, alignment: .center)
                                .padding()
                        } else {
                            VStack(spacing: 8) {
                                ForEach(viewModel.matches.prefix(5)) { match in
                                    MatchListItemView(match: match)
                                }
                            }
                            .padding(.horizontal)
                        }
                    }

                    Spacer(minLength: 20)
                }
            }
            .navigationBarTitleDisplayMode(.inline)
        }
    }
}

struct HeadToHeadCard: View {
    @ObservedObject var viewModel: PingPongViewModel

    var body: some View {
        let h2h = viewModel.getHeadToHeadStats()

        VStack(spacing: 16) {
            HStack(spacing: 0) {
                VStack(spacing: 8) {
                    Text("Tony")
                        .font(.headline)
                    Text("\(h2h.tonyWins)")
                        .font(.title2)
                        .fontWeight(.bold)
                        .foregroundColor(.blue)
                    Text("\(h2h.tonySets) sets")
                        .font(.caption)
                        .foregroundColor(.gray)
                }
                .frame(maxWidth: .infinity)

                Divider()

                VStack(spacing: 8) {
                    Text("Ian")
                        .font(.headline)
                    Text("\(h2h.ianWins)")
                        .font(.title2)
                        .fontWeight(.bold)
                        .foregroundColor(.orange)
                    Text("\(h2h.ianSets) sets")
                        .font(.caption)
                        .foregroundColor(.gray)
                }
                .frame(maxWidth: .infinity)
            }
        }
        .padding()
        .background(Color(.systemGray6))
        .cornerRadius(12)
    }
}

struct PlayerStatCard: View {
    let stats: PlayerStats
    let accentColor: Color

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Text(stats.name)
                    .font(.headline)
                Spacer()
                Text("\(Int(stats.winRate * 100))%")
                    .font(.title3)
                    .fontWeight(.bold)
                    .foregroundColor(accentColor)
            }

            VStack(alignment: .leading, spacing: 6) {
                StatRow(label: "Record", value: "\(stats.wins)-\(stats.losses)")
                StatRow(label: "Win Streak", value: "\(stats.winStreak)")
                StatRow(label: "Sets", value: "\(stats.totalSets)")
                StatRow(label: "Big Ones", value: "\(stats.bigOnes)")
            }
            .font(.caption)
        }
        .padding()
        .background(Color(.systemGray6))
        .cornerRadius(12)
    }
}

struct StatRow: View {
    let label: String
    let value: String

    var body: some View {
        HStack {
            Text(label)
                .foregroundColor(.gray)
            Spacer()
            Text(value)
                .fontWeight(.semibold)
        }
    }
}

struct WinRateTrendChart: View {
    let tonyTrend: [MatchTrendData]
    let ianTrend: [MatchTrendData]

    var body: some View {
        if tonyTrend.isEmpty {
            Text("No data to display")
                .foregroundColor(.gray)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)
        } else {
            Chart {
                ForEach(tonyTrend) { data in
                    LineMark(
                        x: .value("Date", data.date),
                        y: .value("Win Rate", data.winRate * 100)
                    )
                    .foregroundStyle(.blue)
                    .lineStyle(StrokeStyle(lineWidth: 2))
                }

                ForEach(ianTrend) { data in
                    LineMark(
                        x: .value("Date", data.date),
                        y: .value("Win Rate", data.winRate * 100)
                    )
                    .foregroundStyle(.orange)
                    .lineStyle(StrokeStyle(lineWidth: 2))
                }
            }
            .chartLegend(.visible(horizontal: true))
            .chartYAxis {
                AxisMarks(position: .leading)
            }
            .padding()
            .background(Color(.systemGray6))
            .cornerRadius(12)
        }
    }
}

struct CumulativeWinsChart: View {
    let tonyTrend: [MatchTrendData]
    let ianTrend: [MatchTrendData]

    var body: some View {
        if tonyTrend.isEmpty {
            Text("No data to display")
                .foregroundColor(.gray)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)
        } else {
            Chart {
                ForEach(tonyTrend) { data in
                    LineMark(
                        x: .value("Date", data.date),
                        y: .value("Wins", data.cumulativeWins)
                    )
                    .foregroundStyle(.blue)
                    .lineStyle(StrokeStyle(lineWidth: 2))
                }

                ForEach(ianTrend) { data in
                    LineMark(
                        x: .value("Date", data.date),
                        y: .value("Wins", data.cumulativeWins)
                    )
                    .foregroundStyle(.orange)
                    .lineStyle(StrokeStyle(lineWidth: 2))
                }
            }
            .chartLegend(.visible(horizontal: true))
            .chartYAxis {
                AxisMarks(position: .leading)
            }
            .padding()
            .background(Color(.systemGray6))
            .cornerRadius(12)
        }
    }
}

struct MatchListItemView: View {
    let match: MatchRecord

    var body: some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 4) {
                    Text(match.winner == "Tony" ? "✓" : "")
                        .foregroundColor(.blue)
                    Text("Tony")
                        .fontWeight(.semibold)
                }
                HStack(spacing: 4) {
                    Text(match.winner == "Ian" ? "✓" : "")
                        .foregroundColor(.orange)
                    Text("Ian")
                        .fontWeight(.semibold)
                }
            }

            Spacer()

            VStack(alignment: .trailing, spacing: 4) {
                Text("\(match.p1Sets)-\(match.p2Sets)")
                    .fontWeight(.semibold)
                Text(match.timestamp.pacificFormatted(date: .abbreviated, time: .omitted))
                    .font(.caption)
                    .foregroundColor(.gray)
            }
        }
        .padding()
        .background(Color(.systemGray6))
        .cornerRadius(8)
    }
}

#Preview {
    StatsView(viewModel: PingPongViewModel(firebaseService: MockFirebaseService()))
}
