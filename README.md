# Reudenboys Pubquiz (erste Testversion)

Echtzeit-Pubquiz fuer den Urlaub: ein **Spielleiter** steuert, bis zu **8 Spieler**
beantworten Fragen auf ihren Handys. Punkte werden live gezaehlt.

## Schnellstart auf deinem PC

Du brauchst **Node.js 18+** (https://nodejs.org). Dann im Projektordner:

```bash
npm install
npm start
```

Danach im Browser oeffnen: **http://localhost:3000**

### Zum Testen allein
Oeffne mehrere Browser-Tabs (oder Fenster):
- 1 Tab als **Spielleiter** (Passwort: `Quizgott`)
- ein paar Tabs als **Spieler** (verschiedene Namen)

Handys im selben WLAN erreichen dich ueber die IP deines PCs,
z. B. `http://192.168.x.x:3000` (deine IP findest du mit `ipconfig` / `ifconfig`).

## Wie es laeuft
1. Startseite: Quiz waehlen (`Test-Quiz 1` / `Test-Quiz 2`) oder "Alte Quizze anschauen".
2. Rolle waehlen: Spieler oder Spielleiter.
3. Spieler: Namen waehlen -> landet auf der aktuellen Folie
   (oder "Quiz startet gleich durch den Spielleiter").
4. Spielleiter meldet sich mit Passwort an und klickt **Quiz starten**.
5. Pro Frage laeuft ein Timer (120 s). Haben **alle bis auf einer**
   abgegeben, springt er auf 30 s (falls noch nicht niedriger).
6. Zeit vorbei oder alle fertig -> Eingabe gesperrt, Spieler sehen
   "Warte auf den Spielleiter".
7. Spielleiter klickt **Antworten anschauen**, markiert je Antwort
   **Richtig** (gibt die Punkte) oder **Falsch** (0 Punkte).
8. Mit **+/-** am Punktestand kann er manuell Extrapunkte vergeben.
9. **Vorherige / Naechste Frage** oben navigiert durch das Quiz.

## Eigene Fragen / Namen
- Fragen & Quizze: in `quizzes.js`.
- Spielernamen & Passwort: oben in `server.js`.

## Fuer deinen Kumpel (Hosting neben Mealie)
Das Projekt bringt ein `Dockerfile` und `docker-compose.yml` mit:

```bash
docker compose up -d --build
```

Laeuft dann auf Port 3000. Hinter einem Reverse Proxy (wie Mealie)
muss der Proxy **WebSockets** (Upgrade-Header) durchreichen, sonst
verbindet sich die Seite nicht live. Traefik/Caddy machen das meist
automatisch, bei nginx braucht es zwei Extra-Zeilen.

## Noch nicht drin (kommt im naechsten Schritt)
- **Dauerhafte Speicherung** (aktuell liegt alles im Arbeitsspeicher:
  Serverneustart = Punkte weg). Fuer "ueber mehrere Tage zaehlen"
  brauchen wir eine Datenbank (z. B. SQLite) + eine echte Archiv-Ansicht.
- Bilder in Fragen, Team-Modus, automatische Auswertung bei Multiple Choice.
