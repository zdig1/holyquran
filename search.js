// ============================================================
//  FICHIER : search.js
//  Rôle : recherche dans les versets (arabe, traductions, phonétique)
// ============================================================

// Nombre max de traductions gardées sous forme normalisée (limite la mémoire)
const NORM_CACHE_LIMIT = 8;

const SEARCH_MIN_QUERY_LENGTH = 1;

const emptySearch = () => ({ results: [], surasCount: 0, totalMatches: 0 });

// Libellé affiché pour un filtre ("ar", "tr:fr", "phon:xx")
function searchFilterLabel(filter) {
  if (filter === "ar") return UIKit.t("search.filter_arabic");
  const code = filter.split(":")[1];
  const entry = window.quranApp?.translationsIndex?.available?.find((t) => t.code === code);
  return entry?.label || code;
}

// Lignes du menu de filtres (arabe + groupes traductions / phonétique)
function searchFilterNodes(activeFilters, { trads, phonetics }, setFilter) {
  const nodes = [
    UIKit.toggleRow(UIKit.t("search.filter_arabic"), activeFilters.includes("ar"), (checked) =>
      setFilter("ar", checked),
    ),
  ];

  const addGroup = (title, items, prefix) => {
    if (!items.length) return;
    nodes.push(UIKit.el("div", "trad-section-label", title));
    items.forEach((t) => {
      const key = `${prefix}:${t.code}`;
      nodes.push(UIKit.toggleRow(t.label, activeFilters.includes(key), (checked) => setFilter(key, checked)));
    });
  };

  addGroup(`📚 ${UIKit.t("settings.translations")}`, trads, "tr");
  addGroup(`🔤 ${UIKit.t("settings.phonetique")}`, phonetics, "phon");

  if (!trads.length && !phonetics.length) {
    nodes.push(UIKit.el("p", "empty-message", UIKit.t("search.no_local_sources")));
  }
  return nodes;
}

// Bandeau « N résultats dans M sourates »
function searchInfoHtml(total, surasCount) {
  const label = (key) => `<span class="search-stats-label">${UIKit.esc(UIKit.t(key))}</span> `;
  let html = `${label("search.stats_results")}<span class="stat-results">${total}</span> ${label("search.stats_position")}`;
  if (surasCount) {
    html += ` ${label("search.stats_in")}<span class="stat-suras">${surasCount}</span> ${label("search.stats_surahs")}`;
  }
  return html;
}

// ============================================================
//  EXTENSION : OverlayManager — recherche
// ============================================================

Object.assign(OverlayManager.prototype, {

  // ---------- Point d'entrée ----------

  showSearch() {
    if (this._searchCache === undefined) {
      this._searchCache = new Map();
      this._searchCacheLimit = 20;
      this._searchDebounceTimer = null;
      this._searchClearHandler = null;
      this._searchInputHandler = null;
      this._lastSearch = null;
    }
    this._open("search", () => this.renderSearch());
  },

  // ---------- Sources disponibles ----------

  async _localSearchSources() {
    const app = window.quranApp;
    const dm = window.downloadManager;
    if (!app || !dm) return { trads: [], phonetics: [] };
    await dm.init();

    const selTrads = new Set(app.getSetting("traductions") || []);
    const selPhon = new Set(
      app.getSetting("affichage.phonetique") === true ? app.getSetting("affichage.phonetiqueCodes") || [] : [],
    );
    const [trads, phonetics] = await Promise.all([dm.getLocalContents("translation"), dm.getLocalContents("phonetic")]);
    return {
      trads: trads.filter((t) => selTrads.has(t.code)),
      phonetics: phonetics.filter((t) => selPhon.has(t.code)),
    };
  },

  // ---------- Rendu principal ----------

  renderSearch() {
    const container = this.overlays.search?.content;
    if (!container) return;

    if (!this._lastSearch) {
      const defaults = window.quranApp?.getSetting("recherche.filtresParDefaut") || [];
      this._lastSearch = { query: "", scroll: 0, filters: [...defaults] };
    }
    const last = this._lastSearch;

    const input = document.getElementById("searchInput");
    const clearBtn = document.getElementById("clearSearchBtn");
    const wrap = container.querySelector(".search-input-wrap");
    if (!input || !clearBtn || !wrap) return;

    input.placeholder = UIKit.t("search.placeholder");
    if (input.value === "" && last.query) input.value = last.query;

    const { filterBtn, info, results } = this._buildSearchShell(container, wrap);

    // ----- Filtres -----
    const updateFilterBtn = () => {
      const n = last.filters.length;
      let label;
      if (n === 0) label = UIKit.t("search.filter_none");
      else if (n === 1) label = searchFilterLabel(last.filters[0]);
      else label = UIKit.t("search.filter_n_selected", { n });
      filterBtn.innerHTML = `🔍 <span class="filter-label">${UIKit.esc(label)}</span> ▾`;
    };

    const setFilter = (key, on) => {
      last.filters = last.filters.filter((f) => f !== key);
      if (on) last.filters.push(key);
      updateFilterBtn();
      run();
      container.scrollTop = 0;
    };

    const validateFilters = async () => {
      const { trads, phonetics } = await this._localSearchSources();
      const valid = new Set(["ar", ...trads.map((t) => `tr:${t.code}`), ...phonetics.map((t) => `phon:${t.code}`)]);
      last.filters = last.filters.filter((f) => valid.has(f));
    };

    const openFilterMenu = async () => {
      if (filterBtn.disabled) return;
      filterBtn.disabled = true;
      let sources;
      try {
        sources = await this._localSearchSources();
      } finally {
        filterBtn.disabled = false;
      }
      const box = UIKit.miniOverlay("searchFilterOverlay");
      box.body.replaceChildren(...searchFilterNodes(last.filters, sources, setFilter));
      box.open(UIKit.t("search.filter_title"));
    };

    filterBtn.addEventListener("click", openFilterMenu);

    // ----- Exécution de la recherche (anti-race) -----
    let runSeq = 0;
    const run = async () => {
      const seq = ++runSeq;
      const q = input.value.replace(/\s+/g, " ");

      if (q.trim().length < SEARCH_MIN_QUERY_LENGTH) {
        results.replaceChildren();
        info.style.display = "none";
        return;
      }

      if (!last.filters.length) {
        results.replaceChildren(UIKit.el("p", "empty-message", UIKit.t("search.no_filter_selected")));
        info.style.display = "none";
        return;
      }

      const payload = await this._searchVerses(q, last.filters);
      if (seq !== runSeq) return;

      info.innerHTML = searchInfoHtml(payload.totalMatches ?? payload.results.length, payload.surasCount);
      info.style.display = "block";
      this._renderSearchResults(results, payload.results, q);
    };

    // ----- Suivi du scroll + initialisation -----
    const trackScroll = () => {
      container.onscroll = () => {
        last.scroll = container.scrollTop;
      };
    };
    container.onscroll = null;

    validateFilters()
      .then(() => {
        updateFilterBtn();
        if (last.query.trim().length >= SEARCH_MIN_QUERY_LENGTH) {
          run();
          setTimeout(() => {
            container.scrollTop = last.scroll;
            trackScroll();
          }, 80);
        } else {
          trackScroll();
          setTimeout(() => input.focus(), 150);
        }
      })
      .catch(() => {
        /* ignoré : la recherche reste utilisable */
      });

    this._bindSearchInputs({ container, input, clearBtn, last, run });
  },

  // Construit la barre de filtre, le bandeau d'info et la zone de résultats
  _buildSearchShell(container, wrap) {
    container.querySelectorAll(".search-filter-bar, .search-info, .search-results").forEach((el) => el.remove());

    const filterBtn = UIKit.el("button", "search-filter-btn");
    filterBtn.type = "button";

    const filterBar = UIKit.el("div", "search-filter-bar");
    filterBar.appendChild(filterBtn);

    const info = UIKit.el("div", "search-info");
    info.style.display = "none";

    const results = UIKit.el("div", "search-results");

    wrap.after(filterBar, info, results);
    return { filterBtn, info, results };
  },

  // Branche le bouton ✕ et la saisie (avec debounce)
  _bindSearchInputs({ container, input, clearBtn, last, run }) {
    const updateVisibility = () => {
      clearBtn.classList.toggle("hidden", !input.value);
    };

    if (this._searchClearHandler) {
      clearBtn.removeEventListener("click", this._searchClearHandler);
    }
    this._searchClearHandler = (e) => {
      e.stopPropagation();
      input.value = "";
      last.query = "";
      last.scroll = 0;
      updateVisibility();
      run();
      input.focus();
    };
    clearBtn.addEventListener("click", this._searchClearHandler);

    if (this._searchInputHandler) {
      input.removeEventListener("input", this._searchInputHandler);
    }
    this._searchInputHandler = () => {
      clearTimeout(this._searchDebounceTimer);
      last.query = input.value;
      last.scroll = 0;
      updateVisibility();
      if (last.query.trim().length < SEARCH_MIN_QUERY_LENGTH) {
        run();
        return;
      }
      this._searchDebounceTimer = setTimeout(() => {
        run();
        container.scrollTop = 0;
      }, 400);
    };
    input.addEventListener("input", this._searchInputHandler);

    updateVisibility();
  },

  // ---------- Recherche dans les versets ----------

  async _searchVerses(query, filters = []) {
    const reader = window.quranReader;
    if (!reader?.ayat || !filters.length) return emptySearch();

    const isArabic = UIKit.hasArabic(query);
    const normalizedQuery = isArabic ? UIKit.stripArabic(query.toLowerCase()) : UIKit.foldLatin(query);
    if (!normalizedQuery.trim()) return emptySearch();

    const cacheKey = `${isArabic ? "ar" : "tr"}:${normalizedQuery}:${[...filters].sort().join("|")}`;
    if (this._searchCache.has(cacheKey)) return this._searchCache.get(cacheKey);

    const MAX = this._searchMaxResults(normalizedQuery);
    const { checkArabic, tradCodes, phonCodes } = await this._searchCodes(filters);
    const trad = await this._loadSearchMaps(reader, tradCodes);
    const phon = await this._loadSearchMaps(reader, phonCodes);

    const results = [];
    const surasFound = new Set();
    let totalMatches = 0;

    for (const v of reader.ayat) {
      const key = `${v.s}:${v.a}`;
      let hit = null;

      // 1. Texte arabe original (seulement si la requête est arabe)
      if (checkArabic && isArabic && this._arabicMatches(v, key, normalizedQuery)) {
        hit = { text: v.t, matchType: "ar" };
      }

      // 2. Traductions (y compris écriture arabe : ur, fa, ps…)
      if (!hit) {
        const m = this._findInMaps(key, normalizedQuery, trad);
        if (m) hit = { text: m.text, matchType: "tr", code: m.code };
      }

      // 3. Phonétique (toujours latin)
      if (!hit && !isArabic) {
        const m = this._findInMaps(key, normalizedQuery, phon);
        if (m) hit = { text: m.text, matchType: "phon" };
      }

      if (!hit) continue;
      totalMatches++;
      surasFound.add(v.s);
      if (results.length < MAX) results.push({ s: v.s, a: v.a, ...hit });
    }

    const payload = { results, surasCount: surasFound.size, totalMatches };

    if (this._searchCache.size >= this._searchCacheLimit) {
      this._searchCache.delete(this._searchCache.keys().next().value);
    }
    this._searchCache.set(cacheKey, payload);
    return payload;
  },

  // Nombre max de résultats affichés
  _searchMaxResults(normalizedQuery) {
    const isMobile = "ontouchstart" in window || window.innerWidth <= 768;
    return normalizedQuery.length <= 1 ? 50 : isMobile ? 100 : 150;
  },

  // Sources réellement actives d'après les filtres choisis
  async _searchCodes(filters) {
    const { trads, phonetics } = await this._localSearchSources();
    const localTrads = new Set(trads.map((t) => t.code));
    const localPhon = new Set(phonetics.map((t) => t.code));

    const tradCodes = new Set();
    const phonCodes = new Set();
    let checkArabic = false;

    for (const f of filters) {
      const code = f.split(":")[1];
      if (f === "ar") checkArabic = true;
      else if (f.startsWith("tr:") && localTrads.has(code)) tradCodes.add(code);
      else if (f.startsWith("phon:") && localPhon.has(code)) phonCodes.add(code);
    }
    return { checkArabic, tradCodes, phonCodes };
  },

  // Charge les textes (raw) et leur version normalisée (norm) pour une liste de codes
  async _loadSearchMaps(reader, codes) {
    const raw = new Map();
    for (const code of codes) {
      try {
        const map = await reader.getTextMap(code);
        if (map instanceof Map) raw.set(code, map);
      } catch {
        /* carte indisponible : ignorée */
      }
    }
    const norm = new Map();
    for (const [code, map] of raw) norm.set(code, this._normalizeSearchMap(map, code));
    return { raw, norm };
  },

  // Normalisation d'une carte de texte, avec cache LRU limité
  _normalizeSearchMap(map, code) {
    this._normCache ??= new Map();
    const hit = this._normCache.get(code);
    if (hit && hit.src === map) {
      this._normCache.delete(code);
      this._normCache.set(code, hit);
      return hit.out;
    }
    const rtlScript = UIKit.isRtlLang(code);
    const out = new Map();
    for (const [k, t] of map) {
      out.set(k, rtlScript ? UIKit.stripArabic(t.toLowerCase()) : UIKit.foldLatin(t));
    }
    this._normCache.set(code, { src: map, out });
    while (this._normCache.size > NORM_CACHE_LIMIT) {
      this._normCache.delete(this._normCache.keys().next().value);
    }
    return out;
  },

  // Le texte arabe du verset contient-il la requête ? (cache par verset)
  _arabicMatches(v, key, normalizedQuery) {
    this._arClean ??= new Map();
    let cached = this._arClean.get(key);
    if (!cached || cached.t !== v.t) {
      cached = { t: v.t, clean: UIKit.stripArabic(v.t.toLowerCase()) };
      this._arClean.set(key, cached);
    }
    return cached.clean.includes(normalizedQuery);
  },

  // Première source (traduction ou phonétique) contenant la requête pour ce verset
  _findInMaps(key, normalizedQuery, { raw, norm }) {
    for (const [code, normMap] of norm) {
      const haystack = normMap.get(key);
      if (haystack?.includes(normalizedQuery)) {
        return { code, text: raw.get(code)?.get(key) || haystack };
      }
    }
    return null;
  },

  // ---------- Extrait (snippet) ----------
  _snippet(text, query, isArabic) {
    if (!text || !query) return UIKit.esc(text);

    if (!isArabic) {
      const folded = UIKit.foldLatin(text);
      const q = UIKit.foldLatin(query).trim();
      if (!q || folded.length !== text.length) return UIKit.esc(text);

      let out = "";
      let pos = 0;
      let i;
      while ((i = folded.indexOf(q, pos)) !== -1) {
        out += UIKit.esc(text.slice(pos, i));
        out += `<span class="search-hit">${UIKit.esc(text.slice(i, i + q.length))}</span>`;
        pos = i + q.length;
      }
      return out + UIKit.esc(text.slice(pos));
    }

    // --- POUR L'ARABE : Surlignage par mot entier (Robuste) ---
    // On découpe en gardant les espaces
    const words = text.split(/(\s+)/);

    const cleanQuery = UIKit.stripArabic(query);

    return words.map(word => {
      // On ignore les espaces purs
      if (!word.trim()) return UIKit.esc(word);

      // On nettoie le mot pour la comparaison
      const cleanWord = UIKit.stripArabic(word);

      // Si le mot normalisé contient la requête normalisée -> on colore TOUT le mot
      if (cleanWord.includes(cleanQuery)) {
        return `<span class="search-hit">${UIKit.esc(word)}</span>`;
      }

      return UIKit.esc(word);
    }).join("");
  },
  // ---------- Rendu des résultats ----------

  _renderSearchResults(container, results, query) {
    if (!results.length) {
      container.replaceChildren(UIKit.el("p", "empty-message", UIKit.t("search.no_results")));
      return;
    }

    const reader = window.quranReader;
    if (!reader) return;

    const isArabic = UIKit.hasArabic(query);
    const nodes = results.map((r, index) => {
      const item = ListItemRenderer.createContainer("search-result");
      item.classList.add("item-search");

      const badge = ListItemRenderer.createBadge(String(index + 1), "badge-result");
      if (r.matchType === "phon") badge.classList.add("match-phon");

      const title = ListItemRenderer.createTitle(
        `${r.s}. ${reader.getSurahName(r.s)} · ${UIKit.t("common.ayah")} ${r.a}`,
      );

      item.appendChild(ListItemRenderer.buildLine1({ rightElements: [badge, title], leftElements: [] }));

      const preview = UIKit.el("div", "item-search-text");
      preview.innerHTML = this._snippet(r.text, query, isArabic);
      preview.setAttribute("dir", isArabic ? "rtl" : "ltr");

      item.appendChild(preview);

      item.addEventListener("click", () => {
        window.quranApp?.goToVerse(r.s, r.a, {
          forceRender: true,
          scrollToAya: true,
        });
        this.closeOverlay("search");
      });
      return item;
    });

    container.replaceChildren(...nodes);
  },

  // ---------- Nettoyage ----------

  _cleanupSearch() {
    const clearBtn = document.getElementById("clearSearchBtn");
    if (clearBtn && this._searchClearHandler) {
      clearBtn.removeEventListener("click", this._searchClearHandler);
      this._searchClearHandler = null;
    }

    const input = document.getElementById("searchInput");
    if (input && this._searchInputHandler) {
      input.removeEventListener("input", this._searchInputHandler);
      this._searchInputHandler = null;
    }

    document
      .querySelectorAll(
        "#searchContent .search-filter-bar, #searchContent .search-info, #searchContent .search-results",
      )
      .forEach((el) => el.remove());

    if (this._searchDebounceTimer) {
      clearTimeout(this._searchDebounceTimer);
      this._searchDebounceTimer = null;
    }
  },
});