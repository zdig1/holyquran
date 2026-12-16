// ============================================================
//  FICHIER : stats-h.js (holy — versets + rub3 + khatma + séries)
// ============================================================

class StatsManager {
  constructor() {
    this.storageKey = `quran_stats_${window.APP_ID || "holy"}`;
    this.undoKey = `${this.storageKey}_undo`;
    this.TOTAL_RUB3 = 240;
    this.HISTORY_DAYS = 400;
    this.MILESTONES = [3, 7, 14, 30, 60, 100, 200, 365];
    this.IDLE_TIMEOUT = 60000;

    this._container = null;
    this.data = this._loadData();

    this.roub3Starts = [];
    this.verseBySA = new Map();
    this._lastVerseId = 0;
    this._initialized = false;
    this._posDebounce = null;
    this._pollTimer = null;
    this._lastPolledKey = "";
    this._readingStart = null;
    this._lastActivity = null;
  }

  // ---------- 0. Helpers ----------

  _t(key, vars) {
    return UIKit.t(`stats.${key}`, vars);
  }

  _round2(n) {
    return Math.round((n + Number.EPSILON) * 100) / 100;
  }

  _rub3ToHizb(rub3) {
    return this._round2((rub3 || 0) / 4);
  }

  // 1 unité = 1/4 hizb ; affichage : ¼ ½ ¾ 1 1¼ ...
  _fmtHizb(rub3) {
    const q = Math.round(rub3 || 0);
    const w = Math.floor(q / 4);
    const f = ["", "¼", "½", "¾"][q % 4];
    return (w || !f ? w : "") + f;
  }

  _fmtPos(s, a) {
    return UIKit.isRTL() ? `${s}\u200F:\u200F${a}` : `${s}:${a}`;
  }

  _getDateKey(date = new Date()) {
    return date.toLocaleDateString("en-CA");
  }

  _anchorDate(offsetDays = 0) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - offsetDays);
    return d;
  }

  _forEachDay(n, cb) {
    for (let i = 0; i < n; i++) {
      const d = this._anchorDate(i);
      cb(d, this._getDateKey(d), i);
    }
  }

  _estimateDays(rub3Amount, rub3PerDay) {
    if (!(rub3Amount > 0) || !(rub3PerDay > 0)) return 0;
    return Math.max(1, Math.floor(rub3Amount / rub3PerDay));
  }

  _khatmaEstimateText(rub3PerDay) {
    if (!(rub3PerDay > 0)) return this._t("disabled");
    return this._t("khatma_in_days", { n: this._estimateDays(this.TOTAL_RUB3, rub3PerDay) });
  }

  _rerender() {
    if (this._container) this._renderUI(this._container);
  }

  // ---------- 1. Persistance ----------

  _normalizePos(sourate, aya) {
    const s = Number(sourate);
    const a = Number(aya);
    if (!Number.isInteger(s) || s < 1 || s > 114 || !Number.isInteger(a) || a < 1) return null;
    return { sourate: s, aya: a };
  }

  _parse(raw) {
    const p = raw || {};
    const today = this._getDateKey();

    const data = {
      rub3: p.rub3 || {},
      rub3Set: p.rub3Set || {},
      time: p.time || {},
      goals: { daily: p.goals?.daily ?? 4 },
      khatma: { count: Number(p.khatma?.count) || 0 },
      session: p.session || { lastRoub3: null, lastTimestamp: 0, todayDate: null },
    };

    Object.keys(data.rub3Set).forEach((d) => {
      if (d !== today) delete data.rub3Set[d];
    });
    this._trimHistory(data.rub3);
    this._trimHistory(data.time);

    // Migration unique : anciennes valeurs en hizb -> ربع (x4)
    if (p.unit !== 2) {
      Object.keys(data.rub3).forEach((k) => (data.rub3[k] = this._round2((Number(data.rub3[k]) || 0) * 4)));
      data.rub3Set = {};
      data.session.lastRoub3 = null;
    }
    data.unit = 2;
    return data;
  }

  _trimHistory(obj) {
    const keys = Object.keys(obj).sort();
    for (let i = 0; i < keys.length - this.HISTORY_DAYS; i++) delete obj[keys[i]];
  }

  _loadData() {
    return this._parse(UIKit.storageGet(this.storageKey, null));
  }

  save() {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.data));
    } catch (e) {
      console.warn("[stats] save failed", e);
    }
  }

  // ---------- 2. Index & position ----------

  async init() {
    if (this._initialized) return this;
    try {
      const verses = await this._loadVerses();
      if (verses?.length) this._buildIndexes(verses);
      this._bindTriggers();
      this._initialized = true;
    } catch (e) {
      console.warn("[stats] init error", e);
    }
    return this;
  }

  async _loadVerses() {
    if (window.quranDataSource?.loadJSON) {
      try {
        const v = this._normalizeVerses(await window.quranDataSource.loadJSON("data/ar_aya.json"));
        if (v?.length) return v;
      } catch { /* ignoré */ }
    }
    try {
      const r = await fetch("./data/ar_aya.json", { cache: "force-cache" });
      if (r.ok) return this._normalizeVerses(await r.json());
    } catch { /* ignoré */ }
    return null;
  }

  _normalizeVerses(data) {
    if (!data) return null;
    if (Array.isArray(data)) return data;
    for (const k of ["quran", "verses"]) if (Array.isArray(data[k])) return data[k];
    const keys = Object.keys(data).filter((k) => /^\d+$/.test(k));
    if (!keys.length) return null;
    const out = [];
    keys.sort((a, b) => +a - +b).forEach((k) => Array.isArray(data[k]) && out.push(...data[k]));
    return out;
  }

  _buildIndexes(verses) {
    this.roub3Starts = [];
    this.verseBySA = new Map();
    let idx = 0;
    for (const v of verses) {
      if (v?.s && v?.a !== undefined) this.verseBySA.set(`${v.s}:${v.a}`, v);
      if (typeof v.t === "string" && v.t.includes("۞")) {
        this.roub3Starts.push({ rub3: idx, i: v.i, s: v.s, a: v.a });
        idx++;
      }
    }
    this._lastVerseId = verses[verses.length - 1]?.i || 6236;
  }

  _findRub3Idx(verseId) {
    let lo = 0, hi = this.roub3Starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.roub3Starts[mid].i <= verseId) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  getPosition(s, a, before = false) {
    if (!this.roub3Starts.length) return null;
    const verse = this.verseBySA.get(`${s}:${a}`);
    if (!verse) return null;
    const i = this._findRub3Idx(verse.i);
    const start = this.roub3Starts[i];
    const next = this.roub3Starts[i + 1];
    const total = next ? next.i - start.i : Math.max(1, this._lastVerseId - start.i + 1);
    const done = Math.min(total, verse.i - start.i + (before ? 0 : 1));
    return Math.max(0, this._round2(start.rub3 + done / total));
  }

  // ---------- 3. Timer & suivi de position ----------

  _touchActivity() {
    if (!this._readingStart) this._readingStart = Date.now();
    this._lastActivity = Date.now();
  }

  _flushReadingTime() {
    if (!this._readingStart) return;
    const sec = Math.floor((Date.now() - this._readingStart) / 1000);
    if (sec > 0 && sec < 3600) {
      const today = this._getDateKey();
      this.data.time[today] = (this.data.time[today] || 0) + sec;
      this._trimHistory(this.data.time);
      this.save();
    }
    this._readingStart = this._lastActivity = null;
  }

  _formatDuration(seconds) {
    return `${Math.floor((seconds || 0) / 60)} ${this._t("minutes")}`;
  }

  _bindTriggers() {
    window.addEventListener(APP_EVENTS.bookmarkChanged, () => this._rerender());
    window.addEventListener(APP_EVENTS.readingPositionChanged, () => {
      this._readPosition();
      this._touchActivity();
    });

    clearInterval(this._pollTimer);
    this._pollTimer = setInterval(() => {
      this._readPosition();
      if (this._readingStart && Date.now() - this._lastActivity > this.IDLE_TIMEOUT) {
        this._flushReadingTime();
      }
    }, 3000);

    const onHide = () => {
      this._flushReadingTime();
      this.save();
    };
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") onHide();
      else this._touchActivity();
    });

    window.addEventListener(APP_EVENTS.audioStateChanged, (e) => {
      if (e.detail?.isPlaying) this._touchActivity();
    });
  }

  _readPosition() {
    const pos = window.quranApp?.getCurrentPosition?.();
    if (!pos) return;
    const s = pos.sourate ?? pos.surah ?? pos.s;
    const a = pos.aya ?? pos.ayah ?? pos.a;
    if (!s || !a) return;
    const key = `${s}:${a}`;
    if (key === this._lastPolledKey) return;
    this._lastPolledKey = key;
    clearTimeout(this._posDebounce);
    this._posDebounce = setTimeout(() => this._processPosition(s, a), 150);
  }

  _processPosition(s, a) {
    const newR = this.getPosition(s, a);
    if (newR === null || !isFinite(newR)) return;

    const today = this._getDateKey();
    const last = this.data.session?.lastRoub3;

    if (last == null) {
      this.data.session = { lastRoub3: newR, lastTimestamp: Date.now(), todayDate: today };
      return this.save();
    }
    if (this.data.session.todayDate !== today) this.data.session.todayDate = today;

    const delta = newR - last;
    const elapsed = Date.now() - (this.data.session.lastTimestamp || 0);

    if (Math.abs(delta) > 16 || delta <= 0 || (elapsed < 2000 && delta > 1)) {
      this.data.session.lastRoub3 = newR;
      this.data.session.lastTimestamp = Date.now();
      return this.save();
    }

    this.data.rub3[today] = this._round2((this.data.rub3[today] || 0) + delta);

    if (!this.data.rub3Set[today]) this.data.rub3Set[today] = [];
    const startR = Math.floor(last);
    const endR = Math.floor(newR);
    for (let r = startR + 1; r <= endR; r++) {
      if (!this.data.rub3Set[today].includes(r)) this.data.rub3Set[today].push(r);
    }

    this.data.session.lastRoub3 = newR;
    this.data.session.lastTimestamp = Date.now();
    this._trimHistory(this.data.rub3);
    this.save();
  }

  // ---------- 4. Streaks & Khatma ----------

  _streaks() {
    const goalRub3 = this.data.goals.daily;
    const threshold = goalRub3 > 0 ? goalRub3 : 1;
    const ok = (d) => (this.data.rub3[this._getDateKey(d)] || 0) >= threshold;

    const d = this._anchorDate(0);
    if (!ok(d)) d.setDate(d.getDate() - 1);
    let current = 0;
    while (ok(d)) {
      current++;
      d.setDate(d.getDate() - 1);
    }

    const keys = Object.keys(this.data.rub3).sort();
    let best = 0, run = 0, prev = null;
    for (const k of keys) {
      if ((this.data.rub3[k] || 0) < threshold) {
        run = 0;
        prev = null;
        continue;
      }
      const t = new Date(`${k}T12:00:00`).getTime();
      run = prev !== null && Math.round((t - prev) / 86400000) === 1 ? run + 1 : 1;
      prev = t;
      if (run > best) best = run;
    }
    return { current, best: Math.max(best, current) };
  }

  _khatmaBookmark() {
    return window.quranApp?.getKhatmaBookmark?.() || null;
  }

  // Nom par défaut du marqueur : « Khatma N+1 »
  defaultKhatmaName() {
    return this._t("khatma_name", { n: this.data.khatma.count + 1 });
  }

  // Le compteur change : le nom par défaut du marqueur suit (sauf nom personnalisé)
  _setKhatmaCount(n) {
    const marker = this._khatmaBookmark();
    const wasDefault = !!marker && marker.userNote === this.defaultKhatmaName();
    this.data.khatma.count = Math.max(0, n);
    if (wasDefault) window.quranApp?.updateBookmark?.(marker.id, this.defaultKhatmaName());
  }

  // Place (ou déplace) le marqueur : la position vit uniquement dans le signet
  setKhatmaMarkerPosition(sourate, aya, shouldRender = false, name = null) {
    const pos = this._normalizePos(sourate, aya);
    if (!pos) return false;
    window.quranApp?.setKhatmaMarker?.(pos.sourate, pos.aya, name);
    this.save();
    emit(APP_EVENTS.khatmaChanged, { pos });
    if (shouldRender) this._rerender();
    return true;
  }

  // Démarre une khatma ici, avec le nom par défaut
  startKhatmaFromPosition(sourate, aya) {
    return this.setKhatmaMarkerPosition(sourate, aya, true, this.defaultKhatmaName());
  }

  getKhatmaProgress(sourate = null, aya = null) {
    const pos = this._normalizePos(sourate, aya);
    let currentR = 0;

    if (pos) {
      currentR = this.getPosition(pos.sourate, pos.aya, true) ?? 0;
    } else {
      const marker = this._khatmaBookmark();
      if (marker) currentR = this.getPosition(marker.sourate, marker.aya, true) ?? 0;
      else if (Number.isFinite(Number(this.data.session?.lastRoub3))) {
        currentR = Math.max(0, Number(this.data.session.lastRoub3));
      }
    }

    const done = this._round2(UIKit.clamp(currentR, 0, this.TOTAL_RUB3));
    const remaining = this._round2(Math.max(0, this.TOTAL_RUB3 - done));
    const isLast = done >= this.TOTAL_RUB3 - 1;
    const percent = done >= this.TOTAL_RUB3 ? 100 : Math.floor((done / this.TOTAL_RUB3) * 100);
    return { currentR: done, done, remaining, isLast, percent };
  }

  // ---------- 5. UI ----------

  showOverlay() {
    this._flushReadingTime();
    const om = window.overlayManager;
    if (!om) return;
    om.closeMenu?.();
    const overlay = om.lazyLoadOverlay("stats");
    if (!overlay?.content) return;
    if (!overlay.contentGenerated) {
      overlay.content.className = "overlay-body stats-body";
      overlay.contentGenerated = true;
    }
    this._renderUI(overlay.content);
    om.showOverlay("stats");
  }

  _ringHtml(percent, reached) {
    const c = reached ? "green" : "red";
    return `<div class="stats-ring ${c}" style="--p:${percent}"><div class="stats-ring-inner"><span class="stats-ring-pct ${c}">${percent}%</span></div></div>`;
  }

  _khatmaCardHtml(avg7) {
    const marker = this._khatmaBookmark();
    const startPos = marker ? { sourate: marker.sourate, aya: marker.aya } : null;

    if (!startPos) {
      return `<div class="stats-card stats-ring-card">
        <div class="stats-ring-title">🏴 ${this._t("khatma_label")}</div>
        ${this._ringHtml(0, false)}
        <div class="stats-ring-sub">0 / ${this.TOTAL_RUB3 / 4} ${this._t("hizb")}</div>
        <div class="stats-ring-note">${this._t("khatma_start_hint")}</div>
      </div>`;
    }

    const { done, remaining, isLast, percent } = this.getKhatmaProgress(startPos.sourate, startPos.aya);

    let note;
    if (isLast) note = this._t("khatma_last_rub3");
    else if (avg7 > 0) note = this._t("khatma_days_left", { n: this._estimateDays(remaining, avg7) });
    else note = this._t("remaining", { n: this._fmtHizb(Math.ceil(remaining)), unit: this._t("hizb") });

    const title = UIKit.esc(marker.userNote || this._t("khatma_label"));
    return `<div class="stats-card stats-ring-card">
      <div class="stats-ring-title" title="${title}">🏴 ${title}</div>
      ${this._ringHtml(percent, isLast)}
      <div class="stats-ring-sub">${this._fmtHizb(done)} / ${this.TOTAL_RUB3 / 4} ${this._t("hizb")}</div>
      <div class="stats-ring-note">${note}</div>
    </div>`;
  }

  _renderUI(container) {
    this._container = container;
    const today = this._getDateKey();
    const todayR = this._round2(this.data.rub3[today] || 0);
    const goalRub3 = this.data.goals.daily;

    let sum7 = 0, time7 = 0;
    this._forEachDay(7, (_, k) => {
      sum7 += this.data.rub3[k] || 0;
      time7 += this.data.time?.[k] || 0;
    });
    const avg7 = this._round2(sum7 / 7);

    let sum28 = 0, daysReached28 = 0;
    this._forEachDay(28, (_, k) => {
      const r = this.data.rub3[k] || 0;
      sum28 += r;
      if (goalRub3 > 0 && r >= goalRub3) daysReached28++;
    });
    const avg28 = this._round2(sum28 / 28);
    const pct28 = Math.round((daysReached28 / 28) * 100);

    const { current: streak, best } = this._streaks();
    const nextM = this.MILESTONES.find((m) => m > streak) || streak || 1;
    const streakPct = Math.min(100, Math.round((streak / nextM) * 100));

    const pctToday = goalRub3 > 0 ? Math.min(100, Math.round((todayR / goalRub3) * 100)) : 0;
    const goalReached = goalRub3 > 0 && todayR >= goalRub3;
    const goalNote =
      goalRub3 > 0
        ? goalReached
          ? this._t("goal_done")
          : this._t("remaining", { n: this._fmtHizb(Math.ceil(goalRub3 - todayR)), unit: this._t("hizb") })
        : this._t("disabled");

    container.innerHTML = `
    <div class="stats-goal-header">
      <div class="stats-goal-top">
        <span class="stats-goal-title">${this._t("streak_title")}</span>
        <button class="stats-edit-btn" id="editGoalsBtn">${this._t("edit")}</button>
      </div>
      <div class="stats-streak-value">
        <span class="stats-goal-current">${streak}</span>
        <span class="stats-goal-target">${this._t("day")}</span>
      </div>
      <div class="stats-goal-bar-bg"><div class="stats-goal-bar-fill" style="width:${streakPct}%"></div></div>
      <div class="stats-streak-foot">
        <span>${this._t("next_goal", { n: nextM })}</span>
        <span>${this._t("best_streak", { n: best })}</span>
      </div>
    </div>

    <div class="stats-rings">
      <div class="stats-card stats-ring-card">
        <div class="stats-ring-title">${this._t("goal_title")}</div>
        ${this._ringHtml(pctToday, goalReached)}
        <div class="stats-ring-sub">${this._fmtHizb(todayR)} / ${goalRub3 > 0 ? this._fmtHizb(goalRub3) : "∞"} ${this._t("hizb")}</div>
        <div class="stats-ring-note">${goalNote}</div>
      </div>
      ${this._khatmaCardHtml(avg7)}
    </div>

    <div class="stats-card">
      <div class="stats-section-header">
        <span>${this._t("last_7_days")}</span>
        <span class="stats-header-total">${this._fmtHizb(sum7)} ${this._t("hizb")}</span>
        <span class="stats-header-total"><span class="stats-header-minutes">🕒 ${this._formatDuration(time7)}</span></span>
      </div>
      <div class="stats-7days-bars">${this._render7DaysBars()}</div>
    </div>

    <div class="stats-card">
      <div class="stats-section-header"><span>${this._t("last_28_days")}</span></div>
      <div class="stats-summary-grid">
        <div class="stats-summary-box">
          <span class="stats-summary-label">${this._t("total")}</span>
          <span class="stats-summary-value">${this._fmtHizb(sum28)}</span>
          <span class="stats-summary-hizb">${this._t("hizb")}</span>
        </div>
        <div class="stats-summary-box">
          <span class="stats-summary-label">${this._t("average")}</span>
          <span class="stats-summary-value">${this._fmtHizb(avg28)}</span>
          <span class="stats-summary-hizb">${this._t("per_day")}</span>
        </div>
        <div class="stats-summary-box">
          <span class="stats-summary-label">${this._t("completed")}</span>
          <span class="stats-summary-value">${pct28}%</span>
          <span class="stats-summary-hizb">${this._t("days_completed", { done: daysReached28, total: 28 })}</span>
        </div>
      </div>
      <div class="stats-month-grid">${this._renderMonthGrid()}</div>
    </div>`;

    container.querySelector("#editGoalsBtn")?.addEventListener("click", () => this._showGoalEditor());
  }

  _render7DaysBars() {
    const abbr = this._t("days_short");
    const labels = Array.isArray(abbr) && abbr.length === 7 ? abbr : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const goalRub3 = this.data.goals.daily;

    const days = [];
    let scale = Math.max(1, goalRub3);
    for (let i = 6; i >= 0; i--) {
      const d = this._anchorDate(i);
      const r = this.data.rub3[this._getDateKey(d)] || 0;
      scale = Math.max(scale, r);
      days.push({ r, label: labels[d.getDay()], isToday: i === 0 });
    }

    const cols = days
      .map(({ r, isToday }) => {
        const h = Math.max(4, (r / scale) * 100);
        const full = goalRub3 > 0 && r >= goalRub3;
        return `<div class="stats-plot-col">
          <span class="stats-bar-value" style="bottom:calc(${h}% + 3px)">${this._fmtHizb(r)}</span>
          <div class="stats-7days-bar ${full ? "full" : "partial"} ${isToday ? "active" : ""}" style="height:${h}%"></div>
        </div>`;
      })
      .join("");

    const labelHtml = days.map((d) => `<span class="stats-day-label">${d.label}</span>`).join("");
    const line = goalRub3 > 0 ? `<div class="stats-goal-line" style="bottom:${(goalRub3 / scale) * 100}%"></div>` : "";
    return `<div class="stats-plot">${line}${cols}</div><div class="stats-day-labels">${labelHtml}</div>`;
  }

  _renderMonthGrid() {
    const goalRub3 = this.data.goals.daily;
    let html = "";
    for (let i = 27; i >= 0; i--) {
      const d = this._anchorDate(i);
      const k = this._getDateKey(d);
      const r = this.data.rub3[k] || 0;
      let cls = "", style = "";
      if (goalRub3 > 0 && r > 0) {
        const pct = Math.min(100, Math.round((r / goalRub3) * 100));
        if (pct >= 100) cls = "green";
        else {
          cls = "partial";
          style = `background: conic-gradient(var(--color-red) ${pct}%, transparent 0);`;
        }
      }
      if (i === 0) cls += " today";
      html += `<div class="stats-month-dot ${cls}" style="${style}" title="${k} : ${this._fmtHizb(r)} / ${this._fmtHizb(goalRub3)} ${this._t("hizb")}">
        <span style="position:relative;z-index:2;">${d.getDate()}</span>
      </div>`;
    }
    return html;
  }

  // ---------- 6. Éditeur, Reset & Export/Import ----------

  _openDialogPromise(html, bindFn) {
    return new Promise((resolve) => {
      window.overlayManager._showBackdropDialog(html, (dialog, cleanup) => {
        const finish = (val) => {
          cleanup?.(val);
          resolve(val);
        };
        bindFn(dialog, finish);
      });
    });
  }

  _showGoalEditor() {
    const L = this._goalEditorLabels();
    const box = UIKit.miniOverlay("statsGoalEditorOverlay");
    box.body.innerHTML = this._goalEditorHtml(L);
    this._bindGoalEditor(box.body, () => box.close(), L);
    box.open(L.title);
  }

  // Textes du dialogue « objectifs & khatma »
  _goalEditorLabels() {
    return {
      title: UIKit.t("settings.stats_settings"),
      goalLabel: this._t("goal_title"),
      khatmaLabel: `🏴 ${this._t("khatma_label")}`,
      khatmaNone: this._t("khatma_none"),
      khatmaAt: (posText) => posText,
      goalHizb: () => `(${this._t("hizb")})`,
      disabled: `(${this._t("disabled")})`,
      khatmaDone: this._t("khatma_completed"),
      khatmaNew: this._t("khatma_new"),
      save: this._t("save_close"),
      undo: this._t("undo_restore"),
      reset: this._t("reset_stats"),
      inc: this._t("inc"),
      dec: this._t("dec"),
    };
  }

  // HTML du dialogue « objectifs & khatma »
  _goalEditorHtml(L) {
    const marker = this._khatmaBookmark();
    const curPos = window.quranApp?.getCurrentPosition?.() || { sourate: 1, aya: 1 };
    const PRESETS = [1, 4, 8];

    const activePos = marker ? { sourate: marker.sourate, aya: marker.aya } : null;
    const startLabel = activePos ? this._fmtPos(activePos.sourate, activePos.aya) : null;

    const atStart = curPos.sourate === 1 && curPos.aya === 1;
    const khatmaActions = activePos
      ? `<button type="button" class="stats-action-btn" id="set_khatma_new">${L.khatmaNew}</button>`
      : `<div class="stats-khatma-start-row">
           <button type="button" class="stats-action-btn" data-khatma-s="1" data-khatma-a="1">${this._fmtPos(1, 1)}</button>
           ${atStart ? "" : `<button type="button" class="stats-action-btn" data-khatma-s="${curPos.sourate}" data-khatma-a="${curPos.aya}">${this._fmtPos(curPos.sourate, curPos.aya)}</button>`}
         </div>`;

    const undoBtn = this._hasUndo() ? `<button type="button" class="stats-undo-btn" id="set_undo">${L.undo}</button>` : "";

    return `
      <div class="stats-set-card">
        <div class="stats-set-head">
          <span class="stats-set-label">${L.goalLabel}</span>
          <span class="stats-set-sub" id="sub_daily"></span>
        </div>
        <div class="stats-stepper">
          <button type="button" class="stats-step-btn" data-target="goal" data-d="-1" aria-label="${L.dec}">−</button>
          <input type="text" class="stats-step-input" id="val_daily" readonly inputmode="none">
          <button type="button" class="stats-step-btn" data-target="goal" data-d="1" aria-label="${L.inc}">+</button>
        </div>
        <div class="stats-presets">
          ${PRESETS.map((n) => `<button type="button" class="stats-preset" data-v="${n}">${this._fmtHizb(n)}</button>`).join("")}
        </div>
        <div class="stats-set-info" id="khatma_calc"></div>
      </div>

      <div class="stats-set-card">
        <div class="stats-set-head">
          <span class="stats-set-label">${L.khatmaLabel}</span>
          <span class="stats-set-sub" id="sub_khatma">${startLabel ? L.khatmaAt(startLabel) : L.khatmaNone}</span>
        </div>
        <div class="stats-set-actions">${khatmaActions}</div>
        <div class="stats-set-row secondary">
          <span>${L.khatmaDone}</span>
          <div class="stats-stepper stats-stepper-sm">
            <button type="button" class="stats-step-btn" data-target="count" data-d="-1" aria-label="${L.dec}">−</button>
            <span class="stats-step-value" id="val_count"></span>
            <button type="button" class="stats-step-btn" data-target="count" data-d="1" aria-label="${L.inc}">+</button>
          </div>
        </div>
      </div>
      <div class="stats-danger">
        ${undoBtn}
        <button type="button" class="stats-reset-btn" id="set_reset">${L.reset}</button>
      </div>`;
  }

  // Comportement du dialogue : steppers, préréglages, boutons d'action
  _bindGoalEditor(dialog, cleanup, L) {
    const g = this.data.goals;
    const k = this.data.khatma;

    const input = dialog.querySelector("#val_daily");
    const countEl = dialog.querySelector("#val_count");
    const countMinus = dialog.querySelector('[data-target="count"][data-d="-1"]');
    let newVal = g.daily;
    let countVal = k.count;

    const refresh = (val, fromInput) => {
      newVal = val;
      input.value = this._fmtHizb(val);
      dialog.querySelector("#sub_daily").textContent = val > 0 ? L.goalHizb(this._fmtHizb(val)) : L.disabled;
      dialog.querySelector("#khatma_calc").textContent = this._khatmaEstimateText(val);
      dialog.querySelectorAll(".stats-preset").forEach((b) =>
        b.classList.toggle("active", Number(b.dataset.v) === val),
      );
    };

    const setCount = (n) => {
      countVal = Math.max(0, n);
      countEl.textContent = countVal;
      countMinus.disabled = countVal === 0;
    };

    // Enregistre les valeurs courantes et rafraîchit l'écran
    const live = () => {
      this.data.goals.daily = newVal;
      this._setKhatmaCount(countVal);
      this.save();
      this._rerender();
    };

    // Enregistre puis ferme le dialogue (avant l'action suivante)
    const saveAndClose = () => {
      live();
      cleanup(null);
    };

    refresh(g.daily);
    setCount(k.count);

    dialog.querySelectorAll(".stats-step-btn").forEach((b) =>
      b.addEventListener("click", () => {
        const d = Number(b.dataset.d);
        if (b.dataset.target === "goal") refresh(Math.min(this.TOTAL_RUB3, Math.max(0, Math.round(newVal) + d)));
        else setCount(countVal + d);
        live();
      }),
    );

    dialog.querySelectorAll(".stats-preset").forEach((b) =>
      b.addEventListener("click", () => {
        refresh(Number(b.dataset.v));
        live();
      }),
    );

    dialog.querySelector("#set_khatma_new")?.addEventListener("click", async () => {
      saveAndClose();
      await this._khatmaRestartDialog();
    });

    dialog.querySelectorAll("[data-khatma-s]").forEach((b) =>
      b.addEventListener("click", () => {
        saveAndClose();
        this.startKhatmaFromPosition(Number(b.dataset.khatmaS), Number(b.dataset.khatmaA));
      }),
    );

    dialog.querySelector("#set_reset").addEventListener("click", async () => {
      saveAndClose();
      await this._confirmReset();
    });

    dialog.querySelector("#set_undo")?.addEventListener("click", () => {
      this._restoreStats();
      cleanup(null);
      this._rerender();
    });
  }

  async _khatmaRestartDialog() {
    const choice = await this._openDialogPromise(
      `<h3 style="margin-bottom:12px;text-align:center;">${this._t("khatma_new")}</h3>
      <p style="text-align:center;">${this._t("khatma_restart_desc")}</p>
      <div class="confirm-buttons col">
        <button type="button" class="confirm-btn ok" id="kk_done">${this._t("khatma_done_plus1")}</button>
        <button type="button" class="confirm-btn" id="kk_reset">${this._t("khatma_restart_no_count")}</button>
        <button type="button" class="confirm-btn cancel" id="kk_cancel">${UIKit.t("common.cancel")}</button>
      </div>`,
      (dialog, cleanup) => {
        dialog.querySelector("#kk_done").addEventListener("click", () => cleanup("done"));
        dialog.querySelector("#kk_reset").addEventListener("click", () => cleanup("reset"));
        dialog.querySelector("#kk_cancel").addEventListener("click", () => cleanup(null));
      },
    );
    if (!choice) return;
    if (choice === "done") this.data.khatma.count++;
    this.startKhatmaFromPosition(1, 1);
  }

  _hasUndo() {
    try {
      return !!localStorage.getItem(this.undoKey);
    } catch {
      return false;
    }
  }

  _resetStats() {
    const marker = this._khatmaBookmark();
    UIKit.storageSet(this.undoKey, {
      ...this.data,
      khatmaMarker: marker ? { sourate: marker.sourate, aya: marker.aya, userNote: marker.userNote || null } : null,
    });

    this.data.rub3 = {};
    this.data.rub3Set = {};
    this.data.time = {};
    this.data.khatma = { count: 0 };
    this.data.session = { lastRoub3: null, lastTimestamp: 0, todayDate: null };

    if (marker) window.quranApp?.removeBookmarkById?.(marker.id);
    this.save();
  }

  _restoreStats() {
    const saved = UIKit.storageGet(this.undoKey, null);
    if (!saved) return;
    this.data = this._parse(saved);
    try {
      localStorage.removeItem(this.undoKey);
    } catch { /* ignoré */ }

    const m = saved.khatmaMarker;
    const pos = m ? this._normalizePos(m.sourate, m.aya) : null;
    if (pos && !this._khatmaBookmark()) {
      window.quranApp?.setKhatmaMarker?.(pos.sourate, pos.aya, typeof m.userNote === "string" ? m.userNote : null);
    }
    this.save();
  }

  async _confirmReset() {
    const ok = await this._openDialogPromise(
      `<h3 style="margin-bottom:10px;text-align:center;">${this._t("reset_title")}</h3>
      <p style="text-align:center;line-height:1.8;">${this._t("reset_desc")}</p>
      <div class="confirm-buttons col">
        <button type="button" class="confirm-btn ok" id="rs_backup">${this._t("reset_backup")}</button>
        <button type="button" class="confirm-btn danger" id="rs_delete">${this._t("reset_delete")}</button>
        <button type="button" class="confirm-btn cancel" id="rs_cancel">${UIKit.t("common.cancel")}</button>
      </div>`,
      (dialog, cleanup) => {
        dialog.querySelector("#rs_backup").addEventListener("click", () => {
          const app = window.quranApp;
          if (!app) return;
          UIKit.downloadFile(`${window.APP_ID || "quran"}_backup_${UIKit.dateStamp()}.json`, app.exportUserData());
        });
        dialog.querySelector("#rs_delete").addEventListener("click", () => cleanup(true));
        dialog.querySelector("#rs_cancel").addEventListener("click", () => cleanup(false));
      },
    );
    if (!ok) return;
    this._resetStats();
    this._rerender();
  }

  exportData() {
    return {
      app: window.APP_ID,
      appName: window.APP_NAME,
      version: window.APP_VERSION,
      unit: 2,
      exportedAt: new Date().toISOString(),
      goals: { daily: this.data.goals.daily },
      rub3: this.data.rub3,
      time: this.data.time,
      khatma: { ...this.data.khatma },
    };
  }

  importData(importedStats, merge = false) {
    if (!importedStats) return;
    if (importedStats.goals?.daily !== undefined) this.data.goals.daily = importedStats.goals.daily;
    const mul = importedStats.unit === 2 ? 1 : 4; // anciennes sauvegardes : hizb -> ربع

    if (merge) {
      if (importedStats.rub3) {
        for (const [date, val] of Object.entries(importedStats.rub3)) {
          this.data.rub3[date] = Math.max(this.data.rub3[date] || 0, this._round2((Number(val) || 0) * mul));
        }
      }
      if (importedStats.time) {
        for (const [date, sec] of Object.entries(importedStats.time)) {
          this.data.time[date] = Math.max(this.data.time[date] || 0, Number(sec) || 0);
        }
      }
      if (importedStats.khatma) {
        this.data.khatma.count = Math.max(this.data.khatma.count, Number(importedStats.khatma.count) || 0);
      }
    } else {
      if (importedStats.rub3) {
        this.data.rub3 = Object.fromEntries(
          Object.entries(importedStats.rub3).map(([d, v]) => [d, this._round2((Number(v) || 0) * mul)]),
        );
      }
      if (importedStats.time) this.data.time = importedStats.time;
      if (importedStats.khatma) {
        this.data.khatma = { count: Number(importedStats.khatma.count) || 0 };
      }
    }

    this._trimHistory(this.data.rub3);
    this._trimHistory(this.data.time);
    this.save();
  }
}

window.statsManager = new StatsManager();

if (window.quranApp?.isInitialized) setTimeout(() => window.statsManager.init(), 100);
else window.addEventListener(APP_EVENTS.appReady, () => window.statsManager.init(), { once: true });
setTimeout(() => window.statsManager.init(), 3000);