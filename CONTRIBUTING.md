Voici **uniquement** le fichier `CONTRIBUTING.md`, propre, prêt à copier-coller.

---

```markdown
# Contributing to Holy Quran

Thanks for your interest in improving Holy Quran! This document explains how to report issues, propose changes and submit pull requests.

## 🐛 Reporting bugs

Before opening a new issue, please:

1. **Search existing issues** — your bug may already be reported.
2. **Check the latest release** — it may already be fixed.
3. **Reproduce the bug** on the latest version (PWA or APK).

When opening an issue, include:

- **Environment**: Android version / browser + version, device model.
- **Steps to reproduce**: what you did, what you expected, what happened.
- **Screenshots or screen recording** if relevant.
- **Console logs** if possible (for PWA: DevTools → Console).
- **App version** (visible in *About*).

### Issue templates (suggested)

- 🐞 **Bug report** — what broke, how to reproduce.
- ✨ **Feature request** — what you want, why it matters.
- 🌍 **Translation / tafsir** — language, source, license.
- 🎨 **UI / UX** — screenshot + suggestion.

## 💡 Proposing changes

For **small fixes** (typos, CSS tweaks, small bugs): open a pull request directly.

For **larger changes** (new features, refactors, new translations/tafsirs): **open an issue first** to discuss the approach. This avoids wasted work and ensures the change fits the project's direction.

## 🔧 Development setup

### PWA (web)

1. Clone the repository:
   ```bash
   git clone https://github.com/zdig1/holyquran.git
   cd holyquran
   ```
2. Serve the folder with any static server (e.g. `npx serve` or `python3 -m http.server`).
3. Open `http://localhost:…/index.html` in a browser.
4. For the AI recitation module, a QuranLab API key is required (see *Configuration* below).

### Android (Cordova)

1. Install [Cordova](https://cordova.apache.org/) and the Android SDK.
2. Add the Android platform:
   ```bash
   cordova platform add android
   ```
3. Build and run:
   ```bash
   cordova run android
   ```

## ⚙️ Configuration

Some features require a QuranLab API key (`QURANLAB_KEY`).

- **Do not commit your key** to the repository.
- Create a local `env.js` (not tracked) or set the key in your local build environment.
- See `env.example.js` for the expected format.

> The key is restricted to the official origins/packages. If you fork the project and want to test the AI module, generate your own key on [sdk.quranlab.ai](https://sdk.quranlab.ai).

## 🧪 Testing

Before submitting a pull request, please check:

- [ ] The app loads without console errors.
- [ ] The change works in **Arabic (RTL)**, **French** and **English**.
- [ ] The change works on **mobile** (responsive) and **desktop**.
- [ ] Light / dark / sepia themes are not broken.
- [ ] No `unsafe-inline` violation (CSP is strict).
- [ ] Existing features still work (reading, audio, search, bookmarks, memorize, recite, stats).

## 🎨 Code style

- **JavaScript**: vanilla ES2020+, no framework. Use `UIKit` helpers (`UIKit.el`, `UIKit.t`, `UIKit.esc`, …) where possible.
- **No inline event handlers** (`onclick="…"`): use `addEventListener` (CSP compliance).
- **CSS**: use custom properties (`--var`) and the existing layers (`@layer reset, tokens, base, layout, components, overlays, themes, utilities, app`).
- **i18n**: every user-visible string must go through `t()` / `UIKit.t()` and exist in `lang/lang_ar.json`, `lang_en.json`, `lang_fr.json` (at minimum).
- **RTL/LTR**: test with `dir="rtl"` and `dir="ltr"`.
- **Comments**: keep them short and in French (as in the existing code) or English — be consistent within a file.

## 🌍 Translations and tafsirs

To add a new translation or tafsir:

1. Add the data file under `data/` (same format as existing ones).
2. Register it in `data/traduction_index.json`:
   ```json
   {
     "code": "xx_source",
     "lang": "xx",
     "label": "Language - Source",
     "type": "translation",
     "bundled": false
   }
   ```
   (`type` is `"translation"`, `"tafsir"` or `"phonetic"`.)
3. Check the license of the source text. **Only add public-domain or properly licensed content.**
4. Open a pull request with a short description and the source link.

## 🎧 Reciters

To add a new reciter, follow the existing entries in `audio-versets.js` and make sure the audio URLs are stable and properly licensed.

## 🔐 Security

- **Do not open public issues for security vulnerabilities.** See [SECURITY.md](SECURITY.md).
- Never commit API keys, tokens or secrets.

## 📝 Commit messages

Use clear, imperative messages:

- `feat: add new tafsir (Al-Baghawy)`
- `fix: word error overlay missing message`
- `docs: update README`
- `chore: update translations`
- `style: adjust pill spacing`

Avoid messages like `"."`, `"update"`, `"fix"`.

## 🤝 Pull requests

- One feature/fix per PR when possible.
- Describe **what** and **why** (not just "fix bug").
- Link related issues (`Closes #123`).
- Include screenshots for UI changes.
- Make sure CI (if any) is green.

## 📄 License

By contributing, you agree that your contributions will be licensed under the **GNU General Public License v3** (see [LICENSE](LICENSE)).

## 🙏 Thanks

Every contribution — bug report, translation, tafsir, reciter, UI tweak — makes the app better. Thank you!
```
