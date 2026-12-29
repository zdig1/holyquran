// ============================================================
//  FICHIER : core.js
//  Rôle : noyau de l'app (i18n, réglages, persistance, data source)
// ============================================================

// ---------- Constantes globales ----------

const RTL_LANGS = new Set(["ar", "ur", "fa", "pr", "ps", "sd", "ug", "he", "dv", "yi", "ku"]);
const BUNDLED_LANGS = new Set(["ar", "en", "fr"]);
const ARABIC_FALLBACK_LANGS = new Set(["so", "ku", "pr"]);

const APP_REMOTE_ROOT = "https://quran-58c7cd.gitlab.io";
const APP_URL = `${APP_REMOTE_ROOT}/holyquran.html`;

const THEMES = ["light", "dark", "sepia"];
const THEME_TO_DATASET = { light: "day", dark: "night", sepia: "sepia" };
const EXPORT_VERSION = 5;
const DEFAULT_FONT_SIZES = { arabic: 20, translation: 18 };
const QURAN_FONTS = {
  uthmanic: { css: "'UthmanicHafs', serif", label: "Uthmanic Hafs" },
  indopak: { css: "'IndopakNastaleeq', serif", label: "Digital IndoPak" },
  kufi: { css: "'NotoKufiArabic', sans-serif", label: "Noto Kufi Bold" },
};

// ---------- Helpers globaux ----------

const getQuranFont = (key) => QURAN_FONTS[key] || QURAN_FONTS.uthmanic;
const getQuranFontsEntries = () => Object.entries(QURAN_FONTS);

const getPath = (obj, path) => path.split(".").reduce((o, k) => o?.[k], obj);

// ============================================================
//  CLASSE : QuranDataSource — accès aux fichiers (local / distant / IndexedDB)
// ============================================================

class QuranDataSource {
  // ---------- Constantes ----------

  static REMOTE_ROOT = APP_REMOTE_ROOT;
  static REMOTE_BASE = `${QuranDataSource.REMOTE_ROOT}/traduction`;

  static LOCAL_ONLY = new Set([
    "data/quran.json",
    "data/ar_aya.json",
    "data/hafs-tajweed.json",
    "data/traduction_index.json",
    "lang/lang_index.json",
    "lang/lang_ar.json",
    "lang/lang_en.json",
    "lang/lang_fr.json",
  ]);

  static DB_NAME = "quran_data";
  static STORE_NAME = "files";
  static DB_VERSION = 1;
  static _dbPromise = null;
  static _bundledCache = new Map();

  // ---------- Helpers d'URL ----------

  static _remoteFile(path) {
    return path.replace(/^data\//, "");
  }

  static _remoteUrl(path) {
    if (path.startsWith("lang/")) return `${this.REMOTE_ROOT}/${path}`;
    return `${this.REMOTE_BASE}/${this._remoteFile(path)}`;
  }

  static isLocalOnly(path) {
    return this.LOCAL_ONLY.has(path);
  }

  // ---------- IndexedDB ----------

  static _openDB() {
    if (this._dbPromise) return this._dbPromise;
    this._dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(this.DB_NAME, this.DB_VERSION);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(this.STORE_NAME)) {
          req.result.createObjectStore(this.STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        this._dbPromise = null;
        reject(req.error);
      };
    });
    return this._dbPromise;
  }

  static async _getFromDB(key) {
    try {
      const db = await this._openDB();
      return await new Promise((resolve) => {
        const req = db.transaction(this.STORE_NAME, "readonly").objectStore(this.STORE_NAME).get(key);
        req.onsuccess = () => resolve(req.result ?? null);
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  static async _putInDB(key, text) {
    try {
      const db = await this._openDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(this.STORE_NAME, "readwrite");
        tx.objectStore(this.STORE_NAME).put(text, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error("storage_aborted"));
      });
    } catch {
      return false;
    }
  }

  static async _deleteFromDB(key) {
    try {
      const db = await this._openDB();
      return await new Promise((resolve) => {
        const tx = db.transaction(this.STORE_NAME, "readwrite");
        tx.objectStore(this.STORE_NAME).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch {
      return false;
    }
  }

  // ---------- Réseau ----------

  static async _fetchRemoteText(path) {
    const url = this._remoteUrl(path);
    return UIKit.withTimeout(60000, async (signal) => {
      const r = await fetch(url, { cache: "no-cache", signal });
      if (!r.ok) throw new Error(`HTTP ${r.status} (${url})`);
      return r.text();
    });
  }

  // ---------- Détection de disponibilité ----------

  static async download(path, onProgress = null) {
    if (this.isLocalOnly(path)) throw new Error(`Déjà local (bundlé): ${path}`);

    const url = this._remoteUrl(path);

    const text = await UIKit.withTimeout(120000, async (signal) => {
      const r = await fetch(url, { cache: "no-cache", signal });
      if (!r.ok) throw new Error(`HTTP ${r.status} (${url})`);

      const total = parseInt(r.headers.get("content-length") || "0", 10);
      const reader = r.body?.getReader?.();

      if (!reader) {
        const t = await r.text();
        onProgress?.({ loaded: t.length, total: t.length, percent: 100 });
        return t;
      }

      const chunks = [];
      let loaded = 0;
      let lastEmit = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.length;

        const now = Date.now();
        if (onProgress && (now - lastEmit > 100 || loaded === total)) {
          lastEmit = now;
          const percent = total ? Math.min(99, Math.round((loaded / total) * 100)) : 0;
          onProgress({ loaded, total, percent });
        }
      }

      const t = await new Blob(chunks).text();
      onProgress?.({ loaded: t.length, total: t.length, percent: 100 });
      return t;
    });

    const data = JSON.parse(text);
    if (!(await this._putInDB(path, text))) throw new Error("storage_failed");
    return data;
  }

  static async isBundled(path) {
    if (this._bundledCache.has(path)) return this._bundledCache.get(path);
    try {
      const r = await fetch(`./${path}`);
      r.body?.cancel?.();
      this._bundledCache.set(path, r.ok);
      return r.ok;
    } catch {
      return false;
    }
  }

  static async isDownloaded(path) {
    return !!(await this._getFromDB(path));
  }

  // ---------- Chargement / téléchargement / suppression ----------

  static async loadJSON(path) {
    const cached = await this._getFromDB(path);
    if (cached) {
      try {
        return JSON.parse(cached);
      } catch {
        await this._deleteFromDB(path);
      }
    }
    try {
      const r = await fetch(`./${path}`, { cache: "no-cache" });
      if (r.ok) return await r.json();
    } catch {
      /* ignoré */
    }

    if (this.isLocalOnly(path)) throw new Error(`Fichier local introuvable: ${path}`);

    const text = await this._fetchRemoteText(path);
    const data = JSON.parse(text);
    await this._putInDB(path, text);
    return data;
  }

  static async remove(path) {
    if (this.isLocalOnly(path)) return false;
    return this._deleteFromDB(path);
  }
}

// ---------- Instance globale ----------

window.quranDataSource = QuranDataSource;

// ============================================================
//  CLASSE : QuranApp — état applicatif, i18n, réglages, persistance
// ============================================================

class QuranApp {
  // ---------- Constructeur ----------

  constructor() {
    this.isInitialized = false;
    this.isInitializing = false;
    this.lastPosition = { sourate: 1, aya: 1 };
    this.bookmarks = [];
    this.bookmarkedVersesSet = new Set();
    this.pinnedSurahs = [];
    this.theme = "light";
    this.lang = null;
    this.currentLang = null;
    this.langIndex = null;
    this.translationsIndex = null;
    this._fallbackLang = null;

    this.settings = {
      langue: null,
      traductions: [],
      tafsirs: [],
      affichage: {
        origine: true,
        tajweed: false,
        phonetique: false,
        phonetiqueCodes: ["en_transliteration"],
        traduction: true,
        footer: true,
      },
      typographie: {
        quranFont: "uthmanic",
        tailleArabe: DEFAULT_FONT_SIZES.arabic,
        tailleTraduction: DEFAULT_FONT_SIZES.translation,
      },
      theme: "light",
      lecture: { suivreAudio: true },
      audio: { reciter: null, pinnedReciters: [], repeat: 0, rate: 1, wakeLock: true },
      recherche: { filtresParDefaut: [] },
      memorize: { perVerse: 1, passes: 1, pause: 0 },
    };

    this.NOTIFICATION_DURATION = 2000;
    this._toastTimeout = null;
    this._toastHideTimeout = null;
    this._savePositionTimeout = null;
    this._listeners = [];
    this._lastBack = 0;
  }

  // ---------- Cycle de vie ----------

  async init() {
    if (this.isInitializing) return;
    if (this.isInitialized) this.destroy();
    this.isInitializing = true;
    try {
      this.restoreFromLocalStorage();
      this.applyTheme();
      await this.initLang();
      await this._requireModule("quranCalculator").load();
      await this.loadTranslationsIndex();
      this._sanitizeTraductions();
      await this._requireModule("quranReader").init(this.lastPosition);
      this._requireModule("overlayManager").init();
      this.setupEventListeners();
      this.setupCleanupHandlers();
      this.isInitialized = true;

      emit(APP_EVENTS.appReady);
      emit(`${window.APP_ID}:appReady`);
    } catch (err) {
      this.showToast(this.t("toasts.error_loading"));
    } finally {
      this.isInitializing = false;
    }
  }

  _requireModule(name) {
    if (!window[name]) throw new Error(`Module ${name} non trouvé`);
    return window[name];
  }

  _sanitizeTraductions() {
    if (!this.translationsIndex?.available) return;
    const seen = new Set();
    const clean = this.settings.traductions.filter((c) => {
      if (UIKit.isPhonetic(c) || seen.has(c)) return false;
      seen.add(c);
      return true;
    });
    if (clean.length !== this.settings.traductions.length) {
      this.settings.traductions = clean;
      this._saveSettings();
    }
  }

  // ---------- i18n ----------

  async loadLangIndex() {
    if (this.langIndex) return this.langIndex;
    try {
      const data = await window.quranDataSource.loadJSON("lang/lang_index.json");
      if (data && Array.isArray(data.available)) {
        this.langIndex = data;
        return data;
      }
    } catch {
      /* repli */
    }
    this.langIndex = {
      default: "ar",
      available: ["ar", "fr", "en"],
      labels: { ar: "عربي", fr: "Français", en: "English" },
    };
    return this.langIndex;
  }

  async detectLanguage() {
    const index = await this.loadLangIndex();
    const { available } = index;
    const saved = localStorage.getItem("quran_langue");
    if (saved && available.includes(saved)) return saved;
    const raw = (navigator.language || "en").split("-")[0].toLowerCase();
    const sysLang = { fa: "pr", ckb: "ku" }[raw] || raw; // pr = persan, ku = kurde dans l'app
    if (available.includes(sysLang)) return sysLang;
    return index.default || available[0] || "ar";
  }

  async loadLang(lang, tried = new Set()) {
    if (tried.has(lang)) return this._hardcodedFallback();
    tried.add(lang);
    try {
      const data = await window.quranDataSource.loadJSON(`lang/lang_${lang}.json`);
      if (!data || typeof data !== "object" || !data.code) throw new Error("structure invalide");
      this.lang = data;
      this.currentLang = lang;
      if (!BUNDLED_LANGS.has(lang)) {
        let fbCode;
        if (ARABIC_FALLBACK_LANGS.has(lang)) {
          fbCode = "ar"; // so, ku, pr → arabe
        } else {
          fbCode = "en"; // tout le reste (dont ur, tr, de, es…) → anglais
        }
        if (!this._fallbackLang || this._fallbackLang.code !== fbCode) {
          this._fallbackLang = await window.quranDataSource.loadJSON(`lang/lang_${fbCode}.json`).catch(() => null);
        }
      } else {
        this._fallbackLang = null;
      }
      return data;
    } catch (err) {
      for (const alt of ["ar", "en"]) {
        if (!tried.has(alt)) return this.loadLang(alt, tried);
      }
      return this._hardcodedFallback();
    }
  }

  _hardcodedFallback() {
    this.lang = {
      code: "ar",
      label: "عربي",
      dir: "rtl",
      common: {
        loading: "جاري التحميل...",
        close: "إغلاق",
        cancel: "إلغاء",
        yes: "نعم",
      },
      toasts: {
        unexpected_error: "⚠️ حدث خطأ غير متوقع",
      },
    };
    this.currentLang = "ar";
    return this.lang;
  }

  async initLang() {
    await this.loadLang(await this.detectLanguage());
    this._commitLanguage();
    this.applyLang();
  }

  _commitLanguage() {
    this.settings.langue = this.currentLang;
    UIKit.storageSet("quran_langue", this.currentLang);
    document.documentElement.dir = this.lang.dir || "rtl";
    document.documentElement.lang = this.lang.code === "pr" ? "fa" : this.lang.code || "ar";
  }

  t(path, vars = null) {
    if (!this.lang) return path;
    let value = getPath(this.lang, path);
    if (value === undefined && this._fallbackLang) value = getPath(this._fallbackLang, path);
    if (value == null) return path;
    if (vars && typeof value === "string") {
      for (const [k, v] of Object.entries(vars)) {
        value = value.split(`{${k}}`).join(String(v ?? ""));
      }
    }
    return value;
  }

  applyLang() {
    if (!this.lang) return;
    document.querySelectorAll("[data-lang]").forEach((el) => {
      el.textContent = this.t(el.dataset.lang);
    });
    document.querySelectorAll("[data-lang-aria]").forEach((el) => {
      el.setAttribute("aria-label", this.t(el.dataset.langAria));
    });
    document.querySelectorAll("[data-lang-placeholder]").forEach((el) => {
      el.placeholder = this.t(el.dataset.langPlaceholder);
    });
  }

  async setLanguage(lang) {
    if (lang === this.currentLang) return;
    this._fallbackLang = null;
    await this.loadLang(lang);
    if (!this.lang) return;
    this._commitLanguage();
    this.applyLang();
    emit(APP_EVENTS.languageChanged, { lang: this.currentLang });
  }

  // ---------- Persistance ----------

  _isValidPosition(p) {
    return !!p && p.sourate >= 1 && p.sourate <= 114 && p.aya >= 1;
  }

  _sanitizeBookmarks(list) {
    const seenIds = new Set();
    const out = [];
    list.forEach((b, i) => {
      const s = parseInt(b?.sourate, 10);
      const a = parseInt(b?.aya, 10);
      if (!(s >= 1 && s <= 114 && a >= 1)) return;
      if (b.id && seenIds.has(b.id)) return;
      if (b.id) seenIds.add(b.id);
      out.push({
        ...b,
        sourate: s,
        aya: a,
        id: b.id || `bookmark_${s}_${a}_${Date.now()}_${i}`,
        lastModified: b.lastModified || new Date().toISOString(),
      });
    });
    return this._dedupeKhatma(out);
  }

  // Garde un seul marqueur khatma (le plus récemment modifié)
  _dedupeKhatma(list) {
    const khatmas = list.filter((b) => b.type === "khatma");
    if (khatmas.length < 2) return list;
    const keep = khatmas.reduce((a, b) => (String(b.lastModified) > String(a.lastModified) ? b : a));
    return list.filter((b) => b.type !== "khatma" || b === keep);
  }

  _sanitizePinned(list) {
    if (!Array.isArray(list)) return [];
    return [...new Set(list.map(Number).filter((n) => n >= 1 && n <= 114))];
  }

  restoreFromLocalStorage() {
    const bookmarks = UIKit.storageGet("quran_bookmarks", []);
    this.bookmarks = this._sanitizeBookmarks(Array.isArray(bookmarks) ? bookmarks : []);
    this._updateBookmarkedVersesSet();

    const position = UIKit.storageGet("quran_lastPosition", null);
    if (this._isValidPosition(position)) this.lastPosition = position;

    const savedTheme = localStorage.getItem("quran_theme");
    this.theme = THEMES.includes(savedTheme) ? savedTheme : "light";
    this.pinnedSurahs = this._sanitizePinned(UIKit.storageGet("quran_pinnedSurahs", []));

    const savedLang = localStorage.getItem("quran_langue");
    if (savedLang) this.settings.langue = savedLang;

    const saved = UIKit.storageGet("quran_settings", null);
    if (saved && typeof saved === "object") {
      this.settings = this._mergeSettings(this.settings, saved);
      if (!this.settings.langue && savedLang) this.settings.langue = savedLang;
    }

    this.settings.theme = this.theme;
  }

  _mergeSettings(defaults, saved) {
    if (!saved || typeof saved !== "object") return { ...defaults };

    const merged = { ...defaults, ...saved };
    for (const group of ["affichage", "typographie", "lecture", "audio", "recherche"]) {
      merged[group] = { ...defaults[group], ...(saved[group] || {}) };
    }

    if (!Array.isArray(merged.traductions)) merged.traductions = [];
    if (!Array.isArray(merged.tafsirs)) merged.tafsirs = [];
    if (!Array.isArray(merged.audio.pinnedReciters)) merged.audio.pinnedReciters = [];
    if (!Array.isArray(merged.affichage.phonetiqueCodes)) {
      merged.affichage.phonetiqueCodes = ["en_transliteration"];
    }
    if (!Array.isArray(merged.recherche.filtresParDefaut)) merged.recherche.filtresParDefaut = [];

    return merged;
  }

  _saveSettings() {
    UIKit.storageSet("quran_settings", this.settings);
    if (this.settings.langue) UIKit.storageSet("quran_langue", this.settings.langue);
  }

  saveToLocalStorage() {
    clearTimeout(this._savePositionTimeout);
    UIKit.storageSet("quran_bookmarks", this.bookmarks);
    UIKit.storageSet("quran_lastPosition", this.lastPosition);
    UIKit.storageSet("quran_theme", this.theme);
    UIKit.storageSet("quran_pinnedSurahs", this.pinnedSurahs);
    this._saveSettings();
  }

  // ---------- Réglages ----------

  getSetting(path) {
    return getPath(this.settings, path);
  }

  setSetting(path, value) {
    const keys = path.split(".");
    const last = keys.pop();
    let target = this.settings;
    for (const k of keys) {
      if (typeof target[k] !== "object" || target[k] === null) target[k] = {};
      target = target[k];
    }
    target[last] = value;
    this._saveSettings();
    emit(APP_EVENTS.settingsChanged, { path, value });
  }

  async loadTranslationsIndex() {
    if (this.translationsIndex) return this.translationsIndex;
    try {
      this.translationsIndex = await window.quranDataSource.loadJSON("data/traduction_index.json");
    } catch {
      return { available: [] };
    }
    return this.translationsIndex;
  }

  getTranslationLabel(code) {
    return this.translationsIndex?.available?.find((t) => t.code === code)?.label || "";
  }

  // ---------- Navigation ----------

  getCurrentPosition() {
    return window.quranReader?.getCurrentPosition?.() || this.lastPosition;
  }

  updateCurrentPosition(sourate, aya) {
    const s = parseInt(sourate, 10);
    const a = parseInt(aya, 10);
    if (isNaN(s) || s < 1 || s > 114 || isNaN(a) || a < 1) return;
    this.lastPosition = { sourate: s, aya: a };
    clearTimeout(this._savePositionTimeout);
    this._savePositionTimeout = setTimeout(() => {
      UIKit.storageSet("quran_lastPosition", this.lastPosition);
    }, 500);
  }

  goToVerse(sourate, aya, opts = {}) {
    window.quranReader?.goToVerse(sourate, aya, opts);
  }

  goToSurah(sourate) {
    window.quranReader?.goToVerse(sourate, 1, { forceRender: true });
  }

  // ---------- Sourates épinglées ----------

  togglePinSurah(sura_id) {
    sura_id = Number(sura_id);
    const idx = this.pinnedSurahs.indexOf(sura_id);
    const added = idx === -1;
    if (added) this.pinnedSurahs.push(sura_id);
    else this.pinnedSurahs.splice(idx, 1);
    this.saveToLocalStorage();
    return added;
  }

  getPinnedSurahs() {
    return [...this.pinnedSurahs];
  }

  // ---------- Favoris ----------

  getBookmarks() {
    return [...this.bookmarks];
  }

  _updateBookmarkedVersesSet() {
    this.bookmarkedVersesSet = new Set(
      this.bookmarks.filter((b) => b.type !== "khatma" && b.sourate && b.aya).map((b) => `${b.sourate}:${b.aya}`),
    );
  }

  _commitBookmarks(positions = null) {
    this._updateBookmarkedVersesSet();
    this.saveToLocalStorage();
    emit(APP_EVENTS.bookmarkChanged, { positions });
  }

  isVerseBookmarked(sourate, aya) {
    return this.bookmarkedVersesSet.has(`${sourate}:${aya}`);
  }

  getBookmarkDisplayName(bookmarkOrSurah, aya = null, userNote = null) {
    let s, a, note;

    if (typeof bookmarkOrSurah === "object" && bookmarkOrSurah !== null) {
      s = bookmarkOrSurah.sourate;
      a = bookmarkOrSurah.aya;
      note = bookmarkOrSurah.userNote;
    } else {
      s = bookmarkOrSurah;
      a = aya;
      note = userNote;
    }

    const trimmedNote = note?.trim();
    if (trimmedNote) return trimmedNote;

    const surahName = window.quranReader?.getSurahName?.(s) || window.quranCalculator?.getSurah(s)?.name || `سورة ${s}`;
    return `${s}.${surahName} : ${a}`;
  }

  addBookmark(bookmark) {
    if (!bookmark.lastModified) bookmark.lastModified = new Date().toISOString();
    this.bookmarks.push(bookmark);
    this._commitBookmarks([{ s: bookmark.sourate, a: bookmark.aya }]);
  }

  removeBookmarkById(bookmarkId) {
    const idx = this.bookmarks.findIndex((b) => b.id === bookmarkId);
    if (idx === -1) return false;
    const removed = this.bookmarks[idx];
    this.bookmarks.splice(idx, 1);
    this._commitBookmarks([{ s: removed.sourate, a: removed.aya }]);
    return true;
  }

  updateBookmark(bookmarkId, newName) {
    const bookmark = this.bookmarks.find((b) => b.id === bookmarkId);
    if (!bookmark) return false;
    bookmark.userNote = (newName || "").trim() || null;
    bookmark.lastModified = new Date().toISOString();
    this._commitBookmarks([{ s: bookmark.sourate, a: bookmark.aya }]);
    return true;
  }

  moveBookmarkToVerse(bookmarkId, sourate, aya) {
    const bookmark = this.bookmarks.find((b) => b.id === bookmarkId);
    if (!bookmark) return false;

    const s = parseInt(sourate, 10);
    const a = parseInt(aya, 10);
    if (isNaN(s) || s < 1 || s > 114 || isNaN(a) || a < 1) return false;

    if (bookmark.sourate === s && bookmark.aya === a) return false;

    const old = { s: bookmark.sourate, a: bookmark.aya };
    bookmark.sourate = s;
    bookmark.aya = a;
    bookmark.lastModified = new Date().toISOString();

    this.bookmarks.sort((x, y) => x.sourate - y.sourate || x.aya - y.aya);
    this._commitBookmarks([old, { s, a }]);
    return true;
  }

  // ---------- Marque-page Khatma ----------

  getKhatmaBookmark() {
    return this.bookmarks.find((b) => b.type === "khatma") || null;
  }

  isKhatmaVerse(sourate, aya) {
    const m = this.getKhatmaBookmark();
    return Boolean(m && m.sourate === Number(sourate) && m.aya === Number(aya));
  }

  setKhatmaMarker(sourate, aya, userNote = null) {
    const s = parseInt(sourate, 10);
    const a = parseInt(aya, 10);
    if (isNaN(s) || s < 1 || s > 114 || isNaN(a) || a < 1) return false;

    const existing = this.getKhatmaBookmark();
    if (existing) {
      const old = { s: existing.sourate, a: existing.aya };
      existing.sourate = s;
      existing.aya = a;
      if (userNote !== null) existing.userNote = String(userNote).trim() || null;
      existing.lastModified = new Date().toISOString();
      this._commitBookmarks([old, { s, a }]);
      return true;
    }

    this.addBookmark({
      id: `khatma_${Date.now()}`,
      type: "khatma",
      sourate: s,
      aya: a,
      userNote: userNote ? String(userNote).trim() : null,
    });
    return true;
  }

  // ---------- Import / Export (avec stats) ----------

  exportUserData() {
    const exportSettings = {
      langue: this.settings.langue,
      traductions: this.settings.traductions,
      tafsirs: this.settings.tafsirs,
      theme: this.theme,
      typographie: {
        quranFont: this.getSetting("typographie.quranFont"),
        tailleArabe: this.getSetting("typographie.tailleArabe"),
        tailleTraduction: this.getSetting("typographie.tailleTraduction"),
      },
      affichage: {
        origine: this.getSetting("affichage.origine"),
        tajweed: this.getSetting("affichage.tajweed"),
        phonetique: this.getSetting("affichage.phonetique"),
        phonetiqueCodes: this.getSetting("affichage.phonetiqueCodes"),
        footer: this.getSetting("affichage.footer"),
      },
      audio: {
        reciter: this.getSetting("audio.reciter"),
        wakeLock: this.getSetting("audio.wakeLock"),
      },
    };

    return JSON.stringify(
      {
        version: EXPORT_VERSION,
        exportDate: new Date().toISOString(),
        data: {
          lastPosition: this.lastPosition,
          bookmarks: this.bookmarks,
          pinnedSurahs: this.pinnedSurahs,
          pinnedReciters: this.getSetting("audio.pinnedReciters") || [],
        },
        settings: exportSettings,
        stats: window.statsManager?.exportData?.() || null,
      },
      null,
      2,
    );
  }

  importUserData(jsonString, merge = false) {
    try {
      const raw = JSON.parse(jsonString);
      if (!raw || typeof raw !== "object") return false;

      const data = raw.data || {};
      const settings = raw.settings;

      const hasBookmarks = Array.isArray(data.bookmarks);
      const hasPinned = Array.isArray(data.pinnedSurahs);
      const hasPosition = this._isValidPosition(data.lastPosition);
      const hasPinnedRec = Array.isArray(data.pinnedReciters);
      const hasSettings = settings && typeof settings === "object";
      const hasStats = !!raw.stats;

      if (!hasBookmarks && !hasPinned && !hasPosition && !hasPinnedRec && !hasSettings && !hasStats) {
        return false;
      }

      if (hasBookmarks) this.bookmarks = this._sanitizeBookmarks(data.bookmarks);
      if (hasPinned) this.pinnedSurahs = this._sanitizePinned(data.pinnedSurahs);
      if (hasPosition) this.lastPosition = data.lastPosition;
      if (hasSettings) this._applyImportedSettings(settings);
      if (hasPinnedRec) this.settings.audio.pinnedReciters = [...data.pinnedReciters];

      if (hasStats && window.statsManager?.importData) {
        window.statsManager.importData(raw.stats, Boolean(merge));
      }

      this._updateBookmarkedVersesSet();
      this.saveToLocalStorage();
      emit(APP_EVENTS.settingsChanged, { path: "*", value: null });

      this._restartAfterImport();
      return true;
    } catch {
      return false;
    }
  }

  // Applique les réglages importés (valeurs validées avant écriture)
  _applyImportedSettings(settings) {
    const isCode = (c) => typeof c === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(c);
    if (isCode(settings.langue)) this.settings.langue = settings.langue;
    if (Array.isArray(settings.traductions)) this.settings.traductions = settings.traductions.filter(isCode);
    if (Array.isArray(settings.tafsirs)) this.settings.tafsirs = settings.tafsirs.filter(isCode);

    if (settings.theme && THEMES.includes(settings.theme)) {
      this.theme = settings.theme;
      this.settings.theme = settings.theme;
    }

    if (settings.typographie) {
      this.settings.typographie = { ...this.settings.typographie, ...settings.typographie };
    }

    if (settings.affichage) {
      this.settings.affichage = { ...this.settings.affichage, ...settings.affichage };
    }

    if (settings.audio) {
      if (settings.audio.reciter) this.settings.audio.reciter = settings.audio.reciter;
      if (settings.audio.wakeLock !== undefined) this.settings.audio.wakeLock = settings.audio.wakeLock;
    }
  }

  // Remet l'interface à zéro puis relance l'app avec les données importées
  _restartAfterImport() {
    if (window.quranAudio && !window.quranAudio.isStopped) {
      window.quranAudio.stop();
    }
    UIKit.resetScreens();
    while (UIKit.closeTopLayer()) { }
    setTimeout(async () => {
      try {
        await this.init();
      } catch {
        window.location.reload();
      }
    }, 300);
  }

  // ---------- Thème ----------

  applyTheme() {
    document.documentElement.dataset.theme = THEME_TO_DATASET[this.theme] || "day";

    const root = document.documentElement.style;
    root.setProperty(
      "--font-size-arabic",
      (this.getSetting("typographie.tailleArabe") || DEFAULT_FONT_SIZES.arabic) + "px",
    );
    root.setProperty(
      "--font-size-trad",
      (this.getSetting("typographie.tailleTraduction") || DEFAULT_FONT_SIZES.translation) + "px",
    );
    root.setProperty("--font-quran-arabic", getQuranFont(this.getSetting("typographie.quranFont")).css);
    this.applyFooterVisibility();
  }

  applyFooterVisibility() {
    const show = this.getSetting("affichage.footer") !== false;
    document.querySelector(".footer")?.classList.toggle("footer-hidden", !show);
  }

  setTheme(theme) {
    if (!THEMES.includes(theme) || theme === this.theme) return;

    this.theme = theme;
    this.settings.theme = theme;
    this.applyTheme();
    this.saveToLocalStorage();

    const toastKey = { light: "toasts.theme_day", dark: "toasts.theme_night", sepia: "toasts.theme_sepia" };
    this.showToast(this.t(toastKey[theme]));
  }

  // ---------- Toast ----------

  showToast(message, duration = this.NOTIFICATION_DURATION, action = null) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    this._clearToastTimers();
    toast.textContent = message;
    if (action) {
      const btn = UIKit.el("button", "toast-action", action.label);
      btn.type = "button";
      btn.addEventListener("click", () => {
        this._clearToastTimers();
        toast.style.display = "none";
        action.onClick();
      });
      toast.appendChild(btn);
    }
    toast.style.display = "block";
    toast.style.opacity = "1";
    this._toastTimeout = setTimeout(() => {
      toast.style.opacity = "0";
      this._toastHideTimeout = setTimeout(() => {
        toast.style.display = "none";
      }, UIKit.cssMs("--toast-fade", 300));
    }, duration);
  }

  _clearToastTimers() {
    clearTimeout(this._toastTimeout);
    clearTimeout(this._toastHideTimeout);
  }

  // ---------- Événements ----------

  _on(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    this._listeners.push({ target, type, handler, options });
  }

  setupEventListeners() {
    for (const type of [APP_EVENTS.positionChanged, APP_EVENTS.readingPositionChanged]) {
      this._on(window, type, (e) => {
        const { sourate, aya } = e.detail || {};
        if (sourate && aya) this.updateCurrentPosition(sourate, aya);
      });
    }
    this._on(window, APP_EVENTS.bookmarkChanged, (e) => {
      window.quranReader?.syncBookmarkButtons?.(e.detail?.positions || null);
    });
    this._on(window, APP_EVENTS.settingsChanged, (e) => {
      if (e.detail?.path === "affichage.footer") this.applyFooterVisibility();
    });
  }

  setupCleanupHandlers() {
    const save = () => this.saveToLocalStorage();
    this._on(window, "pagehide", save);
    this._on(document, "visibilitychange", () => {
      if (document.visibilityState === "hidden") save();
    });
    this._on(window, "online", () => this.showToast(this.t("toasts.network_online")));
    this._on(window, "offline", () => this.showToast(this.t("toasts.network_offline")));
    if (window.cordova) {
      this._on(document, "deviceready", () => {
        this._on(
          document,
          "backbutton",
          (e) => {
            if (this.handleBack()) e.preventDefault?.();
          },
          false,
        );
      });
    }
  }

  handleBack() {
    if (UIKit.closeTopLayer()) return true;
    if (UIKit.popScreen()) return true;
    const now = Date.now();
    if (now - (this._lastBack || 0) < 2000) {
      if (window.quranAudio?.isPlaying && window.plugins?.appMinimize) window.plugins.appMinimize.minimize();
      else navigator.app?.exitApp?.();
      return true;
    }
    this._lastBack = now;
    this.showToast(this.t("toasts.press_back_again"));
    return true;
  }

  destroy() {
    this.saveToLocalStorage();
    clearTimeout(this._savePositionTimeout);
    this._clearToastTimers();
    this._listeners.forEach(({ target, type, handler, options }) => {
      target.removeEventListener(type, handler, options);
    });
    this._listeners = [];
    this.isInitialized = false;
  }
}

// ---------- Instance globale ----------

if (!window.quranApp) window.quranApp = new QuranApp();

// ---------- Gestion globale des erreurs (toast) ----------

(function () {
  const KEY = "toasts.unexpected_error";
  const SILENT = ["fetch", "network", "failed to fetch", "timeout", "abort"];
  let lastToast = 0;

  const notify = () => {
    const now = Date.now();
    if (now - lastToast < 5000) return;
    lastToast = now;
    const app = window.quranApp;
    if (!app) return;
    const msg = app.t(KEY);
    app.showToast(msg === KEY ? "⚠️ Error" : msg);
  };

  window.addEventListener("error", (e) => {
    if (String(e.message || "").includes("ResizeObserver")) return;
    notify();
  });

  window.addEventListener("unhandledrejection", (e) => {
    e.preventDefault();
    console.error("[unhandledrejection]", e.reason);
    const reason = e.reason?.message || e.reason || "Erreur inconnue";
    if (SILENT.some((k) => String(reason).toLowerCase().includes(k))) return;
    notify();
  });
})();