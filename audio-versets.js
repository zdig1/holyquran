// ============================================================
//  FICHIER : audio-versets.js
//  Rôle : lecteur audio (récitateurs, mémorisation, minuterie, mini-barre)
// ============================================================

// ---------- Constantes ----------

const EVERYAYAH_BASE = "https://everyayah.com/data";

const RECITERS = [
  { id: "Ibrahim_Akhdar_32kbps", nameAr: "إبراهيم الأخضر", nameLat: "Ibrahim Al-Akhdar" },
  { id: "Abu_Bakr_Ash-Shaatree_64kbps", nameAr: "أبو بكر الشاطري", nameLat: "Abu Bakr Ash-Shatri" },
  { id: "Ahmed_ibn_Ali_al-Ajamy_64kbps_QuranExplorer.Com", nameAr: "أحمد العجمي", nameLat: "Ahmed Al-Ajami" },
  { id: "Ahmed_Neana_128kbps", nameAr: "أحمد نعينة", nameLat: "Ahmed Neana" },
  { id: "Akram_AlAlaqimy_128kbps", nameAr: "أكرم العلاقمي", nameLat: "Akram Al-Alaqimi" },
  { id: "Ayman_Sowaid_64kbps", nameAr: "أيمن سويد", nameLat: "Ayman Sowaid" },
  { id: "Parhizgar_48kbps", nameAr: "پرهیزگار", nameLat: "Parhizgar" },
  { id: "Khaalid_Abdullaah_al-Qahtaanee_192kbps", nameAr: "خالد القحطاني", nameLat: "Khalid Al-Qahtani" },
  { id: "khalefa_al_tunaiji_64kbps", nameAr: "خليفة الطنيجي", nameLat: "Khalifa Al-Tunaiji" },
  { id: "Ghamadi_40kbps", nameAr: "سعد الغامدي", nameLat: "Saad Al-Ghamdi" },
  { id: "Saood_ash-Shuraym_64kbps", nameAr: "سعود الشريم", nameLat: "Saud Ash-Shuraim" },
  { id: "Sahl_Yassin_128kbps", nameAr: "سهل ياسين", nameLat: "Sahl Yassin" },
  { id: "Salah_Al_Budair_128kbps", nameAr: "صلاح البدير", nameLat: "Salah Al-Budair" },
  { id: "Salaah_AbdulRahman_Bukhatir_128kbps", nameAr: "صلاح بوخاطر", nameLat: "Salah Bukhatir" },
  { id: "Abdul_Basit_Murattal_64kbps", nameAr: "عبد الباسط - مرتل", nameLat: "Abdul Basit — Murattal" },
  { id: "Abdul_Basit_Mujawwad_128kbps", nameAr: "عبد الباسط - مجوّد", nameLat: "Abdul Basit — Mujawwad" },
  { id: "Abdurrahmaan_As-Sudais_64kbps", nameAr: "عبد الرحمن السديس", nameLat: "Abdul Rahman As-Sudais" },
  { id: "Abdullaah_3awwaad_Al-Juhaynee_128kbps", nameAr: "عبدالله الجهني", nameLat: "Abdullah Al-Juhani" },
  { id: "Abdullah_Basfar_64kbps", nameAr: "عبدالله بصفر", nameLat: "Abdullah Basfar" },
  { id: "Abdullah_Matroud_128kbps", nameAr: "عبدالله مطرود", nameLat: "Abdullah Matroud" },
  { id: "aziz_alili_128kbps", nameAr: "عزيز العليلي", nameLat: "Aziz Alili" },
  { id: "Hudhaify_64kbps", nameAr: "علي الحذيفي", nameLat: "Ali Al-Hudhaify" },
  { id: "Ali_Jaber_64kbps", nameAr: "علي جابر", nameLat: "Ali Jaber" },
  { id: "Ali_Hajjaj_AlSuesy_128kbps", nameAr: "علي حجاج السويسي", nameLat: "Ali Hajjaj Al-Suwaissy" },
  { id: "Fares_Abbad_64kbps", nameAr: "فارس عباد", nameLat: "Fares Abbad" },
  { id: "Karim_Mansoori_40kbps", nameAr: "كريم منصوري", nameLat: "Karim Mansouri" },
  { id: "Maher_AlMuaiqly_64kbps", nameAr: "ماهر المعيقلي", nameLat: "Maher Al-Muaiqly" },
  { id: "Muhsin_Al_Qasim_192kbps", nameAr: "محسن القاسم", nameLat: "Muhsin Al-Qasim" },
  { id: "Mohammad_al_Tablaway_64kbps", nameAr: "محمد الطبلاوي", nameLat: "Mohammad Al-Tablaway" },
  { id: "Muhammad_Ayyoub_64kbps", nameAr: "محمد أيوب", nameLat: "Muhammad Ayyub" },
  { id: "Muhammad_Jibreel_64kbps", nameAr: "محمد جبريل", nameLat: "Muhammad Jibreel" },
  { id: "mahmoud_ali_al_banna_32kbps", nameAr: "محمود علي البنا", nameLat: "Mahmoud Ali Al-Banna" },
  { id: "Mustafa_Ismail_48kbps", nameAr: "مصطفى إسماعيل", nameLat: "Mustafa Ismail" },
  { id: "Husary_64kbps", nameAr: "الحصري - مرتل", nameLat: "Al-Husary — Murattal" },
  { id: "Husary_Mujawwad_64kbps", nameAr: "الحصري - مجوّد", nameLat: "Al-Husary — Mujawwad" },
  { id: "Husary_Muallim_128kbps", nameAr: "الحصري - معلم", nameLat: "Al-Husary — Muallim" },
  { id: "Menshawi_32kbps", nameAr: "المنشاوي - مرتل", nameLat: "Al-Minshawi — Murattal" },
  { id: "Minshawy_Mujawwad_64kbps", nameAr: "المنشاوي - مجوّد", nameLat: "Al-Minshawi — Mujawwad" },
  { id: "Minshawy_Teacher_128kbps", nameAr: "المنشاوي - معلم", nameLat: "Al-Minshawi — Muallim" },
  { id: "Nasser_Alqatami_128kbps", nameAr: "ناصر القطامي", nameLat: "Nasser Al-Qatami" },
  { id: "Nabil_Rifa3i_48kbps", nameAr: "نبيل الرفاعي", nameLat: "Nabil Ar-Rifai" },
  { id: "Hani_Rifai_64kbps", nameAr: "هاني الرفاعي", nameLat: "Hani Ar-Rifai" },
  { id: "Yasser_Ad-Dussary_128kbps", nameAr: "ياسر الدوسري", nameLat: "Yasser Ad-Dossari" },
  { id: "Yaser_Salamah_128kbps", nameAr: "ياسر سلامة", nameLat: "Yasser Salama" },
];

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5];

const MEM_OPTIONS = { perVerse: [1, 3, 5, 10], passes: [1, 3, 5, 10], pause: [0, "half", "same", "one_and_half"] };
const normalizeMemCfg = (saved = {}) => ({
  perVerse: MEM_OPTIONS.perVerse.includes(saved.perVerse) ? saved.perVerse : 1,
  passes: MEM_OPTIONS.passes.includes(saved.passes) ? saved.passes : 1,
  pause: MEM_OPTIONS.pause.includes(saved.pause) ? saved.pause : 0,
});

const RECITER_CLS = { label: "trad-section-label", fav: "reciter-fav-label", all: "reciter-all-label" };

// ---------- Icônes ----------

const AUDIO_ICONS = {
  play: '<polygon points="8 6 18 12 8 18"/>',
  sleep: '<path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z"/>',
  pause: '<rect x="7" y="6" width="3" height="12"/><rect x="14" y="6" width="3" height="12"/>',
  stop: '<rect x="7.5" y="7.5" width="9" height="9"/>',
  repeat: '<path d="m3.512 6.19 1.492-1.492-1.297-1.297L0 7.107l3.707 3.707 1.297-1.297-1.492-1.492h17.356V12h1.835V6.19Zm16.781 6.996-1.297 1.297 1.492 1.492H3.132V12H1.297v5.81h19.191l-1.492 1.492 1.297 1.297L24 16.893Z"/>',
  prevAyah: '<polygon points="11 6 3 12 11 18"/><polygon points="21 6 13 12 21 18"/>',
  nextAyah: '<polygon points="13 6 21 12 13 18"/><polygon points="3 6 11 12 3 18"/>',
  prevSurah: '<polygon points="12 6 4 12 12 18"/><line x1="3" y1="6" x2="3" y2="18" stroke="currentColor" stroke-width="2"/>',
  nextSurah: '<polygon points="12 6 20 12 12 18"/><line x1="21" y1="6" x2="21" y2="18" stroke="currentColor" stroke-width="2"/>',
  hide: '<polyline points="6 9 12 15 18 9" fill="none" stroke="currentColor" stroke-width="2.5"/>',
  options: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
};

const audioIcon = (name, size = 24) =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="currentColor">${AUDIO_ICONS[name]}</svg>`;

// ============================================================
//  CLASSE : QuranAudioPlayer — lecture audio
// ============================================================

const SLEEP_OPTIONS = [0, 5, 15, 30, 45, 60, "surah"];

const loadMemCfg = () => normalizeMemCfg(window.quranApp?.getSetting("memorize"));
const saveMemCfg = (cfg) => window.quranApp?.setSetting("memorize", { ...cfg });

class QuranAudioPlayer {
  // ---------- Constructeur ----------

  constructor() {
    this.currentSurah = null;
    this.currentAyah = null;
    this.mode = null;
    this.isPlaying = false;
    this.isStopped = true;
    this._wakeLock = null;
    this._musicControlsReady = false;
    this._musicControlsInitDone = false;
    this._musicControlsRetryCount = 0;
    this._musicControlsRetryTimer = null;
    this._killTimer1 = null;
    this._killTimer2 = null;
    this._killTimer3 = null;
    this._pendingPos = null;
    this._mem = null;
    this._memTimer = null;

    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") this._syncWakeLock();
    });

    this.audioA = new Audio();
    this.audioB = new Audio();
    this.audioA.preload = this.audioB.preload = "auto";
    this.currentAudio = this.audioA;
    this._transitioning = false;
    this._seeking = false;
    this._initialized = false;

    this._sleepEndsAt = 0;
    this._fadeTimer = null;
    this._sleepSurahEnd = false;
    this._sleepPending = 0;
    this._sleepChoice = 0;
    this._sleepTimeout = null;
    this._sleepTick = null;

    this._notifCreated = false;
    this._notifKey = null;
    this._notifPermAsked = false;
    this._netRetry = 0;

    this.elements = {};
    this.overlayElements = {};
    this.offline = window.offlineAudio;
  }

  // ---------- Getters ----------

  get _app() {
    return window.quranApp;
  }

  get reciter() {
    const id = this._app?.getSetting("audio.reciter");
    const list = this._reciterList();
    return list.find((r) => r.id === id) || list[0];
  }

  get repeatMode() {
    return this._app?.getSetting("audio.repeat") || 0;
  }

  get playbackRate() {
    return this._app?.getSetting("audio.rate") || 1;
  }

  get _otherAudio() {
    return this.currentAudio === this.audioA ? this.audioB : this.audioA;
  }

  // ---------- Initialisation ----------

  async init() {
    if (this._initialized) return this;
    this._initialized = true;
    this._buildBar();
    this._cacheBar();

    const onCurrent = (fn) => (e) => {
      if (e.target === this.currentAudio) fn();
    };
    const onEnded = onCurrent(() => this._onEnded());
    const onError = onCurrent(() => this._onError());
    const onPlaying = onCurrent(() => {
      this._netRetry = 0;
      this.overlayElements.content?.querySelector(".audio-error-box")?.remove();

      if (this._sleepPending) {
        const m = this._sleepPending;
        this._sleepPending = 0;
        this._startSleepCountdown(m);
      }
    });
    const onTime = onCurrent(() => {
      this._updateProgress();
      this._checkSleep();
      this._updateSleepPill();
    });
    [this.audioA, this.audioB].forEach((a) => {
      a.addEventListener("ended", onEnded);
      a.addEventListener("error", onError);
      a.addEventListener("playing", onPlaying);
      a.addEventListener("timeupdate", onTime);
      a.addEventListener("loadedmetadata", onTime);
    });

    this._bindBar();

    window.addEventListener(APP_EVENTS.readingPositionChanged, () => {
      if (!this.currentSurah) this._pendingPos = null;
    });

    window.addEventListener(APP_EVENTS.languageChanged, async () => {
      await window.quranReader?.ensureSurahNames?.();
      this._refreshAfterDataChange();
      this._updateMediaNotification();
    });

    window.addEventListener(APP_EVENTS.screenPopped, (e) => {
      const audioEl = window.overlayManager?.overlays?.audio?.element;
      if (audioEl && e.detail?.id === audioEl.id) this._onAudioOverlayClosed();
    });

    window.addEventListener(
      APP_EVENTS.appReady,
      async () => {
        await window.quranReader?.ensureSurahNames?.();
        this._applyRate();
        this._refreshAfterDataChange();
        this._initMusicControls();
      },
      { once: true },
    );

    this._applyRate();
    document.addEventListener("deviceready", () => this._initMusicControls(), { once: true });
    window.addEventListener("offlineaudio:change", () => this._updateOfflineUI());
    window.addEventListener("offlineaudio:progress", () => this._updateOfflineUI());
    return this;
  }

  _cacheBar() {
    const ids = {
      bar: "audioBar",
      memLine: "audioBarMemLine",
      playBtn: "audioBarPlayPauseBtn",
      prevBtn: "audioBarPrevBtn",
      nextBtn: "audioBarNextBtn",
      speedBtn: "audioBarSpeedBtn",
      repeatBtn: "audioBarRepeatBtn",
      stopBtn: "audioBarStopBtn",
      optionsBtn: "audioBarOptionsBtn",
      hideBtn: "audioBarHideBtn",
      fab: "audioFab",
    };
    for (const [key, id] of Object.entries(ids)) this.elements[key] = document.getElementById(id);
  }

  _bindBar() {
    const { elements: el } = this;
    el.playBtn?.addEventListener("click", () => this.togglePlay());
    el.prevBtn?.addEventListener("click", () => this.prevAyah());
    el.nextBtn?.addEventListener("click", () => this.nextAyah());
    el.stopBtn?.addEventListener("click", () => this.stopByUser());
    el.repeatBtn?.addEventListener("click", () => this.cycleRepeat());
    el.speedBtn?.addEventListener("click", () => this.cycleSpeed());
    el.hideBtn?.addEventListener("click", () => this._hideBar());
    el.optionsBtn?.addEventListener("click", () => this.showOverlay());
    el.fab?.addEventListener("click", () => this.showBar());
  }

  // ---------- Construction de la mini-barre ----------

  _buildBar() {
    if (document.getElementById("audioBar")) return;

    const appRoot = document.getElementById("app");
    if (!appRoot) return;

    const bar = document.createElement("div");
    bar.id = "audioBar";
    bar.className = "audio-bar audio-bar--hidden";
    bar.innerHTML = `
  <div id="audioBarMemLine" class="audio-bar-mem-line" style="display:none;"></div>
  <div class="audio-bar-controls">
    <button type="button" class="btn audio-bar-btn audio-bar-hide" id="audioBarHideBtn" aria-label="إخفاء" data-lang-aria="audio.hide">
      ${audioIcon("hide", 20)}
    </button>
    <button type="button" class="btn audio-bar-btn" id="audioBarStopBtn" aria-label="إيقاف" data-lang-aria="audio.stop">
      ${audioIcon("stop", 20)}
    </button>
    <button type="button" class="btn audio-bar-btn" id="audioBarPrevBtn" aria-label="السابق" data-lang-aria="audio.prev_ayah">
      ${audioIcon("prevAyah", 22)}
    </button>
    <button type="button" class="btn audio-bar-btn audio-bar-play" id="audioBarPlayPauseBtn" aria-label="تشغيل/إيقاف" data-lang-aria="audio.play">
      ${audioIcon("play", 22)}
    </button>
    <button type="button" class="btn audio-bar-btn" id="audioBarNextBtn" aria-label="التالي" data-lang-aria="audio.next_ayah">
      ${audioIcon("nextAyah", 22)}
    </button>
    <button type="button" class="btn audio-bar-btn speed-btn" id="audioBarSpeedBtn" aria-label="السرعة" data-lang-aria="audio.speed">
    ×1.0
    </button>
    <button type="button" class="btn audio-bar-btn" id="audioBarOptionsBtn" aria-label="خيارات" data-lang-aria="audio.options">
      ${audioIcon("options", 20)}
    </button>
  </div>`;

    appRoot.appendChild(bar);

    if (!document.getElementById("audioFab")) {
      const fab = document.createElement("button");
      fab.type = "button";
      fab.id = "audioFab";
      fab.className = "audio-fab hidden";
      fab.setAttribute("aria-label", "فتح المشغل");
      fab.setAttribute("data-lang-aria", "audio.open_player");
      fab.innerHTML = '<span class="audio-fab-icon">🎧</span><span class="audio-fab-indicator"></span>';
      appRoot.appendChild(fab);
    }
  }

  // ---------- Helpers ----------

  reciterName(reciter) {
    const lang = this._app?.getSetting?.("langue");
    return lang === "ar" ? reciter.nameAr : reciter.nameLat || reciter.nameAr;
  }

  _sortedReciters() {
    const lang = this._app?.getSetting?.("langue");
    const isAr = lang === "ar";
    const collator = new Intl.Collator(isAr ? "ar" : "en", { sensitivity: "base" });

    return [...this._reciterList()].sort((a, b) => collator.compare(this.reciterName(a), this.reciterName(b)));
  }

  _buildAyahUrl(sourate, ayah) {
    const s = String(sourate).padStart(3, "0");
    const a = String(ayah).padStart(3, "0");
    return `${EVERYAYAH_BASE}/${this.reciter.id}/${s}${a}.mp3`;
  }

  _repeatKey() {
    return ["no_repeat", "repeat_ayah", "repeat_surah"][this.repeatMode] || "no_repeat";
  }

  _rateLabel() {
    return `×${this.playbackRate.toFixed(2).replace(/0$/, "")}`;
  }

  _uiPosition() {
    if (this.currentSurah) return { surah: this.currentSurah, ayah: this.currentAyah };
    if (this._pendingPos) return { surah: this._pendingPos.s, ayah: this._pendingPos.a };
    const pos = this._app?.getCurrentPosition?.();
    return { surah: pos?.sourate || 1, ayah: pos?.aya || 1 };
  }

  _nextPosition(wrapOnRepeatSurah) {
    if (this._mem) {
      const n = this._memNext();
      return n && { s: n.s, a: n.a };
    }
    const s = this.currentSurah;
    const a = this.currentAyah;
    if (a < UIKit.totalAyahsOf(s)) return { s, a: a + 1 };
    if (wrapOnRepeatSurah && this.repeatMode === 2) return { s, a: 1 };
    if (s < 114) return { s: s + 1, a: 1 };
    return null;
  }

  _safePlay(audio, onFail) {
    audio.play()?.catch((err) => {
      if (err?.name === "AbortError") return;
      if (err?.name === "NotAllowedError") {
        this.isPlaying = false;
        this._updateUI();
        this._updateMediaNotification();
        return;
      }
      onFail();
    });
  }

  _startPlayback() {
    this._safePlay(this.currentAudio, () => this._onError());
  }

  // ---------- Lecture ----------

  playSingle(sourate, ayah) {
    this._halt();
    this.mode = "single";
    this.currentSurah = sourate;
    this.currentAyah = ayah;
    this._play();
  }

  playSurahContinuous(sourate, startAyah = 1) {
    this._halt();
    this.mode = "continuous";
    this.currentSurah = sourate;
    this.currentAyah = startAyah;
    this._play();
  }

  _play() {
    // Hors ligne autorisé si la sourate/verset est en cache local
    const rec = this.reciter?.id;
    const hasLocal = rec && this.offline?.has(rec, this.currentSurah, this.currentAyah);
    if (!navigator.onLine && !hasLocal) {
      this._notifyError("no_connection");
      return;
    }
    this._playCurrentAyah();
  }

  async _resolveSrc(surah, ayah) {
    const rec = this.reciter?.id;
    if (rec && this.offline) {
      try {
        const local = await this.offline.getUrl(rec, surah, ayah);
        if (local) return local;
      } catch { /* ignoré */ }
    }
    return this._buildAyahUrl(surah, ayah);
  }

  async _playCurrentAyah() {
    const url = await this._resolveSrc(this.currentSurah, this.currentAyah);
    const other = this._otherAudio;

    if (other.src === url && other.readyState >= 2) {
      this.currentAudio.pause();
      this.currentAudio = other;
    } else {
      other.pause();
      if (this.currentAudio.src !== url) {
        this.currentAudio.src = url;
        this.currentAudio.load();
      }
    }

    this.currentAudio.playbackRate = this.playbackRate;
    this._startPlayback();

    this.isPlaying = true;
    this.isStopped = false;
    if (window.recite?.isActive) window.recite.stopRecitation();
    this._pendingPos = null;
    this._preloadNext();
    this._syncReaderHighlight();
    this._app?.updateCurrentPosition(this.currentSurah, this.currentAyah);
    this._updateUI();
    this._updateMediaNotification();
    this._updateOfflineUI();
  }

  async _preloadNext() {
    if (this.mode === "single" || this.repeatMode === 1) return;
    if (this._mem && this._memNext()?.kind === "verse") return;
    const next = this._nextPosition(true);
    if (!next) return;
    const buffer = this._otherAudio;
    const url = await this._resolveSrc(next.s, next.a);
    if (buffer.src !== url) {
      buffer.src = url;
      buffer.load();
    }
  }

  _syncReaderHighlight() {
    const reader = window.quranReader;
    if (!reader) return;
    const { currentSurah: s, currentAyah: a } = this;

    if (s !== reader.currentSourate) this._app?.goToVerse(s, a, { forceRender: true });

    requestAnimationFrame(() => {
      if (this._app?.getSetting("lecture.suivreAudio") !== false) {
        reader.scrollToVerse(s, a, s === reader.currentSourate);
      }
      reader.setActiveVerse(s, a);
    });
  }

  _onEnded() {
    if (this._transitioning) return;
    this._transitioning = true;
    setTimeout(() => {
      this._transitioning = false;
    }, 300);
    if (this._mem) {
      this._memOnEnded();
      return;
    }

    if (this.repeatMode === 1) {
      this.currentAudio.currentTime = 0;
      this._startPlayback();
      return;
    }

    if (this.mode === "single") {
      this.stop();
      return;
    }

    if (this._sleepSurahEnd && this.currentAyah >= UIKit.totalAyahsOf(this.currentSurah)) {
      this.stop();
      return;
    }
    const next = this._nextPosition(true);
    if (!next) {
      this.stop();
      return;
    }
    this.currentSurah = next.s;
    this.currentAyah = next.a;
    this._playCurrentAyah();
  }

  _onError() {
    if (this.isStopped || !this.isPlaying) return;
    const a = this.currentAudio;
    if (!a) return;

    const code = a.error?.code;
    if (code === undefined || code === null) return;
    if (code !== 2 && !a.paused && a.currentTime > 0 && a.readyState >= 2) return;

    // 1. On tente une relance silencieuse si le net est là
    if (code === 2 && navigator.onLine && this._netRetry < 1) {
      this._netRetry++;
      setTimeout(() => {
        if (this.isStopped || !this.isPlaying) return;
        this.currentAudio.load();
        this._startPlayback();
      }, 1500);
      return;
    }

    // 2. Échec : on vérifie la vraie connexion (navigator.onLine est peu fiable sur mobile)
    this.isPlaying = false;
    this._updateUI();
    this._checkOnline(a.src).then((online) => {
      if (this.isPlaying) return;
      this._notifyError(online ? "audio_error" : "no_connection");
    });
  }

  // Sonde réseau : navigator.onLine reste souvent "true" sur mobile sans wifi
  async _checkOnline(url) {
    if (!navigator.onLine) return false;
    try {
      await UIKit.withTimeout(4000, (signal) =>
        fetch(url, { method: "HEAD", mode: "no-cors", cache: "no-store", signal }),
      );
      return true;
    } catch {
      return false;
    }
  }

  _notifyError(key) {
    if (window.overlayManager?.currentOverlay === "audio") this._showOverlayError(key);
    else UIKit.toast("toasts." + key);
  }

  _showOverlayError(errorKey) {
    const c = this.overlayElements.content;
    if (!c?.isConnected) return;

    c.querySelector(".audio-error-box")?.remove();

    const box = document.createElement("div");
    box.className = "audio-error-box";

    const msg = document.createElement("span");
    msg.textContent = UIKit.t("toasts." + errorKey);

    box.append(msg);

    const selectRow = c.querySelector(".audio-select-row.audio-select-grid");
    if (selectRow) {
      selectRow.after(box);
    } else {
      c.prepend(box);
    }
  }

  togglePlay() {
    if (this.isStopped || !this.currentSurah) {
      const { surah, ayah } = this._uiPosition();
      this.playSurahContinuous(surah, ayah);
      return;
    }
    if (this.isPlaying) this.pause();
    else this._resume();
  }

  pause() {
    clearTimeout(this._memTimer);
    this.currentAudio.pause();
    this.isPlaying = false;
    this._updateUI();
    this._updateMediaNotification();
  }

  async _resume() {
    if (this._mem?.waiting) {
      this.isPlaying = true;
      this._memPlayTarget();
      return;
    }
    // Si online → reprendre tel quel ; si offline → re-résoudre l'URL (blob possible)
    const rec = this.reciter?.id;
    const hasLocal = rec && this.offline?.has(rec, this.currentSurah, this.currentAyah);
    if (!navigator.onLine && !hasLocal) {
      this._notifyError("no_connection");
      return;
    }
    this._startPlayback();
    this.isPlaying = true;
    this._updateUI();
    this._updateMediaNotification();
  }

  _halt() {
    [this.audioA, this.audioB].forEach((a) => {
      a.pause();
      try { a.currentTime = 0; } catch { /* média non chargé */ }
    });
    this.isPlaying = false;
    this.isStopped = true;
    this.currentSurah = null;
    this.currentAyah = null;
    this.mode = null;
    this._netRetry = 0;
    window.quranReader?.clearActiveVerse();
  }

  stop() {
    this._memExit(); this._halt();
    this.cancelSleepTimer();
    this._destroyMediaNotification();
    [this.audioA, this.audioB].forEach((a) => {
      try {
        a.removeAttribute("src");
        a.load();
      } catch { /* média non chargé */ }
    });
    if (navigator.mediaSession) {
      navigator.mediaSession.playbackState = "none";
      navigator.mediaSession.metadata = null;
    }
    this._hideBar();
    this._updateUI();
  }

  stopByUser() {
    const hadMem = !!this._mem;
    const hadSleep = !!(this._sleepEndsAt || this._sleepSurahEnd || this._sleepPending);
    this.stop();
    if (hadMem) this._app?.showToast(`⏹ ${UIKit.t("audio.stop")}`);
    else if (hadSleep) this._app?.showToast(`🕐 ${UIKit.t("audio.sleep_cancelled")}`);
  }

  // ---------- Navigation ----------

  _ensureStarted() {
    if (this.currentSurah) return true;
    const { surah, ayah } = this._uiPosition();
    if (!surah) return false;
    this.mode = "continuous";
    this.currentSurah = surah;
    this.currentAyah = ayah;
    return true;
  }

  nextAyah() {
    if (this._mem) {
      this._memSkip(1);
      return;
    }
    if (!this._ensureStarted()) return;
    const next = this._nextPosition(false);
    if (!next) return;
    this.currentSurah = next.s;
    this.currentAyah = next.a;
    this._play();
  }

  prevAyah() {
    if (this._mem) {
      this._memSkip(-1);
      return;
    }
    if (!this._ensureStarted()) return;
    if (this.currentSurah <= 1 && this.currentAyah <= 1) return;
    const p = this._memStepBack(this.currentSurah, this.currentAyah);
    this.currentSurah = p.s;
    this.currentAyah = p.a;
    this._play();
  }

  nextSurah() {
    if (!this._ensureStarted() || this.currentSurah >= 114) return;
    this._memExit();
    this.currentSurah++;
    this.currentAyah = 1;
    this._play();
  }

  prevSurah() {
    if (!this._ensureStarted() || this.currentSurah <= 1) return;
    this._memExit();
    this.currentSurah--;
    this.currentAyah = 1;
    this._play();
  }

  cycleRepeat() {
    if (this._mem) {
      this._app?.showToast(UIKit.t("memorize.repeat_locked"));
      return;
    }
    this._app?.setSetting("audio.repeat", (this.repeatMode + 1) % 3);
    UIKit.toast(`audio.${this._repeatKey()}`);
    this._updateUI();
  }

  cycleSpeed() {
    const idx = SPEED_OPTIONS.indexOf(this.playbackRate);
    this._applyRate(SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length]);
    this._updateUI();
  }

  _applyRate(rate) {
    if (rate !== undefined) this._app?.setSetting("audio.rate", rate);
    const r = this.playbackRate;
    for (const a of [this.audioA, this.audioB]) {
      a.defaultPlaybackRate = r;
      a.playbackRate = r;
    }
  }

  // ---------- Minuterie ----------

  setSleepTimer(value) {
    this.cancelSleepTimer();
    this._sleepChoice = value || 0;
    if (!value) {
      window.quranApp?.showToast?.(`🕐 ${UIKit.t("audio.sleep_cancelled")}`);
      this._updateSleepPill();
      return;
    }
    if (value === "surah") this._sleepSurahEnd = true;
    else if (this.isStopped) this._sleepPending = value;
    else this._startSleepCountdown(value);
    window.quranApp?.showToast?.(`🕐 ${this.sleepLabel()}`);
    this._updateSleepPill();
  }

  _startSleepCountdown(minutes) {
    this._sleepEndsAt = Date.now() + minutes * 60000;
    this._sleepTimeout = setTimeout(() => this._checkSleep(), minutes * 60000 + 200);
    clearInterval(this._sleepTick);
    this._sleepTick = setInterval(() => this._updateSleepPill(), 15000);
  }

  cancelSleepTimer() {
    clearInterval(this._sleepTick);
    clearTimeout(this._sleepTimeout);
    clearInterval(this._fadeTimer);
    this._sleepTimeout = null;
    this._fadeTimer = null;
    this._sleepEndsAt = 0;
    this._sleepSurahEnd = false;
    this._sleepPending = 0;
    this._sleepChoice = 0;
    for (const a of [this.audioA, this.audioB]) a.volume = 1;
  }

  openSleepPicker() {
    this.showSleepPicker(() => this._updateSleepPill());
  }

  _updateSleepPill() {
    const c = this.overlayElements.content;
    const btn = c?.isConnected ? c.querySelector("#sleepBtn") : null;
    if (!btn) return;
    const active = !!(this._sleepEndsAt || this._sleepSurahEnd || this._sleepPending);
    const text = active ? this.sleepLabel() : UIKit.t("audio.sleep_title");
    const lbl = btn.querySelector("#sleepBtnLabel");
    if (lbl && lbl.textContent !== text) lbl.textContent = text;
    btn.classList.toggle("active", active);
  }

  sleepLabel() {
    if (this._sleepSurahEnd) return UIKit.t("audio.sleep_surah");
    const min = UIKit.t("audio.minutes");
    if (this._sleepEndsAt) return `${Math.max(1, Math.ceil((this._sleepEndsAt - Date.now()) / 60000))} ${min}`;
    if (this._sleepPending) return `${this._sleepPending} ${min} · ${UIKit.t("audio.sleep_on_play")}`;
    return UIKit.t("audio.sleep_off");
  }

  _checkSleep() {
    if (!this._sleepEndsAt || Date.now() < this._sleepEndsAt) return;
    this._sleepEndsAt = 0;
    clearTimeout(this._sleepTimeout);
    this._sleepTimeout = null;
    const finish = () => {
      this.stop();
      window.quranApp?.showToast?.(`🕐 ${UIKit.t("audio.sleep_stopped")}`);
    };
    if (!this.isPlaying) {
      finish();
      return;
    }
    let v = 1;
    clearInterval(this._fadeTimer);
    this._fadeTimer = setInterval(() => {
      v = Math.max(0, v - 0.05);
      for (const a of [this.audioA, this.audioB]) a.volume = v;
      if (v <= 0.001) {
        clearInterval(this._fadeTimer);
        this._fadeTimer = null;
        finish();
      }
    }, 400);
  }

  // ---------- Mémorisation ----------

  _clearMemTimer() {
    clearTimeout(this._memTimer);
    this._memTimer = null;
  }

  _memExit() {
    this._clearMemTimer();
    this._mem = null;
  }

  _memStepForward(s, a) {
    return a < UIKit.totalAyahsOf(s) ? { s, a: a + 1 } : { s: s + 1, a: 1 };
  }

  _memStepBack(s, a) {
    return a > 1 ? { s, a: a - 1 } : { s: s - 1, a: UIKit.totalAyahsOf(s - 1) || 1 };
  }

  _memSpan(from, to) {
    if (!from || !to) return 0;
    if (from.s > to.s || (from.s === to.s && from.a > to.a)) return 0;
    if (from.s === to.s) return to.a - from.a + 1;
    let n = UIKit.totalAyahsOf(from.s) - from.a + 1;
    for (let s = from.s + 1; s < to.s; s++) n += UIKit.totalAyahsOf(s);
    return n + to.a;
  }

  _memNext() {
    const m = this._mem;
    if (!m) return null;
    const s = this.currentSurah;
    const a = this.currentAyah;

    // 1) Répétition du même verset
    if (m.vDone + 1 < m.perVerse) return { s, a, kind: "verse" };

    // 2) Fin de plage ?
    if (s === m.to.s && a === m.to.a) {
      return m.pDone + 1 < m.passes ? { ...m.from, kind: "pass" } : null;
    }

    // 3) Verset suivant
    return { ...this._memStepForward(s, a), kind: "next" };
  }

  _memPauseMs() {
    const factor = { half: 0.5, same: 1, one_and_half: 1.5 }[this._mem?.pause];
    if (!factor) return 0;
    const dur = (this.currentAudio.duration || 3) / this.playbackRate;
    return Math.round(dur * factor * 1000);
  }

  _memSetPos(s, a) {
    this.currentSurah = s;
    this.currentAyah = a;
  }

  _memCommit(n) {
    const m = this._mem;
    if (!m || !n) return;
    if (n.kind === "verse") {
      m.vDone++;
    } else {
      m.vDone = 0;
      if (n.kind === "pass") m.pDone++;
    }
    this._memSetPos(n.s, n.a);
  }

  _memOnEnded() {
    const m = this._mem;
    if (!m) return;

    const n = this._memNext();
    if (!n) {
      this._memFinish();
      return;
    }

    const wait = this._memPauseMs();
    this._memCommit(n);

    if (wait > 0) {
      m.waiting = true;
      this._updateUI();
      this._memTimer = setTimeout(() => this._memPlayTarget(), wait);
    } else {
      this._memPlayTarget();
    }
  }

  _memPlayTarget() {
    this._clearMemTimer();
    if (!this._mem) return;
    this._mem.waiting = false;
    try {
      this.currentAudio.currentTime = 0;
    } catch {
      /* média non chargé */
    }
    this._playCurrentAyah();
  }

  _memSkip(dir) {
    const m = this._mem;
    if (!m) return;
    this._clearMemTimer();
    m.waiting = false;

    if (dir > 0) {
      m.vDone = m.perVerse - 1;
      const n = this._memNext();
      if (!n) {
        this._memFinish();
        return;
      }
      this._memCommit(n);
    } else {
      m.vDone = 0;
      if (this.currentSurah === m.from.s && this.currentAyah === m.from.a) {
        if (m.pDone > 0) m.pDone--;
      } else {
        const p = this._memStepBack(this.currentSurah, this.currentAyah);
        this._memSetPos(p.s, p.a);
      }
    }
    this._updateUI();
    this._memPlayTarget();
  }

  _memFinish() {
    window.quranApp?.showToast?.(`✅ ${UIKit.t("memorize.done")}`);
    this.stop();
    if (window.overlayManager?.currentOverlay === "memorize") this.showMemOverlay();
  }

  startMem(cfg) {
    if (!cfg?.from || !cfg?.to) return;
    if (this._memSpan(cfg.from, cfg.to) <= 0) {
      this._app?.showToast(UIKit.t("memorize.invalid"));
      return;
    }
    this._memExit();
    this._halt();
    this._mem = { ...cfg, vDone: 0, pDone: 0, waiting: false };
    this.mode = "continuous";
    this.currentSurah = cfg.from.s;
    this.currentAyah = cfg.from.a;
    this._play();
    this._autoCacheRange(cfg.from, cfg.to);
    this.showBar();
  }

  async _autoCacheRange(from, to) {
    const rec = this.reciter?.id;
    const n = this._memSpan(from, to);
    if (!rec || n <= 0 || !this.offline || !navigator.onLine) return;
    const list = [];
    let { s, a } = from;
    for (let i = 0; i < n; i++) {
      list.push({ s, a });
      if (a < UIKit.totalAyahsOf(s)) a++;
      else { s++; a = 1; }
    }
    if (!this.offline.status(rec, list).missing.length) return;
    if (n > 60 && !(await UIKit.confirm(UIKit.t("memorize.auto_confirm", { n })))) return;
    this.offline.download(rec, list, "auto");
  }

  _memInfo() {
    const m = this._mem;
    const of = UIKit.t("memorize.of");
    const isRTL = UIKit.isRTL();
    const ref = (p) => (isRTL ? `${p.s}\u200F:\u200F${p.a}` : `${p.s}:${p.a}`);
    const n = this._memSpan(m.from, m.to);
    return {
      isRTL,
      from: ref(m.from),
      to: ref(m.to),
      arrow: isRTL ? "←" : "→",
      calc: `(${n} ${UIKit.t("memorize.verses")} × ${m.perVerse}) × ${m.passes} = ${n * m.perVerse * m.passes} ${UIKit.t("memorize.reads")}`,
      verse: `${UIKit.t("memorize.verse")} ${m.vDone + 1} ${of} ${m.perVerse}`,
      pass: `${UIKit.t("memorize.pass")} ${m.pDone + 1} ${of} ${m.passes}`,
    };
  }

  _buildMemLines(info, waiting = false) {
    const range = UIKit.el("div", "mem-range-line");
    range.append(
      UIKit.el("span", "", "🧠"),
      UIKit.el("span", "", info.from),
      UIKit.el("span", "", info.arrow),
      UIKit.el("span", "", info.to),
    );
    const calc = UIKit.el("div", "mem-summary-line", info.calc);
    const progress = UIKit.el("div", "mem-progress");
    progress.append(
      UIKit.el("span", "mem-step", info.verse),
      UIKit.el("span", "mem-sep"),
      UIKit.el("span", "mem-step", info.pass + (waiting ? " ⏳" : "")),
    );
    return [range, calc, progress];
  }

  _updateMemBox() {
    const c = this.overlayElements.content;
    const box = c?.isConnected ? c.querySelector("#memBox") : null;
    if (!box) return;
    const m = this._mem;
    if (!m) {
      box.replaceChildren();
      box.style.display = "none";
      return;
    }
    const info = this._memInfo();
    box.dir = info.isRTL ? "rtl" : "ltr";
    box.replaceChildren(...this._buildMemLines(info, m.waiting));
    box.style.display = "";
  }

  showMemOverlay() {
    const om = window.overlayManager;
    if (!om) return;
    const overlay = om.lazyLoadOverlay("memorize");
    if (!overlay?.element || !overlay?.content) return;
    if (this._mem) this._renderMemSession(overlay, om);
    else this._renderMemForm(overlay, om);
  }

  _renderMemSession(overlay, om) {
    const m = this._mem;
    const info = this._memInfo();

    const box = UIKit.el("div", "mem-overlay-body");
    box.dir = info.isRTL ? "rtl" : "ltr";

    const header = UIKit.el("div", "mem-header-row");
    header.append(
      UIKit.el("div", "mem-label", `🧠 ${UIKit.t("memorize.in_progress")}`),
      UIKit.el("div", "", m.waiting ? "⏳" : this.isPlaying ? "▶" : "⏸"),
    );

    const stopBtn = UIKit.el("button", "confirm-btn cancel mem-btn", "⏹");
    stopBtn.type = "button";
    stopBtn.title = UIKit.t("audio.stop");
    stopBtn.addEventListener("click", () => {
      this.stopByUser();
      this.showMemOverlay();
    });

    const playBtn = UIKit.el("button", "confirm-btn ok mem-btn", this.isPlaying ? "⏸" : "▶");
    playBtn.type = "button";
    playBtn.title = UIKit.t(this.isPlaying ? "audio.pause" : "audio.play");
    playBtn.addEventListener("click", () => this.togglePlay());

    const btnRow = UIKit.el("div", "mem-btn-row");
    btnRow.append(stopBtn, playBtn);

    box.append(header, ...this._buildMemLines(info, false), btnRow);
    overlay.content.replaceChildren(box);
    om.showOverlay("memorize");
  }

  _renderMemForm(overlay, om) {
    const pos = this._uiPosition();
    const cfg = loadMemCfg();
    const from = { s: pos.surah, a: pos.ayah };
    const to = { s: pos.surah, a: Math.min(UIKit.totalAyahsOf(pos.surah) || 1, pos.ayah + 2) };
    const cmp = (x, y) => x.s - y.s || x.a - y.a;
    const pairs = {};

    const summary = UIKit.el("div", "mem-summary");
    const updateSummary = () => {
      const n = this._memSpan(from, to);
      summary.textContent = `(${n} ${UIKit.t("memorize.verses")} × ${cfg.perVerse}) × ${cfg.passes} = ${n * cfg.perVerse * cfg.passes} ${UIKit.t("memorize.reads")}`;
    };
    const onChange = (changed) => {
      if (cmp(from, to) > 0) {
        if (changed === "from") Object.assign(to, from);
        else Object.assign(from, to);
        pairs.from.show();
        pairs.to.show();
      }
      updateSummary();
    };
    pairs.from = UIKit.ayaPair("memFrom", from, UIKit.t("memorize.from"), () => onChange("from"));
    pairs.to = UIKit.ayaPair("memTo", to, UIKit.t("memorize.to"), () => onChange("to"));

    const go = UIKit.el("button", "mem-go", UIKit.t("memorize.start"));
    go.type = "button";
    go.addEventListener("click", () => {
      if (this._memSpan(from, to) <= 0) {
        window.quranApp?.showToast?.(UIKit.t("memorize.invalid"));
        return;
      }
      saveMemCfg(cfg);
      om.closeOverlay("memorize");
      this.startMem({ from: { ...from }, to: { ...to }, ...cfg });
    });

    const editBtn = UIKit.el("button", "mem-edit-btn", `⚙ ${UIKit.t("memorize.edit")}`);
    editBtn.type = "button";
    editBtn.addEventListener("click", () => {
      this.showMemSettings((newCfg) => {
        Object.assign(cfg, newCfg);
        updateSummary();
      });
    });
    const dlBtn = UIKit.el("button", "mem-edit-btn", UIKit.t("memorize.downloads"));
    dlBtn.type = "button";
    dlBtn.addEventListener("click", () => this.offline?.openManager());
    const label = (t) => UIKit.el("div", "mem-label", t);
    const wrapper = UIKit.el("div", "mem-overlay-body");
    const optsRow = UIKit.el("div", "mem-opts-row");
    optsRow.append(editBtn, summary);
    wrapper.append(
      label(UIKit.t("memorize.start_point")),
      pairs.from.row,
      label(UIKit.t("memorize.end_point")),
      pairs.to.row, optsRow, go, dlBtn,
    );
    overlay.content.replaceChildren(wrapper);
    updateSummary();
    om.showOverlay("memorize");
  }

  // ---------- Récitateurs ----------

  _reciterList() {
    return RECITERS;
  }

  _loadPinnedReciters() {
    return this._app?.getSetting("audio.pinnedReciters");
  }

  _savePinnedReciters(list) {
    this._app?.setSetting("audio.pinnedReciters", list);
  }

  getPinnedReciters() {
    const pinned = this._loadPinnedReciters();
    return Array.isArray(pinned) ? [...pinned] : [];
  }

  togglePinReciter(id) {
    const pinned = this.getPinnedReciters();
    const idx = pinned.indexOf(id);
    if (idx === -1) pinned.push(id);
    else pinned.splice(idx, 1);
    this._savePinnedReciters(pinned);
    return idx === -1;
  }

  setReciter(id) {
    if (!this._reciterList().some((r) => r.id === id)) return;
    this._netRetry = 0;
    this._app?.setSetting("audio.reciter", id);
    if (this.currentSurah && this.isPlaying) this._playCurrentAyah();
    else {
      this._updateUI();
      this._updateMediaNotification();
      this._updateOfflineUI();
    }
  }

  _reciterListNodes(makeRow) {
    const st = RECITER_CLS;
    const pinned = this.getPinnedReciters();
    const sorted = this._sortedReciters();
    const favs = sorted.filter((r) => pinned.includes(r.id));
    const nodes = [];
    if (favs.length) {
      nodes.push(UIKit.el("div", `${st.label} ${st.fav}`, UIKit.t("audio.reciters_favorites")), ...favs.map(makeRow));
    }
    nodes.push(UIKit.el("div", `${st.label} ${st.all}`, UIKit.t("audio.reciters_all")), ...sorted.map(makeRow));
    return nodes;
  }

  _makePinButton(rec, container, makeRow) {
    const isPinned = this.getPinnedReciters().includes(rec.id);
    const pin = UIKit.el(
      "button",
      `pin-reciter-btn action-icon ${isPinned ? "pinned" : ""}`.trim(),
      isPinned ? "💫" : "📌",
    );
    pin.type = "button";
    pin.addEventListener("click", (e) => {
      e.stopPropagation();
      const topBefore = pin.getBoundingClientRect().top;

      this.togglePinReciter(rec.id);
      const on = this.getPinnedReciters().includes(rec.id);
      const sel = `[data-value="${CSS.escape(rec.id)}"] .pin-reciter-btn`;
      container.querySelectorAll(sel).forEach((b) => {
        b.classList.toggle("pinned", on);
        b.textContent = on ? "💫" : "📌";
      });
      this._syncFavGroup(container, makeRow, rec, on);

      if (pin.isConnected) container.scrollTop += pin.getBoundingClientRect().top - topBefore;
    });
    return pin;
  }

  _syncFavGroup(container, makeRow, rec, on) {
    const st = RECITER_CLS;
    const allLabel = container.querySelector(`.${st.all}`);
    if (!allLabel) return;
    let favLabel = container.querySelector(`.${st.fav}`);
    const sorted = this._sortedReciters();
    const idx = (id) => sorted.findIndex((x) => String(x.id) === String(id));

    if (on) {
      if (!favLabel) {
        favLabel = UIKit.el("div", `${st.label} ${st.fav}`, UIKit.t("audio.reciters_favorites"));
        container.insertBefore(favLabel, container.firstChild);
      }
      let ref = allLabel;
      for (let n = favLabel.nextElementSibling; n && n !== allLabel; n = n.nextElementSibling) {
        if (idx(n.dataset.value) > idx(rec.id)) {
          ref = n;
          break;
        }
      }
      container.insertBefore(makeRow(rec), ref);
    } else if (favLabel) {
      for (let n = favLabel.nextElementSibling; n && n !== allLabel; n = n.nextElementSibling) {
        if (String(n.dataset.value) === String(rec.id)) {
          n.remove();
          break;
        }
      }
      if (favLabel.nextElementSibling === allLabel) favLabel.remove();
    }
  }

  showReciterPicker() {
    const box = UIKit.miniOverlay("reciterPickerOverlay");

    const makeRow = (rec) => {
      const isCurrent = rec.id === this.reciter?.id;
      const row = UIKit.el(
        "div",
        `settings-row reciter-picker-row ${isCurrent ? "selected choice-current" : ""}`.trim(),
      );
      row.dataset.value = rec.id;

      row.append(this._makePinButton(rec, box.body, makeRow), UIKit._labelBlock(this.reciterName(rec)));
      if (isCurrent) row.appendChild(UIKit.el("span", "choice-check", "🟢"));

      row.addEventListener("click", (e) => {
        if (e.target.closest(".pin-reciter-btn")) return;
        this.setReciter(rec.id);
        box.close();
        window.overlayManager?.renderSettings?.();
      });
      return row;
    };

    box.body.replaceChildren(...this._reciterListNodes(makeRow));
    box.open(`${UIKit.t("audio.choose_reciter")}`);

    afterRender(() => {
      const selected = box.body.querySelector(".reciter-picker-row.selected");
      if (!selected) return;
      UIKit.centerIn(box.body, selected, 1 / 4);
    });
  }

  // ---------- Menus audio (minuterie, mémorisation) ----------

  showSleepPicker(onChange) {
    const box = UIKit.miniOverlay("sleepPickerOverlay");
    const min = UIKit.t("audio.minutes");
    const labelOf = (v) =>
      v === 0 ? UIKit.t("audio.sleep_off") : v === "surah" ? UIKit.t("audio.sleep_surah") : `${v} ${min}`;
    box.body.replaceChildren(
      ...SLEEP_OPTIONS.map((v) =>
        UIKit.optionRow(labelOf(v), {
          current: this._sleepChoice === v,
          onClick: () => {
            this.setSleepTimer(v);
            onChange?.();
            box.close();
            if (window.overlayManager?.currentOverlay === "settings") window.overlayManager.renderSettingsKeepScroll?.();
          },
        }),
      ),
    );
    box.open(`🕐 ${UIKit.t("audio.sleep_title")}`);
  }

  memSummary() {
    const { perVerse, passes, pause } = loadMemCfg();
    return `×${perVerse} · ×${passes} · ⏸ ${this._memPauseLabel(pause)}`;
  }

  _memPauseLabel(v) {
    const keys = { 0: "memorize.none", half: "memorize.pause_half", same: "memorize.pause_same", one_and_half: "memorize.pause_one_half" };
    return UIKit.t(keys[v] || keys[0]);
  }

  _memChips(values, current, fmt, onPick) {
    const wrap = UIKit.el("div", "mem-chips");
    for (const v of values) {
      const b = UIKit.el("button", "mem-chip", fmt(v));
      b.type = "button";
      b.classList.toggle("active", String(v) === String(current));
      b.addEventListener("click", () => {
        wrap.querySelectorAll(".mem-chip").forEach((x) => x.classList.toggle("active", x === b));
        onPick(v);
      });
      wrap.appendChild(b);
    }
    return wrap;
  }

  showMemSettings(onChange) {
    const cfg = loadMemCfg();
    const box = UIKit.miniOverlay("memSettingsOverlay");

    const pick = (key) => (v) => {
      cfg[key] = v;
      saveMemCfg(cfg);
      onChange?.(cfg);
      if (window.overlayManager?.currentOverlay === "settings") window.overlayManager.renderSettingsKeepScroll?.();
    };
    const label = (key) => UIKit.el("div", "mem-label", UIKit.t(key));

    box.body.replaceChildren(
      label("memorize.each"),
      this._memChips(MEM_OPTIONS.perVerse, cfg.perVerse, (v) => `× ${v}`, pick("perVerse")),
      label("memorize.passage"),
      this._memChips(MEM_OPTIONS.passes, cfg.passes, (v) => `× ${v}`, pick("passes")),
      label("memorize.pause"),
      this._memChips(MEM_OPTIONS.pause, cfg.pause, (v) => this._memPauseLabel(v), pick("pause")),
    );
    box.open(`🧠 ${UIKit.t("memorize.settings")}`);
  }

  // ---------- Mini-barre + FAB ----------

  showBar() {
    this.elements.bar?.classList.remove("audio-bar--hidden");
    document.body.classList.add("audio-active");
    this._updateBar();
    requestAnimationFrame(() => window.quranReader?._adjustFooterHeight?.());
  }

  _hideBar() {
    this.elements.bar?.classList.add("audio-bar--hidden");
    document.body.classList.remove("audio-active");
    this._updateFab();
    requestAnimationFrame(() => window.quranReader?._adjustFooterHeight?.());
  }

  _onAudioOverlayClosed() {
    // Overlay fermé : on ré-affiche la mini-barre si la lecture n'est pas stoppée
    if (!this.isStopped) {
      this.showBar();
    } else {
      this._updateFab();
    }
  }

  _updateFab() {
    const fab = this.elements.fab;
    if (!fab) return;
    const overlayOpen = window.overlayManager?.currentOverlay === "audio";
    const barHidden = this.elements.bar?.classList.contains("audio-bar--hidden");
    fab.classList.toggle("hidden", overlayOpen || this.isStopped || !barHidden);
    fab.classList.toggle("playing", !this.isStopped && this.isPlaying);
  }

  _repeatIconHtml(size) {
    const mode = this.repeatMode;
    const supSize = Math.max(10, Math.round(size * 0.45));
    return audioIcon("repeat", size) + (mode > 0 ? `<sup style="font-size:${supSize}px">${mode}</sup>` : "");
  }

  _playButtonHtml(size = 24) {
    const label = UIKit.esc(UIKit.t(this.isPlaying ? "audio.pause" : "audio.play"));
    const icon = audioIcon(this.isPlaying ? "pause" : "play", size);
    return `<button type="button" class="btn audio-btn audio-bar-play" id="playPauseBtn" title="${label}" aria-label="${label}">${icon}</button>`;
  }

  _applyPlayButton(btn, size = 24) {
    if (!btn) return;
    const label = UIKit.t(this.isPlaying ? "audio.pause" : "audio.play");
    btn.innerHTML = audioIcon(this.isPlaying ? "pause" : "play", size);
    btn.title = label;
    btn.setAttribute("aria-label", label);
    btn.classList.toggle("is-paused", !this.isPlaying);
  }

  _applyRepeatButton(btn, size) {
    if (!btn) return;
    const label = UIKit.t(`audio.${this._repeatKey()}`);
    btn.innerHTML = this._repeatIconHtml(size);
    btn.title = label;
    btn.setAttribute("aria-label", label);
  }

  _updateBar() {
    const { elements: el } = this;
    this._applyPlayButton(el.playBtn, 22);
    if (el.memLine) {
      const m = this._mem;
      if (m) {
        const info = this._memInfo();
        el.memLine.textContent = `🧠 ${info.verse} | ${info.pass}${m.waiting ? " ⏳" : ""}`;
        el.memLine.style.display = "";
      } else {
        el.memLine.style.display = "none";
      }
    }

    if (el.speedBtn) el.speedBtn.textContent = this._rateLabel();
    if (el.repeatBtn) {
      this._applyRepeatButton(el.repeatBtn, 22);
      el.repeatBtn.classList.toggle("active", this.repeatMode > 0);
    }

    this._updateFab();
    emit(APP_EVENTS.audioStateChanged, {
      isPlaying: this.isPlaying,
      isStopped: this.isStopped,
      currentSurah: this.currentSurah,
      currentAyah: this.currentAyah,
      mode: this.mode,
      reciterId: this.reciter?.id || null,
    });
  }

  // ---------- Wake lock ----------

  _syncWakeLock() {
    if (this.isPlaying) this.requestWakeLock();
    else this.releaseWakeLock();
  }

  async requestWakeLock() {
    if (this._app?.getSetting("audio.wakeLock") === false) return;
    if ("wakeLock" in navigator && !this._wakeLock) {
      try {
        this._wakeLock = await navigator.wakeLock.request("screen");
        this._wakeLock.addEventListener("release", () => {
          this._wakeLock = null;
        });
      } catch {
        /* wake lock refusé */
      }
    }
  }

  releaseWakeLock() {
    if (this._wakeLock) {
      this._wakeLock.release().catch(() => {
        /* déjà relâché */
      });
      this._wakeLock = null;
    }
  }

  // ---------- UI (bar + overlay) ----------

  _updateUI() {
    this._syncWakeLock();
    this._updateBar();
    if (this.overlayElements.content) this._syncOverlayUI();
    if (this._mem && window.overlayManager?.currentOverlay === "memorize") this.showMemOverlay();
  }

  // ---------- Overlay ----------

  showOverlay() {
    const om = window.overlayManager;
    if (!om) return;
    const overlay = om.lazyLoadOverlay("audio");
    if (!overlay?.element || !overlay?.content) return;
    if (window.recite?.isActive) window.recite.stopRecitation();
    overlay.content.innerHTML = this.buildOverlayUI();
    this.attachOverlayEvents(overlay.content.querySelector(".audio-body") || overlay.content);
    this._hideBar();
    this.elements.fab?.classList.add("hidden");
    om.showOverlay("audio");
  }

  buildOverlayUI() {
    const { surah, ayah } = this._uiPosition();
    const tt = (key) => UIKit.esc(UIKit.t(key));
    const btn = (id, inner, titleKey, extra = "") =>
      `<button class="btn audio-btn${extra}" id="${id}" title="${tt(titleKey)}">${inner}</button>`;

    return `
      <div class="audio-body">
        <div class="audio-select-row">
          ${UIKit.selectHtml("reciterSelect", this.reciterName(this.reciter) || UIKit.t("audio.choose_reciter"))}
        </div>

        <div class="audio-select-row audio-select-grid">
          ${UIKit.selectHtml("surahSelectAudio", `${surah}. ${UIKit.surahName(surah)}`)}
          ${UIKit.selectHtml("ayaSelectAudio", `${UIKit.t("common.ayah")} ${ayah}`)}
        </div>

        <div class="audio-progress-wrap">
          <span id="audioCurrentTime">0:00</span>
          <input type="range" id="audioProgress" class="audio-progress" value="0" min="0" max="100" step="0.1">
          <span id="audioDuration">0:00</span>
        </div>

        <div class="audio-controls">
          ${btn("stopBtn", audioIcon("stop"), "audio.stop")}
          ${btn("audioPrevSurahBtn", audioIcon("prevSurah"), "audio.prev_surah")}
          ${btn("prevAyahBtn", audioIcon("prevAyah"), "audio.prev_ayah")}
          ${this._playButtonHtml(24)}
          ${btn("nextAyahBtn", audioIcon("nextAyah"), "audio.next_ayah")}
          ${btn("audioNextSurahBtn", audioIcon("nextSurah"), "audio.next_surah")}
          ${btn("repeatBtn", this._repeatIconHtml(24), `audio.${this._repeatKey()}`)}
        </div>

          <div class="audio-current-info">
            <div class="audio-info-line">
            <span class="audio-riwaya-info">${tt("audio.rawiya_hafs")}</span>
            <span id="currentSurahDisplay" class="audio-current-display"></span>
           </div>
          <div id="memBox" class="audio-mem-display" style="display:none;"></div>
          </div>

        <div class="audio-offline-row">
          <button type="button" class="audio-sleep-pill" id="sleepBtn">${audioIcon("sleep", 18)}<span id="sleepBtnLabel"></span></button>
          <button type="button" class="audio-sleep-pill" id="offlineBtn">
            <span id="offlineBtnLabel">⬇️ ${tt("audio.download_surah")}</span>
          </button>
          <button type="button" class="audio-sleep-pill" id="offlineManageBtn" aria-label="${tt("audio.manage_downloads")}">📥</button>
        </div>`;
  }

  attachOverlayEvents(contentEl) {
    const root = contentEl.closest("#audioOverlayContent") || contentEl;
    this.overlayElements.content = root;
    this._seeking = false;
    const $ = (id) => root.querySelector(`#${id}`);

    $("playPauseBtn")?.addEventListener("click", () => this.togglePlay());
    $("audioPrevSurahBtn")?.addEventListener("click", () => this.prevSurah());
    $("audioNextSurahBtn")?.addEventListener("click", () => this.nextSurah());
    $("prevAyahBtn")?.addEventListener("click", () => this.prevAyah());
    $("nextAyahBtn")?.addEventListener("click", () => this.nextAyah());
    $("repeatBtn")?.addEventListener("click", () => this.cycleRepeat());
    $("overlaySpeedBtn")?.addEventListener("click", () => this.cycleSpeed());
    $("sleepBtn")?.addEventListener("click", () => this.openSleepPicker());
    $("stopBtn")?.addEventListener("click", () => this.stopByUser());

    const progress = $("audioProgress");
    progress?.addEventListener("input", (e) => {
      this._seeking = true;
      const dur = this.currentAudio?.duration;
      if (dur) this.currentAudio.currentTime = (e.target.value / 100) * dur;
    });
    progress?.addEventListener("change", () => {
      this._seeking = false;
    });

    $("reciterSelect")?.addEventListener("click", () => this.showReciterPicker());

    $("surahSelectAudio")?.addEventListener("click", () => {
      UIKit.surahPicker("audioSurahPicker", UIKit.t("overlays.surahs.title"), this._uiPosition().surah, (val) => {
        this._chooseStart(val, 1);
      });
    });

    $("ayaSelectAudio")?.addEventListener("click", () => {
      const { surah, ayah } = this._uiPosition();
      UIKit.ayahPicker("audioAyahPicker", UIKit.t("common.ayah"), surah, ayah, (val) => {
        this._chooseStart(surah, val);
      });
    });
    $("offlineBtn")?.addEventListener("click", () => this._onOfflineClick());
    $("offlineManageBtn")?.addEventListener("click", () => this.offline?.openManager());
    this._syncOverlayUI();
  }

  _chooseStart(surah, ayah) {
    if (this.isPlaying) {
      this.playSurahContinuous(surah, ayah);
      return;
    }
    if (this.currentSurah) this.stop();
    this._pendingPos = { s: surah, a: ayah };
    this._updateUI();
  }

  rebuildOverlayUI() {
    const current = this.overlayElements.content;
    if (!current) return;
    const parent = current.closest("#audioOverlayContent") || current.parentElement;
    if (!parent) return;
    parent.innerHTML = this.buildOverlayUI();
    this.attachOverlayEvents(parent.querySelector(".audio-body") || parent);
  }

  _updateProgress(force = false) {
    const c = this.overlayElements.content;
    if (!c?.isConnected) return;
    if (!force && (this._seeking || window.overlayManager?.currentOverlay !== "audio")) return;

    const audio = this.currentAudio;
    const dur = audio.duration || 0;
    const cur = audio.currentTime || 0;
    const bar = c.querySelector("#audioProgress");
    if (bar && !this._seeking) bar.value = dur ? (cur / dur) * 100 : 0;
    const curEl = c.querySelector("#audioCurrentTime");
    const durEl = c.querySelector("#audioDuration");
    if (curEl) curEl.textContent = UIKit.fmtTime(cur);
    if (durEl) durEl.textContent = UIKit.fmtTime(dur);
  }

  _syncOverlayUI() {
    const c = this.overlayElements.content;
    if (!c) return;
    const q = (sel) => c.querySelector(sel);
    const setText = (sel, text) => {
      const el = q(sel);
      if (el) el.textContent = text;
    };
    const { surah, ayah } = this._uiPosition();

    this._applyPlayButton(q("#playPauseBtn"), 24);

    setText("#reciterSelect .custom-select-val", this.reciterName(this.reciter));
    setText("#surahSelectAudio .custom-select-val", `${surah}. ${UIKit.surahName(surah)}`);
    setText("#ayaSelectAudio .custom-select-val", `${UIKit.t("common.ayah")} ${ayah}`);

    const repeatBtn = q("#repeatBtn");
    if (repeatBtn) this._applyRepeatButton(repeatBtn, 24);
    setText("#overlaySpeedBtn", this._rateLabel());

    const waitIcon = this._mem?.waiting ? " ⏳" : "";
    setText(
      "#currentSurahDisplay",
      this.currentSurah
        ? `${UIKit.surahName(this.currentSurah)} : ${this.currentAyah} / ${UIKit.totalAyahsOf(this.currentSurah)}${waitIcon}`
        : "",
    );
    this._updateMemBox();
    this._updateSleepPill();
    this._updateProgress(true);
    this._updateOfflineUI();
  }

  // ---------- Music controls (Cordova) ----------
  // ---------- Hors ligne ----------

  _surahOfflineState() {
    const rec = this.reciter?.id;
    const s = this._uiPosition().surah;
    const count = UIKit.totalAyahsOf(s);
    if (!rec || !s || !count || !this.offline) return null;
    const list = this.offline.surahList(s, count);
    return { rec, s, list, ...this.offline.status(rec, list) };
  }

  async _onOfflineClick() {
    const off = this.offline;
    if (!off) return;
    if (off.job) {
      off.cancel();
      return;
    }
    const st = this._surahOfflineState();
    if (!st) return;

    if (st.have === st.total && st.manual === st.total) {
      const name = window.quranCalculator?.getSurah?.(st.s)?.name || st.s;
      if (await UIKit.confirm(UIKit.t("audio.offline_delete_surah", { name }))) off.removeSurah(st.rec, st.s);
      return;
    } if (st.missing.length && !navigator.onLine) {
      window.quranApp?.showToast(UIKit.t("toasts.no_connection"));
      return;
    }
    const res = await off.download(st.rec, st.list, "manual");
    off.toastResult(res);
  }

  _updateOfflineUI() {
    const label = document.getElementById("offlineBtnLabel");
    if (!label || !this.offline) return;
    const btn = document.getElementById("offlineBtn");
    const job = this.offline.job;
    btn?.classList.toggle("is-progress", !!job);
    if (job) {
      label.textContent = `⏸ ${job.done} / ${job.total}`;
      btn?.style.setProperty("--p", `${job.total ? Math.round((job.done / job.total) * 100) : 0}%`);
      return;
    }
    const st = this._surahOfflineState();
    if (!st || st.have === 0) label.textContent = `⬇️ ${UIKit.t("audio.download_surah")}`;
    else if (st.have < st.total) label.textContent = `⬇️ ${UIKit.t("audio.download_resume")} (${st.have} / ${st.total})`;
    else if (st.manual < st.total) label.textContent = `💾 ${UIKit.t("audio.download_pin")}`;
    else {
      label.textContent = `${UIKit.t("audio.downloaded")} / `;
      label.append(UIKit.el("span", "offline-del-word", UIKit.t("common.delete")));
    }
  }

  _initMusicControls() {
    if (this._musicControlsInitDone && this._musicControlsReady) return;
    if (!window.MusicControls) {
      this._scheduleMusicControlsRetry();
      return;
    }
    if (this._musicControlsInitDone) return;

    try {
      window.MusicControls.subscribe((event) => {
        let message;
        try {
          message = typeof event === "string" ? JSON.parse(event).message : event.message;
        } catch {
          message = event;
        }

        switch (message) {
          case "music-controls-next":
          case "music-controls-next-click":
            this.nextAyah();
            break;
          case "music-controls-previous":
          case "music-controls-previous-click":
            this.prevAyah();
            break;
          case "music-controls-pause":
          case "music-controls-pause-click":
          case "music-controls-headset-unplugged":
            this.pause();
            break;
          case "music-controls-play":
          case "music-controls-play-click":
            this._resume();
            break;
          case "music-controls-toggle-play-pause":
            this.togglePlay();
            break;
          case "music-controls-destroy":
          case "music-controls-notification-dismissed":
          case "music-controls-close":
            if (!this.isStopped) this.stopByUser();
            break;
          default:
            break;
        }
      });
      window.MusicControls.listen();
      this._musicControlsReady = true;
      this._musicControlsInitDone = true;
      this._musicControlsRetryCount = 0;
    } catch {
      this._scheduleMusicControlsRetry();
    }
  }

  _updateMediaNotification() {
    if (this.isStopped || !this.currentSurah || !this.currentAyah) return;
    if (this.currentAudio?.dataset?.basmala === "true") return;
    if (!this._musicControlsReady) this._initMusicControls();
    if (!window.MusicControls || !this._musicControlsReady) return;

    if (!this._notifPermAsked) {
      this._notifPermAsked = true;
      window.cordova?.plugins?.permissions?.requestPermission?.(
        "android.permission.POST_NOTIFICATIONS",
        () => { },
        () => { },
      );
    }

    const key = `${this.currentSurah}:${this.currentAyah}:${this.reciter?.id}`;
    if (this._notifCreated && key === this._notifKey) {
      try {
        window.MusicControls.updateIsPlaying?.(this.isPlaying);
      } catch {
        /* plugin indisponible */
      }
      return;
    }
    this._notifKey = key;
    this._notifCreated = true;

    const surahName = UIKit.surahName(this.currentSurah) || "القرآن الكريم";
    const track = `${this.currentSurah}. ${surahName} - ${UIKit.t("common.ayah")} ${this.currentAyah}`;

    try {
      window.MusicControls.create(
        {
          track,
          artist: this.reciter ? this.reciterName(this.reciter) : "",
          album: window.APP_NAME || "Quran",
          cover: "media/icon-192.png",
          isPlaying: this.isPlaying,
          dismissable: true,
          hasPrev: true,
          hasNext: true,
          hasClose: true,
          ticker: `🎧 ${track}`,
        },
        () => {
          if (this.isStopped) this._killNotification();
        },
        () => { },
      );
    } catch {
      this._notifCreated = false;
    }
  }

  _scheduleMusicControlsRetry() {
    if (this._musicControlsRetryTimer) return;
    if (this._musicControlsRetryCount >= 10) return;
    const delays = [500, 500, 1000, 1000, 2000, 2000, 3000, 3000, 5000, 5000];
    const delay = delays[this._musicControlsRetryCount] || 5000;
    this._musicControlsRetryCount++;
    this._musicControlsRetryTimer = setTimeout(() => {
      this._musicControlsRetryTimer = null;
      this._initMusicControls();
    }, delay);
  }

  _killNotification() {
    try {
      window.MusicControls?.destroy(
        () => { },
        () => { },
      );
    } catch {
      /* déjà détruite */
    }
  }

  _destroyMediaNotification() {
    if (!window.MusicControls) return;
    this._notifCreated = false;
    this._notifKey = null;
    this._killNotification();

    clearTimeout(this._killTimer1);
    clearTimeout(this._killTimer2);
    clearTimeout(this._killTimer3);
    this._killTimer1 = setTimeout(() => this.isStopped && this._killNotification(), 400);
    this._killTimer2 = setTimeout(() => this.isStopped && this._killNotification(), 1500);
    this._killTimer3 = setTimeout(() => this.isStopped && this._killNotification(), 5000);
  }

  _refreshAfterDataChange() {
    this._updateBar();
    if (this.overlayElements.content) this.rebuildOverlayUI();
  }
}

// ---------- Instance globale ----------

window.quranAudio = new QuranAudioPlayer();

// ---------- Auto-init ----------

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => window.quranAudio.init());
} else {
  window.quranAudio.init();
}