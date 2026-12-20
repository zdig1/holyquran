// www/quranlab.js
window.QURANLAB_KEY = "qlk_v1_kpommvynlzou_053gurx1-B32LSsTaQTsjo";
// Couche d'intégration TajweedFormer V4 pour Tahfiz v1.0.0 (Cordova + Preview PC)
const QuranSDKState = Object.freeze({
  UNINITIALIZED: "UNINITIALIZED",
  LOADING: "LOADING",
  READY: "READY",
  LISTENING: "LISTENING",
  STOPPING: "STOPPING",
  ERROR: "ERROR",
});

const QuranSDKErrorCode = Object.freeze({
  MISSING_KEY: "MISSING_KEY",
  AUTH_OR_ORIGIN: "AUTH_OR_ORIGIN",
  NETWORK: "NETWORK",
  MIC_PERMISSION: "MIC_PERMISSION",
  MIC_UNAVAILABLE: "MIC_UNAVAILABLE",
  UNSUPPORTED_ENV: "UNSUPPORTED_ENV",
  SESSION_FAILED: "SESSION_FAILED",
});

class QuranSDKError extends Error {
  constructor(code, messageAr, messageFr, cause = null, recoverable = true) {
    super(messageFr || messageAr);
    this.name = "QuranSDKError";
    this.code = code;
    this.messageAr = messageAr;
    this.messageFr = messageFr;
    this.cause = cause;
    this.recoverable = recoverable;
  }
}

const TahfizSDK = (() => {
  let state = QuranSDKState.UNINITIALIZED;
  let lastError = null;
  let config = { apiKey: "", endOnSilenceMs: 1500 };

  const stateListeners = new Set();
  const chunkListeners = new Set();
  const errorListeners = new Set();

  function setState(nextState, error = null) {
    state = nextState;
    if (error) {
      lastError = error;
    } else if (
      nextState === QuranSDKState.READY ||
      nextState === QuranSDKState.LISTENING
    ) {
      lastError = null;
    }
    const snapshot = getStatus();
    stateListeners.forEach((cb) => {
      try {
        cb(snapshot);
      } catch (e) {
        console.error("[TahfizSDK] Erreur listener état:", e);
      }
    });
  }

  function emitError(err) {
    const normalized = err instanceof QuranSDKError ? err : normalizeError(err);
    lastError = normalized;
    errorListeners.forEach((cb) => {
      try {
        cb(normalized);
      } catch (e) {
        console.error("[TahfizSDK] Erreur listener erreur:", e);
      }
    });
    return normalized;
  }

  function emitChunk(rawChunk) {
    const normalized = normalizeChunk(rawChunk);
    chunkListeners.forEach((cb) => {
      try {
        cb(normalized);
      } catch (e) {
        console.error("[TahfizSDK] Erreur listener chunk:", e);
      }
    });
  }

  function normalizeError(err) {
    const rawMsg = String(
      (err && (err.message || err.reason || err)) || "",
    ).toLowerCase();

    if (
      rawMsg.includes("permission") ||
      rawMsg.includes("notallowederror") ||
      rawMsg.includes("record_audio")
    ) {
      return new QuranSDKError(
        QuranSDKErrorCode.MIC_PERMISSION,
        "تم رفض إذن الميكروفون. فعّل الصلاحية من إعدادات الهاتف.",
        "Permission microphone refusée. Activez-la dans les paramètres Android.",
        err,
        true,
      );
    }

    if (
      rawMsg.includes("notfounderror") ||
      rawMsg.includes("audiocapture") ||
      rawMsg.includes("microphone")
    ) {
      return new QuranSDKError(
        QuranSDKErrorCode.MIC_UNAVAILABLE,
        "تعذر الوصول إلى الميكروفون أو الجهاز مشغول.",
        "Microphone indisponible ou occupé par une autre application.",
        err,
        true,
      );
    }

    if (
      rawMsg.includes("network") ||
      rawMsg.includes("fetch") ||
      rawMsg.includes("download") ||
      rawMsg.includes("offline")
    ) {
      return new QuranSDKError(
        QuranSDKErrorCode.NETWORK,
        "تعذر تحميل النموذج. تأكد من الاتصال بالإنترنت في التشغيل الأول.",
        "Erreur réseau lors du téléchargement/vérification du modèle. Vérifiez la connexion au premier lancement.",
        err,
        true,
      );
    }

    if (
      rawMsg.includes("key") ||
      rawMsg.includes("origin") ||
      rawMsg.includes("unauthorized") ||
      rawMsg.includes("401") ||
      rawMsg.includes("403")
    ) {
      return new QuranSDKError(
        QuranSDKErrorCode.AUTH_OR_ORIGIN,
        "مفتاح SDK غير صالح أو النطاق غير مسموح به.",
        "Clé SDK invalide ou origine non autorisée pour ce contexte.",
        err,
        false,
      );
    }

    return new QuranSDKError(
      QuranSDKErrorCode.SESSION_FAILED,
      "حدث خطأ أثناء معالجة التلاوة.",
      rawMsg || "Erreur inattendue lors de la session Quran Lab.",
      err,
      true,
    );
  }

  function normalizeChunk(rawChunk) {
    const decoded = (rawChunk && rawChunk.decoded) || rawChunk || {};
    const tokens = Array.isArray(decoded.tokens) ? decoded.tokens : [];
    const settled =
      typeof decoded.settled === "number" ? decoded.settled : tokens.length;
    const isFinal = Boolean(decoded.isFinal || (rawChunk && rawChunk.isFinal));
    const tajweed = (rawChunk && rawChunk.tajweed) || decoded.tajweed || null;
    const text =
      typeof decoded.text === "string"
        ? decoded.text
        : tokens.map((t) => t.name || "").join(" ");

    return { text, tokens, settled, isFinal, tajweed, raw: rawChunk };
  }

  async function ensureMicrophonePermissionCordova() {
    const perms =
      window.cordova &&
      window.cordova.plugins &&
      window.cordova.plugins.permissions;
    if (!perms) return;

    await new Promise((resolve, reject) => {
      perms.checkPermission(
        perms.RECORD_AUDIO,
        (status) => {
          if (status.hasPermission) {
            resolve();
            return;
          }
          perms.requestPermission(
            perms.RECORD_AUDIO,
            (reqStatus) => {
              if (reqStatus.hasPermission) {
                resolve();
              } else {
                reject(
                  new QuranSDKError(
                    QuranSDKErrorCode.MIC_PERMISSION,
                    "يرجى منح صلاحية الميكروفون لبدء الاستماع.",
                    "L'autorisation d'accès au microphone est requise.",
                    null,
                    true,
                  ),
                );
              }
            },
            (err) => reject(normalizeError(err)),
          );
        },
        (err) => reject(normalizeError(err)),
      );
    });
  }

  async function init(options = {}) {
    if (state === QuranSDKState.LOADING || state === QuranSDKState.LISTENING) {
      return getStatus();
    }

    const apiKey = typeof options === "string" ? options : options.apiKey || "";
    config = {
      ...config,
      ...(typeof options === "object" ? options : {}),
      apiKey: apiKey.trim(),
    };

    if (!config.apiKey || config.apiKey === "VOTRE_CLE_QURANLAB") {
      const err = new QuranSDKError(
        QuranSDKErrorCode.MISSING_KEY,
        "أضف مفتاح Quran Lab من sdk.quranlab.ai قبل البدء.",
        "Clé API Quran Lab manquante. Ajoutez une clé générée sur sdk.quranlab.ai.",
        null,
        false,
      );
      setState(QuranSDKState.ERROR, err);
      emitError(err);
      throw err;
    }

    setState(QuranSDKState.LOADING, null);

    try {
      if (
        !(
          window.CordovaQuranLab &&
          typeof window.CordovaQuranLab.init === "function"
        )
      ) {
        throw new QuranSDKError(
          QuranSDKErrorCode.UNSUPPORTED_ENV,
          "حزمة Quran Lab غير مضافة بعد إلى المشروع.",
          "Plugin Cordova Quran Lab introuvable.",
          null,
          false,
        );
      }

      await new Promise((resolve, reject) => {
        window.CordovaQuranLab.init(
          { apiKey: config.apiKey },
          () => resolve(),
          (err) => reject(normalizeError(err)),
        );
      });

      setState(QuranSDKState.READY, null);
      return getStatus();
    } catch (rawErr) {
      const err = emitError(rawErr);
      setState(QuranSDKState.ERROR, err);
      throw err;
    }
  }

  async function startListening(sessionOptions = {}) {
    if (
      state === QuranSDKState.UNINITIALIZED ||
      state === QuranSDKState.ERROR
    ) {
      await init(config);
    }

    if (state !== QuranSDKState.READY) {
      throw new QuranSDKError(
        QuranSDKErrorCode.SESSION_FAILED,
        "النموذج غير جاهز لبدء الاستماع حاليًا.",
        `Impossible de démarrer l'écoute dans l'état actuel (${state}).`,
        null,
        true,
      );
    }

    try {
      await ensureMicrophonePermissionCordova();
      setState(QuranSDKState.LISTENING, null);

      const endOnSilenceMs =
        sessionOptions.endOnSilenceMs || config.endOnSilenceMs;

      await new Promise((resolve, reject) => {
        let done = false;
        const to = setTimeout(() => {
          if (done) return;
          done = true;
          const err = new QuranSDKError(
            QuranSDKErrorCode.SESSION_FAILED,
            "انتهت مهلة بدء الاستماع.",
            "Délai dépassé en attendant le démarrage de la session.",
            null,
            true,
          );
          const normErr = emitError(err);
          setState(QuranSDKState.READY, normErr);
          reject(normErr);
        }, 20000);

        window.CordovaQuranLab.listen(
          { endOnSilenceMs },
          (chunk) => {
            if (!done && chunk?.decoded?.isFinal) {
              done = true;
              clearTimeout(to);
              resolve();
            }
            emitChunk(chunk);
            if (chunk && chunk.decoded && chunk.decoded.isFinal) {
              setState(QuranSDKState.READY, null);
            }
          },
          (err) => {
            clearTimeout(to);
            const normErr = emitError(err);
            setState(QuranSDKState.READY, normErr);
            if (!done) {
              done = true;
              reject(normErr);
            }
          },
          () => {
            if (done) return;
            done = true;
            clearTimeout(to);
            resolve();
          },
        );
      });

      return getStatus();
    } catch (rawErr) {
      const err = emitError(rawErr);
      setState(QuranSDKState.READY, err);
      throw err;
    }
  }

  async function stopListening() {
    if (state !== QuranSDKState.LISTENING) {
      return getStatus();
    }

    setState(QuranSDKState.STOPPING, null);

    try {
      if (window.CordovaQuranLab && window.CordovaQuranLab.stopListen) {
        await new Promise((resolve) =>
          window.CordovaQuranLab.stopListen(resolve, resolve),
        );
      }
      setState(QuranSDKState.READY, null);
      return getStatus();
    } catch (rawErr) {
      const err = emitError(rawErr);
      setState(QuranSDKState.READY, err);
      throw err;
    }
  }

  function getStatus() {
    return {
      state,
      isListening: state === QuranSDKState.LISTENING,
      isReady: state === QuranSDKState.READY,
      lastError,
    };
  }

  function onStateChange(callback) {
    stateListeners.add(callback);
    return () => stateListeners.delete(callback);
  }

  function onChunk(callback) {
    chunkListeners.add(callback);
    return () => chunkListeners.delete(callback);
  }

  function onError(callback) {
    errorListeners.add(callback);
    return () => errorListeners.delete(callback);
  }

  return {
    init,
    startListening,
    stopListening,
    getStatus,
    onStateChange,
    onChunk,
    onError,
  };
})();
window.TahfizSDK = TahfizSDK;
// ============================================================
//  Rôle : overlay commandes/notifications + FAB récitation
// ============================================================
// Icônes de la récitation (les autres viennent de audioIcon() dans audio-versets.js, comme la mini-barre audio)
const RECITE_ICONS = {
  mic: '<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff:
    '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>',
  repeat:
    '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
};
const reciteIcon = (name, size = 22) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${RECITE_ICONS[name]}</svg>`;
const reciteAudioIcon = (name, size = 22) =>
  typeof audioIcon === "function" ? audioIcon(name, size) : "";
class ReciteUI {
  constructor() {
    this.elements = {}; // éléments de la feuille d'installation
    this.notifications = [];
    this.lastNotification = "";
    this._run = null; // prise en cours
    this._paused = null; // { pos } en pause
    this._abort = false;
    this._range = null; // { sourate, from, to }
    this._ref = null; // sons attendus (model.reference)
    this._refTried = false;
    this._cfg = {}; // { strict }
    this._ratio = 0.5;
    this._hiding = false;
    this._collapsed = false;
    this._fabVisible = false;
    this._barEl = null;
    this._fabEl = null;
    this._sheet = null;
    this._onOptsChange = null;
    this._hl = null; // surlignages CSS
    this._painted = new Map();
    this._vstat = new Map();
    this._done = new Set();
    this._bound = false;
    this._dl = null;
    this._tokenNames = null;
  }

  _bindSdk() {
    if (this._bound || !window.TahfizSDK) return;
    this._bound = true;
    const sdk = window.TahfizSDK;
    this._unsubChunk = sdk.onChunk((chunk) => this._handleChunk(chunk));
    this._unsubState = sdk.onStateChange((status) => this._handleState(status));
    this._unsubError = sdk.onError((err) => this._handleError(err));
    document.addEventListener("click", (e) => this._onWordTap(e), true);
    window.addEventListener("quranlab:interrupted", (e) => {
      if (e.detail?.cause === "INTERRUPTION" && this._run)
        window.quranApp?.showToast?.("⏸ " + this._tr("recite.interrupted"));
    });
  }

  _pushNotification(text) {
    if (!text) return;
    if (window.RECITE_DEBUG) console.log("[recite]", text);
    this.lastNotification = text;
    this.notifications.push(text);
    if (this.notifications.length > 30) this.notifications.shift();

    if (this.elements.heardEl) {
      this.elements.heardEl.textContent = text;
    }
    if (this.elements.logEl) {
      const line = UIKit.el("div");
      line.textContent = text;
      this.elements.logEl.appendChild(line);
      this.elements.logEl.scrollTop = this.elements.logEl.scrollHeight;
    }
    this._syncBar();
  }

  _handleChunk(chunk) {
    if (!chunk) return;
    if (!this._tokenNames) this._tokenNames = new Map();
    (chunk.tokens || []).forEach((t) => {
      if (t.id != null && t.name) this._tokenNames.set(t.id, t.name);
    });
    if (this._abort) return;
    if (chunk.text && this.elements.heardEl)
      this.elements.heardEl.textContent = chunk.text;
    const run = this._run;
    if (run) {
      run.heard = Math.max(run.heard, Number(chunk.settled) || 0);
      if (this._ref) this._advance(chunk, run);
      else {
        const pct = Math.min(100, Math.round((run.heard / run.expected) * 100));
        this.lastNotification = `${run.pos.sourate}:${run.pos.aya} · ${pct}%`;
      }
      this._syncBar();
    }
    if (chunk.isFinal) {
      this._pushNotification(
        `✅ ${chunk.settled}/${chunk.raw?.decoded?.ids?.length ?? chunk.tokens?.length ?? 0}`,
      );
      this._syncButtons();
      this._endReason = chunk.raw?.decoded?.endReason || "";
      setTimeout(() => this._onTakeEnd(), 0);
    }
  }

  _handleState(status) {
    this._syncButtons();
    this._syncBar();
    if (status?.state === "LISTENING") {
      this._pushNotification("🎧 استماع نشط");
    }
  }
  _errKey(err) {
    const code = String(err?.cause?.code || err?.code || "").toLowerCase();
    if (code === "microphone_denied" || code === "mic_permission")
      return "recite.err_mic";
    if (code === "mic_unavailable" || code === "microphone_unavailable")
      return "recite.err_mic_busy";
    if (
      [
        "invalid_key",
        "missing_key",
        "auth_or_origin",
        "server_rejected",
      ].includes(code)
    )
      return "recite.err_key";
    if (code === "storage_full") return "recite.err_storage";
    if (["needs_connection", "network_not_permitted", "network"].includes(code))
      return "toasts.no_connection";
    return null;
  }

  _handleError(err) {
    if (err && err === this._lastErr) return; // même erreur reçue par onError puis par le catch : un seul toast
    this._dl?.fail?.();
    this._dl = null;
    this._lastErr = err;
    this._run = null;
    this._paused = null;
    this._abort = true;
    this._clearCurrent();
    const c = err?.cause;
    const msg = c?.code
      ? `${c.code}: ${c.message}${c.fix ? " — " + c.fix : ""} [${c.stage || ""}/${c.reason || ""} ${c.http || ""} ${c.errorCode || ""}]`
      : err?.messageAr || err?.messageFr || err?.message || "خطأ";
    this._pushNotification(`❌ ${msg}`);
    document.querySelector(".recite-progress")?.classList.add("hidden");
    const key =
      this._errKey(err) ||
      (navigator.onLine === false || (c?.code === "download_failed" && !c?.http)
        ? "toasts.no_connection"
        : null);
    if (key) UIKit.toast(key);
    else window.quranApp?.showToast?.(`❌ ${c?.code || err?.code || "error"}`);
    this._syncButtons();
    this.hideBar();
  }

  _getTopAyah() {
    const scrollEl = document.getElementById("versesScroll");
    const headerEl = document.querySelector(".header");
    if (scrollEl) {
      const scrollRect = scrollEl.getBoundingClientRect();
      const headerBottom = headerEl
        ? headerEl.getBoundingClientRect().bottom
        : scrollRect.top;
      const topEdge = Math.max(scrollRect.top, headerBottom) + 2;
      const cards = [
        ...scrollEl.querySelectorAll(".verse-card[data-sourate][data-aya]"),
      ];
      for (const card of cards) {
        const rect = card.getBoundingClientRect();
        if (rect.bottom > topEdge && rect.top < scrollRect.bottom) {
          return {
            sourate: parseInt(card.dataset.sourate, 10) || 1,
            aya: parseInt(card.dataset.aya, 10) || 1,
          };
        }
      }
    }
    return window.quranApp?.getCurrentPosition?.() || { sourate: 1, aya: 1 };
  }

  _getExpectedText(pos) {
    const verse = (
      window.quranReader?.getSourateVerses?.(pos.sourate) || []
    ).find((v) => v.a === pos.aya);
    return verse?.t
      ? UIKit.stripTrailingAyahNumber(verse.t)
        .replace(/[\u06DE\u06E9]/g, "")
        .trim()
      : "";
  }

  _tr(key, vars = null) {
    return UIKit.t(key, vars);
  }

  async showOverlay(startPos = null) {
    if (this._fabVisible && (this._run || this._paused)) {
      this._collapsed = false;
      this._syncBar();
      return;
    }
    this._bindSdk();
    this.hideBar();

    const om = window.overlayManager;
    if (!om) return;
    const overlay = om.lazyLoadOverlay("recite");
    if (!overlay?.element || !overlay?.content) return;

    window.quranAudio?.stop?.(); // audio et récitation s'excluent

    this._sheet = overlay;
    this.elements.content = overlay.content;
    this._render(startPos || this._getTopAyah());
    om.showOverlay("recite");
  }

  _closeSheet() {
    const om = window.overlayManager;
    if (om?.currentOverlay === "recite") om.closeOverlay("recite");
  }

  _render(pos) {
    const c = this.elements.content;
    if (!c) return;
    const T = (k, f) => this._tr(k, f);
    const total = window.quranCalculator?.getTotalAyahs(pos.sourate) || pos.aya;
    const cfg = { from: pos.aya, to: total };
    c.innerHTML = `
      <div class="mem-overlay-body">
        <div class="aya-pair">
          <div>
            <label style="font-size:var(--text-sm); color:var(--text-light); margin-bottom:4px; display:block;">${T("recite.from")}</label>
            ${UIKit.selectHtml("reciteFromBtn", String(cfg.from))}
          </div>
          <div>
            <label style="font-size:var(--text-sm); color:var(--text-light); margin-bottom:4px; display:block;">${T("recite.to")}</label>
            ${UIKit.selectHtml("reciteToBtn", String(cfg.to))}
          </div>
        </div>

        <div class="recite-opts-row">
          <button type="button" class="mem-edit-btn recite-opts-btn">
            ⚙ ${T("recite.options")}
          </button>
          <div class="mem-summary recite-opts-sum"></div>
        </div>

        <button type="button" class="mem-go recite-start-btn">${T("recite.start")}</button>
        <button type="button" class="mem-go recite-stop-btn" style="display:none; background:var(--surface-alt); border:var(--border-default); color:var(--text); margin-top: 10px;">⏹ ${T("recite.stop")}</button>
      </div>`;

    const ayahItems = (min, max) => {
      const lbl = UIKit.t("common.ayah");
      return Array.from({ length: max - min + 1 }, (_, i) => ({
        value: min + i,
        label: `${lbl} ${min + i}`,
      }));
    };
    const fromVal = c.querySelector("#reciteFromBtn .custom-select-val");
    const toVal = c.querySelector("#reciteToBtn .custom-select-val");
    c.querySelector("#reciteFromBtn").addEventListener("click", () => {
      UIKit.picker(
        "reciteFromPicker",
        T("recite.from"),
        ayahItems(1, total),
        cfg.from,
        (v) => {
          cfg.from = v;
          cfg.to = Math.max(cfg.to, v);
          fromVal.textContent = cfg.from;
          toVal.textContent = cfg.to;
        },
      );
    });
    c.querySelector("#reciteToBtn").addEventListener("click", () => {
      UIKit.picker(
        "reciteToPicker",
        T("recite.to"),
        ayahItems(cfg.from, total),
        cfg.to,
        (v) => {
          cfg.to = v;
          toVal.textContent = cfg.to;
        },
      );
    });
    c.querySelector(".recite-opts-btn").addEventListener("click", () =>
      this.showOptions(),
    );
    this._optsSummary();

    this.elements.startBtn = c.querySelector(".recite-start-btn");
    this.elements.stopBtn = c.querySelector(".recite-stop-btn");
    if (!window.TahfizSDK) {
      this.elements.startBtn.disabled = true;
      return;
    }
    this.elements.startBtn.addEventListener("click", async () => {
      this._range = { sourate: pos.sourate, from: cfg.from, to: cfg.to };
      await this.startRecitation({ sourate: pos.sourate, aya: cfg.from });
    });
    this.elements.stopBtn.addEventListener("click", () =>
      this.stopRecitation(),
    );

    this._syncButtons();
  }

  async startRecitation(pos = null, expectedText = null) {
    this._bindSdk();
    if (!window.TahfizSDK) return;
    window.quranAudio?.stop?.(); // audio et récitation s'excluent
    const o = this._opts();
    this._cfg = { ...(this._cfg || {}), strict: o.strict };
    this._hiding = o.hiding;
    this._ratio = { easy: 0.5, mid: 0.65, hard: 0.8 }[o.strict] || 0.5;
    const p = pos || this._getTopAyah();
    this._clearMarks();
    this._ref = null;
    this._refTried = false;
    const total = window.quranCalculator?.getTotalAyahs(p.sourate) || p.aya;
    if (
      !this._range ||
      this._range.sourate !== p.sourate ||
      p.aya < this._range.from ||
      p.aya > this._range.to
    ) {
      this._range = { sourate: p.sourate, from: p.aya, to: total };
    }
    this._vstat = new Map();
    this._collapsed = false;
    this._restore();
    await this._startTake(p, expectedText);
  }

  get isActive() {
    return this._fabVisible;
  }

  // 🎙 d'une carte verset : réciter cette seule آية
  async startVerse(sourate, aya) {
    if (this._run) await this.stopRecitation(true);
    this._range = { sourate, from: aya, to: aya };
    await this.startRecitation({ sourate, aya });
  }

  async repeatVerse(pos) {
    if (!pos) return;
    if (this._run) await this.stopRecitation(true);
    const key = `${pos.sourate}:${pos.aya}`;
    this._vstat?.delete(key);
    this._done?.delete(key);
    (this._painted?.get(key) || []).forEach(([k, r]) =>
      this._hl?.[k]?.delete(r),
    );
    this._painted?.delete(key);
    this._cardOf(pos)?.classList.remove("recite-done");
    await this._startTake(pos);
  }

  async _startTake(targetPos, expectedText = null) {
    const sdk = window.TahfizSDK;
    const text = expectedText ?? this._getExpectedText(targetPos);
    const letters = (text.match(/[\u0621-\u063A\u0641-\u064A]/g) || []).length; // lettres arabes du verset
    this._abort = false;
    this._run = {
      pos: targetPos,
      expected: Math.max(3, Math.round(letters * 1.4)),
      heard: 0,
      consumed: 0,
      progress: 0,
    };
    this._syncButtons(true);
    try {
      if (!sdk.getStatus().isReady) {
        const dl = this._showDownload();
        this._dl = dl; // pour pouvoir appeler dl.finish() / dl.fail() depuis _handleState / _handleError
      }
      if (!sdk.getStatus().isReady)
        await sdk.init({ apiKey: window.QURANLAB_KEY || "" });
      if (this._abort) {
        this._dl?.fail?.();
        this._dl = null;
        return;
      }
      this._dl?.finish?.();
      this._dl = null;
      if (!this._refTried) {
        this._refTried = true;
        await this._loadRef(targetPos);
      }
      if (this._abort) {
        this._dl?.fail?.();
        this._dl = null;
        return;
      }
      await sdk.startListening({
        surah: targetPos.sourate,
        ayah: { number: targetPos.aya, text },
        endOnSilenceMs: this._ref ? 4000 : 1500,
      });
      if (this._abort) return;
      this._markCard(targetPos);
      this._closeSheet();
      this.showBar();
    } catch (e) {
      this._dl?.fail?.();
      this._dl = null;
      this._handleError(e);
    } finally {
      this._syncButtons();
    }
  }

  async _onTakeEnd() {
    const run = this._run;
    if (!run || run.done) return;
    this._run = null;
    const { pos, expected, heard } = run;
    const why = this._endReason;
    this._endReason = "";
    if (why === "BACKGROUND" || why === "INTERRUPTED") {
      // appli quittée ou appel : pause, pas de nouvelle prise en arrière-plan
      this._paused = { pos };
      this._pushNotification("⏸");
      window.quranApp?.showToast?.("⏸ " + this._tr("recite.bg_paused"));
      await this._logScores(run);
      this._syncButtons();
      this._syncBar();
      return;
    }
    if (heard === 0) {
      // silence total : on s'arrête
      this._clearCurrent();
      this._pushNotification("⏹ لم يُسمع شيء");
      window.quranApp?.showToast?.("⏹ " + this._tr("recite.nothing"));
      return;
    }
    let enough = this._ref
      ? (run.progress || 0) >=
      ({ easy: 0.6, mid: 0.75, hard: 0.9 }[this._cfg?.strict] ?? 0.75)
      : heard >= expected * (this._ratio || 0.65);
    if (!enough && this._ref) {
      // verset dit en entier mais dernier mot mal entendu : on passe, il reste en rouge
      const n = this._ref.verses[pos.aya]?.length || 0;
      const said = (run.lastAll?.length || 0) - (run.consumed || 0);
      const full = { easy: 0.8, mid: 0.9, hard: 1 }[this._cfg?.strict] ?? 0.9;
      if (n && (run.progress || 0) >= 0.4 && said >= n * full) enough = true;
    }
    let next = pos;
    if (enough) {
      // verset assez dit : suivant
      this._markDone(pos);
      if (this._ref) this._finalPaint(run, pos, run.vStart || 0);
      (run.spans = run.spans || []).push({ aya: pos.aya });
      await this._logScores(run); // verdict du modèle avant que la prise suivante ne remplace l'audio
      const total = window.quranCalculator?.getTotalAyahs(pos.sourate) || 0;
      const last =
        this._range?.sourate === pos.sourate
          ? Math.min(this._range.to, total)
          : total;
      if (pos.aya >= last) {
        this._clearCurrent();
        this._pushNotification("🏁");
        this.hideBar();
        return;
      }
      next = { sourate: pos.sourate, aya: pos.aya + 1 };
    }
    if (!enough) await this._logScores(run); // versets déjà finis dans cette prise
    await this._startTake(next); // sinon : on réécoute le même verset
  }

  _cardOf(pos) {
    return document.querySelector(
      `.verse-card[data-sourate="${pos.sourate}"][data-aya="${pos.aya}"]`,
    );
  }

  // Alignement des sons entendus sur les sons attendus du verset (ids de sons)
  // j = sons attendus atteints · cost = écarts · endI = fin du verset dans heard
  // lab[1..n] : 'm' correct, 'x' faux, 'd' manquant (trace depuis la meilleure position, ou depuis la fin si from = "end")
  _align(heard, expected, from = null) {
    const m = heard.length;
    const n = expected.length;
    const W = n + 1;
    const SKIP = 0.25; // sons parasites au début (basmala, souffle, fin du verset précédent)
    const D = new Float32Array((m + 1) * W);
    for (let j = 0; j <= n; j++) D[j] = j;
    let endCost = D[n];
    let endI = 0;
    for (let i = 1; i <= m; i++) {
      const r = i * W;
      const p = r - W;
      D[r] = SKIP * i;
      for (let j = 1; j <= n; j++) {
        D[r + j] = Math.min(
          D[p + j - 1] + (heard[i - 1] === expected[j - 1] ? 0 : 1),
          D[p + j] + 1,
          D[r + j - 1] + 1,
        );
      }
      if (D[r + n] < endCost) {
        endCost = D[r + n];
        endI = i;
      }
    }
    let bestJ = 0;
    for (let j = 1; j <= n; j++)
      if (D[m * W + j] <= D[m * W + bestJ]) bestJ = j;
    const lab = new Array(n + 1).fill("d");
    let i = from === "end" ? endI : m;
    let j = from === "end" ? n : bestJ;
    while (j > 0) {
      const c = D[i * W + j];
      if (
        i > 0 &&
        c ===
        D[(i - 1) * W + j - 1] + (heard[i - 1] === expected[j - 1] ? 0 : 1)
      ) {
        lab[j] = heard[i - 1] === expected[j - 1] ? "m" : "x";
        i--;
        j--;
      } else if (c === D[i * W + j - 1] + 1) {
        lab[j] = "d";
        j--;
      } else if (i > 0) i--;
      else break;
    }
    return { j: bestJ, cost: D[m * W + bestJ], endI, lab, startI: i };
  }

  _loadRef(pos) {
    const p = window.CordovaQuranLab;
    if (!p?.expectedUnits) return Promise.resolve();
    const total = window.quranCalculator?.getTotalAyahs(pos.sourate) || pos.aya;
    const to =
      this._range?.sourate === pos.sourate
        ? Math.min(this._range.to, total)
        : total;
    return new Promise((resolve) => {
      p.expectedUnits(
        { surah: pos.sourate, from: pos.aya, to: Math.max(to, pos.aya) },
        (r) => {
          const verses = {};
          const words = {};
          for (const [a, units] of Object.entries(r.verses || {})) {
            const flat = [];
            const span = [];
            let s = 1;
            for (const id of units) {
              if (id === r.wordBar) {
                if (flat.length >= s) span.push([s, flat.length]);
                s = flat.length + 1;
              } else flat.push(id);
            }
            if (flat.length >= s) span.push([s, flat.length]);
            verses[a] = flat;
            words[a] = { count: span.length, span }; // span[w] = [première, dernière] unité du mot (1..n)
          }
          this._ref = { wordBar: r.wordBar, verses, words };
          resolve();
        },
        (e) => {
          this._pushNotification(`ℹ️ ${e?.code || "reference"}`);
          resolve();
        },
      );
    });
  }

  // Mot par mot : 'ok' / 'err' / vide (pas encore jugé) + index du mot en cours
  _judge(lab, info, reached, final) {
    const T = { easy: 0.6, mid: 0.75, hard: 0.9 }[this._cfg?.strict] ?? 0.75;
    const status = [];
    let cur = -1;
    for (let w = 0; w < info.count; w++) {
      const [s, e] = info.span[w];
      if (!final && e >= reached) {
        cur = w;
        break;
      } // mot pas encore dépassé
      let good = 0;
      for (let j = s; j <= e; j++) if (lab[j] === "m") good++;
      status[w] = good / (e - s + 1) >= T ? "ok" : "err";
      if (good < e - s + 1) status[w] = undefined; // doute : on attend le verdict du modèle
    }
    return { status, cur };
  }

  // Un Range par mot du verset (sans toucher au DOM : les couleurs du tajweed restent intactes)
  _wordRanges(card) {
    const root = card.querySelector(".verse-origine");
    if (!root) return [];
    const words = [];
    let cur = null;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const t = node.nodeValue;
      for (let i = 0; i < t.length; i++) {
        if (/\s/.test(t[i])) {
          cur = null;
          continue;
        }
        if (!cur) {
          cur = { r: new Range(), letters: false };
          cur.r.setStart(node, i);
          words.push(cur);
        }
        cur.r.setEnd(node, i + 1);
        if (/[\u0621-\u064A\u0671]/.test(t[i])) cur.letters = true;
      }
    }
    return words.filter((w) => w.letters).map((w) => w.r);
  }

  _paintVerse(pos, status, cur, lastAll = null, detail = null) {
    if (!window.CSS?.highlights || typeof Highlight === "undefined") {
      if (!this._hlWarned) {
        this._hlWarned = true;
        this._pushNotification("ℹ️ CSS highlights non supporté");
      }
      return;
    }
    if (!this._hl) {
      this._hl = {
        ok: new Highlight(),
        err: new Highlight(),
        cur: new Highlight(),
      };
      for (const k of ["ok", "err", "cur"])
        CSS.highlights.set(`recite-${k}`, this._hl[k]);
      this._painted = new Map();
    }
    const key = `${pos.sourate}:${pos.aya}`;
    this._vstat?.set(key, { status, cur, lastAll, detail });
    (this._painted.get(key) || []).forEach(([k, r]) => this._hl[k].delete(r));
    this._painted.set(key, []);
    const info = this._ref?.words?.[pos.aya];
    const card = info ? this._cardOf(pos) : null;
    if (!card) return;
    const ranges = this._wordRanges(card);
    if (ranges.length !== info.count) {
      if (!this._warned) this._warned = new Set();
      if (!this._warned.has(key)) {
        this._warned.add(key);
        this._pushNotification(
          `ℹ️ ${key} كلمات ${ranges.length}≠${info.count}`,
        );
      }
      return;
    }
    const added = [];
    ranges.forEach((r, i) => {
      const k = i === cur ? "cur" : status[i];
      if (k) {
        this._hl[k].add(r);
        added.push([k, r]);
      }
    });
    this._painted.set(key, added);
  }

  // Jugement définitif d'un verset terminé (tous les mots, y compris les oubliés)
  _finalPaint(run, pos, start) {
    if (run.scored) return;
    const exp = this._ref?.verses?.[pos.aya];
    const info = this._ref?.words?.[pos.aya];
    if (!exp || !info || !run.lastAll) return;
    const a = this._align(run.lastAll.slice(start), exp, "end");
    this._paintVerse(
      pos,
      this._judge(a.lab, info, exp.length, true).status,
      -1,
      run.lastAll,
    );
  }

  // Appelée à chaque morceau d'audio : fait défiler dès que le verset est fini + surligne les mots
  _advance(chunk, run) {
    const ref = this._ref;
    const src =
      chunk.raw?.decoded?.ids || (chunk.tokens || []).map((t) => t.id);
    const keep = (ids) =>
      ids.filter((id) => typeof id === "number" && id !== ref.wordBar);
    const all = keep(src);
    run.lastAll = all;
    if (run.done) return;
    const sAll = keep(src.slice(0, Number(chunk.settled) || 0)); // sons définitifs : pour les couleurs
    const tol = { easy: 0.2, mid: 0.12, hard: 0.06 }[this._cfg?.strict] ?? 0.12;
    for (let guard = 0; guard < 8 && this._run === run && !run.done; guard++) {
      // une prise peut couvrir plusieurs versets
      const exp = ref.verses[run.pos.aya];
      if (!exp?.length) break;
      const a = this._align(all.slice(run.consumed), exp);
      run.progress = a.j / exp.length;
      const need =
        exp.length - Math.min(4, Math.max(1, Math.round(exp.length * tol)));
      if (a.j > 0 && a.j >= need && a.cost <= exp.length * 0.5) {
        run.consumed += a.endI;
        if (!this._completeVerse(run)) return;
      } else break;
    }
    if (this._run !== run || run.done) return;
    const exp = ref.verses[run.pos.aya];
    const info = ref.words[run.pos.aya];
    if (exp && info) {
      const b = this._align(sAll.slice(run.consumed), exp);
      const { status, cur } = this._judge(b.lab, info, b.j, false);
      this._paintVerse(run.pos, status, cur, all);
    }
    this.lastNotification = `${run.pos.sourate}:${run.pos.aya} · ${Math.round((run.progress || 0) * 100)}%`;
  }

  _completeVerse(run) {
    const pos = run.pos;
    const start = run.vStart || 0;
    (run.spans = run.spans || []).push({
      aya: pos.aya,
      i0: start,
      i1: run.consumed,
    }); // fenêtre du verset (index de sons) pour le scoring
    this._markDone(pos);
    setTimeout(() => this._finalPaint(run, pos, start), 900); // laisse arriver les derniers sons
    const total = window.quranCalculator?.getTotalAyahs(pos.sourate) || 0;
    const last =
      this._range?.sourate === pos.sourate
        ? Math.min(this._range.to, total)
        : total;
    if (pos.aya >= last) {
      this._finishRange(run);
      return false;
    }
    run.pos = { sourate: pos.sourate, aya: pos.aya + 1 };
    run.progress = 0;
    run.vStart = run.consumed;
    // Reset pour la jauge de secours (si _ref indisponible) sur le verset suivant
    const t = this._getExpectedText(run.pos);
    const letters = (t.match(/[\u0621-\u063A\u0641-\u064A]/g) || []).length;
    run.heard = 0;
    run.expected = Math.max(3, Math.round(letters * 1.4));
    this._markCard(run.pos);
    return true;
  }

  async _finishRange(run) {
    run.done = true; // on laisse arriver les derniers sons avant de couper
    await new Promise((r) => setTimeout(r, 1000));
    if (this._run !== run) return;
    this._run = null;
    try {
      await window.TahfizSDK?.stopListening?.();
    } finally {
      this._clearCurrent();
      this._pushNotification("🏁");
      this._syncButtons();
      await this._logScores(run);
      this.hideBar(); // fin de la plage : barre et FAB disparaissent, les couleurs restent pour la relecture
      this._showSummary(this._tr("recite.done"));
    }
  }

  // Toucher un mot rouge = ouvrir la fenêtre d'erreur
  _onWordTap(e) {
    if (this._run || !this._vstat?.size) return;
    const card = e.target.closest?.(".verse-origine")?.closest(".verse-card");
    if (!card) return;
    const pos = {
      sourate: Number(card.dataset.sourate),
      aya: Number(card.dataset.aya),
    };
    const key = `${pos.sourate}:${pos.aya}`;
    const v = this._vstat.get(key);
    if (!v) return;

    const ranges = this._wordRanges(card);
    const idx = ranges.findIndex((r) =>
      [...r.getClientRects()].some(
        (b) =>
          e.clientX >= b.left - 2 &&
          e.clientX <= b.right + 2 &&
          e.clientY >= b.top - 6 &&
          e.clientY <= b.bottom + 6,
      ),
    );
    if (idx < 0 || v.status[idx] !== "err") return;

    e.stopPropagation();
    this._showWordError(pos, idx);
  }

  // Lit le diagnostic du scorer : « sub X>Y », « del X » ou « ins Y after X »
  _parseAlt(alt) {
    let m;
    if (!alt) return null;
    if ((m = /^sub (.+)>(.+)$/.exec(alt)))
      return { kind: "sub", exp: m[1], heard: m[2] };
    if ((m = /^del (.+)$/.exec(alt))) return { kind: "del", exp: m[1] };
    if ((m = /^ins (.+) after (.+)$/.exec(alt)))
      return { kind: "ins", heard: m[1] };
    return null;
  }

  // Nom lisible d'un son du modèle (voyelles a/i/u… via la langue, sinon la lettre telle quelle)
  _soundLabel(name) {
    const k = `recite.snd_${name}`;
    const v = this._tr(k);
    return v && v !== k ? v : name;
  }

  _showWordError(pos, wordIndex) {
    const T = (k, f) => this._tr(k, f);
    const box = UIKit.miniOverlay("reciteWordOverlay");

    // Le mot attendu : le texte arabe du mot dans la carte
    const card = this._cardOf(pos);
    const ranges = card ? this._wordRanges(card) : [];
    const expected = ranges[wordIndex] ? ranges[wordIndex].toString() : "";

    // Diagnostic du modèle pour ce mot (rempli par _applyScores)
    const d = this._vstat?.get(`${pos.sourate}:${pos.aya}`)?.detail?.[
      wordIndex
    ];
    const alt = this._parseAlt(d?.alt);
    const kind = d && d.miss >= 0.75 ? "missing" : alt?.kind || "unclear";
    const descKey =
      {
        missing: "recite.word_err_missing_desc",
        sub: "recite.word_err_sub_desc",
        del: "recite.word_err_del_desc",
        ins: "recite.word_err_ins_desc",
      }[kind] || "recite.word_err_desc";
    const descVars = {
      exp: alt?.exp ? this._soundLabel(alt.exp) : "",
      heard: alt?.heard ? this._soundLabel(alt.heard) : "",
    };

    const wrap = UIKit.el("div", "recite-word-err");

    const title = UIKit.el(
      "div",
      "recite-word-err-title",
      T("recite.word_err_title"),
    );
    wrap.appendChild(title);

    const desc = UIKit.el("div", "recite-word-err-desc", T(descKey, descVars));
    wrap.appendChild(desc);

    const cmp = UIKit.el("div", "recite-word-err-cmp");
    const left = UIKit.el("div", "recite-word-err-col");
    left.append(
      UIKit.el("div", "recite-word-err-label", T("recite.word_err_expected")),
      UIKit.el("div", "recite-word-err-value", expected),
    );
    if (kind === "missing") {
      const arrow = UIKit.el("div", "recite-word-err-arrow", "←");
      const right = UIKit.el("div", "recite-word-err-col");
      right.append(
        UIKit.el("div", "recite-word-err-label", T("recite.word_err_heard")),
        UIKit.el(
          "div",
          "recite-word-err-value recite-word-err-value--missing",
          T("recite.word_err_missing"),
        ),
      );
      cmp.append(left, arrow, right);
    } else cmp.append(left);
    wrap.appendChild(cmp);

    const retryBtn = UIKit.el(
      "button",
      "mem-go recite-word-err-retry",
      T("recite.word_err_retry"),
    );
    retryBtn.type = "button";
    retryBtn.addEventListener("click", () => {
      box.close();
      this.repeatVerse(pos);
    });
    wrap.appendChild(retryBtn);

    box.body.replaceChildren(wrap);
    box.open(T("recite.word_err_title"));
  }

  // Verdict du modèle : un mot est rouge s'il dépasse le seuil de la sévérité, ou s'il n'a pas été dit
  _applyScores(run, r, spans) {
    // Noms du SDK (trompeurs) : "strict" = tau 7.02 = le MOINS de rouge, "beginner" = tau 3.98 = le PLUS de rouge.
    // Correspondance voulue : Facile = le moins de rouge, Moyen = intermédiaire, Strict (interface) = le plus de rouge.
    const SDK_PRESET = { easy: "strict", mid: "general", hard: "beginner" };
    const preset = SDK_PRESET[this._cfg?.strict] || "general";
    const tau = Number(r?.taus?.[preset]);
    if (!Number.isFinite(tau)) return;
    run.scored = true;
    for (const s of spans) {
      const scores = r.verses?.[s.aya];
      const info = this._ref?.words?.[s.aya];
      if (!scores || !info || scores.length !== info.count) continue;
      const status = [];
      const detail = [];
      const alts = r.alts?.[s.aya] || [];
      let gap = false;
      for (let w = 0; w < info.count; w++) {
        const [a, b] = info.span[w];
        let missing = 0;
        for (let j = a; j <= b; j++) if (s.lab[j] === "d") missing++;
        const miss = missing / (b - a + 1);
        if (miss >= 0.75) gap = true;
        status[w] =
          miss >= 0.75 || (gap ? miss >= 0.5 : scores[w] >= tau) ? "err" : "ok";
        detail[w] = { miss, alt: alts[w] || "" };
      }
      this._paintVerse(
        { sourate: run.pos.sourate, aya: s.aya },
        status,
        -1,
        null,
        detail,
      );
    }
  }

  // Fenêtres des versets (index de sons) recalculées avec toute la prise : début et fin exacts
  _spansOf(run) {
    const out = [];
    let start = 0;
    for (const s of run?.spans || []) {
      const exp = this._ref?.verses?.[s.aya];
      if (!exp || !run.lastAll) break;
      const a = this._align(run.lastAll.slice(start), exp, "end");
      out.push({
        aya: s.aya,
        i0: start + a.startI,
        i1: start + a.endI,
        lab: a.lab,
      });
      start += a.endI;
    }
    return out;
  }

  // Étape de test : score des mots par le modèle, console seulement
  async _logScores(run) {
    const spans = this._spansOf(run);
    if (!spans?.length || !window.CordovaQuranLab?.score) return;
    try {
      const r = await new Promise((ok, fail) =>
        window.CordovaQuranLab.score(
          {
            surah: run.pos.sourate,
            verses: spans.map(({ aya, i0, i1 }) => ({ aya, i0, i1 })),
          },
          ok,
          fail,
        ),
      );
      this._applyScores(run, r, spans);
      if (window.RECITE_DEBUG)
        for (const [aya, s] of Object.entries(r.verses || {})) {
          console.log(
            `[score] ${run.pos.sourate}:${aya}`,
            s.map((x) => x.toFixed(1)).join("  "),
            "| tau",
            JSON.stringify(r.taus),
            "|",
            r.ms,
            "ms",
          );
          console.log(
            "[alts]",
            aya,
            (r.alts?.[aya] || []).map((x, i) => `${i + 1}:${x}`).join(" | "),
          );
        }
    } catch (e) {
      if (window.RECITE_DEBUG) console.log("[score] ERR", JSON.stringify(e));
    }
  }

  _markCard(pos) {
    this._clearCurrent();
    window.quranReader?.scrollToVerse?.(pos.sourate, pos.aya);
    this._cardOf(pos)?.classList.add("recite-current");
    this._paintVerse(pos, [], 0);
  }

  _clearCurrent() {
    document
      .querySelectorAll(".verse-card.recite-current")
      .forEach((el) => el.classList.remove("recite-current"));
  }

  _clearMarks() {
    this._clearCurrent();
    document
      .querySelectorAll(".verse-card.recite-done, .verse-card.recite-scope")
      .forEach((el) => el.classList.remove("recite-done", "recite-scope"));
    Object.values(this._hl || {}).forEach((h) => h.clear());
    this._painted?.clear();
    this._vstat?.clear();
    this._done = new Set();
  }

  // Bilan d'après les couleurs affichées (mots verts / rouges)
  _summary() {
    let ok = 0,
      err = 0,
      verses = 0,
      firstErr = null;
    this._vstat?.forEach((v, key) => {
      const s = (v.status || []).filter(Boolean);
      if (!s.length) return;
      const e = s.filter((x) => x === "err").length;
      verses++;
      err += e;
      ok += s.length - e;
      if (e && !firstErr) firstErr = key;
    });
    return { ok, err, verses, firstErr };
  }

  _showSummary(title) {
    const s = this._summary();
    if (!s.verses) return;
    const T = (k, f) => this._tr(k, f);
    const pct = Math.round((s.ok / (s.ok + s.err)) * 100);
    const box = UIKit.miniOverlay("reciteSummaryOverlay");
    const wrap = UIKit.el("div", "recite-sum");
    wrap.append(
      UIKit.el(
        "div",
        "recite-sum-pct" + (pct >= 85 ? "" : pct >= 60 ? " mid" : " low"),
        `${pct}%`,
      ),
    );

    if (this._range) {
      const surahName =
        window.quranReader?.getSurahName?.(this._range.sourate) ||
        window.quranCalculator?.getSurah?.(this._range.sourate)?.name ||
        this._range.sourate;
      wrap.append(
        UIKit.el(
          "div",
          "recite-sum-scope",
          T("recite.sum_scope", {
            surah: surahName,
            from: this._range.from,
            to: this._range.to,
          }),
        ),
      );
    }
    const stat = (cls, n, label) => {
      const d = UIKit.el("div", "recite-sum-stat " + cls);
      d.append(UIKit.el("b", "", String(n)), UIKit.el("span", "", label));
      return d;
    };
    const stats = UIKit.el("div", "recite-sum-stats");
    stats.append(
      stat("ok", s.ok, "✅\n" + T("recite.words_ok")),
      stat("err", s.err, "❌\n" + T("recite.words_err")),
    );
    wrap.append(stats);
    const btns = UIKit.el("div", "recite-sum-btns");
    const btn = (label, fn) => {
      const b = UIKit.el("button", "mem-go", label);
      b.type = "button";
      b.onclick = () => {
        box.close();
        fn();
      };
      btns.append(b);
    };
    const r = this._range;
    if (r)
      btn(T("recite.again"), () =>
        this.startRecitation({ sourate: r.sourate, aya: r.from }),
      );
    if (s.firstErr) {
      const [sr, ay] = s.firstErr.split(":").map(Number);
      btn(T("recite.review"), () =>
        window.quranReader?.scrollToVerse?.(sr, ay),
      );
    }
    wrap.append(btns);
    box.body.replaceChildren(wrap);
    box.open(title);
  }

  async stopRecitation(silent = false) {
    const run0 = this._run;
    this._abort = true;
    this._run = null;
    this._paused = null;
    try {
      await window.TahfizSDK?.stopListening?.();
    } finally {
      this._clearCurrent();
      await this._logScores(run0);
      this._pushNotification("⏹ تم الإيقاف");
      this._syncButtons();
      this.hideBar(); // ferme le module d'écoute
      if (!silent) this._showSummary(this._tr("recite.stopped"));
    }
  }

  async pauseRecitation() {
    const run0 = this._run;
    const pos = run0 ? run0.pos : this._paused?.pos || this._getTopAyah();
    this._paused = { pos };
    this._run = null;
    try {
      await window.TahfizSDK?.stopListening?.();
    } finally {
      await this._logScores(run0);
      this._pushNotification("⏸");
      this._syncButtons();
      this._syncBar();
    }
  }

  async resumeRecitation() {
    const p = this._paused;
    this._paused = null;
    if (p) await this._startTake(p.pos);
  }

  _syncButtons(forceLoading = false) {
    const listening =
      Boolean(window.TahfizSDK?.getStatus?.().isListening) || forceLoading;
    if (this.elements.startBtn)
      this.elements.startBtn.style.display = listening ? "none" : "";
    if (this.elements.stopBtn)
      this.elements.stopBtn.style.display = listening ? "" : "none";
  }

  _ensureBar() {
    if (this._barEl) return;
    const T = (k, f) => this._tr(k, f);
    const btn = (act, icon, label) =>
      `<button type="button" class="recite-bar-btn" data-act="${act}" aria-label="${label}">${icon}</button>`;
    const bar = UIKit.el("div", "recite-bar recite-bar--hidden");
    bar.id = "reciteBar";
    bar.innerHTML = `
      <div class="recite-bar-info"><div class="recite-bar-meter"><div class="recite-bar-meter-fill"></div></div><span class="recite-bar-label"></span></div>
      <div class="recite-bar-controls">
        <div class="recite-bar-side">
          ${btn("hide", reciteAudioIcon("hide"), T("recite.collapse"))}
          ${btn("eye", "", "")}
          ${btn("stop", reciteAudioIcon("stop"), T("recite.stop"))}
        </div>
        <button type="button" class="recite-bar-mic" data-act="mic" aria-label="${T("recite.mic")}">${reciteIcon("mic", 30)}</button>
        <div class="recite-bar-side">
          ${btn("pause", "", "")}
          ${btn("repeat", reciteIcon("repeat"), T("recite.help_repeat"))}
          ${btn("options", reciteAudioIcon("options"), T("recite.options"))}
        </div>
      </div>`;
    bar.addEventListener("click", (e) => {
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (!act) return;
      e.stopPropagation();
      if (act === "mic" || act === "pause") {
        if (this._run) this.pauseRecitation();
        else if (this._paused) this.resumeRecitation();
        else this.startRecitation();
      } else if (act === "repeat") {
        const p = this._run?.pos || this._paused?.pos;
        if (p) this.repeatVerse(p);
      } else if (act === "stop") this.stopRecitation();
      else if (act === "hide") {
        this._collapsed = true;
        this._syncBar();
      } else if (act === "options") this.showOptions();
      else if (act === "eye") this._toggleHide();
    });

    const fab = UIKit.el("button", "audio-fab recite-audio-fab hidden");
    fab.type = "button";
    fab.id = "reciteFab";
    fab.innerHTML =
      '<span class="audio-fab-icon">🎤</span><span class="audio-fab-indicator"></span>';
    fab.addEventListener("click", () => {
      this._collapsed = false;
      this._syncBar();
    });

    (document.getElementById("app") || document.body).append(bar, fab);
    this._barEl = bar;
    this._fabEl = fab;
  }

  showBar() {
    this._bindSdk();
    this._ensureBar();
    this._fabVisible = true;
    this._syncBar();
  }

  hideBar() {
    this._fabVisible = false;
    this._collapsed = false; // la prochaine session rouvre la barre
    this._syncBar();
  }

  _syncBar() {
    if (!this._barEl) return;
    const visible = Boolean(this._fabVisible);
    const barOn = visible && !this._collapsed;
    this._barEl.classList.toggle("recite-bar--hidden", !barOn);
    this._fabEl.classList.toggle("hidden", !(visible && this._collapsed));
    document.body.classList.toggle("recite-active", barOn);
    document.body.classList.toggle(
      "recite-hiding",
      visible && Boolean(this._hiding),
    );
    if (barOn !== this._barOn) {
      this._barOn = barOn;
      requestAnimationFrame(() => window.quranReader?._adjustFooterHeight?.());
    }
    if (!visible) return;

    const listening = Boolean(this._run && !this._run.done);
    const paused = Boolean(this._paused) && !listening;
    this._barEl
      .querySelector(".recite-bar-mic")
      .classList.toggle("listening", listening);
    this._fabEl.classList.toggle("playing", listening);

    // Icônes qui changent selon l'état : pause ⇄ reprise, œil ouvert ⇄ fermé
    const key = `${paused}|${Boolean(this._hiding)}`;
    if (key !== this._barKey) {
      this._barKey = key;
      const put = (act, icon, label) => {
        const b = this._barEl.querySelector(`[data-act="${act}"]`);
        b.innerHTML = icon;
        b.setAttribute("aria-label", label);
        return b;
      };
      put(
        "pause",
        reciteAudioIcon(paused ? "play" : "pause"),
        this._tr(paused ? "recite.resume" : "recite.pause"),
      );
      put(
        "eye",
        reciteIcon(this._hiding ? "eyeOff" : "eye"),
        this._tr(this._hiding ? "recite.show" : "recite.hide"),
      ).classList.toggle("on", Boolean(this._hiding));
    }

    const r = this._range;
    const pos = this._run?.pos || this._paused?.pos;
    if (pos && r && r.sourate === pos.sourate) {
      const total = r.to - r.from + 1;
      const idx = pos.aya - r.from + 1;
      const frac = Math.min(1, (idx - 1 + (this._run?.progress || 0)) / total);
      this._barEl.querySelector(".recite-bar-meter-fill").style.width =
        `${Math.round(frac * 100)}%`;
      this._barEl.querySelector(".recite-bar-label").textContent =
        `${this._tr("recite.verse")} ${pos.aya} (${idx}/${total})`;
    }
  }

  _toggleHide() {
    this._hiding = !this._hiding;
    this._saveOpt({ hiding: this._hiding });
    this._syncBar();
  }

  // ---------- Options (par défaut : sévérité facile, sans tajweed) ----------

  _opts() {
    return {
      strict: "easy",
      hiding: false,
      ...UIKit.storageGet("recite.opts", {}),
    };
  }

  _saveOpt(patch) {
    UIKit.storageSet("recite.opts", { ...this._opts(), ...patch });
  }

  optsSummaryText() {
    const o = this._opts();
    return this._tr(`recite.${o.strict}`);
  }

  _optsSummary() {
    const el = this.elements.content?.querySelector(".recite-opts-sum");
    if (el) el.textContent = this.optsSummaryText();
    this._onOptsChange?.(); // ex. rafraîchit la ligne dans les Réglages
  }

  showOptions(onChange = null) {
    this._onOptsChange = onChange;
    const box = UIKit.miniOverlay("reciteOptionsOverlay");
    const T = (k, f) => this._tr(k, f);
    const levels = [
      ["easy", T("recite.easy")],
      ["mid", T("recite.mid")],
      ["hard", T("recite.hard")],
    ];
    const draw = () => {
      const o = this._opts();
      box.body.replaceChildren(
        UIKit.el("div", "trad-section-label", T("recite.strict")),
        ...levels.map(([v, label]) =>
          UIKit.optionRow(label, {
            current: o.strict === v,
            onClick: () => {
              this._saveOpt({ strict: v });
              this._cfg = { ...(this._cfg || {}), strict: v };
              draw();
              this._optsSummary();
            },
          }),
        ),
        UIKit.toggleRow(T("recite.hide_verses"), o.hiding, (on) => {
          this._hiding = on;
          this._saveOpt({ hiding: on });
          this._syncBar();
        }),
        UIKit.navRow("❓ " + T("recite.help_title"), () => {
          box.close();
          this._openHelp();
        }),
      );
    };
    draw();
    box.open(T("recite.options"));
  }

  // Mini-overlay de téléchargement du modèle (1 seule ligne : le modèle, pas le texte)
  _showDownload(onDone = null) {
    const box = UIKit.miniOverlay("reciteDownloadOverlay");
    const T = (k, f) => this._tr(k, f);
    // « N% » isolé : il reste lisible dans une phrase écrite de droite à gauche
    const dlText = (v) =>
      T("recite.dl_progress", { pct: v }).replace(/(\d+)\s*%/, "\u2066$1%\u2069");
    let finished = false;

    const wrap = UIKit.el("div", "recite-dl");
    const spinner = UIKit.el("div", "recite-dl-spinner");
    const model = UIKit.el("div", "recite-dl-model", T("recite.dl_model"));
    const pct = UIKit.el(
      "div",
      "recite-dl-pct",
      dlText(0),
    );
    const bar = UIKit.el("div", "recite-dl-bar");
    const fill = UIKit.el("div", "recite-dl-fill");
    bar.appendChild(fill);
    const note = UIKit.el("div", "recite-dl-note", T("recite.help_download"));

    wrap.append(spinner, model, pct, bar, note);
    box.body.replaceChildren(wrap);
    box.open(T("recite.dl_title"));

    const update = (p) => {
      if (finished) return;
      const v = Math.max(0, Math.min(100, Math.round(p)));
      pct.textContent = dlText(v);
      fill.style.width = v + "%";
    };

    const onProgress = (e) => {
      const { done, total } = e.detail || {};
      if (total > 0) update((done / total) * 100);
    };
    window.addEventListener("quranlab:progress", onProgress);

    const cleanup = () => {
      window.removeEventListener("quranlab:progress", onProgress);
      finished = true;
    };

    const finish = () => {
      if (finished) return;
      cleanup();
      // état final : ✅ + bouton تعليمات
      wrap.replaceChildren();
      const ok = UIKit.el("div", "recite-dl-ready", T("recite.dl_ready"));
      const btn = UIKit.el(
        "button",
        "mem-go recite-dl-help-btn",
        T("recite.help_title"),
      );
      btn.type = "button";
      btn.addEventListener("click", () => {
        box.close();
        this._openHelp();
      });
      wrap.append(ok, btn);
      onDone?.();
    };

    const fail = () => {
      if (finished) return;
      cleanup();
      box.close();
      UIKit.toast("toasts.no_connection");
    };

    // si déjà prêt (ready reçu avant l'ouverture), on affiche directement l'état final
    if (window.TahfizSDK?.getStatus?.().isReady) {
      finish();
      return { finish, fail };
    }

    return { finish, fail };
  }

  _openHelp() {
    const box = UIKit.miniOverlay("reciteHelpOverlay");
    const T = (k, f) => this._tr(k, f);
    const rows = [
      ["ℹ️", T("recite.help_download")],
      [reciteIcon("mic"), T("recite.help_flow")],
      ["🟢", T("recite.help_ok")],
      ["🔴", T("recite.help_err")],
      ["👆", T("recite.help_fix")],
      [reciteIcon("eyeOff"), T("recite.help_hide")],
      [
        reciteAudioIcon("pause") + reciteAudioIcon("stop"),
        T("recite.help_pause"),
      ],
      [reciteIcon("repeat"), T("recite.help_repeat")],
      ["", T("recite.help_reset")],
      ["⚠️", T("recite.help_warn")],
    ];
    box.body.replaceChildren(
      ...rows.map(([icon, text]) => {
        const row = UIKit.el("div", "recite-help-row");
        const ico = UIKit.el("span", "recite-help-ico");
        ico.innerHTML = icon || "&#160;"; // espace insécable pour garder l'alignement
        row.append(ico, UIKit.el("span", "", text));
        return row;
      }),
    );
    box.open(T("recite.help_title"));
  }

  _markDone(pos) {
    this._cardOf(pos)?.classList.add("recite-done");
    this._done?.add(`${pos.sourate}:${pos.aya}`);
  }

  // Pose (ou remet après un réaffichage du lecteur) la plage, les versets validés et les couleurs
  _restore(withCursor = false) {
    const r = this._range;
    if (r)
      for (let a = r.from; a <= r.to; a++)
        this._cardOf({ sourate: r.sourate, aya: a })?.classList.add(
          "recite-scope",
        );
    this._done?.forEach((key) => {
      const [s, a] = key.split(":");
      this._cardOf({ sourate: s, aya: a })?.classList.add("recite-done");
    });
    this._vstat?.forEach((v, key) => {
      const [s, a] = key.split(":").map(Number);
      this._paintVerse(
        { sourate: s, aya: a },
        v.status,
        v.cur,
        v.lastAll,
        v.detail,
      );
    });
    const p = this._run?.pos || this._paused?.pos;
    if (withCursor && p) {
      this._cardOf(p)?.classList.add("recite-current");
      window.quranReader?.scrollToVerse?.(p.sourate, p.aya);
    }
  }
}

window.recite = new ReciteUI();
