<p align="center">
  <img src="media/icon-192.png" width="120" alt="Quran Reader">
</p>



<h1 align="center">Holy Quran</h1>

**The Quran app that listens to you.** Read aloud and get word-by-word feedback, track your progress, and listen offline — free, no ads.

[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)
[![Platform: Android](https://img.shields.io/badge/Platform-Android-green.svg)](https://apkpure.com/p/com.gdz.holyquran)
[![PWA](https://img.shields.io/badge/PWA-ready-purple.svg)](https://quran-58c7cd.gitlab.io/holyquran.html)
[![UI languages: 26](https://img.shields.io/badge/UI%20languages-26-orange.svg)](#features)
[![Translations: 25+](https://img.shields.io/badge/Translations-25%2B-teal.svg)](#features)

🌐 **Website**: https://quran-58c7cd.gitlab.io/holyquran.html
📥 **Android APK**: https://apkpure.com/p/com.gdz.holyquran

---

## ✨ Highlights

- 🎤 **AI recitation check** — read aloud; get word-by-word feedback (green/red), a % summary and a review of mistakes. Powered by an on-device model.
- 📊 **Complete reading statistics** — hizb/rub3 progress, khatma, daily goals, streaks and reading time. Rarely found in Quran apps.
- 🎧 **Offline audio** — download a surah and listen without connection, 40+ reciters.
- 🧠 **Memorization mode** — loop a verse, a range or a whole surah with passes, pauses and speed control.

## Features

- Complete Quran in Arabic text
- 25+ translations, tafsir and transliteration
- Audio recitations from 40+ reciters
- Quran search (Arabic text with/without diacritics, translations, transliteration)
- Tajweed color coding
- 26 UI languages
- Bookmarks, pinned surahs, sajda markers, go to verse
- Light / dark / sepia themes, adjustable text size
- Export / import your data
- Offline reading support

## 📸 Screenshots

| Reading | Recitation | Statistics |
|---|---|---|
| ![Reading](https://quran-58c7cd.gitlab.io/images/h2.webp) | ![Recitation](https://quran-58c7cd.gitlab.io/images/h4.webp) | ![Statistics](https://quran-58c7cd.gitlab.io/images/m5.webp) |

## 🎤 AI recitation check — how it works

1. **Download once** — the on-device model (one-time, requires a connection).
2. **Read aloud** — the app recognizes each word.
3. **Get feedback** — green/red words, % summary, review of mistakes.
4. **Works offline** after the first download.

## 📦 Installation

### Android (APK)

1. Download the APK from [APKPure](https://apkpure.com/p/com.gdz.holyquran) or [GitHub Releases](https://github.com/zdig1/holyquran/releases/latest).
2. Allow installation from unknown sources if prompted.
3. Install and open.

### Progressive Web App (PWA)

1. Open https://quran-58c7cd.gitlab.io/holyquran.html in a compatible browser (Chrome, Edge, …).
2. Use the browser's **Install app** option (menu → *Install app* / *Add to Home screen*).

## 🔒 Privacy

- No account, no ads.
- Your bookmarks, settings and statistics stay on your device.
- **Microphone**: only used during AI recitation sessions; audio is processed on-device and not stored.

## 🛠️ Tech stack

- Vanilla JavaScript (no framework), modular (`core.js`, `loader.js`, `reader-versets.js`, `quranlab.js`, …).
- CSS with custom properties, themes (light / dark / sepia).
- IndexedDB for offline data, `localStorage` for settings.
- Cordova plugin for AI recitation (`CordovaQuranLab`, QuranLab.ai).

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## 🔐 Security

See [SECURITY.md](SECURITY.md).

## 📄 License

GNU General Public License v3 — see [LICENSE](LICENSE).

## Disclaimer

Holy Quran is an independent project. Quranic texts, translations, audio recordings, fonts and other third-party resources may be subject to their respective licenses and copyrights.
