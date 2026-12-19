# Security Policy

## Supported versions

| Version | Supported |
|---------|-----------|
| 1.0.x   | ✅        |
| < 1.0   | ❌        |

We only support the latest release. Please update before reporting a security issue.

## Reporting a vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

Instead, report them privately:

- **Email**: zdig1.0@gmail.com
- **Subject**: `[SECURITY] Holy Quran — <short description>`

Please include:

- A description of the vulnerability.
- Steps to reproduce (or a proof of concept).
- The impact (what an attacker could do).
- The affected version(s) and platform (PWA / Android).
- Your name/handle if you want to be credited.

### What to expect

- **Acknowledgement** within 48 hours.
- **Initial assessment** within 7 days.
- **Fix** as soon as possible, depending on severity.
- **Credit** in the release notes (if you wish).

We follow **coordinated disclosure**: please give us reasonable time to fix the issue before making it public.

## Scope

### In scope

- The Holy Quran PWA (`https://quran-58c7cd.gitlab.io/holyquran.html`).
- The Holy Quran Android APK (`com.gdz.holyquran`).
- The source code in this repository.
- The AI recitation module (`quranlab.js`, `CordovaQuranLab` integration).

### Out of scope

- Third-party services (QuranLab.ai, EveryAyah.com, Quran.ksu.edu.sa, Tarteel.ai, GitLab Pages, APKPure, GitHub).
- Issues that require physical access to the user's device.
- Social engineering.
- Denial of service via excessive requests.
- Vulnerabilities in dependencies that are already fixed upstream.

## Security best practices in this project

- **No account, no ads** — there is no user database to leak.
- **Local data**: bookmarks, settings and statistics are stored **on the device** (`localStorage` / IndexedDB) and never sent to a server.
- **Microphone**: only used during AI recitation sessions; audio is processed **on-device** and **not stored**.
- **API key**: the QuranLab key is **restricted** to the official origins/packages. It is not a secret in the classical sense, but it should not be reused elsewhere.
- **CSP**: the app uses a strict Content Security Policy (`script-src 'self' …`, no `unsafe-inline` for scripts).
- **No inline event handlers**: all handlers are attached via `addEventListener`.
- **Sanitization**: user-provided HTML (tafsir, translations) goes through `UIKit.sanitizeHtml()`.

## Known limitations

- The AI recitation model is downloaded **once** and runs **on-device**; the first download requires a connection.
- Audio files are downloaded on demand; offline audio requires downloading the surah first.
- Third-party content (translations, tafsirs, audio, fonts) is subject to its own license — see the *Disclaimer* in the README.

## Acknowledgements

We thank everyone who reports security issues responsibly. Contributors are credited in the release notes unless they prefer to remain anonymous.
