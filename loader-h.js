// ============================================================
//  FICHIER : loader.js
//  Rôle : chargement ordonné des modules applicatifs
//  (extrait de index.html pour retirer 'unsafe-inline' de la CSP)
// ============================================================

(function () {
  "use strict";

  // ---------- Modules (ordre important) ----------

  const modules = [
    "./ui-kit-h.js",
    "./core-h.js",
    "./calculator-h.js",
    "./reader-versets.js",
    "./overlays-h.js",
    "./settings-h.js",
    "./download-manager.js",
    "./search.js",
    "./audio-offline-h.js",
    "./audio-versets.js",
    "./stats-h.js",
    "./recite-k.js",
    "./recite.js",
    "./version.js",
  ];

  const loadScript = (src) =>
    new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = false;
      script.onload = () => resolve(src);
      script.onerror = () => reject(new Error(`Erreur: ${src}`));
      document.head.appendChild(script);
    });

  // ---------- Erreur de chargement ----------

  function showLoadError() {
    const container = document.getElementById("versesScroll");
    if (!container) return;
    container.innerHTML = `
      <div class="loading-placeholder">
        <h3 class="error-title">خطأ في تحميل التطبيق · Loading error</h3>
        <button type="button" class="btn" id="retryLoadBtn">إعادة المحاولة · Retry</button>
      </div>`;
    container.querySelector("#retryLoadBtn")?.addEventListener("click", () => location.reload());
  }

  // ---------- Démarrage ----------

  window.addEventListener("DOMContentLoaded", async () => {
    try {
      const results = await Promise.allSettled(modules.map(loadScript));
      const failed = results.map((r, i) => (r.status === "rejected" ? modules[i] : null)).filter((m) => m && m !== "./recite-k.js");
      if (failed.length) throw new Error(`Modules non chargés: ${failed.join(", ")}`);
      await window.quranApp?.init?.();
    } catch (error) {
      showLoadError();
    }
  });
})();
