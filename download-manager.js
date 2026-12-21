// ============================================================
//  FICHIER : download-manager.js
//  Rôle : gestion des téléchargements (contenus + langues) et statuts
// ============================================================

// ---------- Constantes ----------

const CONTENT_GROUPS = {
  phonetic: { icon: "🔤", order: 1 },
  translation: { icon: "📚", order: 2 },
  tafsir: { icon: "📖", order: 3 },
};

class DownloadManager {
  // ---------- Constructeur ----------

  constructor() {
    this._status = new Map();
    this._initPromise = null;
    this._refreshing = null;
  }

  // ---------- Initialisation ----------

  init() {
    if (this._initPromise) return this._initPromise;
    this._initPromise = this.refreshAll().catch(() => {
      /* hors ligne : statuts par défaut */
    });
    return this._initPromise;
  }

  refreshAll() {
    if (!this._refreshing) {
      this._refreshing = this._doRefresh().finally(() => {
        this._refreshing = null;
      });
    }
    return this._refreshing;
  }

  async _doRefresh() {
    await Promise.allSettled([
      this._refreshContents(),
      this._refreshLanguages(),
    ]);
  }

  async _refreshStatus(key, path, bundled) {
    const cur = this._status.get(key);
    if (cur === "bundled" || cur === "downloaded") return;
    const st = await this._detectStatus(path, bundled);
    if (this._status.get(key) !== "downloading") this._status.set(key, st);
  }

  async _refreshContents() {
    const index = await window.quranApp.loadTranslationsIndex();
    await Promise.all(
      (index.available || []).map((tr) =>
        this._refreshStatus(tr.code, `data/${tr.code}.json`, tr.bundled),
      ),
    );
  }

  async _refreshLanguages() {
    const index = await window.quranApp.loadLangIndex();
    const bundledLangs = Array.isArray(index.bundled) ? index.bundled : null;
    await Promise.all(
      (index.available || []).map((code) =>
        this._refreshStatus(
          `lang_${code}`,
          `lang/lang_${code}.json`,
          bundledLangs ? bundledLangs.includes(code) : undefined,
        ),
      ),
    );
  }

  // ---------- Détection de statut ----------

  async _detectStatus(path, bundled) {
    try {
      if (bundled === true) return "bundled";
      if (
        bundled === undefined &&
        (await window.quranDataSource.isBundled(path))
      )
        return "bundled";
      if (await window.quranDataSource.isDownloaded(path)) return "downloaded";
      return "available";
    } catch {
      return "available";
    }
  }

  // ---------- État ----------

  getStatus(code) {
    return this._status.get(code) || "available";
  }

  isBundled(code) {
    return this.getStatus(code) === "bundled";
  }

  isDownloaded(code) {
    return this.getStatus(code) === "downloaded";
  }

  isAvailableLocally(code) {
    const s = this.getStatus(code);
    return s === "bundled" || s === "downloaded";
  }

  // ---------- Actions publiques ----------

  download(code) {
    return this._downloadGeneric(
      code,
      `data/${code}.json`,
      APP_EVENTS.downloadComplete,
    );
  }

  remove(code) {
    return this._removeGeneric(
      code,
      `data/${code}.json`,
      APP_EVENTS.translationRemoved,
    );
  }

  downloadLanguage(code) {
    return this._downloadGeneric(
      `lang_${code}`,
      `lang/lang_${code}.json`,
      APP_EVENTS.downloadComplete,
      "lang",
    );
  }

  async removeLanguage(code) {
    if (
      window.quranApp?.currentLang === code &&
      !this.isBundled(`lang_${code}`) &&
      this.isDownloaded(`lang_${code}`)
    ) {
      throw new Error("lang_active");
    }
    return this._removeGeneric(
      `lang_${code}`,
      `lang/lang_${code}.json`,
      APP_EVENTS.languageRemoved,
      "lang",
      code,
    );
  }

  // ---------- Implémentation téléchargement / suppression ----------

  async _downloadGeneric(key, path, eventName, kind = "content") {
    if (this.getStatus(key) === "bundled") throw new Error(`${kind}_bundled`);
    if (this.getStatus(key) === "downloading")
      throw new Error("download_in_progress");
    this._status.set(key, "downloading");
    emit(APP_EVENTS.downloadProgress, {
      code: key,
      loaded: 0,
      total: 0,
      percent: 0,
    });

    try {
      await window.quranDataSource.download(path, (progress) => {
        emit(APP_EVENTS.downloadProgress, { code: key, ...progress });
      });
      this._status.set(key, "downloaded");
      emit(eventName, { code: key });
      return true;
    } catch (err) {
      this._status.set(key, "available");
      emit(APP_EVENTS.downloadError, { code: key, error: err });
      throw err;
    }
  }

  async _removeGeneric(
    key,
    path,
    eventName,
    kind = "content",
    eventCode = key,
  ) {
    if (this.getStatus(key) === "bundled")
      throw new Error(`${kind}_remove_bundled`);
    if (this.getStatus(key) !== "downloaded")
      throw new Error(`${kind}_not_downloaded`);

    await window.quranDataSource.remove(path);
    this._status.set(key, "available");
    emit(eventName, { code: eventCode });
    return true;
  }

  // ---------- Listes pour l'UI ----------

  async getLanguagesGrouped() {
    const index = await window.quranApp.loadLangIndex();
    const labels = index.labels || {};
    const isLocal = (c) =>
      this.isBundled(`lang_${c}`) || this.isDownloaded(`lang_${c}`);
    const makeItem = (code) => ({
      code,
      label: labels[code] || code,
      status: this.getStatus(`lang_${code}`),
    });

    const codes = index.available || [];
    return {
      local: codes.filter(isLocal).map(makeItem),
      remote: codes.filter((c) => !isLocal(c)).map(makeItem),
    };
  }

  async getDownloadedContents() {
    const items = [];

    const { local } = await this.getLanguagesGrouped();
    for (const lang of local.filter((l) => l.status === "downloaded")) {
      items.push({
        code: `lang_${lang.code}`,
        label: lang.label,
        type: "language",
        icon: "🌐",
      });
    }

    const index = await window.quranApp.loadTranslationsIndex();
    for (const tr of index.available || []) {
      if (this.getStatus(tr.code) !== "downloaded") continue;
      items.push({
        code: tr.code,
        label: tr.label,
        type: tr.type || "translation",
        icon: CONTENT_GROUPS[tr.type]?.icon || "📄",
      });
    }

    return items;
  }

  async getCategoryContents(type) {
    const index = await window.quranApp.loadTranslationsIndex();
    const available = (index.available || []).filter(
      (tr) => (tr.type || "translation") === type,
    );

    const local = [];
    const remote = [];
    for (const tr of available) {
      const status = this.getStatus(tr.code);
      const item = { code: tr.code, label: tr.label, status };
      (status === "bundled" || status === "downloaded" ? local : remote).push(
        item,
      );
    }
    return { local, remote };
  }

  async getLocalContents(type) {
    return (await this.getCategoryContents(type)).local;
  }
}

// ---------- Instance globale ----------

window.downloadManager = new DownloadManager();

// ---------- Auto-init ----------

window.addEventListener(APP_EVENTS.appReady, () =>
  window.downloadManager.init(),
);

// ============================================================
//  EXTENSION : OverlayManager — pickers de contenu / langue
// ============================================================

Object.assign(OverlayManager.prototype, {
  // ---------- Helpers internes ----------

  _refreshWhenOpen(boxId, render, events) {
    const alreadyBound = this._boundPickers.has(boxId);
    this._boundPickers.set(boxId, render);
    if (alreadyBound) return;
    const handler = () => {
      if (document.getElementById(boxId)?.classList.contains("show"))
        this._boundPickers.get(boxId)();
    };
    events.forEach((ev) => window.addEventListener(ev, handler));
  },

  _deleteButton(onClick) {
    const del = UIKit.el("button", "action-icon del-content-btn", "🗑️");
    del.type = "button";
    del.addEventListener("click", async (e) => {
      e.stopPropagation();
      await onClick();
    });
    return del;
  },

  _pickerLocalRow(item, { checked, onToggle, onDelete }) {
    const del = this._deleteButton(async () => {
      if (
        !(await UIKit.confirm(
          UIKit.t("common.confirm_delete", { name: item.label }),
        ))
      )
        return;
      await onDelete();
    });
    return UIKit.checkRow({
      title: item.label,
      checked,
      onChange: onToggle,
      className: "picker-row",
      buttons: [del],
      buttonsAfter: true,
    });
  },

  _pickerRemoteRow(item, onDownload) {
    const row = UIKit.el("div", "settings-row picker-row");
    const label = UIKit._labelBlock(item.label);

    const progressWrap = UIKit.el("div", "download-progress");
    progressWrap.style.display = "none";

    const bar = UIKit.el("div", "download-progress-bar");
    const fill = UIKit.el("div", "download-progress-fill");
    bar.appendChild(fill);

    const pct = UIKit.el("span", "download-progress-pct", "0%");
    progressWrap.append(bar, pct);

    const dl = UIKit.el("button", "action-icon download-content-btn", "⬇️");
    dl.type = "button";

    const progressKey = item.code;

    const onProgress = (e) => {
      if (e.detail.code !== progressKey) return;
      progressWrap.style.display = "";

      const total = e.detail.total || 0;
      const percent = e.detail.percent;

      // Barre de progression
      if (percent !== null && percent !== undefined && total > 0) {
        fill.style.width = `${percent}%`;
        bar.classList.remove("indeterminate");
        // Affichage : "59% · 2.3 Mo".
        pct.textContent = `\u2066${percent}% · ${UIKit.formatBytes(total)}\u2069`;
      } else {
        // Si la taille totale est inconnue (serveur sans Content-Length)
        fill.style.width = "100%";
        bar.classList.add("indeterminate");
        pct.textContent = "…";
      }
    };

    dl.addEventListener("click", async () => {
      window.addEventListener(APP_EVENTS.downloadProgress, onProgress);
      dl.disabled = true;
      dl.textContent = "⏳";
      progressWrap.style.display = "";
      bar.classList.remove("indeterminate");
      fill.style.width = "0%";
      pct.textContent = "…";
      try {
        await onDownload();
      } catch {
        dl.disabled = false;
        dl.textContent = "⬇️";
        progressWrap.style.display = "none";
        this._toastDownloadError();
      } finally {
        window.removeEventListener(APP_EVENTS.downloadProgress, onProgress);
      }
    });

    row.append(label, progressWrap, dl);
    return row;
  },

  // ---------- Gestionnaire de téléchargements ----------

  async _showDownloadsManager() {
    const box = UIKit.miniOverlay("downloadsManagerMini");
    box.body.replaceChildren(UIKit.loading());
    box.open(`📥 ${UIKit.t("downloads.title")}`);

    const categories = [
      ["language", `🌐 ${UIKit.t("settings.ui_language")}`],
      ["phonetic", `🔤 ${UIKit.t("settings.phonetique")}`],
      ["translation", `📚 ${UIKit.t("settings.translations")}`],
      ["tafsir", `📖 ${UIKit.t("settings.tafsirs")}`],
    ];

    const removeItem = async (item) => {
      const dm = window.downloadManager;
      const app = window.quranApp;

      if (item.type === "language") {
        await dm.removeLanguage(item.code.replace(/^lang_/, ""));
        return;
      }

      for (const key of ["traductions", "tafsirs"]) {
        app.setSetting(
          key,
          (app.getSetting(key) || []).filter((c) => c !== item.code),
        );
      }
      if (item.type === "phonetic") {
        const codes = (
          app.getSetting("affichage.phonetiqueCodes") || []
        ).filter((c) => c !== item.code);
        app.setSetting("affichage.phonetiqueCodes", codes);
        app.setSetting("affichage.phonetique", codes.length > 0);
      }
      await dm.remove(item.code);
      await this._reloadReader();
    };

    const makeRow = (item) => {
      const row = UIKit.el("div", "settings-row downloads-item");
      const title = UIKit.el("span", "downloads-item-title", item.label);
      const del = UIKit.el("button", "action-icon del-content-btn", "🗑️");
      del.type = "button";
      del.title = UIKit.t("common.delete");

      del.addEventListener("click", async () => {
        if (
          !(await UIKit.confirm(
            UIKit.t("common.confirm_delete", { name: item.label }),
          ))
        )
          return;
        try {
          await removeItem(item);
          render();
        } catch {
          window.quranApp?.showToast(UIKit.t("toasts.delete_failed"));
        }
      });

      row.append(title, del);
      return row;
    };

    const render = async () => {
      const items = await window.downloadManager.getDownloadedContents();
      box.body.replaceChildren();

      if (!items.length) {
        box.body.appendChild(
          UIKit.el("p", "empty-message", UIKit.t("downloads.empty")),
        );
        return;
      }

      for (const [type, label] of categories) {
        const group = items.filter((i) => i.type === type);
        if (!group.length) continue;
        box.body.appendChild(UIKit.el("div", "trad-section-label", label));
        group.forEach((item) => box.body.appendChild(makeRow(item)));
      }
    };

    await render();
    this._refreshWhenOpen("downloadsManagerMini", render, [
      APP_EVENTS.downloadComplete,
      APP_EVENTS.translationRemoved,
      APP_EVENTS.languageRemoved,
    ]);
  },

  // ---------- Pickers de contenu ----------

  _showContentPicker(type) {
    return type === "phonetic"
      ? this._showPhoneticPicker()
      : this._showStandardPicker(type);
  },

  async _renderContentPicker(
    box,
    { getContents, isSelected, setSelected, rerenderOnToggle = false },
  ) {
    const dm = window.downloadManager;
    const { local, remote } = await getContents();
    const nodes = [];

    const render = () =>
      this._renderContentPicker(box, {
        getContents,
        isSelected,
        setSelected,
        rerenderOnToggle,
      });

    nodes.push(
      UIKit.el("div", "trad-section-label", UIKit.t("downloads.local_section")),
    );
    if (!local.length) {
      nodes.push(
        UIKit.el("p", "empty-message", UIKit.t("downloads.empty_local")),
      );
    } else {
      local.forEach((item) => {
        nodes.push(
          this._pickerLocalRow(item, {
            checked: isSelected(item.code),
            onToggle: async (on) => {
              setSelected(item.code, on);
              await this._reloadReader();
              if (rerenderOnToggle) render();
            },
            onDelete: async () => {
              setSelected(item.code, false);
              await dm.remove(item.code);
              await this._reloadReader();
              render();
            },
          }),
        );
      });
    }

    nodes.push(
      UIKit.el(
        "div",
        "trad-section-label",
        UIKit.t("downloads.remote_section"),
      ),
    );
    if (!remote.length) {
      nodes.push(
        UIKit.el("p", "empty-message", UIKit.t("downloads.empty_remote")),
      );
    } else {
      remote.forEach((item) => {
        nodes.push(
          this._pickerRemoteRow(item, async () => {
            await dm.download(item.code);
            setSelected(item.code, true);
            await this._reloadReader();
            render();
          }),
        );
      });
    }

    box.body.replaceChildren(...nodes);
  },

  async _showStandardPicker(type) {
    const app = window.quranApp;
    const boxId = `contentPicker_${type}`;
    const box = UIKit.miniOverlay(boxId);
    box.body.replaceChildren(UIKit.loading());
    box.open(
      type === "tafsir"
        ? `📖 ${UIKit.t("settings.tafsirs")}`
        : `📚 ${UIKit.t("settings.translations")}`,
    );

    const settingKey = type === "tafsir" ? "tafsirs" : "traductions";
    const config = {
      getContents: () => window.downloadManager.getCategoryContents(type),
      isSelected: (code) => (app.getSetting(settingKey) || []).includes(code),
      setSelected: (code, on) => {
        const list = new Set(app.getSetting(settingKey) || []);
        if (on) list.add(code);
        else list.delete(code);
        app.setSetting(settingKey, [...list]);
      },
    };

    await this._renderContentPicker(box, config);
    this._refreshWhenOpen(boxId, () => this._renderContentPicker(box, config), [
      APP_EVENTS.downloadComplete,
    ]);
  },

  async _showPhoneticPicker() {
    const dm = window.downloadManager;
    const app = window.quranApp;
    const box = UIKit.miniOverlay("phoneticPicker");
    box.body.replaceChildren(UIKit.loading());
    box.open(`🔤 ${UIKit.t("settings.phonetique")}`);

    const config = {
      rerenderOnToggle: true,
      getContents: () => dm.getCategoryContents("phonetic"),
      isSelected: (code) =>
        (app.getSetting("affichage.phonetiqueCodes") || []).includes(code),
      setSelected: (code, on) => {
        const list = new Set(app.getSetting("affichage.phonetiqueCodes") || []);
        if (on) list.add(code);
        else list.delete(code);
        app.setSetting("affichage.phonetiqueCodes", [...list]);
        app.setSetting("affichage.phonetique", list.size > 0);
      },
    };

    await this._renderContentPicker(box, config);
    this._refreshWhenOpen(
      "phoneticPicker",
      () => this._renderContentPicker(box, config),
      [APP_EVENTS.downloadComplete],
    );
  },

  // ---------- Picker de langue ----------

  async _showLanguagePicker() {
    const dm = window.downloadManager;
    if (!dm) {
      return;
    }

    const box = UIKit.miniOverlay("langPickerOverlay");
    box.body.replaceChildren(UIKit.loading());
    box.open(`🌐 ${UIKit.t("settings.ui_language")}`);
    await dm.refreshAll();
    await this._renderLanguagePicker(box);

    this._refreshWhenOpen(
      "langPickerOverlay",
      () => this._renderLanguagePicker(UIKit.miniOverlay("langPickerOverlay")),
      [
        APP_EVENTS.downloadComplete,
        APP_EVENTS.languageRemoved,
        APP_EVENTS.downloadError,
      ],
    );
  },

  async _renderLanguagePicker(box) {
    const groups = await window.downloadManager.getLanguagesGrouped();
    const currentLang = this._lang();
    const nodes = [];

    if (groups.local.length) {
      nodes.push(
        UIKit.el(
          "div",
          "trad-section-label",
          UIKit.t("downloads.local_section"),
        ),
      );
      groups.local.forEach((lang) => {
        nodes.push(
          this._makeLanguageRow(
            lang,
            currentLang,
            box,
            lang.status === "bundled",
          ),
        );
      });
    }

    if (groups.remote.length) {
      nodes.push(
        UIKit.el(
          "div",
          "trad-section-label",
          UIKit.t("downloads.remote_section"),
        ),
      );
      groups.remote.forEach((lang) =>
        nodes.push(this._makeLanguageRow(lang, currentLang, box, false)),
      );
    }

    if (!nodes.length)
      nodes.push(UIKit.el("p", "empty-message", UIKit.t("common.loading")));

    box.body.replaceChildren(...nodes);
  },

  _makeLanguageRow(lang, currentLang, box, isBundled) {
    const app = window.quranApp;
    const dm = window.downloadManager;
    const isActive = lang.code === currentLang;
    const isDownloaded = lang.status === "downloaded";

    const row = UIKit.el(
      "div",
      "settings-row settings-checkbox-row settings-option-row",
    );
    const actions = UIKit.el("div", "settings-row-actions");
    if (isActive)
      actions.appendChild(UIKit.el("span", "lang-active-badge", "🟢"));

    let delBtn = null;
    let dlBtn = null;

    if (isDownloaded && !isBundled) {
      delBtn = UIKit.el("button", "action-icon del-content-btn", "🗑️");
      delBtn.type = "button";
      delBtn.title = UIKit.t("common.delete");
      if (isActive) {
        delBtn.disabled = true;
        delBtn.classList.add("is-disabled");
      }
      actions.appendChild(delBtn);
    } else if (!isBundled && !isDownloaded) {
      dlBtn = UIKit.el("button", "action-icon download-content-btn", "⬇️");
      dlBtn.type = "button";
      dlBtn.title = UIKit.t("common.download");
      actions.appendChild(dlBtn);
    }

    row.append(UIKit.langLabel(lang.label), actions);

    row.addEventListener("click", async (e) => {
      if (e.target.closest(".action-icon")) return;
      if (!(isBundled || isDownloaded) || isActive) return;
      await app.setLanguage(lang.code);
      box.close();
      this.renderSettings();
    });

    if (delBtn && !isActive) {
      delBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        e.preventDefault();
        if (
          !(await UIKit.confirm(
            UIKit.t("settings.confirm_delete_language", { name: lang.label }),
          ))
        )
          return;
        try {
          await dm.removeLanguage(lang.code);
          await this._renderLanguagePicker(box);
        } catch {
          app.showToast(UIKit.t("toasts.delete_failed"));
        }
      });
    }

    if (dlBtn) {
      dlBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        e.preventDefault();
        const labelEl =
          row.querySelector(".lang-name") ||
          row.querySelector(".settings-row-title");
        const originalLabel = labelEl?.textContent ?? "";
        if (labelEl) labelEl.textContent = `⏳ ${originalLabel}`;
        dlBtn.disabled = true;

        try {
          await dm.downloadLanguage(lang.code);
          await this._renderLanguagePicker(box);
        } catch {
          if (labelEl) labelEl.textContent = `❌ ${originalLabel}`;
          dlBtn.disabled = false;
          this._toastDownloadError();
        }
      });
    }

    return row;
  },
});
