# Online mit Freunden (Firebase, gratis)

Gleiches Konzept wie die Thousand-App und **dasselbe Firebase-Projekt** (`thousand-78171`,
Spark-Plan, gratis). Die Jass-Daten liegen in der Realtime Database getrennt unter `jass/…`.

Der Gastgeber erstellt einen Tisch und schickt den Einladungslink (`…/jass-app/?join=ABC234`).
Im Warteraum legt er die Sitzordnung fest (Partner gegenüber). Freie Plätze spielt der Computer
(Stärke aus den Schieber-Einstellungen des Gastgebers). Es gelten die Regeln des Gastgebers.
Online spielbar: vorerst **Schieber**.

## Wie es funktioniert
- **Gastgeber-Browser ist Schiedsrichter:** Regeln und Computerspieler laufen bei ihm. Jeder Gast
  erhält nur einen bereinigten Spielstand (`redactFor` in `src/games/schieber/engine.ts`):
  fremde Hände, noch nicht gezeigte Weise und Stöck sind entfernt.
- **Gäste schicken nur Züge**; der Gastgeber prüft sie (`applyAction`).
- **Sicherheitsregeln** (`database.rules.json`, Abschnitt `jass`): nur der Gastgeber liest den vollen
  Stand und die Züge, jeder Gast nur seine eigene Ansicht, niemand kann Züge im Namen eines anderen schicken.
- **Neuladen / Verbindungsabbruch:** der Tisch wird lokal gemerkt («Online-Partie fortsetzen»).
  Fällt jemand aus, zeigt der Tisch «… offline – das Spiel wartet». Fällt der Gastgeber aus, steht
  das Spiel, bis er die App wieder öffnet.
- «Nächstes Spiel» startet erst, wenn alle Menschen es gedrückt haben.

## Einmalige Einrichtung in der Firebase-Konsole (2 Minuten)
Anonyme Anmeldung und Realtime Database sind vom Thousand-Projekt her schon eingerichtet.
Es braucht nur die erweiterten Regeln:

1. https://console.firebase.google.com → Projekt `thousand-78171` → *Realtime Database* → Tab *Regeln*.
2. Gesamten Inhalt von `database.rules.json` aus diesem Repo einfügen (enthält die Thousand-Regeln
   unverändert plus den neuen Abschnitt `jass`) → *Veröffentlichen*.

Die Web-Konfiguration (öffentlich, kein Geheimnis, aus `thousand-78171.web.app/__/firebase/init.json`) steht in `src/online/config.ts`.

## Lokal testen (Emulator)
Braucht Java 21 und firebase-tools 14.
```
npx firebase-tools@14 emulators:start --only auth,database --project demo-jass
```
`.env.development.local`:
```
VITE_FIREBASE_CONFIG={"apiKey":"fake-key","projectId":"demo-jass","databaseURL":"http://127.0.0.1:9000?ns=demo-jass-default-rtdb","appId":"1:1:web:1"}
VITE_FIREBASE_EMULATOR=127.0.0.1:9000
VITE_FIREBASE_AUTH_EMULATOR=127.0.0.1:9099
```
Dann `npm run dev` und mehrere Browserfenster (privat/inkognito = eigener Spieler).
