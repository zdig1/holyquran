// ============================================================
//  FICHIER : overlays-holy.js
//  Rôle : socle des overlays (infra, sourates, juz, favoris, goTo, tafsir, about)
// ============================================================

// ---------- Configuration des overlays ----------

const OVERLAY_CONFIG = {
  surahs: { element: "surahsOverlay", closeBtn: "closeSurahsBtn", content: "surahsList" },
  juzHizb: { element: "juzHizbOverlay", closeBtn: "closeJuzHizbBtn", content: "juzHizbList" },
  goTo: { element: "goToOverlay", closeBtn: "closeGoToBtn", content: "goToContent" },
  bookmarks: { element: "bookmarksOverlay", closeBtn: "closeBookmarksBtn", content: "bookmarksList" },
  stats: { element: "statsOverlay", closeBtn: "closeStatsBtn", content: "statsContent" },
  search: { element: "searchOverlay", closeBtn: "closeSearchBtn", content: "searchContent" },
  tafsir: { element: "tafsirOverlay", closeBtn: "closeTafsirBtn", content: "tafsirContent" },
  audio: { element: "audioOverlay", closeBtn: "closeAudioOverlayBtn", content: "audioOverlayContent" },
  memorize: { element: "memorizeOverlay", closeBtn: "closeMemorizeBtn", content: "memorizeContent" },
  offline: { element: "offlineOverlay", closeBtn: "closeOfflineBtn", content: "offlineContent" },
  recite: { element: "reciteOverlay", closeBtn: "closereciteBtn", content: "reciteContent" },
  settings: { element: "settingsOverlay", closeBtn: "closeSettingsBtn", content: "settingsContent" },
  about: { element: "aboutOverlay", closeBtn: "closeAboutBtn", content: "aboutContent" },
};

// ============================================================
//  CLASSE : OverlayManager — orchestration des overlays
// ============================================================

class OverlayManager {
  // ---------- Constructeur ----------

  constructor() {
    this.currentOverlay = null;
    this.isInitialized = false;
    this.elements = {};
    this.overlays = {};
    this._preview = null;
    this._arabicPreview = null;

    // État recherche : déplacé dans search.js (lazy-init)
    // État favoris (dialog renommer/déplacer)
    this._bmTarget = null;
    this._bmEditId = null;
    this._bmInput = null;
    this._bmOk = null;
    this._bmCancel = null;

    // État tafsir
    this._tafsirSwipeCleanup = null;
    this._currentTafsir = null;

    // État partagé pickers / norm
    this._boundPickers = new Map();
    this._globalBound = false;
    this._normCache = null;
  }

  // ---------- Initialisation ----------

  init() {
    this.cacheElements();
    this.setupEventListeners();
    this.isInitialized = true;
    return this;
  }

  // ---------- Helpers ----------

  _lang() {
    return window.quranApp?.getSetting("langue") || "ar";
  }

  _ensureNames() {
    return window.quranReader?.ensureSurahNames?.();
  }

  _toastDownloadError() {
    window.quranApp?.showToast(UIKit.t(navigator.onLine ? "toasts.download_failed" : "toasts.no_connection"));
  }

  async _reloadReader() {
    const app = window.quranApp;
    const reader = window.quranReader;
    if (!app || !reader) return;
    await reader.load(app.getSetting("traductions") || [], app.getSetting("tafsirs") || []);
    reader.refresh();
  }

  // ---------- Aperçus ----------

  async _ensurePreviewTexts() {
    const app = window.quranApp;
    const reader = window.quranReader;
    const dm = window.downloadManager;
    await dm?.init();
    const clean = UIKit.stripTrailingAyahNumber;

    const selectedCode = (app.getSetting("traductions") || []).find((code) => dm?.isAvailableLocally(code));

    let map = null;
    if (selectedCode) {
      const raw = await reader?.getTextMap?.(selectedCode).catch(() => null);
      if (raw) map = { get: (key) => (raw.has(key) ? clean(raw.get(key)) : undefined) };
    }

    if (!map) {
      if (!this._arabicPreview && reader?.ayat?.length) {
        this._arabicPreview = new Map(reader.ayat.map((v) => [`${v.s}:${v.a}`, clean(v.t)]));
      }
      map = this._arabicPreview;
    }

    const rtl = selectedCode ? UIKit.isRtlLang(selectedCode) : true;
    this._preview = { code: selectedCode, map, rtl };
  }

  _previewText(sourate, aya, fallback = "") {
    return this._preview?.map?.get(`${sourate}:${aya}`) || fallback;
  }

  _previewDir() {
    return this._preview?.rtl === false ? "ltr" : "rtl";
  }

  // ---------- Infrastructure ----------

  cacheElements() {
    const ids = [
      "headerDisplayBtn",
      "menuOverlay",
      "menuBtn",
      "closeMenuBtn",
      "surahsBtn",
      "juzHizbBtn",
      "goToMenuBtn",
      "bookmarksBtn",
      "statsBtn",
      "searchBtn",
      "audioBtn",
      "memorizeBtn",
      "reciteBtn",
      "settingsBtn",
      "aboutBtn",
    ];
    this.elements = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)]));
  }

  lazyLoadOverlay(name) {
    if (this.overlays[name]) return this.overlays[name];
    const config = OVERLAY_CONFIG[name];
    if (!config) return null;

    const overlay = {};
    for (const [key, id] of Object.entries(config)) overlay[key] = document.getElementById(id);
    this.overlays[name] = overlay;

    overlay.closeBtn?.addEventListener("click", () => this.closeOverlay(name));
    overlay.element?.addEventListener("click", (e) => {
      if (e.target === overlay.element) this.closeOverlay(name);
    });
    return overlay;
  }

  setupEventListeners() {
    const { menuOverlay, menuBtn, closeMenuBtn } = this.elements;
    menuOverlay?.addEventListener("click", (e) => {
      if (e.target === menuOverlay) this.closeMenu();
    });
    menuBtn?.addEventListener("click", () => this.showMenu());
    closeMenuBtn?.addEventListener("click", () => this.closeMenu());

    const actions = {
      surahsBtn: () => this.showSurahs(),
      juzHizbBtn: () => this.showJuzHizb(),
      goToMenuBtn: () => this.showGoTo(),
      bookmarksBtn: () => this.showBookmarks(),
      statsBtn: () => { this.closeMenu(); window.statsManager?.showOverlay?.(); },
      searchBtn: () => this.showSearch(),
      audioBtn: () => { this.closeMenu(); window.quranAudio?.showOverlay(); },
      memorizeBtn: () => { this.closeMenu(); window.quranAudio?.showMemOverlay(); },
      reciteBtn: () => { this.closeMenu(); window.recite?.showOverlay?.(); },
      settingsBtn: () => this.showSettings(),
      aboutBtn: () => this.showAbout(),
    };

    for (const [id, action] of Object.entries(actions)) this.elements[id]?.addEventListener("click", action);
    this.elements.headerDisplayBtn?.addEventListener("click", () => this._showDisplayMenu());
    const surahSearch = document.getElementById("surahSearchInput");
    if (surahSearch) {
      surahSearch.addEventListener("input", () => this._filterSurahs(surahSearch.value));
      surahSearch.addEventListener("keydown", (e) => {
        if (e.key === "Enter") surahSearch.blur();
      });
    }
    if (this._globalBound) return;
    this._globalBound = true;
    window.addEventListener(APP_EVENTS.bookmarkChanged, () => this._refreshActiveListOverlay());
    window.addEventListener(APP_EVENTS.khatmaChanged, () => this._refreshActiveListOverlay());
    window.addEventListener(APP_EVENTS.screenPopped, (e) => {
      const name = Object.keys(this.overlays).find((n) => this.overlays[n].element?.id === e.detail.id);
      if (!name) return;
      if (name === "search") {
        if (this._lastSearch?.filters)
          window.quranApp?.setSetting("recherche.filtresParDefaut", [...this._lastSearch.filters]);
        this._cleanupSearch?.();
      }
      if (name === "tafsir") this._currentTafsir = null;
      if (name === "audio" && !window.quranAudio?.isStopped) window.quranAudio?.showBar();
      if (this.currentOverlay === name) this.currentOverlay = null;
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && (UIKit._layers.length || UIKit._screens.length)) {
        window.quranApp?.handleBack?.();
      }
    });
    window.addEventListener(APP_EVENTS.dataReloaded, () => {
      this._searchCache?.clear();
      this._preview = null;
    });
    window.addEventListener(APP_EVENTS.languageChanged, () => {
      this._searchCache?.clear();
      this._onLanguageChanged();
    });
  }

  _khatmaPos() {
    const bm = window.quranApp?.getKhatmaBookmark?.();
    return bm?.sourate ? { sourate: Number(bm.sourate), aya: Number(bm.aya) || 1 } : null;
  }

  _inVerseRange(pos, startS, startA, endS, endA) {
    if (!pos) return false;
    const { sourate: s, aya: a } = pos;
    if (s > startS && s < endS) return true;
    if (s === startS && a >= startA) return s < endS || a < endA;
    if (s === endS && a < endA) return s > startS || a >= startA;
    return false;
  }

  _khatmaBadge(className, predicate) {
    if (!predicate(this._khatmaPos())) return null;
    const el = UIKit.el("span", className, "🏴");
    el.title = UIKit.t("stats.khatma_label");
    return el;
  }

  _refreshActiveListOverlay() {
    if (this.currentOverlay === "surahs" && this.overlays.surahs?.content) {
      this.renderSurahsList(false);
    } else if (this.currentOverlay === "juzHizb" && this.overlays.juzHizb?.content) {
      this.renderJuzHizbList();
    } else if (this.currentOverlay === "bookmarks" && this.overlays.bookmarks?.content) {
      this.renderBookmarksList();
    }
  }

  async _onLanguageChanged() {
    const name = this.currentOverlay;
    if (!name || !this.overlays[name]?.content) return;

    if (["surahs", "juzHizb", "bookmarks"].includes(name)) {
      await Promise.all([this._ensureNames(), this._ensurePreviewTexts()]);
    }

    const renderers = {
      surahs: () => this.renderSurahsList(),
      juzHizb: () => this.renderJuzHizbList(),
      goTo: () => this.renderGoTo(),
      bookmarks: () => this.renderBookmarksList(),
      stats: () => window.statsManager?.showOverlay?.(),
      search: () => this.renderSearch?.(),
      tafsir: () => this._rerenderTafsirTitle(),
      audio: () => window.quranAudio?.rebuildOverlayUI?.(),
      memorize: () => window.quranAudio?.showMemOverlay?.(),
      recite: () => {
        if (window.recite?.elements?.content) {
          window.recite._render(window.recite._getTopAyah());
        }
      },
      settings: () => this.renderSettings?.(),
      about: () => this.renderAboutContent(),
    };
    renderers[name]?.();
  }

  showMenu() {
    UIKit.pushScreen("menuOverlay");
  }

  closeMenu() {
    UIKit.resetScreens();
  }

  showOverlay(name) {
    const overlay = this.overlays[name];
    if (!overlay?.element) return;
    UIKit.pushScreen(overlay.element.id);
    this.currentOverlay = name;
  }

  closeOverlay(name) {
    const overlay = this.overlays[name];
    if (!overlay?.element) return;

    const idx = UIKit._screens.lastIndexOf(overlay.element.id);
    if (idx === -1) return;

    while (UIKit._screens.length > idx) UIKit.popScreen();
    if (UIKit._screens[UIKit._screens.length - 1] === "menuOverlay") UIKit.popScreen();
  }

  _open(name, render) {
    const overlay = this.lazyLoadOverlay(name);
    if (!overlay?.element || !overlay?.content) return;
    render();
    this.showOverlay(name);
  }

  _showBackdropDialog(html, onReady) {
    const backdrop = UIKit.el("div", "confirm-backdrop");
    const dialog = UIKit.el("div", "confirm-dialog");
    dialog.innerHTML = html;
    backdrop.appendChild(dialog);
    document.body.appendChild(backdrop);

    let finished = false;
    const layer = { kind: "layer", el: backdrop, dismiss: () => cleanup(null) };
    const cleanup = (val) => {
      if (finished) return;
      finished = true;
      backdrop.remove();
      UIKit._remove(layer);
    };
    UIKit._push(layer);

    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) cleanup(null);
    });

    onReady(dialog, cleanup);
  }

  // ---------- Sourates ----------

  async showSurahs() {
    await this._ensureNames();
    const search = document.getElementById("surahSearchInput");
    if (search) search.value = "";
    this._open("surahs", () => this.renderSurahsList());
  }

  _createSurahItem(surah, isPinned) {
    const container = ListItemRenderer.createContainer("surah", surah.s_id);

    const pinBtn = UIKit.el(
      "button",
      `action-icon pin-btn surah-pin ${isPinned ? "pinned" : ""}`.trim(),
      isPinned ? "💫" : "📌",
    );
    pinBtn.type = "button";

    const bookId = window.quranCalculator?.getBookForSurah?.(surah.s_id) ?? 1;
    pinBtn.classList.add(`book-${bookId}`);

    container.appendChild(
      ListItemRenderer.buildLine1({
        rightElements: this._surahLine1Right(surah, pinBtn),
        leftElements: [this._surahTypeIcon(surah)],
      }),
    );
    container.appendChild(this._surahLine2(surah));

    container.addEventListener("click", (e) => {
      if (e.target.closest(".pin-btn")) return;
      window.quranApp?.goToSurah(surah.s_id);
      this.closeOverlay("surahs");
    });

    pinBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this._togglePinnedSurah(surah, pinBtn);
    });

    return container;
  }

  // Calligraphie du nom de sourate (avec ornement en mode arabe)
  _surahCalligraphy(surahId, withOrnament) {
    const group = UIKit.el("span", "surah-calligraphy-group", "");
    if (withOrnament) group.appendChild(UIKit.el("span", "surah-calligraphy", "\uE000"));
    group.appendChild(UIKit.el("span", "surah-calligraphy", `surah${String(surahId).padStart(3, "0")}`));
    return group;
  }

  // Éléments de la 1re ligne : épingle, numéro, nom, icônes, calligraphie
  _surahLine1Right(surah, pinBtn) {
    const rightElements = [pinBtn, ListItemRenderer.createBadge(String(surah.s_id))];

    const isBookmarked =
      window.quranApp?.bookmarkedVersesSet?.size > 0 &&
      [...window.quranApp.bookmarkedVersesSet].some((b) => b.startsWith(`${surah.s_id}:`));

    const icons = [];
    if (isBookmarked) icons.push(UIKit.el("span", "surah-bookmark-icon", "🔖"));
    const khatmaIcon = this._khatmaBadge("surah-khatma-icon", (p) => p?.sourate === surah.s_id);
    if (khatmaIcon) icons.push(khatmaIcon);

    if (this._lang() !== "ar") {
      const latinName = window.quranReader?.getSurahName(surah.s_id) || surah.name;
      rightElements.push(
        UIKit.el("span", "surah-name", latinName),
        ...icons,
        this._surahCalligraphy(surah.s_id, false),
      );
    } else {
      rightElements.push(this._surahCalligraphy(surah.s_id, true), ...icons);
    }
    return rightElements;
  }

  // Icône mecquoise / médinoise
  _surahTypeIcon(surah) {
    const isMedinan = surah.type === "مدنية";
    const icon = UIKit.el("span", "surah-type-icon", isMedinan ? "🕌" : "🕋");
    icon.title = UIKit.t(isMedinan ? "surah.medinan" : "surah.meccan");
    return icon;
  }

  // 2e ligne : sajda, nombre de versets, ordre de révélation, sens
  _surahLine2(surah) {
    const rightElements = [];
    if (this._lang() === "ar" && surah.order) {
      rightElements.push(UIKit.el("span", "note-small surah-revelation-order", `التنزيل: ${surah.order}`));
    }

    const senseSpan = UIKit.el("span", "surah-sense", window.quranReader?.getSurahMeaning(surah.s_id) || "");
    if (senseSpan.textContent) rightElements.push(senseSpan);

    const line2 = ListItemRenderer.buildLine1({ rightElements, leftElements: [] });
    const left = line2.querySelector(".item-left");

    left.appendChild(UIKit.el("span", "surah-verses", `(${surah.verses_count}) ${UIKit.t("surah.verses")}`));

    if (window.quranCalculator?.hasSajdaInSurah(surah.s_id)) {
      const sajda = UIKit.el("span", "surah-sajda-icon", "۩");
      sajda.title = UIKit.t("notif.sajda");
      left.prepend(sajda);
    }

    line2.classList.add("item-line-2");
    return line2;
  }

  _togglePinnedSurah(surah, pinBtn) {
    const app = window.quranApp;
    const list = this.overlays.surahs.content;
    const topBefore = pinBtn.getBoundingClientRect().top;

    app.togglePinSurah(surah.s_id);
    const on = app.getPinnedSurahs().includes(surah.s_id);

    list.querySelectorAll(`.item-container[data-type="surah"][data-id="${surah.s_id}"] .pin-btn`).forEach((b) => {
      b.classList.toggle("pinned", on);
      b.textContent = on ? "💫" : "📌";
    });

    let section = list.querySelector(".surah-section-pinned");
    if (on) {
      if (!section) {
        section = UIKit.el("div", "surah-section surah-section-pinned");
        section.appendChild(UIKit.el("h3", "section-title", UIKit.t("overlays.surahs.pinned")));
        list.prepend(section);
      }
      const next = [...section.querySelectorAll(".item-surah")].find((el) => +el.dataset.id > surah.s_id);
      section.insertBefore(this._createSurahItem(surah, true), next || null);
    } else if (section) {
      section.querySelector(`.item-surah[data-type="surah"][data-id="${surah.s_id}"]`)?.remove();
      if (!section.querySelector(".item-surah")) section.remove();
    }

    if (pinBtn.isConnected) list.scrollTop += pinBtn.getBoundingClientRect().top - topBefore;
  }

  renderSurahsList(scrollToCurrent = true) {
    const container = this.overlays.surahs?.content;
    if (!container || !window.quranCalculator) return;

    const app = window.quranApp;
    const surahs = window.quranCalculator.getAllSurahs();
    const pinnedIds = app?.getPinnedSurahs() || [];

    const makeSection = (className, titleKey, list) => {
      const section = UIKit.el("div", `surah-section ${className}`);
      section.appendChild(UIKit.el("h3", "section-title", UIKit.t(titleKey)));
      list.forEach((s) => section.appendChild(this._createSurahItem(s, pinnedIds.includes(s.s_id))));
      return section;
    };

    container.replaceChildren();
    const pinned = surahs.filter((s) => pinnedIds.includes(s.s_id));
    if (pinned.length) {
      container.appendChild(makeSection("surah-section-pinned", "overlays.surahs.pinned", pinned));
    }
    const allSection = makeSection("surah-section-all", "overlays.surahs.all", surahs);
    container.appendChild(allSection);

    const current = app?.getCurrentPosition();
    if (!current?.sourate) return;

    const el = allSection.querySelector(`.item-surah[data-type="surah"][data-id="${current.sourate}"]`);
    el?.classList.add("current-item");
    if (scrollToCurrent && el) {
      requestAnimationFrame(() => el.scrollIntoView({ block: "center", behavior: "auto" }));
    }
    // Ré-applique le filtre en cours (ex. : après un toggle d'épingle)
    this._filterSurahs(document.getElementById("surahSearchInput")?.value || "");
  }

  // Filtre la liste des sourates selon la saisie (numéro ou nom normalisé)
  _filterSurahs(raw = "") {
    const container = this.overlays.surahs?.content;
    const calc = window.quranCalculator;
    if (!container || !calc) return;

    // Normalise : diacritiques retirés, préfixe "سوره" retiré, chiffres arabes → latins
    const norm = (txt) => {
      const stripped = UIKit.stripArabic(String(txt ?? "").toLowerCase());
      return stripped.replace(/^سوره\s+/, "").trim();
    };

    // Chiffres arabes/indiens → latins
    const toLatin = (s) =>
      String(s).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));

    const q = norm(toLatin(raw));
    const isNumber = /^\d+$/.test(q);

    let shown = 0;
    container.querySelectorAll('.item-container[data-type="surah"]').forEach((el) => {
      const id = Number(el.dataset.id);
      const ok =
        !q ||
        (isNumber
          ? String(id).startsWith(String(Number(q)))
          : norm(calc.getSurah(id)?.name || "").includes(q));
      el.style.display = ok ? "" : "none";
      if (ok && el.closest(".surah-section-all")) shown++;
    });

    // Masque la section épinglée quand on filtre (évite les doublons)
    const pinned = container.querySelector(".surah-section-pinned");
    if (pinned) pinned.style.display = q ? "none" : "";

    // Message "aucun résultat"
    let empty = container.querySelector(".surah-empty");
    if (!empty) {
      empty = UIKit.el("div", "surah-empty", UIKit.t("overlays.surahs.no_results"));
      container.appendChild(empty);
    }
    empty.style.display = q && !shown ? "" : "none";

    if (q) container.scrollTop = 0;
  }

  // ---------- Juz / Hizb ----------

  async showJuzHizb() {
    await Promise.all([this._ensureNames(), this._ensurePreviewTexts()]);
    this._open("juzHizb", () => this.renderJuzHizbList());
  }

  renderJuzHizbList() {
    const content = this.overlays.juzHizb?.content;
    if (!content || !window.quranCalculator) return;

    const hizbs = window.quranCalculator.getHizbs();
    content.replaceChildren();
    hizbs.forEach((hizb, i) => content.appendChild(this._createHizbItem(hizb, hizbs[i + 1])));

    this._scrollToCurrentHizb(content, hizbs);
  }

  // Ligne d'un hizb : juz, titre, repère, aperçu du verset de départ
  _createHizbItem(hizb, nextHizb) {
    const hizbNum = parseInt(hizb.hizb, 10);
    const container = ListItemRenderer.createContainer("juzhizb", hizb.hizb);

    const badge = ListItemRenderer.createBadge(
      UIKit.t("overlays.juz.badge", { n: Math.ceil(hizbNum / 2) }),
      "badge-juz",
    );
    if (hizbNum % 2 === 0) badge.classList.add("badge-invisible");

    const surahLabel = window.quranReader?.getSurahName(hizb.s_id) || hizb.sura;
    const refSpan = UIKit.el("span", "note-small", `${hizb.s_id}.${surahLabel} : ${hizb.aya}`);

    const rightLine1 = [badge, ListItemRenderer.createTitle(UIKit.t("overlays.juz.hizb", { n: hizb.hizb }))];

    const startS = hizb.s_id;
    const startA = hizb.aya || 1;
    const endS = nextHizb ? nextHizb.s_id : 114;
    const endA = nextHizb ? nextHizb.aya || 1 : 9999;

    const hasBookmark = [...(window.quranApp?.bookmarkedVersesSet || [])].some((b) => {
      const [s, a] = b.split(":").map(Number);
      return this._inVerseRange({ sourate: s, aya: a }, startS, startA, endS, endA);
    });

    if (hasBookmark) rightLine1.push(UIKit.el("span", "hizb-bookmark-icon", "🔖"));
    const khatmaIcon = this._khatmaBadge("hizb-khatma-icon", (p) => this._inVerseRange(p, startS, startA, endS, endA));
    if (khatmaIcon) rightLine1.push(khatmaIcon);

    container.appendChild(ListItemRenderer.buildLine1({ rightElements: rightLine1, leftElements: [refSpan] }));

    const fallback = UIKit.stripTrailingAyahNumber(hizb.aya_txt);
    const ayaText = this._previewText(hizb.s_id, hizb.aya, fallback);
    if (ayaText) {
      const line2 = UIKit.el("div", "item-line-2 juz-line2");
      const span = UIKit.el("span", "aya-text", ayaText);

      span.setAttribute("dir", "rtl");
      span.style.textAlign = "right";
      span.style.display = "block";
      span.style.width = "100%";

      line2.appendChild(span);
      container.appendChild(line2);
    }

    container.addEventListener("click", () => {
      this.closeOverlay("juzHizb");
      window.quranApp?.goToVerse(hizb.s_id, hizb.aya || 1, { forceRender: true, scrollToAya: true });
    });

    return container;
  }

  // Met en évidence et centre le hizb de la position de lecture courante
  _scrollToCurrentHizb(content, hizbs) {
    const current = window.quranApp?.getCurrentPosition();
    if (!current?.sourate) return;

    const curAya = current.aya || 1;
    let currentHizb = null;
    for (const h of hizbs) {
      if (h.s_id < current.sourate || (h.s_id === current.sourate && (h.aya || 1) <= curAya)) {
        currentHizb = h;
      }
    }
    if (!currentHizb) return;

    setTimeout(() => {
      const el = content.querySelector(`.item-container[data-type="juzhizb"][data-id="${currentHizb.hizb}"]`);
      if (!el) return;
      el.classList.add("current-item");
      el.scrollIntoView({ block: "center", behavior: "auto" });
    }, 50);
  }

  // ---------- Favoris ----------

  async showBookmarks(target = null) {
    await Promise.all([this._ensureNames(), this._ensurePreviewTexts()]);
    this._bmTarget = target?.sourate ? { sourate: target.sourate, aya: target.aya } : null;
    this._bmEditId = null;
    this._open("bookmarks", () => this.renderBookmarksList());
  }

  _bmTargetPos() {
    if (this._bmTarget) return this._bmTarget;
    const p = window.quranApp?.getCurrentPosition();
    return { sourate: p?.sourate || 1, aya: p?.aya || 1 };
  }

  _bmRef(sourate, aya, userNote = null) {
    return (
      window.quranApp?.getBookmarkDisplayName(sourate, aya, userNote) ||
      `${sourate}.${window.quranReader?.getSurahName?.(sourate) || ""} : ${aya}`
    );
  }

  renderBookmarksList() {
    const container = this.overlays.bookmarks?.content;
    if (!container) return;

    const app = window.quranApp;
    const bookmarks = app?.getBookmarks() || [];
    container.replaceChildren();
    this._bmEditId = null;

    const isKhatmaItem = (b) => b.type === "khatma";

    const list = UIKit.el("div", "bm-list");
    if (!bookmarks.length) {
      list.appendChild(UIKit.el("p", "empty-message", UIKit.t("bookmarks.empty")));
    } else {
      const time = (b) => new Date(b.lastModified || 0).getTime();
      bookmarks
        .sort((a, b) => {
          const ka = isKhatmaItem(a) ? 1 : 0;
          const kb = isKhatmaItem(b) ? 1 : 0;
          if (ka !== kb) return kb - ka;
          return time(b) - time(a);
        })
        .forEach((bm) => list.appendChild(this._createBookmarkItem(bm)));
    }
    container.append(list, this._createBookmarkFooter());
  }

  _createBookmarkFooter() {
    const t = this._bmTargetPos();
    const stats = window.statsManager;
    const defaultName = this._bmRef(t.sourate, t.aya);

    const footer = UIKit.el("div", "bm-footer");
    const row = UIKit.el("div", "bm-footer-row");

    const input = UIKit.el("input", "search-input bm-input");
    input.type = "text";
    input.value = defaultName;
    input.placeholder = defaultName;

    const cancel = UIKit.el("button", "btn bm-cancel", "✕");
    cancel.type = "button";
    cancel.title = UIKit.t("common.cancel");
    cancel.style.display = "none";

    const ok = UIKit.el("button", "btn bm-ok", `${UIKit.t("bookmarks.add")} 🔖`);
    ok.type = "button";

    row.append(input, cancel, ok);

    footer.append(row);

    if (!window.quranApp?.getKhatmaBookmark?.()) {
      const khatmaBtn = UIKit.el(
        "button",
        "btn bm-khatma-footer-btn",
        `${UIKit.t("bookmarks.set_khatma")} 🏴`,
      );
      khatmaBtn.type = "button";
      khatmaBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (typeof stats?.startKhatmaFromPosition === "function") {
          stats.startKhatmaFromPosition(t.sourate, t.aya);
        } else {
          window.quranApp?.setKhatmaMarker?.(t.sourate, t.aya);
          window.quranApp?.showToast(UIKit.t("toasts.khatma_set", { ref: defaultName }));
        }
      });
      footer.append(khatmaBtn);
    }

    this._bmInput = input;
    this._bmOk = ok;
    this._bmCancel = cancel;

    ok.addEventListener("click", () => this._bmSubmit());
    cancel.addEventListener("click", () => this._bmResetForm());
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") this._bmSubmit();
    });

    return footer;
  }

  async _bmSubmit() {
    const app = window.quranApp;
    if (!app) return;

    const target = this._bmTargetPos();
    if (!target || !target.sourate) {
      app.showToast(UIKit.t("toasts.bookmark_move_failed"));
      return;
    }

    const raw = this._bmInput.value.trim();
    const editing = this._bmEditId && app.getBookmarks().find((b) => b.id === this._bmEditId);
    const { sourate, aya } = editing || target;
    const fallback = this._bmRef(sourate, aya);
    const note = raw && raw !== fallback ? raw : null;

    if (this._bmEditId) {
      app.updateBookmark(this._bmEditId, note);
      this._bmEditId = null;
    } else {
      if (app.isVerseBookmarked(sourate, aya)) {
        const ok = await UIKit.confirm(UIKit.t("bookmarks.confirm_duplicate"));
        if (!ok) return;
      }

      app.addBookmark({
        id: `bookmark_${sourate}_${aya}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        sourate,
        aya,
        userNote: note,
        lastModified: new Date().toISOString(),
      });
      app.showToast(UIKit.t("toasts.bookmark_added"));
    }
    this.renderBookmarksList();
  }

  _bmStartEdit(bm, item) {
    this._bmEditId = bm.id;
    this._bmInput.value = bm.userNote || "";
    this._bmOk.textContent = UIKit.t("bookmarks.save");
    this._bmCancel.style.display = "";
    this.overlays.bookmarks.content
      .querySelectorAll(".item-bookmark")
      .forEach((el) => el.classList.toggle("editing-bookmark", el === item));
    this._bmInput.focus();
  }

  _bmResetForm() {
    this._bmEditId = null;
    const t = this._bmTargetPos();
    const defaultName = this._bmRef(t.sourate, t.aya);
    this._bmInput.value = defaultName;
    this._bmInput.placeholder = UIKit.t("bookmarks.name_placeholder");
    this._bmOk.textContent = UIKit.t("bookmarks.add");
    this._bmCancel.style.display = "none";
    this.overlays.bookmarks.content
      .querySelectorAll(".editing-bookmark")
      .forEach((el) => el.classList.remove("editing-bookmark"));
  }

  async _moveBookmarkHere(bm) {
    const app = window.quranApp;
    const { sourate, aya } = this._bmTargetPos();
    const oldS = bm.sourate;
    const oldA = bm.aya;

    if (oldS === sourate && oldA === aya) {
      app.showToast(UIKit.t("bookmarks.already_here"));
      return;
    }

    const fromRef = this._bmRef(oldS, oldA);
    const toRef = this._bmRef(sourate, aya);
    const msg = UIKit.t("bookmarks.confirm_move", {
      name: app.getBookmarkDisplayName(bm),
      from: fromRef,
      to: toRef,
    });
    if (!(await UIKit.confirm(msg))) return;

    if (!app.moveBookmarkToVerse(bm.id, sourate, aya)) {
      app.showToast(UIKit.t("toasts.bookmark_move_failed"));
      return;
    }
    this.renderBookmarksList();

    app.showToast(UIKit.t("toasts.bookmark_moved", { from: fromRef, to: toRef }), 4000);
  }

  _createBookmarkItem(bm) {
    const state = this._bookmarkState(bm);

    const container = ListItemRenderer.createContainer("bookmark", bm.id);
    container.classList.add("bookmark-card");
    if (state.isHere) container.classList.add("current-item");
    if (state.isKhatmaVerse) container.classList.add("bookmark-khatma");
    container.appendChild(this._bookmarkLine1(bm, container, state));

    const line2Text = [state.note ? state.ref : "", this._formatBookmarkDate(bm.lastModified)]
      .filter(Boolean)
      .join(" · ");
    const dateLine = UIKit.el("div", "item-line-2 bookmark-date-line");
    dateLine.appendChild(UIKit.el("span", "note-small", line2Text));
    dateLine.appendChild(UIKit.el("span", "note-small bookmark-time", this._formatBookmarkTime(bm.lastModified)));
    container.appendChild(dateLine);

    const preview = this._previewText(bm.sourate, bm.aya);
    if (preview) {
      const previewLine = UIKit.el("div", "item-line-3 bookmark-preview-line");
      const span = UIKit.el("span", "bookmark-preview", preview);
      span.setAttribute("dir", this._previewDir());
      previewLine.appendChild(span);
      container.appendChild(previewLine);
    }
    return container;
  }

  // Données dérivées d'un signet : position courante, khatma, titre affiché
  _bookmarkState(bm) {
    const target = this._bmTargetPos();
    const isHere = bm.sourate === target.sourate && bm.aya === target.aya;
    const isKhatmaVerse = bm.type === "khatma";
    const ref = this._bmRef(bm.sourate, bm.aya);
    const note = bm.userNote?.trim();
    const baseTitle = note || ref;
    const cleanTitle = baseTitle.replace(/[🏴]/gu, "").trim();
    const displayTitle = isKhatmaVerse ? `${cleanTitle} 🏴` : baseTitle; return { isHere, isKhatmaVerse, ref, note, displayTitle };
  }

  // Bouton-icône d'action (clic isolé de la ligne)
  _bookmarkIconButton(className, icon, title, onClick) {
    const btn = UIKit.el("button", className, icon);
    btn.type = "button";
    btn.title = title;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      onClick();
    });
    return btn;
  }

  // 1re ligne : renommer, titre cliquable, déplacer ici, supprimer
  _bookmarkLine1(bm, container, { isHere, displayTitle }) {
    const app = window.quranApp;
    const line1 = UIKit.el("div", "item-line-1");

    line1.appendChild(
      this._bookmarkIconButton("action-icon bookmark-edit-btn", "✏️", UIKit.t("bookmarks.tap_to_rename"), () =>
        this._bmStartEdit(bm, container),
      ),
    );

    const title = UIKit.el("span", "bookmark-name item-title", displayTitle);
    title.addEventListener("click", (e) => {
      e.stopPropagation();
      app?.goToVerse(bm.sourate, bm.aya, { forceRender: true, scrollToAya: true });
      this.closeOverlay("bookmarks");
    });
    line1.appendChild(title);
    const btns = UIKit.el("div", "bookmark-actions-row");
    if (!isHere) {
      btns.appendChild(
        this._bookmarkIconButton("action-icon bookmark-replace-btn", "♻️", UIKit.t("bookmarks.move_title"), () =>
          this._moveBookmarkHere(bm),
        ),
      );
    }

    btns.appendChild(
      this._bookmarkIconButton("action-icon del-content-btn", "🗑️", UIKit.t("common.delete"), async () => {
        const name = app.getBookmarkDisplayName(bm);
        const key = bm.type === "khatma" ? "bookmarks.confirm_delete_khatma" : "bookmarks.confirm_delete";
        if (!(await UIKit.confirm(UIKit.t(key, { name })))) return;
        app.removeBookmarkById(bm.id);
        app.showToast(UIKit.t("toasts.bookmark_removed"));
        if (this._bmEditId === bm.id) this._bmEditId = null;
        this.renderBookmarksList();
      }),
    );
    line1.appendChild(btns);
    return line1;
  }

  _formatBookmarkDate(iso) {
    const d = new Date(iso || "");
    if (isNaN(d.getTime())) return "";
    return UIKit.dateStamp(d);
  }

  _formatBookmarkTime(iso) {
    const d = new Date(iso || "");
    if (isNaN(d.getTime())) return "";
    const p = (n) => String(n).padStart(2, "0");
    return `${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  // ---------- Aller à un verset ----------

  async showGoTo() {
    await this._ensureNames();
    this._open("goTo", () => this.renderGoTo());
  }

  renderGoTo() {
    const container = this.overlays.goTo?.content;
    if (!container || !window.quranCalculator) return;

    const cur = window.quranApp?.getCurrentPosition?.() || { sourate: 1, aya: 1 };
    const pos = { s: cur.sourate || 1, a: cur.aya || 1 };

    const toLatin = (s) => String(s).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 1632);
    const totalAyahs = (s) =>
      (window.quranCalculator?.getTotalAyahs?.(s)) ||
      (window.quranCalculator?.getSurah?.(s)?.verses_count) ||
      0;

    const surahLabel = (s) => {
      const name =
        window.quranReader?.getSurahName?.(s) ||
        window.quranCalculator?.getSurah?.(s)?.name ||
        "";
      return `${s}. ${name}`.trim();
    };

    // ── Rangée : bouton sourate + input ayah ──
    const sBtn = UIKit.el("button", "custom-select-btn");
    sBtn.type = "button";
    const sVal = UIKit.el("span", "custom-select-val");
    sBtn.append(sVal, UIKit.el("span", "custom-select-arrow", "▾"));
    const sWrap = UIKit.el("div", "custom-select");
    sWrap.appendChild(sBtn);

    const ayaField = UIKit.el("input", "search-input");
    ayaField.type = "tel";
    ayaField.inputMode = "numeric";
    ayaField.pattern = "[0-9]*";
    ayaField.style.textAlign = "center";

    const pairRow = UIKit.el("div", "aya-pair");
    pairRow.append(sWrap, ayaField);

    const go = UIKit.el("button", "btn go-to-btn", UIKit.t("overlays.go_to_ayah.go"));
    go.type = "button";

    const refresh = () => {
      const maxAya = totalAyahs(pos.s) || 1;
      sVal.textContent = surahLabel(pos.s);
      ayaField.placeholder =
        typeof UIKit.isRTL === "function" && UIKit.isRTL()
          ? `${maxAya}-1`
          : `1-${maxAya}`;
      ayaField.value = String(pos.a);
    };
    refresh();

    sBtn.addEventListener("click", () => {
      UIKit.surahPicker("goSurahPicker", UIKit.t("common.surah"), pos.s, (val) => {
        pos.s = val;
        pos.a = 1;
        refresh();
      });
    });

    ayaField.addEventListener("focus", () => ayaField.select?.());
    ayaField.addEventListener("input", () => {
      const maxAya = totalAyahs(pos.s) || 1;
      const v = parseInt(toLatin(ayaField.value), 10);
      if (Number.isInteger(v) && v >= 1 && v <= maxAya) pos.a = v;
    });
    ayaField.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); go.click(); }
    });

    go.addEventListener("click", () => {
      const maxAya = totalAyahs(pos.s) || 1;
      const a = parseInt(toLatin(ayaField.value), 10);
      if (!Number.isInteger(a) || a < 1 || a > maxAya) {
        window.quranApp?.showToast(`⚠️ ${1}-${maxAya}`);
        ayaField.focus();
        return;
      }
      pos.a = a;
      window.quranApp?.goToVerse(pos.s, pos.a, { forceRender: true, scrollToAya: true });
      this.closeOverlay("goTo");
    });

    const wrapper = UIKit.el("div", "mem-overlay-body");
    wrapper.append(pairRow, go);
    container.replaceChildren(wrapper);
  }

  // ---------- Tafsir ----------

  showTafsirDialog(verset) {
    if (!verset) return;
    const overlay = this.lazyLoadOverlay("tafsir");
    if (!overlay?.element || !overlay?.content) return;

    const reader = window.quranReader;
    const app = window.quranApp;
    if (!reader || !app) return;
    this._currentTafsir = verset;

    this._rerenderTafsirTitle();

    overlay.content.replaceChildren();

    const surahName = reader.getSurahName(verset.s);
    const ayahLabel = UIKit.t("common.ayah");
    const refLine = UIKit.el("div", "tafsir-ref-line", `${verset.s}. ${surahName} - ${ayahLabel} ${verset.a}`);
    overlay.content.appendChild(refLine);

    const settings = app.settings?.affichage || {};
    const verseBlock = UIKit.el("div", "tafsir-aya-text");

    reader.renderOrigin(verseBlock, verset, settings);

    overlay.content.appendChild(verseBlock);

    (verset.tafsirs || []).forEach(({ code, text }) => {
      const label = app.getTranslationLabel(code) || code;
      const block = UIKit.el("div", "tafsir-block");

      const textEl = UIKit.el("div", "tafsir-block-text");
      textEl.setAttribute("dir", UIKit.hasArabic(text.slice(0, 50)) ? "rtl" : "ltr");

      if (/<[a-z][\s\S]*>/i.test(text)) {
        textEl.innerHTML = UIKit.sanitizeHtml(text);
      } else {
        textEl.textContent = text;
      }

      block.append(UIKit.el("div", "tafsir-block-title", `📖 ${label}`), textEl);
      overlay.content.appendChild(block);
    });

    this.showOverlay("tafsir");
    this._attachTafsirOverlaySwipe(verset.s, verset.a);
  }

  _rerenderTafsirTitle() {
    const verset = this._currentTafsir;
    if (!verset) return;
    const title = document.getElementById("tafsirOverlayTitle");
    if (!title) return;

    title.textContent = `📖 ${UIKit.t("overlays.tafsir.title").replace(/^📖\s*/, "")}`;
  }

  _attachTafsirOverlaySwipe(sourate, aya) {
    const el = document.getElementById("tafsirContent");
    if (!el) return;
    this._tafsirSwipeCleanup?.();

    const goTo = (targetAya) => {
      const verse = (window.quranReader?.getSourateVerses(sourate) || []).find((v) => v.a === targetAya);
      if (!verse || !verse.tafsirs?.length) return;
      this.showTafsirDialog(verse);
    };

    const remove = UIKit.onSwipe(el, {
      threshold: 60,
      onNext: () => goTo(aya + 1),
      onPrev: () => goTo(aya - 1),
    });
    this._tafsirSwipeCleanup = () => {
      remove();
      this._tafsirSwipeCleanup = null;
    };
  }

  // ---------- À propos ----------

  showAbout() {
    this._open("about", () => this.renderAboutContent());
  }

  renderAboutContent() {
    const content = this.overlays.about?.content;
    if (!content) return;

    const stats = [
      ["about.stats_surahs", 114],
      ["about.stats_ayahs", 6236],
      ["about.stats_pages", 604],
      ["about.stats_juz", 30],
      ["about.stats_hizb", 60],
      ["about.stats_sajda", 15],
    ];
    const appVersion = window.APP_VERSION || "";

    const safeUrl = UIKit.esc(APP_URL);
    const safeVersion = UIKit.esc(appVersion);

    content.innerHTML = `
  <div class="about-content">
    <p class="about-title">
      <strong>${UIKit.esc(UIKit.t("about.title"))}</strong>
      <span class="about-version">v ${safeVersion}</span>
    </p>

    <p class="about-desc">${UIKit.esc(UIKit.t("about.description"))}</p>

    <div class="contact-grid-container">
      <button type="button" id="aboutShareBtn" class="contact-box-item">
        <span>🔗 ${UIKit.esc(UIKit.t("common.share"))}</span>
      </button>
      <a href="${safeUrl}" target="_blank" rel="noopener" class="contact-box-item">
        <span>🌐 ${UIKit.esc(UIKit.t("about.website"))}</span>
      </a>
    </div>

    <div class="about-stats">
      ${stats
        .map(
          ([key, n]) => `
        <div class="about-stat">
          <span>${UIKit.esc(UIKit.t(key))}</span>
          <strong>${n}</strong>
        </div>`,
        )
        .join("")}
    </div>

    <p class="about-credits-line">
      <span>${UIKit.esc(UIKit.t("about.credits_translations"))}</span>
      <a href="https://quran.ksu.edu.sa/" target="_blank" rel="noopener">Quran.ksu.edu.sa</a>
      · <span>${UIKit.esc(UIKit.t("about.credits_tajweed"))}</span>
      <a href="https://qul.tarteel.ai/" target="_blank" rel="noopener">Tarteel.ai</a>
      · <span>${UIKit.esc(UIKit.t("about.credits_audio"))}</span>
      <a href="https://everyayah.com" target="_blank" rel="noopener">EveryAyah.com</a>
      · <span>${UIKit.esc(UIKit.t("about.credits_ai"))}</span>
      <a href="https://quranlab.ai/" target="_blank" rel="noopener">QuranLab.ai</a>
    </p>

    <p class="about-footer">
      ${UIKit.esc(UIKit.t("about.copyright"))}<br>
      <a class="about-mail" href="mailto:zdig1.0@gmail.com?subject=holy%20quran&body=App%20Version:%20${encodeURIComponent(appVersion)}%0A---%0A%0A">📧 GDZ 🍉</a>
    </p>
  </div>`;

    content.querySelector("#aboutShareBtn")?.addEventListener("click", () => this._shareApp());
  }

  async _shareApp() {
    const app = window.quranApp;
    const appName = UIKit.t("about.title");
    const message = `📖 ${appName}\n${UIKit.t("about.description")}\n`;
    const toast = (key) => app?.showToast(UIKit.t(key));

    const result = await UIKit.share({
      title: appName,
      text: message,
      url: APP_URL,
      chooserTitle: UIKit.t("common.share"),
    });

    if (result === "ok") return toast("toasts.share_ok");
    if (result === "fail") return toast("toasts.share_fail");
    if (result !== "unsupported") return;

    if (await UIKit.copy(APP_URL)) toast("toasts.link_copied");
    else UIKit.prompt(UIKit.t("about.website"), APP_URL);
  }
}

// ---------- Instance globale ----------

window.overlayManager = new OverlayManager();