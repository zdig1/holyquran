// ============================================================
//  FICHIER : carte-versets.js
//  Rôle : lecture et rendu des versets (QuranReader)
// ============================================================

// ---------- Constantes ----------

const BASMALA_TEXT = "بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ";
const NO_BASMALA_SURAHS = new Set([1, 9]);

const VERSE_AUDIO_ICONS = {
  play: '<svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor" aria-hidden="true"><polygon points="8 6 18 12 8 18"/></svg>',
  pause:
    '<svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor" aria-hidden="true"><rect x="7" y="6" width="3" height="12"/><rect x="14" y="6" width="3" height="12"/></svg>',
};
const bookmarkIcon = (on) => (on ? "⭐" : "🔖");

// ---------- Constantes Tajweed ----------

const TAJWEED_MARKS = "\\u0610-\\u061A\\u064B-\\u065F\\u0670\\u06D6-\\u06ED";
const TAJWEED_RULE_OPEN = /<rule\s+class=["']?(\w+)["']?\s*>/g;
const TAJWEED_RULE_CLOSE = /<\/rule>/g;
const TAJWEED_MARK_AFTER_CLOSE = new RegExp(`</span>([${TAJWEED_MARKS}]+)`, "g");
const TAJWEED_MARK_BETWEEN = new RegExp(`</span><span class="([^"]+)">([${TAJWEED_MARKS}]+)`, "g");

// ============================================================
//  CLASSE : QuranReader — rendu des versets, navigation, tajweed
// ============================================================

class QuranReader {
  // ---------- Constructeur ----------

  constructor() {
    this.ayat = null;
    this.ayatBySourate = new Map();
    this.isLoaded = false;

    this.currentSourate = 1;
    this.currentAya = 1;
    this._surahPositions = new Map();
    this.RENDER_BATCH_SIZE = 20;
    this._renderedCount = 0;
    this._currentSourateVerses = [];

    this._scrollEl = null;
    this._observer = null;
    this._removeSwipe = null;
    this._removeFooterNav = null;
    this._removeScrollTop = null;
    this._removeScrollTracking = null;
    this._languageChangedHandler = null;
    this._audioSyncHandler = null;
    this._audioActiveKey = null;
    this._lastPlayingKey = null;
    this.ARABIC_VERSE_LABEL = "آية";

    this._cache = new Map();
    this._loadSeq = 0;
    this._loadPromise = null;
    this._loadKey = null;

    this._surahNamesCache = null;
    this._surahNamesLang = null;
    this._namesPending = null;

    this._markers = null;
    this._markersData = null;
  }

  // ---------- Chargement des données ----------

  _fetchJSON(name) {
    return window.quranDataSource.loadJSON(`data/${name}.json`);
  }

  _cached(key, factory) {
    if (!this._cache.has(key)) {
      this._cache.set(
        key,
        factory().catch((err) => {
          this._cache.delete(key);
          throw err;
        }),
      );
    }
    return this._cache.get(key);
  }

  _textMap(name) {
    return this._cached(name, async () => {
      const map = new Map();
      for (const v of await this._fetchJSON(name)) map.set(`${v.s}:${v.a}`, v.t);
      return map;
    });
  }

  getTextMap(name) {
    return this._textMap(name).catch(() => new Map());
  }

  async load(traductions = null, tafsirs = null) {
    const app = window.quranApp;
    const allTrads = traductions ?? app?.getSetting?.("traductions") ?? [];
    const tradList = allTrads.filter((c) => !UIKit.isPhonetic(c));
    const tafsirList = tafsirs ?? app?.getSetting?.("tafsirs") ?? [];
    const wantPhon = app?.getSetting?.("affichage.phonetique") === true;
    const phonCodes = wantPhon ? app?.getSetting?.("affichage.phonetiqueCodes") || ["en_transliteration"] : [];

    const key = JSON.stringify({ tradList, tafsirList, wantPhon, phonCodes });
    if (this._loadPromise && this._loadKey === key) return this._loadPromise;

    const promise = this._doLoad(tradList, tafsirList, wantPhon, phonCodes).finally(() => {
      if (this._loadPromise === promise) {
        this._loadPromise = null;
        this._loadKey = null;
      }
    });
    this._loadKey = key;
    this._loadPromise = promise;
    return promise;
  }

  async _loadMaps(codes) {
    const results = await Promise.all(
      codes.map((code) =>
        this._textMap(code)
          .then((map) => ({ code, map }))
          .catch(() => null),
      ),
    );
    return results.filter(Boolean);
  }

  async _doLoad(tradList, tafsirList, wantPhon, phonCodes) {
    const seq = ++this._loadSeq;

    const [phons, ayatAr, trads, tafsirs, tajMap] = await Promise.all([
      wantPhon && phonCodes.length ? this._loadMaps(phonCodes) : [],
      this._cached("ar_aya", () => this._fetchJSON("ar_aya")),
      this._loadMaps(tradList),
      this._loadMaps(tafsirList),
      this._textMap("hafs-tajweed").catch(() => null),
    ]);

    if (seq !== this._loadSeq) return this.ayat || [];

    const pick = (list, k) => list.map(({ code, map }) => ({ code, text: map.get(k) || null })).filter((x) => x.text);

    this.ayat = ayatAr.map((v) => {
      const k = `${v.s}:${v.a}`;
      return {
        ...v,
        trads: pick(trads, k),
        tafsirs: pick(tafsirs, k),
        phons: pick(phons, k),
        tj: tajMap?.get(k) || null,
      };
    });

    this._buildSourateIndex();
    this.isLoaded = true;
    emit(APP_EVENTS.dataReloaded);
    return this.ayat;
  }

  // ---------- Index des sourates ----------

  _buildSourateIndex() {
    this.ayatBySourate.clear();
    for (const verset of this.ayat) {
      if (!this.ayatBySourate.has(verset.s)) this.ayatBySourate.set(verset.s, []);
      this.ayatBySourate.get(verset.s).push(verset);
    }
  }

  getSourateVerses(sourate) {
    return this.ayatBySourate.get(sourate) || [];
  }

  // ---------- Tajweed ----------

  tajweedToHtml(raw) {
    return String(raw)
      // neutralise toute balise autre que <rule class="x"> / </rule>
      .replace(/<(?!\/rule>|rule\s+class=["']?\w+["']?\s*>)/gi, "&lt;")
      .replace(TAJWEED_RULE_OPEN, '<span class="tj-$1">')
      .replace(TAJWEED_RULE_CLOSE, "</span>")
      .replace(TAJWEED_MARK_AFTER_CLOSE, "$1</span>")
      .replace(TAJWEED_MARK_BETWEEN, '$2</span><span class="$1">');
  }
  // ---------- Toast Tajweed (survol desktop + appui mobile) ----------

  _attachTajweedToast(container) {
    if (!container || !window.quranApp?.showToast) return;

    const show = (name) => {
      if (name) window.quranApp.showToast(name, 1000);
    };

    container.querySelectorAll('[class^="tj-"]').forEach((span) => {
      const cls = [...span.classList].find((c) => c.startsWith("tj-"));
      if (!cls) return;
      const ruleKey = cls.replace("tj-", "");
      const ruleName = UIKit.t("tajweed." + ruleKey);
      if (!ruleName || ruleName === "tajweed." + ruleKey) return;

      // Desktop : survol
      span.addEventListener("mouseenter", () => show(ruleName));

      // Mobile : appui
      span.addEventListener("touchstart", () => show(ruleName), { passive: true });
    });
  }

  verseOriginContent(verset, settings) {
    const tj = verset.tj?.trim();
    if (settings.tajweed === true && tj) {
      return { html: `${this.tajweedToHtml(UIKit.stripTrailingAyahNumber(tj))} ﴿${verset.a}﴾` };
    }
    return { text: `${UIKit.stripTrailingAyahNumber(verset.t)} ﴿${verset.a}﴾` };
  }

  renderOrigin(el, verset, settings) {
    const { html, text } = this.verseOriginContent(verset, settings);
    if (html !== undefined) el.innerHTML = html;
    else el.textContent = text;
    return el;
  }

  // ---------- Noms de sourates ----------

  _surahMeta(id) {
    return window.quranCalculator?.getSurah(id) || null;
  }

  _setSurahNames(names, lang) {
    this._surahNamesCache = names;
    this._surahNamesLang = lang;
    this._namesPending = null;
    return names;
  }

  async _loadSurahNames(lang) {
    const hasSurahs = (d) => d?.surahs && Object.keys(d.surahs).length > 0;

    let data = null;
    try {
      data = await window.quranDataSource.loadJSON(`lang/lang_${lang}.json`);
    } catch {
      /* repli ci-dessous */
    }
    if (hasSurahs(data)) return this._setSurahNames(data.surahs, lang);

    if ((data?.dir || "rtl") === "ltr") {
      try {
        const en = await window.quranDataSource.loadJSON("lang/lang_en.json");
        if (hasSurahs(en)) return this._setSurahNames(en.surahs, "en");
      } catch {
        /* repli sur l'anglais */
      }
    }

    return this._setSurahNames(null, lang);
  }

  async ensureSurahNames() {
    const lang = window.quranApp?.getSetting?.("langue") || "ar";

    if (lang === "ar") {
      if (this._surahNamesLang === "ar" && this._surahNamesCache === null) return null;
      return this._setSurahNames(null, "ar");
    }
    if (this._surahNamesLang === lang && this._surahNamesCache) return this._surahNamesCache;

    if (this._namesPending?.lang !== lang) {
      this._namesPending = { lang, promise: this._loadSurahNames(lang) };
    }
    return this._namesPending.promise;
  }

  _uiLang() {
    return window.quranApp?.getSetting?.("langue") || "ar";
  }

  getSurahName(id) {
    const arabic = this._surahMeta(id)?.name || "";
    if (this._uiLang() === "ar") return arabic;
    return this._surahNamesCache?.[String(id)]?.latin || arabic;
  }

  getSurahMeaning(id) {
    if (this._uiLang() === "ar") return "";
    return this._surahNamesCache?.[String(id)]?.sens || "";
  }

  // ---------- Cycle de vie ----------

  async init(startPosition = { sourate: 1, aya: 1 }) {
    this.destroy();

    const app = window.quranApp;
    await this.load(app?.getSetting?.("traductions") || [], app?.getSetting?.("tafsirs") || []);
    await this.ensureSurahNames();

    this._scrollEl = document.getElementById("versesScroll");
    this.goToVerse(startPosition.sourate, startPosition.aya, { scrollToAya: true, forceRender: true });
    this._setupSwipeNavigation();
    this._setupFooterNavigation();
    this._setupScrollTopButton();
    this._setupScrollTracking();
    this._setupAudioSyncListener();

    this._languageChangedHandler = async () => {
      await this.ensureSurahNames();
      this._updateHeader();
      this.refresh();
    };
    window.addEventListener(APP_EVENTS.languageChanged, this._languageChangedHandler);
  }

  destroy() {
    this._teardownObserver();
    this._removeScrollTracking?.();
    this._removeScrollTracking = null;
    this._removeSwipe?.();
    this._removeSwipe = null;
    this._removeFooterNav?.();
    this._removeFooterNav = null;
    this._removeScrollTop?.();
    this._removeScrollTop = null;

    if (this._languageChangedHandler) {
      window.removeEventListener(APP_EVENTS.languageChanged, this._languageChangedHandler);
      this._languageChangedHandler = null;
    }
    if (this._audioSyncHandler) {
      window.removeEventListener(APP_EVENTS.audioStateChanged, this._audioSyncHandler);
      this._audioSyncHandler = null;
    }

    this._cache.clear();
    this._markers = null;
    this._markersData = null;
    this._lastPlayingKey = null;
  }

  // ---------- Navigation ----------

  getCurrentPosition() {
    return { sourate: this.currentSourate, aya: this.currentAya };
  }

  goToVerse(sourate, aya, opts = {}) {
    const s = parseInt(sourate, 10);
    if (isNaN(s) || s < 1 || s > 114) return;

    const versesChanged = s !== this.currentSourate;
    if (versesChanged) this._surahPositions.set(this.currentSourate, this.currentAya);

    this.currentSourate = s;
    if (versesChanged && opts.restore) {
      this.currentAya = this._surahPositions.get(s) || parseInt(aya, 10) || 1;
    } else {
      this.currentAya = parseInt(aya, 10) || 1;
    }

    if (versesChanged || opts.forceRender) {
      this._renderSourate(s, { scrollToAya: opts.scrollToAya, targetAya: this.currentAya });
    } else if (opts.scrollToAya) {
      this._scrollToAya(this.currentAya);
    }

    this._updateHeader();
    emit(APP_EVENTS.positionChanged, { sourate: this.currentSourate, aya: this.currentAya });
  }

  _goToNeighbourSourate(delta) {
    const target = this.currentSourate + delta;
    if (target < 1 || target > 114) return;
    this.goToVerse(target, null, { scrollToAya: true, forceRender: true, restore: true });
  }

  goToNextSourate() {
    this._goToNeighbourSourate(1);
  }

  goToPrevSourate() {
    this._goToNeighbourSourate(-1);
  }

  refresh() {
    if (!this._scrollEl) return;
    const aya = this._getTopVisibleAya() || this.currentAya;
    this._renderSourate(this.currentSourate, { scrollToAya: true, targetAya: aya });
  }

  // ---------- Rendu des cartes verset ----------

  _renderSourate(sourate, opts = {}) {
    if (!this._scrollEl) return;

    this._scrollEl.style.scrollBehavior = "auto";
    this._teardownObserver();
    this._currentSourateVerses = this.getSourateVerses(sourate);
    this._renderedCount = 0;
    this._lastPlayingKey = null;
    this._scrollEl.replaceChildren();

    if (!NO_BASMALA_SURAHS.has(sourate)) this._scrollEl.appendChild(this._createBasmala());

    this._setupObserver();
    this._renderNextBatch();

    if (opts.scrollToAya) requestAnimationFrame(() => this._scrollToAya(opts.targetAya || 1));
    else this._scrollEl.scrollTop = 0;

    requestAnimationFrame(() => {
      if (this._scrollEl) this._scrollEl.style.scrollBehavior = "";
    });
  }

  _createBasmala() {
    const el = UIKit.el("div", "basmala-block", BASMALA_TEXT);
    el.setAttribute("dir", "rtl");
    el.setAttribute("lang", "ar");
    return el;
  }

  _renderNextBatch() {
    const start = this._renderedCount;
    const end = Math.min(start + this.RENDER_BATCH_SIZE, this._currentSourateVerses.length);
    if (start >= end) return;

    const fragment = document.createDocumentFragment();
    for (let i = start; i < end; i++) {
      const verset = this._currentSourateVerses[i];
      this._getContextualNotification(verset.s, verset.a)?.forEach(({ type, label }) => {
        fragment.appendChild(UIKit.el("div", `verse-notification verse-notification-${type}`, label));
      });
      fragment.appendChild(this._createVerseCard(verset));
    }

    this._reapplyActiveVerse(fragment);
    this._syncVersePlayButtons(fragment);

    this._scrollEl.appendChild(fragment);
    this._renderedCount = end;
    this._attachSentinel();
  }

  _attachSentinel() {
    const old = this._scrollEl.querySelector(".render-sentinel");
    if (old) {
      this._observer?.unobserve(old);
      old.remove();
    }
    if (this._renderedCount >= this._currentSourateVerses.length) return;

    const sentinel = UIKit.el("div", "render-sentinel");
    this._scrollEl.appendChild(sentinel);
    this._observer?.observe(sentinel);
  }

  _setupObserver() {
    this._teardownObserver();
    this._observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) this._renderNextBatch();
      },
      { root: this._scrollEl, rootMargin: "600px" },
    );
  }

  _teardownObserver() {
    this._observer?.disconnect();
    this._observer = null;
  }
  _getVerseBookmarkState(s, a) {
    const app = window.quranApp;
    const khatmaBm = app?.getKhatmaBookmark?.();
    const isKhatma = Boolean(khatmaBm && khatmaBm.sourate === s && khatmaBm.aya === a);
    const isBookmarked = Boolean(app?.isVerseBookmarked?.(s, a));
    const icon = isKhatma ? "🏴" : bookmarkIcon(isBookmarked);
    return { isKhatma, isBookmarked, icon };
  }
  _createVerseCard(verset) {
    const app = window.quranApp;
    const settings = app?.settings?.affichage || {};

    const card = UIKit.el("div", "verse-card");
    card.dataset.sourate = verset.s;
    card.dataset.aya = verset.a;
    card.id = `verse-${verset.s}-${verset.a}`;

    const header = UIKit.el("div", "verse-header");

    // --- Gauche : 📖 🔗 ▶ ---
    const actions = this._createVerseActions(verset);
    actions.classList.add("verse-actions--top");
    header.appendChild(actions);

    // --- Droite : 🔖 + badge (badge inchangé, suit le dir de la langue) ---
    const rightGroup = UIKit.el("div", "verse-right-group");

    const { isKhatma, isBookmarked, icon } = this._getVerseBookmarkState(verset.s, verset.a);
    const bookmarkBtn = this._actionButton(
      "verse-bookmark-btn" + (isKhatma ? " is-khatma active-state" : isBookmarked ? " active-state" : ""),
      icon,
      "verse.bookmark_aria",
      () => {
        window.overlayManager?.showBookmarks({ sourate: verset.s, aya: verset.a });
      },
    );

    this._attachBookmarkLongPress(bookmarkBtn, verset);
    rightGroup.appendChild(bookmarkBtn);

    // Badge : code existant conservé tel quel
    const badge = UIKit.el("span", "verse-badge");
    if (UIKit.isRTL()) {
      badge.setAttribute("dir", "rtl");
      badge.innerHTML = `<bdi>${verset.s}</bdi>:<bdi>${verset.a}</bdi>`;   // 255:2
    } else {
      badge.setAttribute("dir", "ltr");
      badge.textContent = `${verset.s}:${verset.a}`;                        // 2:255
    }
    rightGroup.appendChild(badge);

    header.appendChild(rightGroup);
    card.appendChild(header);



    if (settings.origine !== false) {
      const origine = UIKit.el("div", "verse-origine");
      this.renderOrigin(origine, verset, settings);
      card.appendChild(origine);
    }

    if (settings.phonetique === true && verset.phons?.length) {
      const multiple = verset.phons.length > 1;
      verset.phons.forEach(({ code, text }) => {
        const phon = UIKit.el("div", "verse-phonetique", text);
        phon.setAttribute("dir", "ltr");

        const src = multiple ? app?.getTranslationLabel?.(code) : null;
        if (src) phon.appendChild(UIKit.el("div", "verse-phonetique-source", `(${src})`));
        card.appendChild(phon);
      });
    }

    verset.trads?.forEach(({ code, text }) => {
      const dir = UIKit.isRtlLang(code) ? "rtl" : "ltr";
      const trad = UIKit.el("div", "verse-traduction", text);
      trad.setAttribute("dir", dir);
      card.appendChild(trad);

      const source = app?.getTranslationLabel?.(code);
      if (source) {
        const sourceEl = UIKit.el("div", "verse-traduction-source", `— ${source}`);
        sourceEl.setAttribute("dir", dir);
        card.appendChild(sourceEl);
      }
    });

    requestAnimationFrame(() => this._attachTajweedToast(card));

    return card;
  }

  // ---------- Interactions verset ----------

  _actionButton(className, icon, ariaKey, onClick) {
    const btn = UIKit.el("button", `action-icon ${className}`);
    btn.type = "button";
    if (icon.trimStart().startsWith("<svg")) btn.innerHTML = icon;
    else btn.textContent = icon;
    btn.setAttribute("aria-label", UIKit.t(ariaKey));
    btn.addEventListener("click", onClick);
    return btn;
  }

  _createVerseActions(verset) {
    const app = window.quranApp;
    const actions = UIKit.el("div", "verse-actions");

    // 1. Tafsir  📖
    const hasTafsir = verset.tafsirs?.length > 0;
    actions.appendChild(
      this._actionButton(
        "verse-tafsir-btn" + (hasTafsir ? "" : " disabled"),
        "📖",
        "verse.tafsir_aria",
        () => {
          if (!hasTafsir) {
            app?.showToast(UIKit.t("verse.no_tafsir"));
            return;
          }
          window.overlayManager?.showTafsirDialog?.(verset);
        },
      ),
    );

    // 2. Partage  🔗
    actions.appendChild(
      this._actionButton("verse-share-btn", "🔗", "common.share", () =>
        this._showShareMenu(verset),
      ),
    );
    // 4. Réciter  🎙
    actions.appendChild(
      this._actionButton("verse-recite-btn", "🎤", "verse.recite_aria", () =>
        window.recite?.startVerse(verset.s, verset.a),
      ),
    );
    // 3. Audio  ▶
    const audioBtn = this._actionButton(
      "verse-audio-btn",
      VERSE_AUDIO_ICONS.play,
      "verse.listen_aria",
      () => {
        const p = window.quranAudio;
        if (!p) return;
        const isThisVerse = p.currentSurah === verset.s && p.currentAyah === verset.a;
        if (isThisVerse && p.isPlaying) p.pause();
        else if (isThisVerse && !p.isStopped) p.togglePlay();
        else p.playSingle(verset.s, verset.a);
      },
    );
    audioBtn.dataset.sourate = verset.s;
    audioBtn.dataset.aya = verset.a;
    actions.appendChild(audioBtn);

    return actions;
  }

  _attachBookmarkLongPress(btn, verset) {
    const app = window.quranApp;
    const LONG_PRESS_MS = 500;
    const MOVE_TOLERANCE = 10;

    let timer = null;
    let startX = 0;
    let startY = 0;
    let fired = false;

    const cancel = () => {
      clearTimeout(timer);
      timer = null;
      btn.classList.remove("long-pressing");
    };

    const onDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      fired = false;
      startX = e.clientX;
      startY = e.clientY;
      btn.classList.add("long-pressing");
      timer = setTimeout(() => {
        fired = true;
        btn.classList.remove("long-pressing");
        navigator.vibrate?.(20);

        if (app?.isVerseBookmarked?.(verset.s, verset.a)) {
          window.overlayManager?.showBookmarks({ sourate: verset.s, aya: verset.a });
          return;
        }

        app?.addBookmark?.({
          id: `bookmark_${verset.s}_${verset.a}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          sourate: verset.s,
          aya: verset.a,
          userNote: null,
          lastModified: new Date().toISOString(),
        });
        app?.showToast?.(UIKit.t("toasts.bookmark_added"));
      }, LONG_PRESS_MS);
    };
    const onMove = (e) => {
      if (!timer) return;
      if (Math.abs(e.clientX - startX) > MOVE_TOLERANCE || Math.abs(e.clientY - startY) > MOVE_TOLERANCE) {
        cancel();
      }
    };

    const onUp = () => {
      if (fired) {
        btn.addEventListener(
          "click",
          (ev) => {
            ev.stopPropagation();
            ev.preventDefault();
          },
          { once: true, capture: true },
        );
      }
      cancel();
    };

    btn.addEventListener("pointerdown", onDown);
    btn.addEventListener("pointermove", onMove);
    btn.addEventListener("pointerup", onUp);
    btn.addEventListener("pointercancel", cancel);
    btn.addEventListener("pointerleave", cancel);
  }

  _showShareMenu(verset) {
    const surahNum = verset.s;
    const surahName = this.getSurahName(surahNum);
    const ref = `\n\n(${surahNum}:${verset.a})`;
    const app = window.quranApp;

    const options = [{ label: "📜 " + UIKit.t("verse.copy_original"), text: UIKit.stripTrailingAyahNumber(verset.t) + ref }];
    verset.trads?.forEach(({ code, text }) => {
      options.push({ label: "📚 " + (app?.getTranslationLabel?.(code) || code), text: text + ref });
    });

    const box = UIKit.miniOverlay("shareMenuOverlay");
    box.body.replaceChildren();
    options.forEach((opt) => {
      box.body.appendChild(
        UIKit.optionRow(opt.label, {
          className: "copy-menu-row",
          onClick: async () => {
            box.close();

            const result = await UIKit.share({
              title: `${surahNum}. ${surahName} (${surahNum}:${verset.a})`,
              subject: `${surahNum}. ${surahName}`,
              text: opt.text,
            });
            if (result !== "unsupported") return;

            const ok = await UIKit.copy(opt.text);
            app?.showToast(UIKit.t(ok ? "toasts.copied" : "toasts.copy_failed"));
          },
        }),
      );
    });

    box.open(UIKit.t("common.share"));
  }

  // ---------- Synchronisation des boutons ----------

  syncBookmarkButtons(positions = null) {
    const app = window.quranApp;
    if (!app || !this._scrollEl) return;

    const updateCard = (card) => {
      const btn = card.querySelector(".verse-bookmark-btn");
      if (!btn) return;
      const s = Number(card.dataset.sourate);
      const a = Number(card.dataset.aya);
      const { isKhatma, isBookmarked, icon } = this._getVerseBookmarkState(s, a);
      btn.textContent = icon;
      btn.classList.toggle("is-khatma", isKhatma);
      btn.classList.toggle("active-state", isKhatma || isBookmarked);
    };

    if (Array.isArray(positions)) {
      for (const { s, a } of positions) {
        const card = this._scrollEl.querySelector(`.verse-card[data-sourate="${s}"][data-aya="${a}"]`);
        if (card) updateCard(card);
      }
      return;
    }

    this._scrollEl.querySelectorAll(".verse-card").forEach(updateCard);
  }

  _syncVersePlayButtons(root = this._scrollEl) {
    if (!root) return;
    const p = window.quranAudio;
    const isPlaying = !!p?.isPlaying;

    const applyTo = (btn, active) => {
      btn.innerHTML = active ? VERSE_AUDIO_ICONS.pause : VERSE_AUDIO_ICONS.play;
      btn.classList.toggle("playing", active);
      btn.closest(".verse-card")?.classList.toggle("playing", active);
    };

    if (root !== this._scrollEl) {
      root.querySelectorAll(".verse-audio-btn").forEach((btn) => {
        const active =
          isPlaying &&
          parseInt(btn.dataset.sourate, 10) === p.currentSurah &&
          parseInt(btn.dataset.aya, 10) === p.currentAyah;
        applyTo(btn, active);
      });
      return;
    }

    const newKey = isPlaying ? `${p.currentSurah}:${p.currentAyah}` : null;
    if (newKey === this._lastPlayingKey) return;

    const updateOne = (key, playing) => {
      if (!key) return;
      const [s, a] = key.split(":");
      const btn = this._scrollEl.querySelector(`.verse-audio-btn[data-sourate="${s}"][data-aya="${a}"]`);
      if (btn) applyTo(btn, playing);
    };

    if (this._lastPlayingKey && this._lastPlayingKey !== newKey) updateOne(this._lastPlayingKey, false);
    if (newKey) updateOne(newKey, true);

    this._lastPlayingKey = newKey;
  }

  _setupAudioSyncListener() {
    if (this._audioSyncHandler) return;
    this._audioSyncHandler = () => this._syncVersePlayButtons();
    window.addEventListener(APP_EVENTS.audioStateChanged, this._audioSyncHandler);
  }

  // ---------- Surlignage du verset actif ----------

  _activeVerseEl() {
    if (!this._audioActiveKey) return null;
    const [s, a] = this._audioActiveKey.split(":");
    return document.getElementById(`verse-${s}-${a}`);
  }

  setActiveVerse(sourate, aya) {
    this.clearActiveVerse();
    this._audioActiveKey = `${sourate}:${aya}`;
    document.getElementById(`verse-${sourate}-${aya}`)?.classList.add("active");
  }

  _reapplyActiveVerse(root = null) {
    if (!this._audioActiveKey) return;
    const [s, a] = this._audioActiveKey.split(":");
    const el = root
      ? root.querySelector(`#verse-${s}-${a}`)
      : document.getElementById(`verse-${s}-${a}`);
    el?.classList.add("active");
  }

  clearActiveVerse() {
    this._activeVerseEl()?.classList.remove("active");
    this._audioActiveKey = null;
  }

  // ---------- Défilement vers un verset ----------

  _getTopVisibleAya() {
    if (!this._scrollEl) return null;
    const cards = this._scrollEl.querySelectorAll(".verse-card");
    if (!cards.length) return null;

    const top = this._scrollEl.getBoundingClientRect().top + parseFloat(getComputedStyle(this._scrollEl).paddingTop);
    let lo = 0;
    let hi = cards.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cards[mid].getBoundingClientRect().bottom > top) hi = mid;
      else lo = mid + 1;
    }
    return parseInt(cards[lo].dataset.aya, 10) || null;
  }

  _setupScrollTopButton() {
    const btn = document.getElementById("scrollToTopBtn");
    const el = this._scrollEl;
    if (!btn || !el) return;

    const onClick = () => {
      this.ensureVerseRendered(this.currentSourate, 1);
      const firstVerse = document.getElementById(`verse-${this.currentSourate}-1`);

      if (firstVerse) {
        const basmala = el.querySelector(".basmala-block");
        if (basmala) {
          basmala.scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
          firstVerse.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      } else {
        el.scrollTo({ top: 0, behavior: "smooth" });
      }

      this.currentAya = 1;
      emit(APP_EVENTS.readingPositionChanged, {
        sourate: this.currentSourate,
        aya: 1,
      });
    };

    const updateDisabled = () => {
      const atTop = el.scrollTop <= 4;
      btn.classList.toggle("is-disabled", atTop);
      btn.setAttribute("aria-disabled", atTop ? "true" : "false");
    };

    btn.addEventListener("click", onClick);
    el.addEventListener("scroll", updateDisabled, { passive: true });
    updateDisabled();

    this._removeScrollTop = () => {
      btn.removeEventListener("click", onClick);
      el.removeEventListener("scroll", updateDisabled, { passive: true });
    };
  }

  ensureVerseRendered(sourate, aya) {
    if (sourate !== this.currentSourate) return false;
    if (!this._currentSourateVerses.length) return false;
    const id = `verse-${sourate}-${aya}`;
    if (document.getElementById(id)) return true;

    while (this._renderedCount < this._currentSourateVerses.length) {
      this._renderNextBatch();
      if (document.getElementById(id)) return true;
    }
    return false;
  }

  scrollToVerse(sourate, aya, smooth = true) {
    const scroll = () => {
      this.ensureVerseRendered(sourate, aya);
      document.getElementById(`verse-${sourate}-${aya}`)?.scrollIntoView({
        behavior: smooth ? "smooth" : "auto",
        block: "start",
      });
    };

    if (sourate !== this.currentSourate) {
      window.quranApp?.goToVerse(sourate, aya, { forceRender: true });
      requestAnimationFrame(scroll);
    } else {
      scroll();
    }
  }

  _scrollToAya(aya) {
    if (!this._scrollEl) return;
    if (aya === 1 || !this._currentSourateVerses.length) {
      this._scrollEl.scrollTop = 0;
      return;
    }

    this.ensureVerseRendered(this.currentSourate, aya);
    const el = document.getElementById(`verse-${this.currentSourate}-${aya}`);
    if (!el) {
      this._scrollEl.scrollTop = 0;
      return;
    }

    let target = el;
    while (target.previousElementSibling?.classList.contains("verse-notification")) {
      target = target.previousElementSibling;
    }
    target.scrollIntoView({ behavior: "auto", block: "start" });
  }

  // ---------- En-tête + footer ----------

  _updateHeader() {
    const s = this.currentSourate;
    const surah = this._surahMeta(s);
    if (!surah) return;

    const arEl = document.getElementById("headerTitleAr");
    if (arEl) arEl.textContent = `${s}. ${surah.name} - ${surah.verses_count || 0} ${this.ARABIC_VERSE_LABEL}`;

    const trEl = document.getElementById("headerTitleTr");
    if (trEl) {
      const entry = this._uiLang() !== "ar" ? this._surahNamesCache?.[String(s)] : null;
      if (entry?.latin) {
        trEl.textContent = `${s}. ${entry.latin}${entry.sens ? ` (${entry.sens})` : ""}`;
        trEl.classList.remove("hidden");
      } else {
        trEl.textContent = "";
        trEl.classList.add("hidden");
      }
    }

    const setNav = (btnId, labelId, arrowId, targetId, arrowSymbol) => {
      const btn = document.getElementById(btnId);
      const label = document.getElementById(labelId);
      const arrow = document.getElementById(arrowId);
      if (!btn || !label) return;

      const target = targetId >= 1 && targetId <= 114 ? this._surahMeta(targetId) : null;
      label.textContent = target ? `${target.s_id}. ${this.getSurahName(target.s_id)}` : "—";
      if (arrow) arrow.textContent = arrowSymbol;
      btn.disabled = !target;
    };

    setNav("prevSurahBtn", "prevSurahLabel", "prevSurahArrow", s - 1, "→");
    setNav("nextSurahBtn", "nextSurahLabel", "nextSurahArrow", s + 1, "←");

    // Après An-Nâs : le bouton « suivant » ouvre le du'a de fin de khatma
    const nextBtn = document.getElementById("nextSurahBtn");
    if (nextBtn) {
      const isLast = s === 114;
      nextBtn.classList.toggle("is-khatm", isLast);
      if (isLast) {
        nextBtn.disabled = false;
        document.getElementById("nextSurahLabel").textContent = UIKit.t("khatm.button");
        document.getElementById("nextSurahArrow").textContent = "🤲";
      }
      nextBtn.setAttribute("aria-label", UIKit.t(isLast ? "khatm.button" : "footer.next_surah"));
    }
  }

  _setupFooterNavigation() {
    const prevBtn = document.getElementById("prevSurahBtn");
    const nextBtn = document.getElementById("nextSurahBtn");
    const onPrev = () => this.goToPrevSourate();
    const onNext = () => nextBtn?.classList.contains("is-khatm") ? this._showKhatmDua() : this.goToNextSourate();
    prevBtn?.addEventListener("click", onPrev);
    nextBtn?.addEventListener("click", onNext);

    this._removeFooterNav = () => {
      prevBtn?.removeEventListener("click", onPrev);
      nextBtn?.removeEventListener("click", onNext);
    };
  }

  // Du'a de fin de khatma (texte dans la section « khatm » des fichiers de langue)
  _showKhatmDua() {
    const box = UIKit.miniOverlay("khatmOverlay");
    const text = UIKit.el("div", "khatm-dua", UIKit.t("khatm.text"));
    text.dir = UIKit.isRTL() ? "rtl" : "ltr";
    if (this._uiLang() === "ar") text.classList.add("khatm-dua-ar");
    box.body.replaceChildren(text);
    box.open(UIKit.t("khatm.title"));
  }

  // ---------- Swipe ----------
  _setupSwipeNavigation() {
    const el = this._scrollEl;
    if (!el) return;
    this._removeSwipe?.();
    this._removeSwipe = UIKit.onSwipe(el, {
      onNext: () => this.goToNextSourate(),
      onPrev: () => this.goToPrevSourate(),
    });
  }

  // ---------- Suivi de la position de lecture ----------

  _setupScrollTracking() {
    const el = this._scrollEl;
    if (!el) return;

    let timer = null;
    const onScroll = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        this._trackReadingPosition();
      }, 300);
    };

    el.addEventListener("scroll", onScroll, { passive: true });
    this._removeScrollTracking = () => {
      clearTimeout(timer);
      el.removeEventListener("scroll", onScroll, { passive: true });
    };
  }

  _trackReadingPosition() {
    if (window.quranAudio?.isPlaying) return;
    if (this._audioActiveKey) return;
    const aya = this._getTopVisibleAya();
    if (!aya || aya === this.currentAya) return;
    this.currentAya = aya;
    emit(APP_EVENTS.readingPositionChanged, { sourate: this.currentSourate, aya });
  }

  // ---------- Marqueurs contextuels (juz / hizb / sajda) ----------

  _getMarkers() {
    const data = window.quranCalculator?.data;
    if (!data) return null;
    if (this._markers && this._markersData === data) return this._markers;

    const markers = new Map();
    const mark = (list, field, valueOf) => {
      (list || []).forEach((x) => {
        const key = `${x.s_id}:${x.aya}`;
        const entry = markers.get(key) || {};
        entry[field] = valueOf(x);
        markers.set(key, entry);
      });
    };
    mark(data.juz_index, "juz", (x) => x.juz);
    mark(data.hizb_index, "hizb", (x) => x.hizb);
    mark(data.sajda_index, "sajda", () => true);

    this._markers = markers;
    this._markersData = data;
    return markers;
  }

  _getContextualNotification(sId, aya) {
    const m = this._getMarkers()?.get(`${sId}:${aya}`);
    if (!m) return null;
    const labels = [];
    if (m.juz !== undefined) labels.push({ type: "juz", label: "📘 " + UIKit.t("notif.juz", { n: m.juz }) });
    if (m.hizb !== undefined) labels.push({ type: "hizb", label: "📗 " + UIKit.t("notif.hizb", { n: m.hizb }) });
    if (m.sajda) labels.push({ type: "sajda", label: "۩ " + UIKit.t("notif.sajda") });
    return labels.length ? labels : null;
  }
}

// ---------- Instance globale ----------

window.quranReader = new QuranReader();