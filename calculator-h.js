// ============================================================
//  FICHIER : calculator.js
//  Rôle : source de vérité (sourates, hizbs, sajdas)
// ============================================================

class QuranCalculator {
  // ---------- Constructeur ----------

  constructor() {
    this.data = null;
    this.isLoaded = false;
    this._loading = null;
    this._surahs = [];
    this._sajdaSurahs = new Set();
    this._surahById = new Map();
    this._hizbs = [];
  }

  // ---------- Chargement ----------

  load() {
    if (this.isLoaded) return Promise.resolve(this.data);
    if (!this._loading) {
      this._loading = this._fetchData().catch((err) => {
        this._loading = null;
        throw err;
      });
    }
    return this._loading;
  }

  async _fetchData() {
    this.data = await window.quranDataSource.loadJSON("data/quran.json");
    this._buildCaches();
    this.isLoaded = true;
    return this.data;
  }

  // ---------- Caches ----------

  _buildCaches() {
    const { surah_index = [], hizb_index = [], sajda_index = [] } = this.data;
    this._surahs = surah_index.map((s) => ({ ...s, verses_count: s.verses }));
    this._surahById = new Map(this._surahs.map((s) => [s.s_id, s]));
    this._sajdaSurahs = new Set(sajda_index.map((s) => s.s_id));
    this._hizbs = hizb_index;
  }

  // ---------- API publique ----------

  getAllSurahs() {
    return this._surahs;
  }

  getSurah(id) {
    return this._surahById.get(Number(id)) || null;
  }

  getTotalAyahs(id) {
    return this._surahById.get(Number(id))?.verses_count || 0;
  }

  hasSajdaInSurah(sura_id) {
    return this._sajdaSurahs.has(sura_id);
  }

  getHizbs() {
    return this._hizbs;
  }

  // ---------- Livres (arbaa3) ----------

  static BOOK_LAST_PAGE = [150, 304, 439, 604];

  getBookForPage(page) {
    const p = Number(page);
    if (!Number.isFinite(p) || p < 1) return 1;
    const bounds = QuranCalculator.BOOK_LAST_PAGE;
    for (let i = 0; i < bounds.length; i++) {
      if (p <= bounds[i]) return i + 1;
    }
    return bounds.length;
  }

  getBookForSurah(surahId) {
    const surah = this.getSurah(surahId);
    const startPage = surah?.page_start ?? surah?.page ?? 1;
    return this.getBookForPage(startPage);
  }
}

// ---------- Instance globale ----------

window.quranCalculator = new QuranCalculator();