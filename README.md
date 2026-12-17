# Kantløs

Safari-utvidelse for iPhone som lar nettsider bruke hele bredden på den utbrettede skjermen, også under knappekolonnen til Safari. Knapper øverst i hjørnet flyttes vekk fra kamera og statuslinje, så de fortsatt kan trykkes på. Kan slås av på enkeltsider.

## Bygg
GitHub Actions bygger en usignert `Kantlos.ipa` ved hver push til `main` og legger den ut under Releases som «siste».

## Installer
1. Last ned `Kantlos.ipa` fra Releases.
2. Signer og installer med FlareStore (sørg for at utvidelsen/PlugIns signeres med).
3. Innstillinger > Apper > Safari > Utvidelser > Kantløs: slå på, og tillat på alle nettsteder.

## Justering
Øverst i `Extension/Resources/content.js`:
- `ZONE_HEIGHT`: hvor høyt området med klokke og kamera er (CSS-piksler).
- `MARGIN`: luft mellom flyttet knapp og området.
