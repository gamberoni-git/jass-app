# Jass

13 Schweizer Kartenspiele im Browser – gegen den Computer, mit deutschen oder französischen Karten. Läuft als Web-App auf dem iPhone (und überall sonst).

**Spielen:** https://gamberoni-git.github.io/jass-app/

| Start | Schieber | Querformat |
|---|---|---|
| ![Start](docs/iphone-start.png) | ![Schieber](docs/iphone-schieber.png) | ![Querformat](docs/iphone-quer.png) |

## Jassarten

Schieber · Coiffeur · Differenzler · Bieter · Sidi Barani · Pandur · Handjass · Molotow · Schellenjass · Tschau Sepp · Arschlöchle · Hose abe · Chratze

Jede Jassart hat einstellbare Regelvarianten und drei Computerstärken (Anfänger, Fortgeschritten, Profi). Die stärkste Stufe rechnet mit Monte-Carlo-Simulationen, sieht aber nie fremde Karten.

## Online mit Freunden

Startseite → «Online mit Freunden spielen»: Tisch erstellen, Link teilen, freie Plätze spielt der Computer. Vorerst Schieber. Technik und Einrichtung: [docs/online.md](docs/online.md).

## Auf dem iPhone installieren

1. Link oben in **Safari** öffnen.
2. Teilen-Knopf → **Zum Home-Bildschirm**.
3. Die App startet danach im Vollbild und funktioniert nach dem ersten Laden auch offline.

## Entwickeln

React + TypeScript + Vite.

```bash
npm install
npm run dev          # Entwicklungsserver
npm run build        # Produktions-Build nach dist/
npx vitest run tests # Regel-Tests
```

Bot-Duelle (Stärke der KI-Stufen messen), z. B.:

```bash
A=3 B=2 N=100 npx vitest run bench/duel.bench.test.ts --disable-console-intercept
```

Jeder Push auf `main` baut die App und veröffentlicht sie über GitHub Actions auf GitHub Pages.

## Lizenzen

- **Eigener Code** (alles ausser den unten genannten Kartenbildern): MIT, siehe [LICENSE](LICENSE).
- **Deutschschweizer Karten „Standard“** (`src/assets/ch/`) und daraus abgeleitete Farbsymbole: [ch_jasskarten_svg](https://github.com/diegosteiner/ch_jasskarten_svg) von Diego Steiner, Lizenz [CC BY-NC-SA 4.0](src/assets/ch/LICENSE.md). **Keine kommerzielle Nutzung.** Änderungen daran stehen unter derselben Lizenz.
- **Französische Karten** (`src/assets/cards-fr.svg`): [SVG-cards](https://www.npmjs.com/package/svg-cards) von David Bellot und Huub de Beer, Lizenz [LGPL-2.1](src/assets/cards-fr.LICENSE.txt). Für die App gekürzt mit `scripts/make_fr.py`.
- Die Kartenvariante „Eigene Zeichnung“ (`src/ui/GermanCard.tsx`) ist eigener Code.

Wegen der CC-BY-NC-SA-Kartenbilder darf die App als Ganzes nicht kommerziell genutzt werden.
