// ============================================================
//  FICHIER : offline-audio-h.js
//  Rôle : écoute hors ligne — stockage des versets (IndexedDB),
//         téléchargement (sourate / plage), nettoyage automatique
//         et écran de gestion des téléchargements.
//  Porté depuis audio-offline.js (hafs) → API Holy + i18n.
//  API globale : window.offlineAudio
// ============================================================

(function () {
  "use strict";

  const DB_NAME = `${window.APP_ID || "quran"}-audio`;
  const DB_VERSION = 1;
  const EVERYAYAH_BASE = "https://everyayah.com/data/";
  const AUTO_TTL_MS = 15 * 24 * 60 * 60 * 1000;
  const TOUCH_MS = 12 * 60 * 60 * 1000;
  const PARALLEL = 3;
  const RETRIES = 3;
  const MODE_AUTO = 0;
  const MODE_MANUAL = 1;

  // ---------- Helpers Holy ----------

  const pad3 = (n) => String(n).padStart(3, "0");
  const fmtBytes = (b) => UIKit.formatBytes(b);

  const keyOf = (rec, s, a) => `${rec}/${pad3(s)}${pad3(a)}`;

  function parseKey(key) {
    const i = key.lastIndexOf("/");
    return { rec: key.slice(0, i), s: Number(key.slice(i + 1, i + 4)), a: Number(key.slice(i + 4)) };
  }

  function emit(name) {
    if (typeof window !== "undefined" && window.dispatchEvent) window.dispatchEvent(new CustomEvent(name));
  }

  // i18n : clé sous `audio.*`
  function t(key, vars = null) {
    const app = window.quranApp;
    if (!app?.t) return key;
    const full = `audio.${key}`;
    const v = app.t(full, vars);
    return v === full ? key : v;
  }

  // Récupère la liste des récitateurs depuis le player (fiable) ou fallback
  function reciterList() {
    return window.quranAudio?._reciterList?.() || window.RECITERS || [];
  }

  // Nom du récitateur : i18n (nameAr si langue=ar, sinon nameLat)
  function reciterName(rec) {
    const list = reciterList();
    const found = list.find((r) => r.id === rec);
    if (!found) return rec;
    const isAr = (window.quranApp?.getSetting?.("langue") || "ar") === "ar";
    return isAr ? (found.nameAr || found.nameLat || rec) : (found.nameLat || found.nameAr || rec);
  }

  // Nom de sourate : i18n via quranReader.getSurahName (fallback arabe)
  function surahName(id) {
    return (
      window.quranReader?.getSurahName?.(id) ||
      window.quranCalculator?.getSurah?.(id)?.name ||
      `سورة ${id}`
    );
  }

  // ============================================================
  //  1. STOCKAGE
  // ============================================================

  class OfflineAudioStore {
    constructor() {
      this.db = null;
      this.idx = new Map();
      this.job = null;
      this.paused = null;
      this.ready = this._init();
    }

    _open() {
      if (this.db) return Promise.resolve(this.db);
      return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          req.result.createObjectStore("ayat");
          req.result.createObjectStore("verses");
        };
        req.onsuccess = () => {
          this.db = req.result;
          resolve(this.db);
        };
        req.onerror = () => reject(req.error);
      });
    }

    async _run(stores, mode, fn) {
      const db = await this._open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(stores, mode);
        let out;
        try {
          out = fn(tx);
        } catch (e) {
          reject(e);
          return;
        }
        tx.oncomplete = () => resolve(out ? out.result : undefined);
        tx.onerror = tx.onabort = () => reject(tx.error);
      });
    }

    async _init() {
      try {
        const [keys, vals] = await Promise.all([
          this._run(["verses"], "readonly", (tx) => tx.objectStore("verses").getAllKeys()),
          this._run(["verses"], "readonly", (tx) => tx.objectStore("verses").getAll()),
        ]);
        this.idx.clear();
        keys.forEach((k, i) => this.idx.set(k, vals[i]));
        await this.cleanup();
      } catch {
        /* IndexedDB indisponible */
      }
      emit("offlineaudio:change");
    }

    has(rec, s, a) { return this.idx.has(keyOf(rec, s, a)); }

    async getUrl(rec, s, a) {
      const key = keyOf(rec, s, a);
      const info = this.idx.get(key);
      if (!info) return null;
      try {
        const blob = await this._run(["ayat"], "readonly", (tx) => tx.objectStore("ayat").get(key));
        if (!blob) { this._removeKeys([key]); return null; }
        const now = Date.now();
        if (now - info.u > TOUCH_MS) {
          info.u = now;
          this._run(["verses"], "readwrite", (tx) => tx.objectStore("verses").put(info, key)).catch(() => { });
        }
        return URL.createObjectURL(blob);
      } catch { return null; }
    }

    status(rec, list) {
      let have = 0, manual = 0;
      const missing = [];
      for (const { s, a } of list) {
        const info = this.idx.get(keyOf(rec, s, a));
        if (!info) missing.push({ s, a });
        else { have++; if (info.m === MODE_MANUAL) manual++; }
      }
      return { total: list.length, have, manual, missing };
    }

    surahList(s, count) {
      return Array.from({ length: count }, (_, i) => ({ s, a: i + 1 }));
    }

    cancel() { this.job?.ctrl.abort(); }

    async download(rec, list, mode = "manual", onProgress) {
      const wanted = mode === "manual" ? MODE_MANUAL : MODE_AUTO;

      if (this.job) {
        if (wanted === MODE_MANUAL && this.job.mode === MODE_AUTO) {
          this.cancel();
          await this.job.promise.catch(() => { });
        } else { return "busy"; }
      }

      const todo = [], promote = [];
      for (const v of list) {
        const info = this.idx.get(keyOf(rec, v.s, v.a));
        if (!info) todo.push(v);
        else if (wanted === MODE_MANUAL && info.m === MODE_AUTO) promote.push(keyOf(rec, v.s, v.a));
      }

      if (promote.length) await this._promote(promote);
      if (!todo.length) { emit("offlineaudio:change"); return "ok"; }

      const ctrl = new AbortController();
      const single = list.length && list.every((v) => v.s === list[0].s) ? list[0].s : null;
      const job = { ctrl, mode: wanted, rec, surah: single, done: list.length - todo.length, total: list.length, promise: null };
      this.job = job;
      emit("offlineaudio:progress");
      job.promise = this._work(job, todo, onProgress);
      const res = await job.promise;
      this.paused = res === "cancel" && job.mode === MODE_MANUAL && job.surah ? { rec: job.rec, surah: job.surah } : null;
      emit("offlineaudio:change");
      return res;
    }

    async _promote(keys) {
      const now = Date.now();
      await this._run(["verses"], "readwrite", (tx) => {
        const st = tx.objectStore("verses");
        for (const k of keys) {
          const info = this.idx.get(k);
          if (!info) continue;
          info.m = MODE_MANUAL; info.u = now;
          st.put(info, k);
        }
      });
    }

    async _work(job, todo, onProgress) {
      navigator.storage?.persist?.().catch?.(() => { });
      let next = 0, failed = false;
      const { ctrl, rec } = job;

      const worker = async () => {
        while (!ctrl.signal.aborted && !failed) {
          const v = todo[next++];
          if (!v) return;
          const key = keyOf(rec, v.s, v.a);
          let blob = null;
          for (let t2 = 0; t2 < RETRIES && !blob; t2++) {
            try {
              const r = await fetch(`${EVERYAYAH_BASE}${keyOf(rec, v.s, v.a)}.mp3`, { signal: ctrl.signal });
              if (!r.ok) throw new Error(String(r.status));
              blob = await r.blob();
              if (!blob.size) blob = null;
            } catch {
              if (ctrl.signal.aborted) return;
              if (t2 < RETRIES - 1) await new Promise((res) => setTimeout(res, 800 * (t2 + 1)));
            }
          }
          if (!blob) { failed = true; return; }
          const info = { m: job.mode, u: Date.now(), z: blob.size };
          try {
            await this._run(["ayat", "verses"], "readwrite", (tx) => {
              tx.objectStore("ayat").put(blob, key);
              return tx.objectStore("verses").put(info, key);
            });
          } catch { failed = true; return; }
          this.idx.set(key, info);
          job.done++;
          onProgress?.(job);
          emit("offlineaudio:progress");
        }
      };

      try {
        await Promise.all(Array.from({ length: PARALLEL }, worker));
      } finally { this.job = null; }
      if (ctrl.signal.aborted) return "cancel";
      return failed ? "fail" : "ok";
    }

    async _removeKeys(keys) {
      if (!keys.length) return 0;
      await this._run(["ayat", "verses"], "readwrite", (tx) => {
        const a = tx.objectStore("ayat");
        const v = tx.objectStore("verses");
        for (const k of keys) { a.delete(k); v.delete(k); }
      });
      keys.forEach((k) => this.idx.delete(k));
      emit("offlineaudio:change");
      return keys.length;
    }

    _keysWhere(pred) {
      const out = [];
      for (const [k, info] of this.idx) if (pred(parseKey(k), info)) out.push(k);
      return out;
    }

    async removeSurah(rec, s) {
      const j = this.job;
      if (j && j.rec === rec && j.surah === s) { j.ctrl.abort(); await j.promise.catch(() => { }); }
      return this._removeKeys(this._keysWhere((p) => p.rec === rec && p.s === s));
    }

    removeAuto(rec) {
      return this._removeKeys(this._keysWhere((p, i) => i.m === MODE_AUTO && (!rec || p.rec === rec)));
    }

    async removeAll(rec) {
      const j = this.job;
      if (j && (!rec || j.rec === rec)) { j.ctrl.abort(); await j.promise.catch(() => { }); }
      return this._removeKeys(this._keysWhere((p) => !rec || p.rec === rec));
    }

    async cleanup() {
      const limit = Date.now() - AUTO_TTL_MS;
      return this._removeKeys(this._keysWhere((p, i) => i.m === MODE_AUTO && i.u < limit));
    }

    summary(rec) {
      const bySurah = new Map();
      let verses = 0, bytes = 0, auto = 0;
      for (const [k, info] of this.idx) {
        const p = parseKey(k);
        if (p.rec !== rec) continue;
        verses++; bytes += info.z || 0;
        if (info.m === MODE_AUTO) auto++;
        let row = bySurah.get(p.s);
        if (!row) bySurah.set(p.s, (row = { s: p.s, count: 0, bytes: 0, auto: 0, manual: 0 }));
        row.count++; row.bytes += info.z || 0;
        if (info.m === MODE_AUTO) row.auto++; else row.manual++;
      }
      return { verses, bytes, auto, surahs: [...bySurah.values()].sort((x, y) => x.s - y.s) };
    }

    surahBytes(rec, s) {
      let bytes = 0;
      for (const [k, info] of this.idx) {
        const p = parseKey(k);
        if (p.rec === rec && p.s === s) bytes += info.z || 0;
      }
      return bytes;
    }

    reciters() {
      const map = new Map();
      for (const [k, info] of this.idx) {
        const { rec } = parseKey(k);
        const r = map.get(rec) || { rec, verses: 0, bytes: 0 };
        r.verses++; r.bytes += info.z || 0;
        map.set(rec, r);
      }
      return [...map.values()];
    }
  }

  // ============================================================
  //  2. ÉCRAN DE GESTION
  // ============================================================

  class OfflineAudioManager {
    constructor(store) {
      this.store = store;
      this.root = null;
      this.overlayEl = null;
      this._storageHtml = "";
      window.addEventListener("offlineaudio:change", () => this._renderIfOpen());
      window.addEventListener("offlineaudio:progress", () => this._updateJob());
    }

    open() {
      const om = window.overlayManager;
      if (!om) return;
      om.closeMenu?.();
      const overlay = om.lazyLoadOverlay("offline");
      if (!overlay?.content) return;
      this.root = overlay.content;
      this.overlayEl = overlay.element;
      this._render();
      om.showOverlay("offline");
    }

    _isOpen() { return !!this.root && !!this.overlayEl?.classList.contains("show"); }
    _renderIfOpen() { if (this._isOpen()) this._render(); }
    _currentRec() { return window.quranAudio?.reciter?.id || null; }

    async _storageLine() {
      try {
        const { usage, quota } = await navigator.storage.estimate();
        return `💾 ${t("offline_usage", { used: fmtBytes(usage), total: fmtBytes(quota) })}`;
      } catch { return ""; }
    }

    _surahRow(rec, r) {
      const info = window.quranCalculator?.getSurah?.(r.s);
      const total = info?.verses_count || 0;
      const autoOnly = r.auto > 0 && !r.manual;
      const tagKey = autoOnly ? "offline_auto" : r.auto ? "offline_mixed" : "offline_manual";
      const tag = t(tagKey);
      const playable = total && r.count >= total;
      const resumable = total && r.manual > 0 && r.count < total;
      const ayahUnit = t("offline_verses");
      // En cours : « 4 / 7 » ; terminé : le total seul
      const countText = playable ? String(total) : autoOnly ? String(r.count) : `${r.count} / ${total || "?"}`;
      return `
      <div class="offline-row" data-rec="${rec}" data-surah="${r.s}">
        <div class="offline-row-main">
          <div class="offline-line">
            <span class="offline-row-name">${r.s}. ${surahName(r.s)}</span>
            <span class="offline-row-actions">
              ${resumable ? `<button type="button" class="offline-resume" data-act="download" data-rec="${rec}" data-surah="${r.s}" aria-label="${t("offline_resume")}">⬇️</button>` : ""}
              ${playable ? `<button type="button" class="offline-play" data-act="play" data-rec="${rec}" data-surah="${r.s}" aria-label="${UIKit.t("audio.play")}">▶️</button>` : ""}
              <button type="button" class="offline-del" data-act="del-surah" data-rec="${rec}" data-surah="${r.s}" aria-label="${UIKit.t("common.delete")}">🗑️</button>
            </span>
          </div>
          <div class="offline-line sub">
            <span class="offline-tag${autoOnly ? " auto" : ""}">${tag}</span>
            <span class="offline-row-meta"><bdi dir="ltr" class="offline-count">${countText}</bdi> ${ayahUnit} • <bdi dir="ltr">${fmtBytes(r.bytes)}</bdi></span>
          </div>
          ${total && !autoOnly ? `<div class="offline-bar mini"><span style="width:${Math.round((r.count / total) * 100)}%"></span></div>` : ""}
        </div>
      </div>`;
    }

    _remoteRows(rec, downloadedSurahs) {
      const all = window.quranCalculator?.getAllSurahs?.() || [];
      const ayahUnit = t("offline_verses");
      const rows = all
        .filter((su) => !downloadedSurahs.has(su.s_id))
        .map(
          (su) => `
        <div class="offline-row" data-rec="${rec}" data-surah="${su.s_id}">
          <div class="offline-row-main">
            <div class="offline-line">
              <span class="offline-row-name">${su.s_id}. ${surahName(su.s_id)}</span>
              <span class="offline-row-actions">
                <button type="button" class="offline-resume" data-act="download" data-rec="${rec}" data-surah="${su.s_id}" aria-label="${UIKit.t("common.download")}">⬇️</button>
              </span>
            </div>
            <div class="offline-line sub">
              <span class="offline-row-meta">${String(su.verses_count)} ${ayahUnit}</span>
            </div>
          </div>
        </div>`,
        );
      if (!rows.length) return "";
      return `
<details class="offline-remote" data-key="remote">
          <summary class="offline-remote-head">⬇️ ${t("offline_other_surahs", { n: rows.length })}</summary>
          <div class="offline-list">${rows.join("")}</div>
        </details>`;
    }

    _render() {
      if (!this.root) return;
      const scroll = this.root.scrollTop;
      const openState = new Map([...this.root.querySelectorAll("details[data-key]")].map((d) => [d.dataset.key, d.open]));
      const st = this.store;
      const active = this._currentRec();
      const ayahUnit = t("offline_verses");

      const list = st.reciters();
      if (active && !list.some((r) => r.rec === active)) list.push({ rec: active, verses: 0, bytes: 0 });
      list.sort((x, y) => (y.rec === active) - (x.rec === active) || y.bytes - x.bytes);
      const totalBytes = list.reduce((n, r) => n + r.bytes, 0);
      const totalVerses = list.reduce((n, r) => n + r.verses, 0);
      const autoCount = list.reduce((n, r) => n + st.summary(r.rec).auto, 0);

      const blocks = list
        .map((r) => {
          const sum = st.summary(r.rec);
          return `
<details class="offline-reciter-block" data-key="${r.rec}"${r.rec === active ? " open" : ""}>
            <summary class="offline-reciter-head">
              <div class="offline-reciter-main">
                <div class="offline-line">
                  <span class="offline-reciter-name">${reciterName(r.rec)}</span>
                  <button type="button" class="offline-del" data-act="del-rec" data-rec="${r.rec}" aria-label="${t("offline_delete_reciter", { name: reciterName(r.rec) })}">🗑️</button>
                </div>
                <div class="offline-line sub">
                  ${r.rec === active ? `<span class="offline-tag">${t("offline_current")}</span>` : "<span></span>"}
                  <span class="offline-row-meta"><bdi dir="ltr">${fmtBytes(r.bytes)}</bdi></span>
                </div>
              </div>
            </summary>
            <div class="offline-list">${sum.surahs.map((row) => this._surahRow(r.rec, row)).join("")}</div>
            ${r.rec === active ? this._remoteRows(r.rec, new Set(sum.surahs.map((x) => x.s))) : ""}
          </details>`;
        })
        .join("");

      this.root.innerHTML = `
        <div class="offline-wrap">
          <div class="offline-summary">
          <div class="offline-usage">📦 ${String(totalVerses)} ${ayahUnit} • ${fmtBytes(totalBytes)}</div>
<div class="offline-free" id="offlineStorage">${this._storageHtml || "&nbsp;"}</div>
          </div>

          <div class="offline-job" id="offlineJob" hidden></div>

          ${blocks || `<div class="empty-message">${t("offline_empty")}</div>`}

          <div class="offline-danger">
            <div class="offline-actions">
              <button type="button" class="offline-btn" data-act="clear-auto" ${autoCount ? "" : "disabled"}>
                🧹 ${t("offline_clear_auto", { n: autoCount })}
              </button>
              <button type="button" class="offline-btn danger" data-act="clear-all" ${totalVerses ? "" : "disabled"}>
                🗑️ ${t("offline_clear_all")}
              </button>
            </div>
            <p class="offline-hint">${t("offline_hint")}</p>
          </div>
        </div>`;

      this.root.querySelectorAll("details[data-key]").forEach((d) => {
        if (openState.has(d.dataset.key)) d.open = openState.get(d.dataset.key);
      });
      this.root.scrollTop = scroll;

      this._bind();
      this._updateJob();
      this._storageLine().then((html) => {
        this._storageHtml = html;
        const el = this.root?.querySelector("#offlineStorage");
        if (el) el.innerHTML = html || "&nbsp;";
      });
    }

    _bind() {
      const st = this.store;
      const confirm = (msg) => UIKit.confirm(msg);
      const toast = (m) => window.quranApp?.showToast?.(m);

      this.root.querySelector(".offline-wrap").addEventListener("click", async (e) => {
        const btn = e.target.closest("[data-act]");
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        const { act, rec } = btn.dataset;
        const surah = Number(btn.dataset.surah);

        if (act === "del-surah") {
          if (await confirm(t("offline_delete_surah", { name: surahName(surah) }))) st.removeSurah(rec, surah);
        } else if (act === "del-rec") {
          if (await confirm(t("offline_delete_reciter", { name: reciterName(rec) }))) st.removeAll(rec);
        } else if (act === "clear-auto") {
          if (await confirm(t("offline_confirm_auto"))) st.removeAuto();
        } else if (act === "clear-all") {
          if (await confirm(t("offline_confirm_all"))) st.removeAll();
        } else if (act === "play") {
          const player = window.quranAudio;
          if (!player) return toast(t("offline_player_unavailable"));
          const om = window.overlayManager;
          for (let i = 0; om?.currentOverlay && i < 5; i++) om.closeOverlay(om.currentOverlay);
          player.setReciter(rec);
          player.playSurahContinuous(surah, 1);
        } else if (act === "download") {
          if (!navigator.onLine) return toast(UIKit.t("toasts.no_connection"));
          const total = window.quranCalculator?.getSurah?.(surah)?.verses_count;
          if (!total) return;
          const res = await st.download(rec, st.surahList(surah, total), "manual");
          manager.toastResult(res, { busy: true });
        }
      });
    }

    _pausedState() {
      const p = this.store.paused;
      const total = p && window.quranCalculator?.getSurah?.(p.surah)?.verses_count;
      if (!total) return null;
      const { have } = this.store.status(p.rec, this.store.surahList(p.surah, total));
      return have > 0 && have < total ? { ...p, done: have, total } : null;
    }

    _updateJob() {
      const el = this.root?.querySelector("#offlineJob");
      if (!el) return;
      const job = this.store.job;
      this.root.querySelectorAll(".offline-row.is-running").forEach((r) => r.classList.remove("is-running"));
      if (job?.surah) {
        const row = this.root.querySelector(`.offline-row[data-rec="${job.rec}"][data-surah="${job.surah}"]`);
        if (row) {
          row.querySelector(".offline-resume")?.style.setProperty("visibility", "hidden");
          row.classList.add("is-running");
          const count = row.querySelector(".offline-count");
          if (count && job.mode !== MODE_AUTO) count.innerHTML = `${job.done} / ${job.total}`;
          const fill = row.querySelector(".offline-bar.mini span");
          if (fill && job.mode !== MODE_AUTO) fill.style.width = `${job.total ? Math.round((job.done / job.total) * 100) : 0}%`;
        }
      }
      const paused = job ? null : this._pausedState();
      el.classList.toggle("is-paused", !!paused);
      if (!job && !paused) {
        el.hidden = true;
        el.dataset.state = "";
        return;
      }
      el.hidden = false;

      const state = job ? "running" : "paused";
      if (el.dataset.state !== state) {
        el.dataset.state = state;
        el.innerHTML = `
        <div class="offline-job-main">
          <div class="offline-line">
            <span class="offline-job-name"></span>
            ${state === "running"
              ? `<button type="button" class="offline-icon-btn" id="offlineCancel" aria-label="${t("offline_pause")}">⏸</button>`
              : `<button type="button" class="offline-icon-btn" id="offlineResume" data-act="download" aria-label="${t("offline_resume")}">▶️</button>`}
          </div>
          <div class="offline-line sub">
            <span class="offline-tag"></span>
            <span class="offline-row-meta"></span>
          </div>
        </div>
        <div class="offline-bar"><span></span></div>`;
        el.querySelector("#offlineCancel")?.addEventListener("click", () => this.store.cancel());
      }

      const cur = job || paused;
      const isAuto = job?.mode === MODE_AUTO;
      const pct = cur.total ? Math.round((cur.done / cur.total) * 100) : 0;
      const bytes = cur.surah ? this.store.surahBytes(cur.rec, cur.surah) : 0;
      const tag = el.querySelector(".offline-tag");
      el.querySelector(".offline-job-name").textContent = `⏳ ${cur.surah ? `${cur.surah}. ${surahName(cur.surah)}` : t("offline_downloads")}`;
      tag.textContent = t(isAuto ? "offline_auto" : "offline_manual");
      tag.classList.toggle("auto", isAuto);
      el.querySelector(".offline-row-meta").innerHTML = `<bdi dir="ltr">${cur.done} / ${cur.total}</bdi> • <bdi dir="ltr">${fmtBytes(bytes)}</bdi>`;
      if (!job) {
        const resume = el.querySelector("#offlineResume");
        resume.dataset.rec = paused.rec;
        resume.dataset.surah = paused.surah;
      }
      el.querySelector(".offline-bar span").style.width = `${pct}%`;
    }

    toastResult(res, { busy = false } = {}) {
      const toast = window.quranApp?.showToast;
      if (!toast) return;
      if (res === "ok") toast(UIKit.t("toasts.download_complete") || "✅");
      else if (res === "fail") toast(UIKit.t("toasts.download_failed"));
      else if (res === "busy" && busy) toast(UIKit.t("toasts.download_in_progress") || "⏳");
    }
  }

  // ---------- Démarrage ----------

  const store = new OfflineAudioStore();
  const manager = new OfflineAudioManager(store);

  window.offlineAudio = {
    ready: store.ready,
    has: (rec, s, a) => store.has(rec, s, a),
    getUrl: (rec, s, a) => store.getUrl(rec, s, a),
    status: (rec, list) => store.status(rec, list),
    surahList: (s, count) => store.surahList(s, count),
    download: (rec, list, mode, cb) => store.download(rec, list, mode, cb),
    cancel: () => store.cancel(),
    removeSurah: (rec, s) => store.removeSurah(rec, s),
    summary: (rec) => store.summary(rec),
    get job() { return store.job; },
    openManager: () => manager.open(),
    toastResult: (res, opts) => manager.toastResult(res, opts),
    _store: store,
  };
})();