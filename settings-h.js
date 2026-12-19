// ============================================================
//  FICHIER : settings.js
//  Rôle : paramètres, affichage, import/export, légende Tajweed
// ============================================================

// ============================================================
//  EXTENSION : OverlayManager — réglages
// ============================================================

Object.assign(OverlayManager.prototype, {

  // ---------- Paramètres ----------

  showSettings() {
    this._open("settings", () => this.renderSettings());
  },

  async renderSettings() {
    const container = this.overlays.settings?.content;
    if (!container) return;
    container.replaceChildren(UIKit.loading());

    let langs = [];
    try {
      langs = await this._loadLangsIndex();
    } catch {
      const current = this._lang();
      langs = [{ code: current, label: current }];
    }

    container.replaceChildren(
      this._settingsGeneralSection(langs),
      this._settingsAppearanceSection(),
      this._settingsAudioSection(),
      this._settingsMiscSection(),
    );
  },

  _settingsGeneralSection(langs) {
    const app = window.quranApp;
    const t = UIKit.t;
    const changeDisplay = (path) => (checked) => {
      app.setSetting(path, checked);
      window.quranReader?.refresh();
    };

    const currentLang = this._lang();
    const section = UIKit.section(t("settings.section_general"));
    section.append(
      UIKit.navRow(
        t("settings.ui_language"),
        UIKit.langLabel(langs.find((l) => l.code === currentLang)?.label || currentLang),
        () => this._showLanguagePicker(),
      ),
      UIKit.checkboxRow(
        t("settings.origine"),
        null,
        app.getSetting("affichage.origine") !== false,
        changeDisplay("affichage.origine"),
      ),
      UIKit.checkboxRow(
        t("settings.tajweed"),
        null,
        app.getSetting("affichage.tajweed") === true,
        changeDisplay("affichage.tajweed"),
      ),
      UIKit.navRow(t("settings.phonetique"), () => this._showContentPicker("phonetic")),
      UIKit.navRow(t("settings.translations"), () => this._showContentPicker("translation")),
      UIKit.navRow(t("settings.tafsirs"), () => this._showContentPicker("tafsir")),
    );
    return section;
  },

  _settingsAppearanceSection() {
    const app = window.quranApp;
    const t = UIKit.t;
    const section = UIKit.section(t("settings.section_appearance"));

    section.append(
      UIKit.navRow(t("settings.theme"), t(`settings.theme_${app.theme}`), () => this._showThemePicker()),
      UIKit.checkboxRow(
        t("settings.show_footer"),
        null,
        app.getSetting("affichage.footer") !== false,
        (checked) => app.setSetting("affichage.footer", checked),
      ),
      UIKit.navRow(
        t("settings.quran_font"),
        getQuranFont(app.getSetting("typographie.quranFont")).label,
        () => this._showQuranFontPicker(),
      ),
    );

    const sizes = [
      [
        "settings.arabic_size",
        "typographie.tailleArabe",
        "--font-size-arabic",
        14,
        36,
        DEFAULT_FONT_SIZES.arabic,
        "settings.preview_arabic",
        "preview-arabic",
      ],
      [
        "settings.trad_size",
        "typographie.tailleTraduction",
        "--font-size-trad",
        10,
        26,
        DEFAULT_FONT_SIZES.translation,
        "settings.preview_translation",
        "preview-trad",
      ],
    ];
    for (const [labelKey, path, cssVar, min, max, fallback, previewKey, previewClass] of sizes) {
      section.appendChild(
        UIKit.sliderRow(
          t(labelKey),
          app.getSetting(path) || fallback,
          min,
          max,
          (val) => {
            app.setSetting(path, val);
            document.documentElement.style.setProperty(cssVar, `${val}px`);
          },
          "px",
          t(previewKey),
          previewClass,
        ),
      );
    }
    return section;
  },

  _settingsAudioSection() {
    const app = window.quranApp;
    const t = UIKit.t;
    const audio = window.quranAudio;
    const section = UIKit.section(t("settings.section_audio"));

    section.append(
      UIKit.navRow(t("audio.reciter"), audio?.reciterName?.(audio.reciter) || "—", () => audio?.showReciterPicker()),
      UIKit.navRow(t("audio.sleep_title"), audio?.sleepLabel?.() || "", () => audio?.showSleepPicker()),
      UIKit.checkboxRow(t("settings.keep_awake"), null, app.getSetting("audio.wakeLock") !== false, (checked) => {
        app.setSetting("audio.wakeLock", checked);
        if (!checked) window.quranAudio?.releaseWakeLock?.();
        else if (window.quranAudio && !window.quranAudio.isStopped) window.quranAudio.requestWakeLock?.();
      }),
      UIKit.navRow(t("memorize.settings"), audio?.memSummary?.() || "", () => audio?.showMemSettings()),
      UIKit.navRow(t("audio.offline_downloads"), this._offlineSummary(), () => window.offlineAudio?.openManager()),
      UIKit.navRow(t("recite.options"), window.recite?.optsSummaryText?.() || "", () =>
        window.recite?.showOptions(() => this.renderSettingsKeepScroll()),
      ),
    );
    return section;
  },

  // Résumé court des téléchargements audio pour le récitateur courant
  _offlineSummary() {
    const audio = window.quranAudio;
    const rec = audio?.reciter?.id;
    const off = window.offlineAudio;
    if (!rec || !off) return "";
    const sum = off.summary?.(rec);
    if (!sum?.verses) return UIKit.t("audio.offline_empty");
    return `${sum.verses} ${UIKit.t("audio.offline_verses")} • ${UIKit.formatBytes(sum.bytes)}`;
  },

  _settingsMiscSection() {
    const app = window.quranApp;
    const t = UIKit.t;
    const section = UIKit.section(t("settings.section_misc"));

    section.appendChild(UIKit.navRow(t("settings.downloads_manager"), null, () => this._showDownloadsManager()));

    // 👇 Réglages des stats (objectif, khatma, reset)
    section.appendChild(
      UIKit.navRow(
        t("settings.stats_settings"),
        null,
        () => window.statsManager?._showGoalEditor?.(),
      ),
    );

    section.appendChild(this._settingsButton(t("tajweed.legend_title"), () => this._showTajweedLegend()));
    section.append(
      this._settingsButton(t("settings.import"), () => this._importUserData()),
      this._settingsButton(t("settings.export"), () => this._exportUserData()),
    );
    return section;
  },

  _settingsButton(text, onClick, extraClass = "") {
    const btn = UIKit.el("button", `settings-action-btn ${extraClass}`.trim(), text);
    btn.type = "button";
    btn.addEventListener("click", onClick);
    return btn;
  },

  async renderSettingsKeepScroll() {
    const c = this.overlays.settings?.content;
    const scroll = c ? c.scrollTop : 0;
    await this.renderSettings();
    if (c) c.scrollTop = scroll;
  },

  _showThemePicker() {
    const app = window.quranApp;
    if (!app) return;

    const themes = [
      { value: "light", labelKey: "settings.theme_light", icon: "☀️" },
      { value: "sepia", labelKey: "settings.theme_sepia", icon: "📜" },
      { value: "dark", labelKey: "settings.theme_dark", icon: "🌙" },
    ];

    const box = UIKit.miniOverlay("themePickerOverlay");
    box.body.replaceChildren(
      ...themes.map((t) =>
        UIKit.optionRow(`${t.icon} ${UIKit.t(t.labelKey)}`, {
          current: app.theme === t.value,
          onClick: () => {
            app.setTheme(t.value);
            box.close();
            this.renderSettingsKeepScroll();
          },
        }),
      ),
    );
    box.open(`🎨 ${UIKit.t("settings.theme")}`);
  },

  _showQuranFontPicker() {
    const app = window.quranApp;
    if (!app) return;

    const currentFont = app.getSetting("typographie.quranFont") || "uthmanic";
    const fonts = getQuranFontsEntries().map(([value, { label }]) => ({ value, label }));

    const box = UIKit.miniOverlay("quranFontPickerOverlay");
    box.body.replaceChildren(
      ...fonts.map((f) =>
        UIKit.optionRow(f.label, {
          current: currentFont === f.value,
          onClick: async () => {
            app.setSetting("typographie.quranFont", f.value);
            app.applyTheme();
            box.close();
            await this.renderSettingsKeepScroll();
            window.quranReader?.refresh();
          },
        }),
      ),
    );
    box.open(`✍️ ${UIKit.t("settings.quran_font")}`);
  },

  // ---------- Menu rapide d'affichage ----------

  async _showDisplayMenu() {
    const app = window.quranApp;
    const reader = window.quranReader;
    const dm = window.downloadManager;
    if (!app || !reader || !dm) return;

    const box = UIKit.miniOverlay("displayMenuOverlay");
    box.body.replaceChildren(UIKit.loading());
    box.open(UIKit.t("verse.display_title"));

    const [localPhonetic, localTrads, localTafsirs] = await Promise.all([
      dm.getLocalContents("phonetic"),
      dm.getLocalContents("translation"),
      dm.getLocalContents("tafsir"),
    ]);

    const legendBtn = this._settingsButton(UIKit.t("tajweed.legend_title"), () => {
      box.close();
      this._showTajweedLegend();
    });
    legendBtn.classList.add("display-tajweed-legend-btn");
    legendBtn.classList.toggle("hidden", app.getSetting("affichage.tajweed") !== true);

    const nodes = [];

    nodes.push(
      UIKit.toggleRow(UIKit.t("settings.origine"), app.getSetting("affichage.origine") !== false, (checked) => {
        app.setSetting("affichage.origine", checked);
        window.quranReader?.refresh();
      }),
      UIKit.toggleRow(UIKit.t("settings.tajweed"), app.getSetting("affichage.tajweed") === true, (checked) => {
        app.setSetting("affichage.tajweed", checked);
        window.quranReader?.refresh();
        legendBtn.classList.toggle("hidden", !checked);
      }),
      legendBtn,
      UIKit.toggleRow(UIKit.t("settings.show_footer"), app.getSetting("affichage.footer") !== false, (checked) => {
        app.setSetting("affichage.footer", checked);
      }),
    );

    const addListSection = (icon, titleKey, items, path, syncPhoneticFlag = false) => {
      if (!items.length) return;
      nodes.push(UIKit.el("div", "trad-section-label", `${icon} ${UIKit.t(titleKey)}`));
      const selected = new Set(app.getSetting(path) || []);
      items.forEach((item) => {
        nodes.push(
          UIKit.toggleRow(item.label, selected.has(item.code), async (checked) => {
            const list = new Set(app.getSetting(path) || []);
            if (checked) list.add(item.code);
            else list.delete(item.code);
            app.setSetting(path, [...list]);
            if (syncPhoneticFlag) app.setSetting("affichage.phonetique", list.size > 0);
            await this._reloadReader();
          }),
        );
      });
    };

    addListSection("🔤", "settings.phonetique", localPhonetic, "affichage.phonetiqueCodes", true);
    addListSection("📚", "settings.translations", localTrads, "traductions");
    addListSection("📖", "settings.tafsirs", localTafsirs, "tafsirs");

    nodes.push(
      UIKit.el("div", "display-menu-sep"),
      this._settingsButton(
        `📥 ${UIKit.t("settings.downloads_manager")}`,
        () => {
          box.close();
          this._showDownloadsManager();
        },
        "display-manage-btn",
      ),
    );

    box.body.replaceChildren(...nodes);
  },

  // ---------- Légende Tajweed ----------

  _showTajweedLegend() {
    const box = UIKit.miniOverlay("tajweedLegendOverlay");

    const categories = [
      {
        color: "#8b0000",
        titleKey: "tajweed.category_madd",
        fallback: "Madd (prolongations)",
        rules: [
          "madda_necessary",
          "madda_obligatory_mottasel",
          "madda_obligatory_monfasel",
          "madda_permissible",
          "madda_normal",
        ],
      },
      {
        color: "#0e814d",
        titleKey: "tajweed.category_ghunnah",
        fallback: "Ghunna & Idgham (nasalisation)",
        rules: [
          "ghunnah",
          "idgham_ghunnah",
          "ikhafa",
          "ikhafa_shafawi",
          "idgham_shafawi",
          "iqlab",
        ],
      },
      {
        color: "#009ee6",
        titleKey: "tajweed.category_qalaqah",
        fallback: "Qalqalah (rebond)",
        rules: ["qalaqah"],
      },
      {
        color: "#9e9e9e",
        titleKey: "tajweed.category_silent",
        fallback: "Lettres muettes / assimilées",
        rules: [
          "ham_wasl",
          "slnt",
          "laam_shamsiyah",
          "idgham_wo_ghunnah",
          "idgham_mutajanisayn",
          "idgham_mutaqaribayn",
        ],
      },
    ];

    const nodes = [];
    categories.forEach((cat) => {
      const titleLabel = UIKit.t(cat.titleKey);
      const label = UIKit.el("div", "trad-section-label tajweed-category-label");
      const dot = UIKit.el("span", "tajweed-category-dot");
      dot.style.background = cat.color;
      label.append(
        dot,
        UIKit.el("span", "tajweed-category-text", titleLabel !== cat.titleKey ? titleLabel : cat.fallback),
      );
      nodes.push(label);

      cat.rules.forEach((cls) => {
        const row = UIKit.el("div", "tajweed-legend-row");
        row.append(
          UIKit.el("span", `tajweed-rule-icon ${cls}`),
          UIKit.el("span", "tajweed-legend-label", UIKit.t(`tajweed.${cls}`)),
        );
        nodes.push(row);
      });
    });

    box.body.replaceChildren(...nodes);
    box.open(UIKit.t("tajweed.legend_title"));
  },

  // ---------- Import / Export ----------

  async _exportUserData() {
    const app = window.quranApp;
    const json = app.exportUserData();
    const baseName = `${window.APP_ID}_backup_${UIKit.dateStamp()}`;
    const filename = `${baseName}.json`;
    const ok = () => app.showToast(UIKit.t("toasts.export_success"));

    const native = !!window.plugins?.socialsharing;
    const file = new File([json], filename, { type: "application/json" });

    let files;
    if (native) {
      let b64;
      try {
        b64 = btoa(unescape(encodeURIComponent(json)));
      } catch {
        b64 = btoa(json);
      }
      files = [`data:application/json;df:${baseName};base64,${b64}`];
    }

    const result = await UIKit.share({ title: filename, files, webFile: file });
    if (result === "ok") return ok();
    if (result === "cancel") return;
    if (native) return app.showToast(UIKit.t("toasts.share_fail"));

    UIKit.downloadFile(filename, file);
    ok();
  },

  _importUserData() {
    const app = window.quranApp;
    const fail = () => app.showToast(UIKit.t("toasts.import_failed"));

    const input = UIKit.el("input");
    input.type = "file";
    input.accept = "application/json,.json";
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) {
        fail();
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const ok = app.importUserData(reader.result, false); // Holy remplace toujours
        app.showToast(UIKit.t(ok ? "toasts.import_success" : "toasts.import_failed"));
      };
      reader.onerror = fail;
      reader.readAsText(file);
    });
    input.click();
  },

  async _loadLangsIndex() {
    const index = await window.quranApp.loadLangIndex();
    return index.available.map((code) => ({ code, label: index.labels?.[code] || code }));
  },
});

window.addEventListener("offlineaudio:change", () => {
  const om = window.overlayManager;
  if (om?.currentOverlay === "settings") om.renderSettingsKeepScroll?.();
});