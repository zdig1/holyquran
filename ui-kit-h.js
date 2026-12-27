// ============================================================
//  FICHIER : ui-kit.js
//  Rôle : helpers UI partagés — DOM, pile d'écrans, mini-overlay,
//         dialogues, sélecteurs, partage, recherche (surlignage),
//         formatage, texte/langues, lignes de réglages, sécurité HTML
// ============================================================

// ---------- Événements applicatifs (source unique des noms) ----------
// Lire un nom inconnu lève une erreur : une faute de frappe ne passe plus inaperçue.

const APP_EVENTS = new Proxy(
  Object.freeze({
    appReady: "quran:appReady",
    audioStateChanged: "quran:audioStateChanged",
    bookmarkChanged: "quran:bookmarkChanged",
    dataReloaded: "quran:dataReloaded",
    downloadComplete: "quran:downloadComplete",
    downloadError: "quran:downloadError",
    downloadProgress: "quran:downloadProgress",
    khatmaChanged: "quran:khatmaChanged",
    languageChanged: "quran:languageChanged",
    languageRemoved: "quran:languageRemoved",
    positionChanged: "quran:positionChanged",
    readingPositionChanged: "quran:readingPositionChanged",
    screenPopped: "quran:screenPopped",
    settingsChanged: "quran:settingsChanged",
    translationRemoved: "quran:translationRemoved",
  }),
  {
    get(target, key) {
      if (typeof key === "string" && !(key in target))
        throw new Error(`APP_EVENTS : événement inconnu « ${key} »`);
      return target[key];
    },
  },
);
const KNOWN_APP_EVENTS = new Set(Object.values(APP_EVENTS));

const emit = (name, detail) => {
  if (
    typeof name === "string" &&
    name.startsWith("quran:") &&
    !KNOWN_APP_EVENTS.has(name)
  ) {
    console.warn(`emit : événement inconnu « ${name} »`);
  }
  window.dispatchEvent(new CustomEvent(name, { detail }));
};
const afterRender = (fn) =>
  requestAnimationFrame(() => requestAnimationFrame(fn));

const DEFAULT_RTL_LANGS = new Set([
  "ar",
  "ur",
  "fa",
  "pr",
  "ps",
  "sd",
  "ug",
  "he",
  "dv",
  "yi",
  "ku",
  "ckb",
]);

class UIKit {
  // ---------- État interne ----------

  static _stack = [];
  static _screens = [];
  static _layers = [];

  static {
    document.addEventListener("keydown", (e) => UIKit._trapTab(e));
  }

  // ---------- DOM ----------

  static el(tag, className = "", text = null) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== null) node.textContent = text;
    return node;
  }

  static loading() {
    const wrap = UIKit.el("div", "loading-placeholder");
    wrap.appendChild(UIKit.el("div", "spinner"));
    return wrap;
  }

  static esc(str) {
    return String(str ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  }

  static _labelBlock(title, extra = null, extraClass = "", tag = "div") {
    const label = UIKit.el(tag, "settings-row-label");
    label.appendChild(UIKit.el("div", "settings-row-title", title));
    if (extra) label.appendChild(UIKit.el("div", extraClass, extra));
    return label;
  }

  // ---------- Pile unifiée (screens + layers) ----------

  static restoreBodyScroll() {
    const busy = UIKit._stack.length > 0;
    document.body.style.overflow = busy ? "hidden" : "";
  }

  static _trapTab(e) {
    if (e.key !== "Tab" || !UIKit._stack.length) return;
    const panel = UIKit._stack[UIKit._stack.length - 1].el;
    if (!panel) return;

    const items = [
      ...panel.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((n) => n.getClientRects().length);
    if (!items.length) {
      e.preventDefault();
      return;
    }

    const first = items[0];
    const last = items[items.length - 1];
    const outside = !panel.contains(document.activeElement);
    if (e.shiftKey && (outside || document.activeElement === first)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (outside || document.activeElement === last)) {
      e.preventDefault();
      first.focus();
    }
  }

  static _focusEntry(entry) {
    requestAnimationFrame(() => {
      if (!UIKit._stack.includes(entry) || !entry.el) return;
      const sel = '[role="dialog"], [role="alertdialog"]';
      const panel = entry.el.matches(sel)
        ? entry.el
        : entry.el.querySelector(sel);
      if (!panel || panel.contains(document.activeElement)) return;
      if (!panel.hasAttribute("tabindex")) panel.setAttribute("tabindex", "-1");
      panel.focus({ preventScroll: true });
    });
  }

  static _restoreFocus(entry) {
    const prev = entry.prevFocus;
    entry.prevFocus = null;
    if (!prev || !prev.isConnected || prev === document.body) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(prev.tagName)) return;
    prev.focus?.({ preventScroll: true });
  }

  static _push(entry) {
    entry.prevFocus = document.activeElement;
    UIKit._stack.push(entry);
    if (entry.kind === "screen") UIKit._screens.push(entry.id);
    else UIKit._layers.push(entry);
    document.body.style.overflow = "hidden";
    UIKit._focusEntry(entry);
  }

  static _remove(entry) {
    const idx = UIKit._stack.indexOf(entry);
    if (idx !== -1) {
      UIKit._stack.splice(idx, 1);
      UIKit._restoreFocus(entry);
    }
    if (entry.kind === "screen") {
      UIKit._screens = UIKit._screens.filter((s) => s !== entry.id);
    } else {
      UIKit._layers = UIKit._layers.filter((l) => l !== entry);
    }
    UIKit.restoreBodyScroll();
  }

  static closeTopLayer() {
    for (let i = UIKit._stack.length - 1; i >= 0; i--) {
      const entry = UIKit._stack[i];
      if (entry.kind === "layer") {
        entry.dismiss();
        return true;
      }
    }
    return false;
  }

  static pushScreen(id) {
    if (!id) return;
    const el = document.getElementById(id);
    if (!el) return;

    const prevId = UIKit._screens[UIKit._screens.length - 1];
    if (prevId && prevId !== id)
      document.getElementById(prevId)?.classList.remove("show");

    const existing = UIKit._stack.find(
      (e) => e.kind === "screen" && e.id === id,
    );
    if (existing) UIKit._remove(existing);
    el.classList.add("show");
    UIKit._push({
      kind: "screen",
      id,
      el,
      dismiss: () => UIKit._popScreenById(id),
    });
  }

  static _popScreenById(id) {
    const idx = UIKit._screens.lastIndexOf(id);
    if (idx === -1) return false;
    const entry = UIKit._stack.find((e) => e.kind === "screen" && e.id === id);
    if (entry) UIKit._remove(entry);
    emit(APP_EVENTS.screenPopped, { id });
    document.getElementById(id)?.classList.remove("show");

    const prevId = UIKit._screens[UIKit._screens.length - 1];
    if (prevId) document.getElementById(prevId)?.classList.add("show");
    return true;
  }

  static popScreen() {
    const id = UIKit._screens[UIKit._screens.length - 1];
    return id ? UIKit._popScreenById(id) : false;
  }

  static resetScreens() {
    while (UIKit._screens.length) {
      const id = UIKit._screens.pop();
      document.getElementById(id)?.classList.remove("show");
      emit(APP_EVENTS.screenPopped, { id });
    }
    UIKit._stack = UIKit._stack.filter((e) => e.kind !== "screen");
    UIKit.restoreBodyScroll();
  }

  // ---------- Mini-overlay et dialogues ----------

  static miniOverlay(id) {
    let el = document.getElementById(id);
    if (!el) {
      el = UIKit.el("div", "mini-overlay");
      el.id = id;
      el.setAttribute("role", "dialog");
      el.setAttribute("aria-modal", "true");
      el.setAttribute("aria-labelledby", `${id}Title`);
      el.innerHTML = `
        <div class="mini-overlay-content">
          <div class="mini-overlay-header">
            <span class="mini-overlay-title" id="${id}Title"></span>
            <button type="button" class="close-btn">✕</button>
          </div>
          <div class="mini-overlay-body"></div>
        </div>`;
      document.body.appendChild(el);
      el.addEventListener("click", (e) => {
        if (e.target === el) el._api.close();
      });
      el.querySelector(".close-btn").addEventListener("click", () =>
        el._api.close(),
      );
    }

    if (!el._api) {
      const layer = { kind: "layer", el, dismiss: () => el._api.close() };
      el._api = {
        el,
        body: el.querySelector(".mini-overlay-body"),
        open(title) {
          el.querySelector(".mini-overlay-title").textContent = title || "";
          el.querySelector(".close-btn").setAttribute(
            "aria-label",
            UIKit.t("common.close"),
          );
          el.classList.add("show");
          if (!UIKit._layers.includes(layer)) UIKit._push(layer);
          else document.body.style.overflow = "hidden";
        },
        close() {
          el.classList.remove("show");
          UIKit._remove(layer);
        },
      };
    }
    return el._api;
  }

  static _dialog(message, { inputValue = null } = {}) {
    return new Promise((resolve) => {
      const tr = (key) => window.quranApp?.t?.(key) || key;
      const isPrompt = inputValue !== null;
      const backdrop = UIKit.el("div", "confirm-backdrop");
      const dialog = UIKit.el("div", "confirm-dialog");
      const msg = UIKit.el("p", "", message);
      msg.id = `dialogMsg-${Date.now()}`;
      dialog.setAttribute("role", "alertdialog");
      dialog.setAttribute("aria-modal", "true");
      dialog.setAttribute("aria-labelledby", msg.id);
      dialog.appendChild(msg);

      let input = null;
      if (isPrompt) {
        input = UIKit.el("input", "confirm-input");
        input.type = "text";
        input.value = inputValue;
        dialog.appendChild(input);
      }

      const buttons = UIKit.el("div", "confirm-buttons");
      const isRtl = UIKit.isRTL();
      buttons.dir = isRtl ? "rtl" : "ltr";
      const okBtn = UIKit.el(
        "button",
        "confirm-btn ok",
        isPrompt ? "✔" : tr("common.yes"),
      );
      const cancelBtn = UIKit.el(
        "button",
        "confirm-btn cancel",
        tr("common.cancel"),
      );
      okBtn.type = cancelBtn.type = "button";
      buttons.append(okBtn, cancelBtn);
      dialog.appendChild(buttons);
      backdrop.appendChild(dialog);
      document.body.appendChild(backdrop);

      const layer = { kind: "layer", el: backdrop, dismiss: () => done(false) };
      let finished = false;
      const done = (ok) => {
        if (finished) return;
        finished = true;
        backdrop.remove();
        UIKit._remove(layer);
        resolve(isPrompt ? (ok ? input.value : null) : ok);
      };
      UIKit._push(layer);

      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) done(false);
      });
      okBtn.addEventListener("click", () => done(true));
      cancelBtn.addEventListener("click", () => done(false));
      if (input) {
        input.addEventListener("keydown", (e) => {
          if (e.key === "Enter") done(true);
        });
        input.focus();
        input.select();
      }
    });
  }

  static confirm(message) {
    return UIKit._dialog(message);
  }

  static prompt(message, defaultValue = "") {
    return UIKit._dialog(message, { inputValue: defaultValue });
  }

  // ---------- Texte & Langues ----------

  static t(key, vars = null) {
    return window.quranApp?.t?.(key, vars) ?? key;
  }

  static toast(key, vars = null) {
    window.quranApp?.showToast(UIKit.t(key, vars));
  }

  static isPhonetic(code) {
    if (!code) return false;
    const s = String(code).toLowerCase();
    const list = window.quranApp?.translationsIndex?.available;
    if (Array.isArray(list)) {
      const hit = list.find((t) => t.code === code);
      if (hit) return hit.type === "phonetic";
    }
    return s.includes("transliteration") || s.includes("phon");
  }

  static isRtlLang(code) {
    if (!code) return false;
    const base = String(code).split(/[-_]/)[0].toLowerCase();
    const set =
      typeof RTL_LANGS !== "undefined" && RTL_LANGS instanceof Set
        ? RTL_LANGS
        : DEFAULT_RTL_LANGS;
    return set.has(base);
  }

  static hasArabic(str) {
    return /[؀-ۿݐ-ݿࢠ-ࣿ]/.test(String(str ?? ""));
  }

  static stripArabic(str) {
    return String(str ?? "")
      .replace(/[​-‏‪-‮﻿]/g, "")
      .replace(/[ؐ-ًؚ-ٰٟۖ-ۜ۟-۪ۨ-ۭـ࣓-ࣿ]/g, "")
      .replace(/[آأإٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .trim();
  }

  static foldLatin(str) {
    return String(str ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");
  }

  static stripTrailingAyahNumber(text) {
    return String(text ?? "")
      .replace(/\s*[﴿(（\[]?\s*[٠-٩۰-۹0-9]+\s*[﴾)）\]]?\s*$/u, "")
      .trim();
  }

  static sanitizeHtml(html) {
    if (!html) return "";

    const doc = new DOMParser().parseFromString(String(html), "text/html");

    const ALLOWED = new Set([
      "P",
      "BR",
      "B",
      "STRONG",
      "I",
      "EM",
      "U",
      "SPAN",
      "DIV",
      "UL",
      "OL",
      "LI",
      "BLOCKQUOTE",
      "H1",
      "H2",
      "H3",
      "H4",
      "H5",
      "H6",
      "A",
      "SUP",
      "SUB",
      "HR",
    ]);

    const ALLOWED_ATTRS = new Set([
      "href",
      "title",
      "dir",
      "lang",
      "target",
      "rel",
    ]);

    const walk = (node) => {
      for (const child of [...node.childNodes]) {
        if (child.nodeType === Node.ELEMENT_NODE) {
          const tag = child.tagName;

          if (!ALLOWED.has(tag)) {
            const text = child.textContent || "";
            child.replaceWith(document.createTextNode(text));
            continue;
          }

          for (const attr of [...child.attributes]) {
            const name = attr.name.toLowerCase();
            const value = attr.value;

            if (!ALLOWED_ATTRS.has(name)) {
              child.removeAttribute(attr.name);
              continue;
            }

            if (name === "href" && !/^(https?:|mailto:)/i.test(value.trim())) {
              child.removeAttribute(attr.name);
            }
          }

          if (tag === "A") {
            child.setAttribute("target", "_blank");
            child.setAttribute("rel", "noopener noreferrer");
          }

          walk(child);
        } else if (child.nodeType === Node.COMMENT_NODE) {
          child.remove();
        }
      }
    };

    walk(doc.body);
    return doc.body.innerHTML;
  }

  // ---------- Formatage ----------

  static fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
  }

  static progressBlock() {
    const root = UIKit.el("div", "dl-progress is-waiting");
    const spinner = UIKit.el("div", "dl-spinner");
    const line = UIKit.el("div", "dl-line");
    const info = UIKit.el("span", "dl-info");
    const action = UIKit.el("span", "dl-action");
    const bar = UIKit.el("div", "dl-bar");
    const fill = UIKit.el("span");
    line.append(info, action);
    bar.append(fill);
    root.append(spinner, line, bar);
    return {
      root,
      action,
      update(pct, text) {
        const v = Math.max(0, Math.min(100, Math.round(pct)));
        fill.style.width = `${v}%`;
        info.textContent = text;
        root.classList.toggle("is-waiting", v === 0);
      },
    };
  }

  static formatBytes(bytes) {
    const n = Number(bytes);
    const isAr = (window.quranApp?.getSetting?.("langue") || "ar") === "ar";
    const units = isAr
      ? ["بايت", "ك.ب", "م.ب", "غ.ب"]
      : ["B", "KB", "MB", "GB"];
    if (!Number.isFinite(n) || n <= 0) return `${0} ${units[0]}`;
    let i = 0;
    let val = n;
    while (val >= 1024 && i < units.length - 1) {
      val /= 1024;
      i++;
    }
    const formatted = val >= 10 || i === 0 ? Math.round(val) : val.toFixed(1);
    return `${formatted} ${units[i]}`;
  }

  static dateStamp(d = new Date()) {
    const p = (n) => String(n).padStart(2, "0");
    return `${String(d.getFullYear()).slice(-2)}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  static clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  static isRTL() {
    return document.documentElement.dir === "rtl";
  }

  // ---------- Stockage local ----------

  static storageGet(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  static storageSet(key, value) {
    try {
      localStorage.setItem(
        key,
        typeof value === "string" ? value : JSON.stringify(value),
      );
    } catch {
      /* ignoré */
    }
  }

  // ---------- Réseau ----------

  // Exécute task(signal) avec un délai maximum ; la requête est réellement annulée (AbortController).
  // Le délai couvre toute la tâche (en-têtes + lecture du corps) et est toujours nettoyé.
  static async withTimeout(ms, task) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), ms);
    try {
      return await task(ctrl.signal);
    } finally {
      clearTimeout(timer);
    }
  }

  // ---------- Téléchargement de fichier ----------

  static downloadFile(filename, content, mime = "application/json") {
    const blob =
      content instanceof Blob ? content : new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = UIKit.el("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  static cssVar(name, fallback = "") {
    return (
      getComputedStyle(document.documentElement)
        .getPropertyValue(name)
        .trim() || fallback
    );
  }

  static cssMs(name, fallbackMs) {
    const v = UIKit.cssVar(name);
    const n = parseFloat(v);
    if (Number.isNaN(n)) return fallbackMs;
    return /ms$/.test(v) ? n : n * 1000;
  }

  // ---------- Sourates ----------

  static totalAyahsOf(surahId) {
    return window.quranCalculator?.getTotalAyahs(surahId) || 0;
  }

  static surahName(id) {
    return (
      window.quranReader?.getSurahName?.(id) ||
      window.quranCalculator?.getSurah?.(id)?.name ||
      ""
    );
  }

  // ---------- Partage / copie ----------

  static async share({
    title,
    text,
    url,
    subject,
    chooserTitle,
    files,
    webFile,
  }) {
    const plugin = window.plugins?.socialsharing;
    if (plugin) {
      const options = { subject: subject ?? title };
      if (text) options.message = text;
      if (url) options.url = url;
      if (files) options.files = files;
      if (chooserTitle) options.chooserTitle = chooserTitle;
      return new Promise((resolve) => {
        plugin.shareWithOptions(
          options,
          (res) => resolve(res?.completed === false ? "cancel" : "ok"),
          () => resolve("fail"),
        );
      });
    }

    try {
      if (webFile) {
        if (!navigator.canShare?.({ files: [webFile] })) return "unsupported";
        await navigator.share({ files: [webFile], title });
        return "ok";
      }
      if (!navigator.share) return "unsupported";
      await navigator.share({ title, text, url });
      return "ok";
    } catch (err) {
      return err?.name === "AbortError" ? "cancel" : "fail";
    }
  }

  static async copy(text) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      /* repli ci-dessous */
    }

    try {
      const ta = UIKit.el("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;opacity:0;left:-9999px";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  // ---------- Swipe ----------

  static onSwipe(el, { onNext, onPrev, threshold = 70, cooldown = 0 } = {}) {
    if (!el) return () => { };
    let startX = 0;
    let startY = 0;
    let valid = false;
    let lastSwipe = 0;

    const onStart = (e) => {
      if (!e.touches?.length) return;
      valid = e.touches.length === 1;
      if (!valid) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    };
    const onMove = (e) => {
      if (e.touches?.length !== 1) valid = false;
    };
    const onEnd = (e) => {
      if (!valid || !e.changedTouches?.length) return;
      valid = false;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      if (Math.abs(dx) <= Math.abs(dy) * 1.5 || Math.abs(dx) < threshold)
        return;

      const now = Date.now();
      if (now - lastSwipe < cooldown) return;
      lastSwipe = now;

      if (UIKit.isRTL() ? dx > 0 : dx < 0) onNext?.();
      else onPrev?.();
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: true });
    el.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
    };
  }

  // ---------- Lignes de réglages ----------

  static section(title) {
    const section = UIKit.el("div", "settings-section");
    section.appendChild(UIKit.el("div", "settings-section-title", title));
    return section;
  }

  static toggleRow(label, checked, onChange) {
    return UIKit.checkRow({
      title: label,
      checked,
      onChange,
      className: "display-toggle-row",
      toggleOnLabel: true,
    });
  }

  static langLabel(text) {
    const str = String(text ?? "");
    const m = str.match(/^(\p{Regional_Indicator}{2}(?:\uFE0F)?)\s*(.*)$/u);

    const wrap = UIKit.el("div", "lang-label-row");

    if (!m) {
      wrap.appendChild(UIKit.el("span", "lang-name", str));
      return wrap;
    }

    const flag = UIKit.el("span", "lang-flag", m[1]);
    const name = UIKit.el("span", "lang-name", m[2]);

    wrap.append(flag, name);
    return wrap;
  }

  static checkRow({
    title,
    desc = null,
    checked,
    onChange,
    className = "",
    buttons = [],
    buttonsAfter = false,
    toggleOnLabel = false,
  }) {
    const row = UIKit.el(
      "div",
      `settings-row settings-checkbox-row ${className}`.trim(),
    );

    const cb = UIKit.el("input", "settings-checkbox");
    cb.type = "checkbox";
    cb.checked = checked;
    cb.addEventListener("change", () => onChange(cb.checked));

    const label = UIKit._labelBlock(
      title,
      desc,
      "settings-row-desc",
      toggleOnLabel ? "label" : "div",
    );
    if (toggleOnLabel) {
      cb.id = `toggle-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      label.htmlFor = cb.id;
    }

    const actions = UIKit.el("div", "settings-row-actions");
    if (buttonsAfter) actions.append(cb, ...buttons);
    else actions.append(...buttons, cb);

    row.append(label, actions);
    return row;
  }

  static checkboxRow(title, desc, checked, onChange, extraButtons = []) {
    return UIKit.checkRow({
      title,
      desc,
      checked,
      onChange,
      buttons: extraButtons,
    });
  }

  static navRow(title, subtitleOrOnClick, maybeOnClick) {
    const isFn = typeof subtitleOrOnClick === "function";
    const subtitle = isFn ? null : subtitleOrOnClick;
    const onClick = isFn ? subtitleOrOnClick : maybeOnClick;

    const row = UIKit.el("button", "settings-row settings-nav-row");
    row.type = "button";
    row.appendChild(UIKit._labelBlock(title, null, "settings-row-subtitle"));

    const right = UIKit.el("div", "settings-nav-right");
    if (subtitle) {
      if (subtitle instanceof Node) right.appendChild(subtitle);
      else right.appendChild(UIKit.el("span", "settings-nav-value", subtitle));
    }
    const rtl = (window.quranApp?.lang?.dir || "rtl") === "rtl";

    const arrow = UIKit.el("span", "settings-nav-arrow", rtl ? "‹" : "›");
    arrow.setAttribute("dir", "ltr");
    right.appendChild(arrow);

    row.appendChild(right);

    row.addEventListener("click", onClick);
    return row;
  }

  static sliderRow(
    title,
    value,
    min,
    max,
    onChange,
    unit = "px",
    previewText = null,
    previewClass = "",
  ) {
    const row = UIKit.el("div", "settings-row settings-row-slider");
    let current = Number(value);

    const minus = UIKit.el("button", "stepper-btn", "−");
    const plus = UIKit.el("button", "stepper-btn", "+");
    minus.type = plus.type = "button";
    const valDisplay = UIKit.el("span", "slider__value", current + unit);

    let previewEl = null;
    if (previewText) {
      previewEl = UIKit.el(
        "div",
        `settings-slider-preview ${previewClass}`.trim(),
        previewText,
      );
      previewEl.style.fontSize = current + "px";
    }

    const refresh = () => {
      valDisplay.textContent = current + unit;
      if (previewEl) previewEl.style.fontSize = current + "px";
      minus.disabled = current <= min;
      plus.disabled = current >= max;
    };
    const step = (d) => {
      current = UIKit.clamp(current + d, min, max);
      refresh();
      onChange(current);
    };
    minus.addEventListener("click", () => step(-1));
    plus.addEventListener("click", () => step(1));
    refresh();

    const right = UIKit.el("div", "slider-wrap");
    right.dir = "ltr";
    right.append(minus, valDisplay, plus);

    row.append(UIKit._labelBlock(title), right);
    if (previewEl) row.appendChild(previewEl);
    return row;
  }

  // ---------- Sélecteurs ----------

  static optionRow(
    text,
    { current = false, className = "", onClick = null } = {},
  ) {
    const row = UIKit.el(
      "div",
      `settings-row settings-option-row ${className}`.trim(),
    );
    if (current) row.classList.add("choice-current");
    row.appendChild(UIKit._labelBlock(text));
    if (current) row.appendChild(UIKit.el("span", "choice-check", "🟢"));
    if (onClick) row.addEventListener("click", onClick);
    return row;
  }

  static picker(id, title, items, currentVal, onSelect) {
    const box = UIKit.miniOverlay(id);

    box.body.replaceChildren(
      ...items.map((item) =>
        UIKit.optionRow(item.label, {
          current: String(item.value) === String(currentVal),
          onClick: () => {
            onSelect(item.value);
            box.close();
          },
        }),
      ),
    );
    box.open(title);

    afterRender(() => {
      const selected = box.body.querySelector(".choice-current");
      if (!selected) return;
      UIKit.centerIn(box.body, selected, 1 / 3);
    });
  }

  static centerIn(container, el, ratio) {
    const relativeTop =
      el.getBoundingClientRect().top -
      container.getBoundingClientRect().top +
      container.scrollTop;
    const top =
      relativeTop - container.clientHeight * ratio + el.clientHeight / 2;
    container.scrollTo({ top: Math.max(0, top), behavior: "auto" });
  }

  static surahPicker(id, title, current, onSelect) {
    const surahs = window.quranCalculator?.getAllSurahs?.() || [];
    const items = surahs.map((s) => ({
      value: s.s_id,
      label: `${s.s_id}. ${UIKit.surahName(s.s_id)}`,
    }));
    UIKit.picker(id, title, items, current, onSelect);
  }

  // Filtre une liste de sourates selon une requête (nom normalisé ou numéro)
  // Retourne un tableau de { s_id, name } filtré
  static filterSurahs(query, surahs = null) {
    const list = surahs || window.quranCalculator?.getAllSurahs?.() || [];
    const toLatin = (s) =>
      String(s).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
    const norm = (txt) => {
      const stripped = UIKit.stripArabic(String(txt ?? "").toLowerCase());
      return stripped.replace(/^سوره\s+/, "").trim();
    };

    const q = norm(toLatin(query));
    if (!q) return list;
    const isNumber = /^\d+$/.test(q);

    return list.filter((s) => {
      const id = Number(s.s_id);
      return isNumber
        ? String(id).startsWith(String(Number(q)))
        : norm(UIKit.surahName(id) || s.name || "").includes(q);
    });
  }
  // ---------- Picker "searchable" générique ----------
  static _searchablePicker(id, title, opts) {
    const box = UIKit.miniOverlay(id);
    const {
      items,
      current,
      filter,
      inputType = "search",
      placeholder = "",
      rtlPlaceholder = null,
      validate = null,
      onSelect,
    } = opts;

    const lang = window.quranApp?.getSetting?.("langue") || "ar";
    const rtl = UIKit.isRtlLang(lang);
    const search = UIKit.el("input", "search-input");
    search.type = inputType;
    if (inputType === "tel") {
      search.inputMode = "numeric";
      search.pattern = "[0-9]*";
    }
    search.placeholder = rtl && rtlPlaceholder ? rtlPlaceholder : placeholder;
    search.autocomplete = "off";
    search.setAttribute("enterkeyhint", inputType === "tel" ? "go" : "search");
    search.style.flexShrink = "0";
    search.style.textAlign = rtl ? "right" : "left";
    search.style.marginBottom = "8px";

    const list = UIKit.el("div");
    list.style.overflowY = "auto";
    list.style.flex = "1 1 auto";
    list.style.minHeight = "0";

    const renderList = (raw) => {
      const q = String(raw ?? "");
      const filtered = !q ? items : items.filter((it) => filter(q, it));

      list.replaceChildren(
        ...filtered.map((it) =>
          UIKit.optionRow(it.label, {
            current: String(it.value) === String(current),
            onClick: () => {
              onSelect(it.value);
              box.close();
            },
          }),
        ),
      );

      if (!filtered.length) {
        list.appendChild(
          UIKit.el("p", "empty-message", UIKit.t("overlays.surahs.no_results")),
        );
      }
    };

    const trySelectFromInput = () => {
      const raw = search.value;
      if (!raw) return;
      if (typeof validate === "function") {
        const res = validate(raw);
        if (!res?.ok) {
          if (res?.message) UIKit.toast(res.message, res.vars || null);
          search.focus();
          return;
        }
        onSelect(res.value);
        box.close();
        return;
      }
      const hit = items.find((it) => String(it.value) === String(raw).trim());
      if (hit) {
        onSelect(hit.value);
        box.close();
      }
    };

    renderList("");
    search.addEventListener("input", () => renderList(search.value));
    search.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        trySelectFromInput();
      }
    });

    const wrap = UIKit.el("div");
    wrap.style.display = "flex";
    wrap.style.flexDirection = "column";
    wrap.style.maxHeight = "60dvh";
    wrap.append(search, list);

    box.body.style.overflow = "visible";
    box.body.replaceChildren(wrap);
    box.open(title);

    afterRender(() => {
      const selected = list.querySelector(".choice-current");
      if (selected) UIKit.centerIn(list, selected, 1 / 3);
      search.focus();
    });
  }

  static surahPickerSearchable(id, title, current, onSelect) {
    const surahs = window.quranCalculator?.getAllSurahs?.() || [];
    const items = surahs.map((s) => ({
      value: s.s_id,
      label: `${s.s_id}. ${UIKit.surahName(s.s_id)}`,
    }));

    const filter = (raw, it) => {
      // On filtre sur la liste complète (via UIKit.filterSurahs), puis on garde l'item s'il y figure
      const kept = UIKit.filterSurahs(raw);
      return kept.some((s) => Number(s.s_id) === Number(it.value));
    };

    UIKit._searchablePicker(id, title, {
      items,
      current,
      filter,
      inputType: "search",
      placeholder: UIKit.t("overlays.surahs.search_placeholder") || "بحث عن سورة",
      onSelect,
    });
  }

  static ayahPickerSearchable(id, title, surahId, current, onSelect) {
    const label = UIKit.t("common.ayah");
    const total = UIKit.totalAyahsOf(surahId) || 1;
    const items = Array.from({ length: total }, (_, i) => ({
      value: i + 1,
      label: `${label} ${i + 1}`,
    }));
    const toLatin = (s) =>
      String(s).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));

    const filterItems = (raw, it) => {
      const q = toLatin(raw).trim();
      const isNumber = /^\d+$/.test(q);
      if (!isNumber) return true;
      return String(it.value).startsWith(q);
    };

    UIKit._searchablePicker(id, title, {
      items,
      current,
      filter: filterItems,
      inputType: "tel",
      placeholder: `${label} 1-${total}`,
      rtlPlaceholder: `${label} ${total}-1`,
      validate: (raw) => {
        const n = parseInt(toLatin(raw), 10);
        if (!Number.isInteger(n) || n < 1 || n > total) {
          return { ok: false, message: "toasts.invalid_ayah", vars: { max: total } };
        }
        return { ok: true, value: n };
      },
      onSelect,
    });
  }

  static ayahPicker(id, title, surahId, current, onSelect) {
    const label = UIKit.t("common.ayah");
    const total = UIKit.totalAyahsOf(surahId) || 1;
    const items = Array.from({ length: total }, (_, i) => ({
      value: i + 1,
      label: `${label} ${i + 1}`,
    }));
    UIKit.picker(id, title, items, current, onSelect);
  }

  static selectHtml(id, value) {
    return `
      <div class="custom-select" id="${id}Wrap">
        <button type="button" class="custom-select-btn" id="${id}">
          <span class="custom-select-val">${UIKit.esc(value)}</span>
          <span class="custom-select-arrow">▾</span>
        </button>
      </div>`;
  }

  static ayaPair(idPrefix, p, titlePrefix, onChange) {
    const ayahLabel = UIKit.t("common.ayah");
    const makeBtn = () => {
      const btn = UIKit.el("button", "custom-select-btn");
      btn.type = "button";
      const val = UIKit.el("span", "custom-select-val");
      btn.append(val, UIKit.el("span", "custom-select-arrow", "▾"));
      const wrap = UIKit.el("div", "custom-select");
      wrap.appendChild(btn);
      return { btn, val, wrap };
    };
    const s = makeBtn();
    const a = makeBtn();
    const show = () => {
      s.val.textContent = `${p.s}. ${UIKit.surahName(p.s)}`;
      a.val.textContent = `${ayahLabel} ${p.a}`;
    };
    s.btn.addEventListener("click", () => {
      UIKit.surahPicker(
        `${idPrefix}SurahPicker`,
        `${titlePrefix} ${UIKit.t("common.surah")}`.trim(),
        p.s,
        (val) => {
          p.s = val;
          p.a = 1;
          show();
          onChange?.();
        },
      );
    });
    a.btn.addEventListener("click", () => {
      UIKit.ayahPicker(
        `${idPrefix}AyahPicker`,
        `${titlePrefix} ${ayahLabel}`.trim(),
        p.s,
        p.a,
        (val) => {
          p.a = val;
          show();
          onChange?.();
        },
      );
    });
    const row = UIKit.el("div", "aya-pair");
    row.append(s.wrap, a.wrap);
    show();
    return { row, show };
  }

  // ---------- Recherche ----------

  static highlightArabic(
    text,
    query,
    { normalize = (s) => s, diacritics = false } = {},
  ) {
    if (!text || !query) return UIKit.esc(text);
    const escaped = UIKit.esc(text);
    const nq = normalize(String(query).toLowerCase());
    if (!nq) return escaped;

    const VARIANTS = { ا: "[اأإآٱ]", ي: "[يى]", ه: "[هة]" };
    const DIAC = diacritics
      ? "[\u064B-\u065F\u0670\u06D6-\u06ED\u0610-\u061A]*"
      : "";
    const parts = [...nq].map(
      (ch) => VARIANTS[ch] || ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
    );
    let regex;
    try {
      regex = new RegExp(`(${parts.join(DIAC)}${DIAC})`, "gi");
    } catch {
      return escaped;
    }
    return escaped.replace(regex, '<span class="search-hit">$1</span>');
  }
}

window.UIKit = UIKit;

class ListItemRenderer {
  static createContainer(type, id = null) {
    const div = UIKit.el("div", `item-container item-${type}`);
    div.dataset.type = type;
    if (id !== null && id !== undefined) div.dataset.id = String(id);
    return div;
  }

  static buildLine1({ rightElements = [], leftElements = [] }) {
    const line = UIKit.el("div", "item-line-1");
    const right = UIKit.el("div", "item-right");
    const left = UIKit.el("div", "item-left");
    right.append(...rightElements);
    left.append(...leftElements);
    line.append(right, left);
    return line;
  }

  static createBadge(text, extraClass = "") {
    return UIKit.el("span", `item-badge badge ${extraClass}`.trim(), text);
  }

  static createTitle(text) {
    return UIKit.el("span", "item-title", text);
  }
}

window.ListItemRenderer = ListItemRenderer;
