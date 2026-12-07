<h1 align="center">Dark Mode for synology-forum.de</h1>

<p align="center"><img src="extension/icons/icon.svg" width="128" alt="Logo: a speech bubble with a crescent moon"></p>

<p align="center">
  <a href="README.de.md">Deutsche Fassung</a>
</p>

An **unofficial** dark theme for the German community forum
[synology-forum.de](https://www.synology-forum.de), as a browser extension
for Firefox (desktop and Android) and Chromium based browsers (Chrome, Edge,
Brave, Vivaldi …), and as a userscript for Safari on Mac, iPhone and iPad.

- **Follow system** (default), **On** or **Off**, switched from the toolbar
  button. The choice applies at once to every open forum tab.
- The dark theme is **generated from the forum's own stylesheets**, not
  written by hand, so it follows changes of the forum's style on its own.
- Covers the forum (posts, quotes, code blocks, spoilers, editor, menus,
  notices, member pages, search, login and registration), the blog that
  serves as start page and the wiki.
- Colors typed into posts (BBCode `[COLOR]`, highlights) are adjusted so
  dark text stays readable; pictures are never inverted.
- With "Off" the forum looks exactly like the original.

| Original | Dark |
| --- | --- |
| ![Forum list of synology-forum.de in the original light look](docs/screenshots/forum-light.png) | ![The same page with the dark theme](docs/screenshots/forum-dark.png) |
| ![A thread with quotes and code in the original look](docs/screenshots/thread-light.png) | ![The same thread with the dark theme](docs/screenshots/thread-dark.png) |

![Toolbar menu with Follow system, On and Off](docs/screenshots/popup-en.png)

The forum is German, so the screenshots are too; the extension itself
follows the language of the browser (English and German). The forum's logo
and the advertising banners are blurred in the screenshots.

> This extension is not made by, endorsed by or affiliated with
> synology-forum.de or Synology Inc. Synology is a trademark of Synology Inc.

## How it works

The forum runs on XenForo with a third-party style whose colors are compiled
into the stylesheets as plain values; there are no color variables to switch.
A hand-written theme would have to override thousands of selectors and break
with the next style update. The extension therefore uses the approach of
[Dark Mode for DSM](https://github.com/SoulInfernoDE/synology-dsm-dark-mode)
and [DarkFritz](https://github.com/SoulInfernoDE/darkfritz):

1. **Reading the forum's style:** the stylesheets the page has already
   loaded are read in the browser (CSSOM). The extension makes **no network
   requests** of its own.
2. **Shadow cascade:** for every rule that sets a color related property, a
   copy with the same selector, a dark color and one extra ID of specificity
   (`:not(#forumdark)`) is written. All copies get the same boost, so they
   beat the originals while keeping the original cascade among themselves.
3. **Palette by role:** colors are converted in OKLCH depending on their
   role (surface, text, border, shadow). White cards become `#202326`, the
   off-white page background sinks below them, text becomes light, accent
   colors (the forum's blue and lime) keep their hue and are toned down.
   Small inline SVG images in the stylesheets are recolored too.
4. **User colors:** inline colors in posts, signatures, the editor and the
   wiki get dark variants through exact attribute selectors. The page and
   the text being written stay untouched.
5. **Pictures:** images are never inverted. Pictures in posts get a white
   backdrop, so transparent diagrams stay visible. Advertising (the forum's
   banners and the frames and video players of its ad networks) is dimmed
   and shown at full brightness under the pointer; videos embedded in posts
   stay as they are.
6. **Cache:** the result is cached per stylesheet in the browser. When the
   forum changes a stylesheet, only that one is generated again. All dark
   rules sit in one `@media (prefers-color-scheme: dark)` block, so "Follow
   system" switches with the operating system without a reload; "On" and
   "Off" rewrite that condition.

## Permissions and privacy

- Access only to `https://www.synology-forum.de` and
  `https://synology-forum.de`; the only other permission is `storage`.
- No network requests, no data collection, no analytics. The extension does
  not read form fields, passwords, private messages or session data.
- The setting and the generated theme are stored locally in the browser.
- The userscript does the same; it runs only on these two addresses and
  keeps its data in the storage of the userscript manager.

## Installation

- **Firefox (128 or later, also Firefox for Android):** install it from
  [addons.mozilla.org](https://addons.mozilla.org/firefox/addon/synology-forum-dark-mode/).
  Firefox keeps it up to date from there. (Newly listed add-ons appear there
  once Mozilla has reviewed them.)
- **Chromium based browsers (111 or later):** download
  `synology-forum-dark-mode-<version>-chromium.zip` from the
  [releases](https://github.com/SoulInfernoDE/synology-forum-dark-mode/releases)
  and unpack it. Open the extensions page, turn on developer mode, "Load
  unpacked" and pick the unpacked folder. Outside the Chrome Web Store there
  are no automatic updates: unpack a new release over the old folder and
  press "Reload" on the extensions page.

- **Safari on Mac, iPhone and iPad:** see [Safari](#safari) below.
- **Other browsers with a userscript manager** (Tampermonkey,
  Violentmonkey): click <a href="https://raw.githubusercontent.com/SoulInfernoDE/synology-forum-dark-mode/main/userscript/synology-forum-dark-mode.user.js"><img src="docs/badges/install-userscript-en.svg" width="200" alt="Install userscript"></a>
  and confirm the installation. The manager's menu has "Dark theme: Follow system / On /
  Off".

### Safari

A Safari extension for other people's Macs needs a paid Apple developer
account. Instead, the dark theme comes as a userscript for the free, open source app
[Userscripts](https://apps.apple.com/app/userscripts/id1463298887). It is
the same code as the extension and keeps itself up to date. The app is in
English only.

<p align="center"><a href="https://apps.apple.com/app/userscripts/id1463298887"><img src="docs/badges/step1-en.svg" width="230" alt="1. Get Userscripts"></a><img src="docs/badges/arrow.svg" width="28" alt="then"><img src="docs/badges/step2-en.svg" width="230" alt="2. Turn it on with the button in the Userscripts app"><img src="docs/badges/arrow.svg" width="28" alt="then"><a href="https://raw.githubusercontent.com/SoulInfernoDE/synology-forum-dark-mode/main/userscript/synology-forum-dark-mode.user.js"><img src="docs/badges/step3-en.svg" width="230" alt="3. Install userscript"></a></p>

1. Install **Userscripts** from the App Store.

   <a href="https://apps.apple.com/app/userscripts/id1463298887"><img src="docs/badges/step1-en.svg" width="230" alt="1. Get Userscripts"></a>

2. Turn it on: on the Mac, open the **Userscripts** app and click **"Open
   Safari Settings"**. Safari opens its settings right at Userscripts; tick
   the box there. (If Safari offers to turn on the new extension at the
   top, that works too.) On iPhone and iPad: Settings → Apps → Safari → Extensions.

   <img src="docs/screenshots/userscript-app.png" width="360" alt="The Userscripts app with the button Open Safari Settings">

   ![Safari settings with Userscripts turned on](docs/screenshots/userscript-safari-en.png)

3. Open the userscript in Safari with this button:

   <a href="https://raw.githubusercontent.com/SoulInfernoDE/synology-forum-dark-mode/main/userscript/synology-forum-dark-mode.user.js"><img src="docs/badges/step3-en.svg" width="230" alt="3. Install userscript"></a>

   Then click the Userscripts button next to the address bar (allow access
   to the site if Safari asks), "Click to install" and "Install".

   ![Userscripts offers to install the script](docs/screenshots/userscript-detected.png)
   ![The install dialog of Userscripts](docs/screenshots/userscript-install.png)

When Safari asks, allow Userscripts on synology-forum.de. The forum is dark
whenever the system is in dark mode. Userscripts has no menu for the
userscript, so "On" and "Off" are not available there; to turn the theme
off, switch the script off in the Userscripts button.

### Building it yourself

```bash
node build.mjs
```

This writes `dist/synology-forum-dark-mode-<version>-firefox.zip` and
`dist/synology-forum-dark-mode-<version>-chromium.zip`, the unpacked
folders in `build/` and the userscript
`userscript/synology-forum-dark-mode.user.js` (part of the repository,
since userscript managers install and update it from there; raise the
version in `extension/manifest.base.json` to hand out an update). For a test in Firefox open `about:debugging` → "This
Firefox" → "Load Temporary Add-on…" and pick `build/firefox/manifest.json`
(removed when Firefox closes).

`tools/amo_sign.py --listed` submits a new version to addons.mozilla.org
(listing texts in `docs/amo-listing.json`) and fetches the signed XPI once it
is approved. The API credentials are stored once in the keyring with
`python3 tools/amo_sign.py --store`.

**Safari app** (for developers): `tools/safari.sh <mac> [team-id]` wraps
the extension in a macOS app on a Mac with Xcode
(`dist/synology-forum-dark-mode-<version>-safari.zip`). It runs only on the
Mac it was built on.

- **With a free Apple ID:** add the Apple ID in Xcode → Settings → Apple
  Accounts, create an "Apple Development" certificate there (Manage
  Certificates → +) and pass the team ID (the `OU` of that certificate) as
  second argument. Someone has to be logged in at the Mac's screen, since
  signing runs in that session. Copy "Forum Dark Mode.app" to
  Applications, open it once and enable the extension under Safari →
  Settings → Extensions. It stays enabled across restarts. The certificate
  is valid for one year; build again after that.
- **Without an Apple ID** the app is signed ad hoc: Safari then needs
  Settings → Developer → "Allow unsigned extensions", and asks for it
  again after every restart.
- An app for other Macs and the App Store needs a paid Apple developer
  account.

## Tested

Checked logged out with Firefox 161 (headless, 1280 × 900) on these page
types (Chromium 156, headless: forum list, forum, both threads, search,
member profile, login, registration, blog, wiki and the popup):
forum list, forum, thread with quotes, code blocks, spoilers, attachments and
colored text, a second thread, new posts, latest activity, search form and
results, members, member list, member profile, current visitors, login,
registration, resources (add-ons), a custom page (compatibility list), help
page, error page (thread not found), blog and wiki.

- dark: no large light areas left apart from pictures, and no page has more
  text with low contrast than the original light forum;
- off: the computed colors of every element are identical to the forum
  without the extension.

Safari 26.6 on macOS 26.7 (by hand, logged out): the extension loads (as an
app and as a temporary extension), the popup shows the German texts and its
status, "On" turns forum list, threads and the partner page dark, and the
ad frames are dimmed. The window of the macOS app is shown in German.
Signed with a free Apple ID (Xcode 26.6), the extension stays enabled after
Safari is restarted, without "Allow unsigned extensions". The userscript,
installed with Userscripts 4.8.6 as described above, runs on the forum and
the wiki and generates and stores their dark themes.

See [Limitations](#limitations) for what has not been checked.

## Limitations

- **Logged-in pages** (private conversations, alerts, account settings, the
  full editor, reactions) could not be checked, since the tests run without
  an account. They use the same stylesheets and are covered by the
  generator, but have not been looked at.
- The **consent dialog** of the forum's consent manager is a separate page
  in a frame and keeps its light look.
- Advertising from other sites is shown in frames that no extension can
  recolor; it is only dimmed.
- Safari: the userscript follows the system only (Userscripts has no menu
  for "On" and "Off"). It was tried on the Mac; iPhone and iPad follow the
  instructions of Userscripts and have not been tried. The Safari app can
  only be built on a Mac with Xcode and runs only on that Mac without a
  paid Apple developer account; Xcode 27 and later need Apple silicon, on
  Intel Macs Xcode 26 builds it.
- Logos and pictures that the forum shows outside posts (for example on the
  partner page) keep their colors; dark lettering in them is hard to read
  on the dark page.
- The forum blocks browsers driven by test automation (it shows a notice
  instead of the page), so the checks in `tools/` may no longer reach it.
- On the very first visit, and after the forum changed its style, a page
  can show the light look for a moment while the dark theme is generated.

## Development

```
extension/manifest.base.json  manifest without the browser specific parts
extension/lib/palette.js      OKLCH palette by role
extension/lib/generator.js    stylesheet parser and shadow cascade
extension/lib/extras.js       hand-written additions (pictures, user colors)
extension/content/content.js  reading the styles, cache, applying, modes
extension/popup/              toolbar menu
extension/_locales/           texts (en is the base and fallback, de)
build.mjs                     Firefox, Chromium, Safari and userscript builds
tests/                        unit tests (node --test)
tools/check.mjs               checks against the live forum (headless Firefox)
tools/chromium-check.mjs      the same with Chromium on a test machine (SSH)
tools/screenshots.mjs         README screenshots
tools/icons.mjs               PNG icons from icon.svg
tools/amo_sign.py             submission to addons.mozilla.org
tools/safari.sh               Safari app built on a Mac over SSH (Xcode)
userscript/host.js            storage and menu of the userscript build
userscript/*.user.js          generated userscript (installed from here)
safari/                       window and menu texts of the macOS app (locale catalog)
```

```bash
node --test
node tools/check.mjs --shots
node tools/chromium-check.mjs --host <ssh-host-with-chromium>
```

The tools only view public pages without an account. The forum shows a
consent wall to new visitors; the test browser hides it for each page view
without accepting or refusing anything. Raw output goes to `dev/`, which is
not part of the repository.

## License

GPL-3.0, see [LICENSE](LICENSE).
