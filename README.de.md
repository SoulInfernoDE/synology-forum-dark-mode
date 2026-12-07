<h1 align="center">Dunkelmodus für synology-forum.de</h1>

<p align="center"><img src="extension/icons/icon.svg" width="128" alt="Logo: eine Sprechblase mit Mondsichel"></p>

<p align="center">
  <a href="README.md">English version</a>
</p>

Ein **inoffizielles** dunkles Design für das deutsche Community-Forum
[synology-forum.de](https://www.synology-forum.de), als Browser-Erweiterung
für Firefox (Desktop und Android) und Chromium-basierte Browser (Chrome,
Edge, Brave, Vivaldi …) und als Userscript für Safari auf Mac, iPhone und
iPad.

- **Wie das System** (Voreinstellung), **An** oder **Aus**, umschaltbar über
  den Button in der Symbolleiste. Die Wahl gilt sofort für alle offenen
  Forum-Tabs.
- Das dunkle Design wird **aus den Stylesheets des Forums erzeugt**, nicht
  von Hand geschrieben, und folgt Änderungen am Forum-Stil daher von selbst.
- Deckt das Forum ab (Beiträge, Zitate, Code-Blöcke, Spoiler, Editor, Menüs,
  Hinweise, Mitgliederseiten, Suche, Anmeldung und Registrierung), außerdem
  den Blog, der als Startseite dient, und das Wiki.
- In Beiträge eingetippte Farben (BBCode `[COLOR]`, Hervorhebungen) werden
  angepasst, damit dunkle Schrift lesbar bleibt; Bilder werden nie
  invertiert.
- Mit „Aus“ sieht das Forum genau wie das Original aus.

| Original | Dunkel |
| --- | --- |
| ![Forenliste von synology-forum.de im ursprünglichen hellen Aussehen](docs/screenshots/forum-light.png) | ![Dieselbe Seite mit dem dunklen Design](docs/screenshots/forum-dark.png) |
| ![Ein Thema mit Beiträgen im ursprünglichen Aussehen](docs/screenshots/thread-light.png) | ![Dasselbe Thema mit dem dunklen Design](docs/screenshots/thread-dark.png) |

![Menü der Symbolleiste mit Wie das System, An und Aus](docs/screenshots/popup-de.png)

Die Erweiterung folgt der Sprache des Browsers (Deutsch und Englisch). Das
Logo des Forums und die Werbebanner sind in den Screenshots unscharf
gemacht.

> Diese Erweiterung stammt nicht von synology-forum.de oder Synology Inc.,
> wird von ihnen nicht unterstützt und ist nicht mit ihnen verbunden.
> Synology ist eine Marke der Synology Inc.

## Funktionsweise

Das Forum läuft auf XenForo mit einem Stil eines Drittanbieters, dessen
Farben als feste Werte in die Stylesheets einkompiliert sind; es gibt keine
Farbvariablen zum Umschalten. Ein von Hand geschriebenes Design müsste
Tausende Selektoren überschreiben und bräche mit dem nächsten Stil-Update.
Die Erweiterung nutzt deshalb den Ansatz von
[Dark Mode for DSM](https://github.com/SoulInfernoDE/synology-dsm-dark-mode)
und [DarkFritz](https://github.com/SoulInfernoDE/darkfritz):

1. **Stil des Forums lesen:** Die Stylesheets, die die Seite bereits geladen
   hat, werden im Browser gelesen (CSSOM). Die Erweiterung stellt **keine
   eigenen Netzwerkanfragen**.
2. **Schatten-Kaskade:** Für jede Regel, die eine farbbezogene Eigenschaft
   setzt, entsteht eine Kopie mit demselben Selektor, einer dunklen Farbe und
   einer zusätzlichen ID-Spezifität (`:not(#forumdark)`). Alle Kopien bekommen
   denselben Zuschlag, schlagen also die Originale und behalten untereinander
   die ursprüngliche Kaskade.
3. **Palette nach Rolle:** Farben werden in OKLCH je nach Rolle umgerechnet
   (Fläche, Text, Rahmen, Schatten). Weiße Karten werden `#202326`, der
   gebrochen weiße Seitenhintergrund liegt dunkler darunter, Text wird hell,
   Akzentfarben (das Blau und Limettengrün des Forums) behalten ihren Farbton
   und werden gedämpft. Kleine eingebettete SVG-Bilder in den Stylesheets
   werden mit umgefärbt.
4. **Farben der Nutzer:** Inline-Farben in Beiträgen, Signaturen, dem Editor
   und dem Wiki bekommen dunkle Gegenstücke über exakte Attribut-Selektoren.
   Die Seite und der gerade geschriebene Text bleiben unverändert.
5. **Bilder:** Bilder werden nie invertiert. Bilder in Beiträgen bekommen
   einen weißen Hintergrund, damit transparente Diagramme sichtbar bleiben.
   Werbung (die Banner des Forums sowie Frames und Videoplayer seiner
   Werbenetzwerke) wird abgedunkelt und unter dem Mauszeiger in voller
   Helligkeit gezeigt; in Beiträge eingebettete Videos bleiben wie sie sind.
6. **Cache:** Das Ergebnis wird pro Stylesheet im Browser zwischengespeichert.
   Ändert das Forum ein Stylesheet, wird nur dieses neu erzeugt. Alle dunklen
   Regeln stehen in einem Block `@media (prefers-color-scheme: dark)`, so
   folgt „Wie das System“ dem Betriebssystem ohne Neuladen; „An“ und „Aus“
   schreiben diese Bedingung um.

## Berechtigungen und Datenschutz

- Zugriff nur auf `https://www.synology-forum.de` und
  `https://synology-forum.de`; die einzige weitere Berechtigung ist
  `storage`.
- Keine Netzwerkanfragen, keine Datensammlung, keine Statistik. Die
  Erweiterung liest keine Formularfelder, Passwörter, privaten Nachrichten
  oder Sitzungsdaten.
- Die Einstellung und das erzeugte Design werden lokal im Browser
  gespeichert.
- Das Userscript verhält sich genauso; es läuft nur auf diesen beiden
  Adressen und legt seine Daten im Speicher des Userscript-Managers ab.

## Installation

- **Firefox (ab 128, auch Firefox für Android):** von
  [addons.mozilla.org](https://addons.mozilla.org/firefox/addon/synology-forum-dark-mode/)
  installieren. Firefox hält die Erweiterung von dort aus aktuell. (Neu
  eingereichte Add-ons erscheinen dort, sobald Mozilla sie geprüft hat.)
- **Chromium-basierte Browser (ab 111):**
  `synology-forum-dark-mode-<version>-chromium.zip` aus den
  [Releases](https://github.com/SoulInfernoDE/synology-forum-dark-mode/releases)
  laden und entpacken. Die Erweiterungsseite öffnen, den Entwicklermodus
  einschalten, „Entpackte Erweiterung laden“ und den entpackten Ordner
  wählen. Außerhalb des Chrome Web Store gibt es keine automatischen
  Updates: ein neues Release über den alten Ordner entpacken und auf der
  Erweiterungsseite „Neu laden“ drücken.

- **Safari auf Mac, iPhone und iPad:** siehe [Safari](#safari) unten.
- **Andere Browser mit Userscript-Manager** (Tampermonkey, Violentmonkey):
  <a href="https://raw.githubusercontent.com/SoulInfernoDE/synology-forum-dark-mode/main/userscript/synology-forum-dark-mode.user.js"><img src="docs/badges/install-userscript-de.svg" width="200" alt="Userscript installieren"></a> anklicken und die
  Installation bestätigen. Im Menü
  des Managers steht „Dunkles Design: Wie das System / An / Aus“.

### Safari

Eine Safari-Erweiterung für die Macs anderer Leute braucht ein
kostenpflichtiges Apple-Entwicklerkonto. Das dunkle Design gibt es deshalb
als Userscript für die kostenlose, quelloffene App
[Userscripts](https://apps.apple.com/de/app/userscripts/id1463298887). Es ist
derselbe Code wie die Erweiterung und hält sich selbst aktuell. Die App gibt
es nur auf Englisch, deshalb heißen ihre Knöpfe unten englisch.

<p align="center"><a href="https://apps.apple.com/de/app/userscripts/id1463298887"><img src="docs/badges/step1-de.svg" width="230" alt="1. Userscripts laden"></a><img src="docs/badges/arrow.svg" width="28" alt="dann"><img src="docs/badges/step2-de.svg" width="230" alt="2. Mit dem Knopf in der Userscripts-App einschalten"><img src="docs/badges/arrow.svg" width="28" alt="dann"><a href="https://raw.githubusercontent.com/SoulInfernoDE/synology-forum-dark-mode/main/userscript/synology-forum-dark-mode.user.js"><img src="docs/badges/step3-de.svg" width="230" alt="3. Script installieren"></a></p>

1. **Userscripts** aus dem App Store installieren.

   <a href="https://apps.apple.com/de/app/userscripts/id1463298887"><img src="docs/badges/step1-de.svg" width="230" alt="1. Userscripts laden"></a>

2. Einschalten: Auf dem Mac die App **Userscripts** öffnen und auf **„Open
   Safari Settings“** klicken. Safari öffnet seine Einstellungen gleich bei
   Userscripts; dort das Häkchen setzen. (Zeigt Safari oben „Erweiterung
   aktivieren“, geht auch das.) Auf iPhone und iPad: Einstellungen → Apps →
   Safari → Erweiterungen.

   <img src="docs/screenshots/userscript-app.png" width="360" alt="Die App Userscripts mit dem Knopf Open Safari Settings">

   ![Safari-Einstellungen mit eingeschaltetem Userscripts](docs/screenshots/userscript-safari-de.png)

3. Das Userscript in Safari mit dieser Schaltfläche öffnen:

   <a href="https://raw.githubusercontent.com/SoulInfernoDE/synology-forum-dark-mode/main/userscript/synology-forum-dark-mode.user.js"><img src="docs/badges/step3-de.svg" width="230" alt="3. Script installieren"></a>

   Dann auf die Userscripts-Taste neben der Adressleiste klicken (den
   Zugriff auf die Seite erlauben, falls Safari fragt), „Click to install“
   und „Install“.

   ![Userscripts bietet an, das Skript zu installieren](docs/screenshots/userscript-detected.png)
   ![Der Installationsdialog von Userscripts](docs/screenshots/userscript-install.png)

Wenn Safari fragt, Userscripts auf synology-forum.de erlauben. Das Forum ist
dunkel, sobald das System im dunklen Modus ist. Userscripts hat kein Menü
für das Skript, „An“ und „Aus“ gibt es dort also nicht; zum Abschalten das
Skript über die Userscripts-Taste ausschalten.

### Selbst bauen

```bash
node build.mjs
```

Das schreibt `dist/synology-forum-dark-mode-<version>-firefox.zip` und
`dist/synology-forum-dark-mode-<version>-chromium.zip`, die entpackten
Ordner in `build/` und das Userscript
`userscript/synology-forum-dark-mode.user.js` (gehört zum Repository, weil
Userscript-Manager es von dort installieren und aktualisieren; für ein
Update die Version in `extension/manifest.base.json` erhöhen). Zum Testen in Firefox `about:debugging` → „Dieser
Firefox“ → „Temporäres Add-on laden…“ öffnen und `build/firefox/manifest.json`
wählen (wird beim Schließen von Firefox entfernt).

`tools/amo_sign.py --listed` reicht eine neue Version bei addons.mozilla.org
ein (Texte des Eintrags in `docs/amo-listing.json`) und holt die signierte
XPI, sobald sie freigegeben ist. Die API-Zugangsdaten werden einmalig mit
`python3 tools/amo_sign.py --store` im Schlüsselbund gespeichert.

**Safari-App** (für Entwickler): `tools/safari.sh <mac> [team-id]` verpackt
die Erweiterung auf einem Mac mit Xcode in eine macOS-App
(`dist/synology-forum-dark-mode-<version>-safari.zip`). Sie läuft nur auf
dem Mac, auf dem sie gebaut wurde.

- **Mit einer kostenlosen Apple-ID:** die Apple-ID in Xcode → Settings →
  Apple Accounts eintragen, dort ein „Apple Development“-Zertifikat anlegen
  (Manage Certificates → +) und die Team-ID (das `OU` dieses Zertifikats)
  als zweites Argument angeben. Am Bildschirm des Macs muss jemand
  angemeldet sein, denn das Signieren läuft in dieser Sitzung. „Forum Dark
  Mode.app“ in den Programme-Ordner kopieren, einmal öffnen und die
  Erweiterung unter Safari → Einstellungen → Erweiterungen aktivieren. Sie
  bleibt auch nach Neustarts aktiv. Das Zertifikat gilt ein Jahr; danach
  neu bauen.
- **Ohne Apple-ID** ist die App nur ad hoc signiert: Safari braucht dann
  Einstellungen → Entwickler → „Nicht signierte Erweiterungen erlauben“ und
  fragt danach nach jedem Neustart erneut.
- Eine App für andere Macs und den App Store braucht ein kostenpflichtiges
  Apple-Entwicklerkonto.

## Getestet

Ohne Anmeldung geprüft mit Firefox 161 (headless, 1280 × 900) auf diesen
Seitentypen (Chromium 156, headless: Forenliste, Forum, beide Themen, Suche,
Mitgliedsprofil, Anmeldung, Registrierung, Blog, Wiki und das Popup): Forenliste, Forum, Thema mit Zitaten,
Code-Blöcken, Spoilern, Anhängen und farbigem Text, ein zweites Thema, neue
Beiträge, neueste Aktivitäten, Suchformular und Suchergebnisse, Mitglieder,
Mitgliederliste, Mitgliedsprofil, aktuelle Besucher, Anmeldung,
Registrierung, Ressourcen (Add-ons), eine eigene Seite
(Kompatibilitätsliste), Hilfeseite, Fehlerseite (Thema nicht gefunden), Blog
und Wiki.

- dunkel: außer Bildern keine großen hellen Flächen mehr, und keine Seite hat
  mehr kontrastarmen Text als das ursprüngliche helle Forum;
- aus: die berechneten Farben jedes Elements sind identisch mit dem Forum
  ohne Erweiterung.

Safari 26.6 unter macOS 26.7 (von Hand, ohne Anmeldung): Die Erweiterung
lädt (als App und als vorübergehende Erweiterung), das Popup zeigt die
deutschen Texte und den Status, „An“ macht Forenliste, Themen und die
Partnerseite dunkel, und die Werbe-Frames werden abgedunkelt. Das Fenster
der macOS-App erscheint auf Deutsch. Mit einer kostenlosen Apple-ID signiert
(Xcode 26.6) bleibt die Erweiterung nach einem Neustart von Safari aktiv,
ohne „Nicht signierte Erweiterungen erlauben“. Das Userscript, wie oben
beschrieben mit Userscripts 4.8.6 installiert, läuft auf Forum und Wiki und
erzeugt und speichert deren dunkle Designs.

Was nicht geprüft wurde, steht unter [Einschränkungen](#einschränkungen).

## Einschränkungen

- **Seiten nach der Anmeldung** (private Unterhaltungen, Benachrichtigungen,
  Kontoeinstellungen, der volle Editor, Reaktionen) konnten nicht geprüft
  werden, da die Tests ohne Konto laufen. Sie nutzen dieselben Stylesheets
  und werden vom Generator erfasst, wurden aber nicht angesehen.
- Der **Einwilligungsdialog** der Consent-Verwaltung des Forums ist eine
  eigene Seite in einem Frame und bleibt hell.
- Werbung anderer Seiten steckt in Frames, die keine Erweiterung umfärben
  kann; sie wird nur abgedunkelt.
- Safari: Das Userscript folgt nur dem System (Userscripts hat kein Menü
  für „An“ und „Aus“). Ausprobiert wurde es auf dem Mac; iPhone und iPad
  folgen der Anleitung von Userscripts und wurden nicht ausprobiert. Die
  Safari-App lässt sich nur auf einem Mac mit Xcode bauen und läuft ohne
  kostenpflichtiges Apple-Entwicklerkonto nur auf diesem Mac; Xcode 27 und
  neuer brauchen Apple Silicon, auf Intel-Macs baut Xcode 26 sie.
- Logos und Bilder, die das Forum außerhalb von Beiträgen zeigt (etwa auf
  der Partnerseite), behalten ihre Farben; dunkle Schrift darin ist auf der
  dunklen Seite schwer lesbar.
- Das Forum sperrt Browser, die von Testautomatisierung gesteuert werden (es
  zeigt dann einen Hinweis statt der Seite); die Prüfungen in `tools/`
  erreichen es daher womöglich nicht mehr.
- Beim allerersten Besuch und nachdem das Forum seinen Stil geändert hat,
  kann eine Seite kurz hell erscheinen, während das dunkle Design erzeugt
  wird.

## Entwicklung

```
extension/manifest.base.json  Manifest ohne die browserspezifischen Teile
extension/lib/palette.js      OKLCH-Palette nach Rolle
extension/lib/generator.js    Stylesheet-Parser und Schatten-Kaskade
extension/lib/extras.js       handgeschriebene Ergänzungen (Bilder, Nutzerfarben)
extension/content/content.js  Stile lesen, Cache, Anwenden, Modi
extension/popup/              Menü der Symbolleiste
extension/_locales/           Texte (en ist Basis und Rückfall, de)
build.mjs                     Builds für Firefox, Chromium, Safari und das Userscript
tests/                        Unit-Tests (node --test)
tools/check.mjs               Prüfung am echten Forum (headless Firefox)
tools/chromium-check.mjs      dieselbe Prüfung mit Chromium auf einem Testrechner (SSH)
tools/screenshots.mjs         Screenshots für die README
tools/icons.mjs               PNG-Icons aus icon.svg
tools/amo_sign.py             Einreichung bei addons.mozilla.org
tools/safari.sh               Safari-App, gebaut auf einem Mac per SSH (Xcode)
userscript/host.js            Speicher und Menü der Userscript-Fassung
userscript/*.user.js          erzeugtes Userscript (wird von hier installiert)
safari/                       Fenster und Menütexte der macOS-App (Sprachkatalog)
```

```bash
node --test
node tools/check.mjs --shots
node tools/chromium-check.mjs --host <ssh-host-with-chromium>
```

Die Werkzeuge sehen sich nur öffentliche Seiten ohne Konto an. Das Forum
zeigt neuen Besuchern eine Einwilligungssperre; der Testbrowser blendet sie
pro Seitenaufruf aus, ohne etwas zu akzeptieren oder abzulehnen. Rohdaten
landen in `dev/`, das nicht zum Repository gehört.

## Lizenz

GPL-3.0, siehe [LICENSE](LICENSE).
