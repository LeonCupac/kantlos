import SwiftUI

struct ContentView: View {
    var body: some View {
        NavigationStack {
            List {
                Section {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Nettsider i Safari bruker hele bredden på den utbrettede skjermen, også under knappekolonnen. Knapper øverst i hjørnet flyttes vekk fra kamera og statuslinje, så de fortsatt kan trykkes på.")
                    }
                    .padding(.vertical, 4)
                }

                Section("Slik slår du den på") {
                    Step(number: 1, text: "Åpne Innstillinger, gå til Apper og velg Safari.")
                    Step(number: 2, text: "Trykk på Utvidelser og velg Kantløs.")
                    Step(number: 3, text: "Slå på Tillat utvidelse.")
                    Step(number: 4, text: "Under Tillatelser, velg Alle nettsteder og sett den til Tillat.")
                }

                Section("Nilex") {
                    Text("Egen utvidelse som gjør Nilex brukbar på 100 % zoom: saksvisningen får to kolonner uten Artikler-panelet, og sakslistene gir plass til Emne. Slås på under Utvidelser, Nilex, på samme måte som Kantløs.")
                }

                Section("Slå av på enkeltsider") {
                    Text("Åpne siden i Safari, trykk på utvidelsesikonet i adressefeltet, velg Kantløs og bruk bryteren.")
                }

                Section {
                    Button("Åpne Innstillinger") {
                        if let url = URL(string: UIApplication.openSettingsURLString) {
                            UIApplication.shared.open(url)
                        }
                    }
                }
            }
            .navigationTitle("Kantløs")
        }
    }
}

private struct Step: View {
    let number: Int
    let text: String

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            Text("\(number)")
                .font(.subheadline.bold())
                .foregroundStyle(.white)
                .frame(width: 24, height: 24)
                .background(Circle().fill(Color.accentColor))
            Text(text)
        }
    }
}

#Preview {
    ContentView()
}
