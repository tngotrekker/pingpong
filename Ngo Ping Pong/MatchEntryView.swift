import SwiftUI

struct MatchEntryView: View {
    @ObservedObject var viewModel: PingPongViewModel
    @State private var showingGameForm = false
    @State private var matchInput = MatchInput()
    @State private var games: [GameRecord] = []

    var body: some View {
        NavigationStack {
            Form {
                Section("Quick Match Entry") {
                    Picker("Winner", selection: $matchInput.winner) {
                        Text("Select Winner").tag("")
                        Text("Tony").tag("Tony")
                        Text("Ian").tag("Ian")
                    }

                    HStack {
                        Text("Tony Sets")
                        Stepper(value: $matchInput.sets[0].p1Sets, in: 0...3) {
                            Text("\(matchInput.sets[0].p1Sets)")
                        }
                    }

                    HStack {
                        Text("Ian Sets")
                        Stepper(value: $matchInput.sets[0].p2Sets, in: 0...3) {
                            Text("\(matchInput.sets[0].p2Sets)")
                        }
                    }
                }

                Section("Big Ones (Tiebreaks/Clutch)") {
                    HStack {
                        Text("Tony")
                        Stepper(value: $matchInput.bigOnes.p1, in: 0...5) {
                            Text("\(matchInput.bigOnes.p1)")
                        }
                    }

                    HStack {
                        Text("Ian")
                        Stepper(value: $matchInput.bigOnes.p2, in: 0...5) {
                            Text("\(matchInput.bigOnes.p2)")
                        }
                    }
                }

                Section("Detailed Game Entry (Optional)") {
                    Button(action: { showingGameForm = true }) {
                        HStack {
                            Image(systemName: "plus.circle")
                            Text("Add Game Details")
                        }
                    }

                    if !games.isEmpty {
                        ForEach(games) { game in
                            VStack(alignment: .leading, spacing: 4) {
                                Text("Set \(game.setNumber) - Game \(game.gameNumber)")
                                    .font(.headline)
                                HStack {
                                    Text("Tony: \(game.p1Points) pts, \(game.p1Games) games")
                                    Spacer()
                                    Text("Ian: \(game.p2Points) pts, \(game.p2Games) games")
                                }
                                .font(.caption)
                                .foregroundColor(.gray)
                            }
                            .padding(8)
                            .background(Color(.systemGray6))
                            .cornerRadius(6)
                        }

                        Button(role: .destructive) {
                            games.removeAll()
                        } label: {
                            HStack {
                                Image(systemName: "trash")
                                Text("Clear All Games")
                            }
                        }
                    }
                }

                Section {
                    Button(action: saveMatch) {
                        HStack {
                            Image(systemName: "checkmark.circle.fill")
                            Text("Save Match")
                        }
                        .frame(maxWidth: .infinity)
                    }
                    .disabled(matchInput.winner.isEmpty)
                }
            }
            .navigationTitle("Log Match")
            .sheet(isPresented: $showingGameForm) {
                GameDetailForm(games: $games, showingGameForm: $showingGameForm)
            }
        }
    }

    private func saveMatch() {
        let gamesToSave = games.isEmpty ? generateDefaultGames() : games

        viewModel.saveMatch(
            p1Name: "Tony",
            p2Name: "Ian",
            p1Sets: matchInput.sets[0].p1Sets,
            p2Sets: matchInput.sets[0].p2Sets,
            games: gamesToSave,
            p1BigOnes: matchInput.bigOnes.p1,
            p2BigOnes: matchInput.bigOnes.p2,
            winner: matchInput.winner
        )

        matchInput = MatchInput()
        games.removeAll()
    }

    private func generateDefaultGames() -> [GameRecord] {
        let totalGames = matchInput.sets[0].p1Sets + matchInput.sets[0].p2Sets
        if totalGames == 0 { return [] }

        return [
            GameRecord(
                id: UUID().uuidString,
                setNumber: 1,
                gameNumber: 1,
                p1Points: Int.random(in: 8...15),
                p2Points: Int.random(in: 8...15),
                p1Games: matchInput.sets[0].p1Sets > 0 ? 1 : 0,
                p2Games: matchInput.sets[0].p2Sets > 0 ? 1 : 0
            )
        ]
    }
}

struct GameDetailForm: View {
    @Binding var games: [GameRecord]
    @Binding var showingGameForm: Bool
    @State private var setNumber = 1
    @State private var gameNumber = 1
    @State private var p1Points = 11
    @State private var p2Points = 9
    @State private var p1Games = 1
    @State private var p2Games = 0

    var body: some View {
        NavigationStack {
            Form {
                Section("Game Identification") {
                    Stepper("Set \(setNumber)", value: $setNumber, in: 1...5)
                    Stepper("Game \(gameNumber)", value: $gameNumber, in: 1...20)
                }

                Section("Points Scored") {
                    Stepper("Tony Points: \(p1Points)", value: $p1Points, in: 0...21)
                    Stepper("Ian Points: \(p2Points)", value: $p2Points, in: 0...21)
                }

                Section("Games in Set") {
                    Stepper("Tony Games: \(p1Games)", value: $p1Games, in: 0...20)
                    Stepper("Ian Games: \(p2Games)", value: $p2Games, in: 0...20)
                }

                Section {
                    Button(action: addGame) {
                        HStack {
                            Image(systemName: "plus.circle.fill")
                            Text("Add Game")
                        }
                        .frame(maxWidth: .infinity)
                    }
                }
            }
            .navigationTitle("Add Game")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Cancel") {
                        showingGameForm = false
                    }
                }
            }
        }
    }

    private func addGame() {
        let game = GameRecord(
            id: UUID().uuidString,
            setNumber: setNumber,
            gameNumber: gameNumber,
            p1Points: p1Points,
            p2Points: p2Points,
            p1Games: p1Games,
            p2Games: p2Games
        )
        games.append(game)
        showingGameForm = false
    }
}

#Preview {
    MatchEntryView(viewModel: PingPongViewModel(firebaseService: MockFirebaseService()))
}
