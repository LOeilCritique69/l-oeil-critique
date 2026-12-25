/* ============================================================================
   L'ŒIL CRITIQUE — Tendances automatiques
   ----------------------------------------------------------------------------
   Va chercher les articles de la page d'accueil (index.html) et remplit
   #tendances-list avec : le hero, la carte vedette (.hp-lead) puis les cartes
   (.hp-card) de « À la Une », dans l'ordre de la home.
   L'article en cours n'est jamais recommandé.
   ============================================================================ */
(function () {
  const TENDANCES_SOURCE = "/index.html";
  const MAX_ITEMS = 4;

  // Blocs de la home à lire, dans l'ordre d'affichage
  const SOURCE_SELECTOR = ".hp-hero, .hp-lead, .hp-cards .hp-card";

  function toAbsolutePath(rawPath, baseUrl) {
    if (!rawPath) return null;
    const cleaned = rawPath.replace(/\\/g, "/");
    try {
      const url = new URL(cleaned, baseUrl);
      if (url.origin !== window.location.origin) return null;
      return url.pathname;
    } catch (err) {
      return null;
    }
  }

  function extractCandidate(node, baseUrl) {
    // Lien de l'article : le titre d'abord, sinon le premier lien interne
    const link =
      node.querySelector("h1 a, h2 a, h3 a") ||
      node.querySelector("a.btn[href]") ||
      node.querySelector("a[href]");
    const href = link ? toAbsolutePath(link.getAttribute("href"), baseUrl) : null;
    if (!href) return null;

    const img = node.querySelector("img");
    const small = img?.getAttribute("srcset")?.match(/(?:^|,)\s*(\S+)\s+640w\b/);
    const src = img ? toAbsolutePath(small?.[1] || img.getAttribute("src"), baseUrl) : null;
    const alt = img ? img.getAttribute("alt") || "" : "";

    const titleEl = node.querySelector("h1, h2, h3");
    const title = titleEl ? titleEl.textContent.trim() : "";
    if (!title) return null;

    return { href, src, alt, title };
  }

  function buildItem({ href, src, alt, title }) {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = href;

    if (src) {
      const img = document.createElement("img");
      img.src = src;
      img.alt = alt || title;
      img.loading = "lazy";
      a.appendChild(img);
    }

    const span = document.createElement("span");
    span.textContent = title;
    a.appendChild(span);

    li.appendChild(a);
    return li;
  }

  async function loadTendances() {
    const container = document.getElementById("tendances-list");
    if (!container) return;

    try {
      const response = await fetch(TENDANCES_SOURCE, { cache: "no-cache" });
      if (!response.ok) throw new Error(`Page d'accueil inaccessible (HTTP ${response.status}).`);

      const html = await response.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      const baseUrl = new URL(TENDANCES_SOURCE, window.location.origin);

      const sourceNodes = doc.querySelectorAll(SOURCE_SELECTOR);
      if (sourceNodes.length === 0) {
        console.warn("Tendances : aucun bloc " + SOURCE_SELECTOR + " trouvé dans index.html.");
        return;
      }

      const currentPath = decodeURIComponent(window.location.pathname);
      const seen = new Set();
      const candidates = [];

      for (const node of sourceNodes) {
        const candidate = extractCandidate(node, baseUrl);
        if (!candidate) continue;
        if (decodeURIComponent(candidate.href) === currentPath) continue; // pas d'auto-recommandation
        if (seen.has(candidate.href)) continue;
        seen.add(candidate.href);
        candidates.push(candidate);
        if (candidates.length >= MAX_ITEMS) break;
      }

      if (candidates.length === 0) {
        console.warn("Tendances : aucun article exploitable dans index.html.");
        return;
      }

      container.innerHTML = "";
      candidates.forEach((c) => container.appendChild(buildItem(c)));
    } catch (err) {
      console.error("Tendances :", err);
    }
  }

  document.addEventListener("DOMContentLoaded", loadTendances);
})();
