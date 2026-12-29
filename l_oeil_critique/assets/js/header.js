// =========================
// BARRE DE CHARGEMENT DISCRÈTE (style cinéma / YouTube)
// =========================
(function initTopLoader() {
  const bar = document.createElement("div");
  bar.id = "top-page-loader";
  Object.assign(bar.style, {
    position: "fixed",
    top: "0",
    left: "0",
    height: "2px",
    width: "0%",
    backgroundColor: "var(--brass, #d4a949)",
    boxShadow: "0 0 8px var(--brass, #d4a949)",
    zIndex: "99999",
    pointerEvents: "none",
    transition: "width 0.3s ease, opacity 0.35s ease",
    opacity: "1"
  });

  document.documentElement.appendChild(bar);

  requestAnimationFrame(() => { bar.style.width = "35%"; });
  document.addEventListener("DOMContentLoaded", () => { bar.style.width = "75%"; });

  window.addEventListener("load", () => {
    bar.style.width = "100%";
    setTimeout(() => {
      bar.style.opacity = "0";
      setTimeout(() => bar.remove(), 400);
    }, 150);
  });

  document.addEventListener("click", (e) => {
    const link = e.target.closest("a[href]");
    if (!link) return;
    const href = link.getAttribute("href");
    if (
      href &&
      !href.startsWith("#") &&
      !href.startsWith("mailto:") &&
      !href.startsWith("tel:") &&
      link.target !== "_blank" &&
      !e.ctrlKey && !e.metaKey && !e.shiftKey
    ) {
      document.documentElement.appendChild(bar);
      bar.style.opacity = "1";
      bar.style.width = "40%";
    }
  });
})();

document.addEventListener("DOMContentLoaded", () => {
  // Résolution dynamique de la racine du site via <body data-base="../">
  const rawBase = document.body.dataset.base;
  const BASE = rawBase !== undefined ? rawBase : "/l_oeil_critique/";
  const HOME_URL = "/index.html";

  // =========================
  // HEADER — structure "diaphragme ouvert"
  // =========================
  const headerHTML = `
    <header id="siteHeader">
      <div class="header-utility" id="headerUtility">
        <div class="header-utility__inner">
          <span class="header-utility__time" id="headerClock">—</span>
          <span class="header-utility__tagline">Chaque image mérite un jugement.</span>
        </div>
      </div>

      <div class="header-main">
        <div class="header-content">
          <a href="${HOME_URL}" class="logo-link" aria-label="Retour à l'accueil de L'Œil Critique">
            <span class="logo-aperture" aria-hidden="true"></span>
            <img src="/l_oeil_critique/assets/img/optimized/logo-128.webp" width="128" height="128" alt="Logo L'Œil Critique" class="logo">
            <span class="site-title">L'Œil Critique</span>
          </a>

          <nav class="main-nav" id="mainNav" aria-label="Navigation principale">
            <a href="${BASE}news/Accueil.html" data-index="01">Actualités</a>
            <a href="${BASE}reviews.html" data-index="02">Critiques</a>
            <a href="${BASE}pages/calendrier.html" data-index="03" id="calendarNavLink">Calendrier</a>
            <a href="/series/" data-index="04">Séries</a>
            <a href="${BASE}bande-annonces.html" data-index="05">Bandes-annonces</a>
            <a href="/index.html#dossiers" data-index="06">Dossiers</a>
            <a href="${BASE}extras.html" data-index="07">Extras</a>
          </nav>

          <div class="header-actions">
            <a class="icon-btn" id="calendarBtn" href="${BASE}pages/calendrier.html" aria-label="Calendrier des sorties" title="Calendrier des sorties">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
            </a>

            <button type="button" class="icon-btn" id="searchOpenBtn" aria-label="Ouvrir la recherche" aria-haspopup="dialog" aria-expanded="false" title="Rechercher (/ ou Ctrl+K)">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
              <span class="icon-btn__kbd" aria-hidden="true">/</span>
            </button>

            <div class="notif-wrapper">
              <button type="button" class="icon-btn" id="notifBtn" aria-label="Notifications" aria-haspopup="true" aria-expanded="false" title="Notifications">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>
                <span class="notif-badge hidden" id="notifBadge">0</span>
              </button>
              <div class="notif-panel" id="notifPanel" role="dialog" aria-label="Notifications">
                <div class="notif-panel-header">
                  <span class="notif-panel-title">Notifications</span>
                  <button type="button" class="notif-mark-all" id="markAllBtn">Tout marquer lu</button>
                </div>
                <div class="notif-list" id="notifList"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>

    <dialog class="search-overlay" id="searchOverlay" aria-label="Recherche">
      <div class="search-overlay__backdrop" id="searchBackdrop"></div>
      <div class="search-overlay__panel">
        <div class="search-overlay__field">
          <span class="search-overlay__icon" aria-hidden="true">
            <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
          </span>
          <input type="text" id="search-input" placeholder="Rechercher un titre…" role="combobox" aria-label="Rechercher sur le site" aria-expanded="false" autocomplete="off" aria-autocomplete="list" aria-controls="search-results-container">
          <button type="button" class="search-overlay__close" id="searchCloseBtn" aria-label="Fermer la recherche">✕</button>
        </div>
        <div class="search-filters">
          <label>Catégorie
            <select id="searchCategory">
              <option value="">Tout le site</option>
              <optgroup label="Explorer">
                <option value="SeriesV3">Suivi des séries</option><option value="SortiesV3">Sorties</option>
                <option value="VideoV3">Bandes-annonces</option><option value="NewsV3">Brèves</option>
              </optgroup>
              <optgroup label="Critiques">
                <option value="Review">Toutes les critiques</option>
                <option value="filmReview">Critiques films</option>
                <option value="seriesReview">Critiques séries</option>
              </optgroup>
              <optgroup label="Articles">
                <option value="Films">Actus films</option>
                <option value="Series">Actus séries</option>
                <option value="BigActualités">BigActualités</option>
                <option value="Théories">Théories</option>
              </optgroup>
              <option value="Tier list">Tier lists</option>
              <option value="Critiques">Jeux vidéo</option>
              <option value="Jeu">Jeux du site</option>
              <option value="Outil">Outils</option>
            </select>
          </label>
          <label>Note minimale
            <select id="searchRating" disabled>
              <option value="">Toutes</option>
            </select>
          </label>
        </div>
        <div class="search-summary" hidden>
          <span id="searchCount" role="status" aria-atomic="true"></span>
          <button type="button" id="searchClear">Tout effacer</button>
        </div>
        <div id="search-results-container" class="search-overlay__results" role="listbox" aria-label="Résultats de recherche"></div>
      </div>
    </dialog>
  `;

  document.body.insertAdjacentHTML("afterbegin", headerHTML);

  // =========================
  // FOOTER — refonte "obturateur final"
  // =========================
  const footerHTML = `
    <footer>
      <div class="footer-aperture" aria-hidden="true"></div>

      <div class="footer-top">
        <div class="footer-grid">
          <div class="footer-brand">
            <a href="${HOME_URL}" class="footer-logo-link" aria-label="Retour à l'accueil de L'Œil Critique">
              <span class="logo-aperture static" aria-hidden="true"></span>
              <img src="/l_oeil_critique/assets/img/optimized/logo-128.webp" width="128" height="128" alt="" class="footer-logo">
              <span class="footer-site-title">L'Œil Critique</span>
            </a>
            <p class="footer-tagline">Chaque image mérite un jugement. Critiques, actualités et théories, sans complaisance.</p>
            <div class="footer-socials">
              <a href="https://letterboxd.com/oni_le_chan/" class="footer-social" aria-label="Suivre sur Letterboxd" target="_blank" rel="noopener noreferrer">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6.5" cy="12" r="3.2"></circle><circle cx="12" cy="12" r="3.2"></circle><circle cx="17.5" cy="12" r="3.2"></circle></svg>
                Letterboxd
              </a>
              <a href="https://loadia.app/app/profile/bicha?lang=fr" class="footer-social" aria-label="Voir le profil Loadia" target="_blank" rel="noopener noreferrer">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="4"></rect><line x1="7" y1="12" x2="11" y2="12"></line><line x1="9" y1="10" x2="9" y2="14"></line><circle cx="15.5" cy="11" r="1"></circle><circle cx="17.5" cy="13" r="1"></circle></svg>
                Loadia
              </a>
            </div>
          </div>

          <nav class="footer-col footer-nav-explorer" aria-label="Explorer">
            <span class="footer-col__title">Explorer</span>
            <a href="${BASE}news/Accueil.html" data-index="01">Actualités</a>
            <a href="${BASE}reviews.html" data-index="02">Critiques</a>
            <a href="${BASE}pages/jeux-video.html" data-index="03">Jeux vidéo</a>
            <a href="${BASE}bande-annonces.html" data-index="04">Bandes-Annonces</a>
            <a href="${BASE}pages/theories.html" data-index="05">Théories</a>
            <a href="${BASE}extras.html" data-index="06">Extras</a>
            <a href="${BASE}pages/calendrier.html" data-index="07">Calendrier</a>
          </nav>

          <nav class="footer-col" aria-label="Informations">
            <span class="footer-col__title">Informations</span>
            <a href="${BASE}A_propos.html">À propos</a>
            <a href="/series/">Observatoire des séries</a>
            <a href="${BASE}pages/mises-a-jour.html">Mises à jour</a>
            <a href="${BASE}mentions_légales.html">Mentions légales</a>
            <a href="${BASE}politique-de-confidentialité.html">Confidentialité</a>
            <a href="${BASE}contact.html">Contact</a>
          </nav>
        </div>
      </div>

      <div class="footer-bottom">
        <div class="footer-bottom__inner">
          <p>&copy; 2026 L'Œil Critique. Tous droits réservés.</p>
          <button type="button" class="footer-totop" id="footerToTop" aria-label="Retour en haut de page">
            <svg viewBox="0 0 24 24" aria-hidden="true"><line x1="12" y1="19" x2="12" y2="5"></line><polyline points="5 12 12 5 19 12"></polyline></svg>
            Haut de page
          </button>
        </div>
      </div>
    </footer>
  `;
  document.body.insertAdjacentHTML("beforeend", footerHTML);

  // =========================
  // UTILITAIRES
  // =========================
  function handleBrokenImages(container, fallbackText) {
    container.querySelectorAll("img").forEach((img) => {
      img.addEventListener(
        "error",
        () => {
          if (fallbackText && img.parentElement) {
            img.parentElement.textContent = fallbackText;
          } else {
            img.remove();
          }
        },
        { once: true }
      );
    });
  }

  function escapeHTML(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // =========================
  // FOOTER — retour en haut de page
  // =========================
  document.getElementById("footerToTop")?.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // =========================
  // HORLOGE DE LA BANDE UTILITAIRE
  // =========================
  const headerClock = document.getElementById("headerClock");

  function updateClock() {
    if (!headerClock) return;
    const now = new Date();
    const formatted = now.toLocaleDateString("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
    const time = now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    headerClock.textContent = `${formatted} — ${time}`;
  }

  updateClock();
  setInterval(updateClock, 30000);

  // =========================
  // NOTIFICATION SYSTEM
  // =========================
  const STORAGE_KEY = "notif_read";
  let notifications = [];
  let notifPanelOpen = false;

  const notifBtn = document.getElementById("notifBtn");
  const notifBadge = document.getElementById("notifBadge");
  const notifPanel = document.getElementById("notifPanel");
  const notifList = document.getElementById("notifList");
  const markAllBtn = document.getElementById("markAllBtn");

  function getReadIds() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    } catch (e) {
      return [];
    }
  }

  function saveReadId(id) {
    const readIds = getReadIds();
    if (!readIds.includes(id)) {
      readIds.push(id);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(readIds));
    }
  }

  function saveAllReadIds() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notifications.map((n) => n.id)));
  }

  function loadNotifications() {
    const readIds = getReadIds();
    fetch(`${BASE}assets/data/notifications.json`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => {
        notifications = Array.isArray(data) ? data : [];
        notifications.forEach((n) => {
          if (readIds.includes(n.id)) n.unread = false;
        });
        renderBadge();
      })
      .catch(() => {
        notifications = [];
      });
  }

  function unreadCount() {
    return notifications.filter((n) => n.unread).length;
  }

  function renderBadge() {
    if (!notifBadge || !notifBtn) return;
    const count = unreadCount();
    notifBadge.textContent = count > 9 ? "9+" : count;
    notifBadge.classList.toggle("hidden", count === 0);
    notifBtn.setAttribute("aria-expanded", String(notifPanelOpen));
  }

  function triggerBadgePop() {
    if (!notifBadge) return;
    notifBadge.classList.remove("pop");
    void notifBadge.offsetWidth;
    notifBadge.classList.add("pop");
  }

  function renderList() {
    if (!notifList) return;
    if (notifications.length === 0) {
      notifList.innerHTML = '<div class="notif-empty">Aucune notification pour le moment.</div>';
      return;
    }
    notifList.innerHTML = notifications
      .map((n) => `
        <div class="notif-item ${n.unread ? "unread" : ""}" data-id="${n.id}" tabindex="0" role="button">
          <div class="notif-dot"></div>
          <div class="notif-thumb">
            ${n.image ? `<img src="${escapeHTML(n.image)}" alt="">` : (n.icon || "🔔")}
          </div>
          <div class="notif-body">
            <p class="notif-text">${escapeHTML(n.text)}</p>
          </div>
        </div>
      `)
      .join("");

    notifList.querySelectorAll(".notif-item").forEach((el) => {
      const notif = notifications.find((n) => n.id === +el.dataset.id);
      const thumb = el.querySelector(".notif-thumb");
      if (thumb) handleBrokenImages(thumb, (notif && notif.icon) || "🔔");

      const handleActivate = () => {
        const id = +el.dataset.id;
        const current = notifications.find((n) => n.id === id);
        if (current && current.unread) {
          current.unread = false;
          el.classList.remove("unread");
          saveReadId(id);
          renderBadge();
        }
        if (current && current.url) {
          window.location.href = current.url;
        }
      };

      el.addEventListener("click", handleActivate);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleActivate();
        }
      });
    });
  }

  function openPanel() {
    if (searchOverlayOpen) closeSearch();
    notifPanelOpen = true;
    notifPanel.classList.add("open");
    notifBtn.setAttribute("aria-expanded", "true");
    renderList();
  }

  function closePanel() {
    notifPanelOpen = false;
    notifPanel.classList.remove("open");
    notifBtn.setAttribute("aria-expanded", "false");
  }

  if (notifBtn && notifBadge && notifPanel && notifList && markAllBtn) {
    notifBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      notifPanelOpen ? closePanel() : openPanel();
    });

    markAllBtn.addEventListener("click", () => {
      notifications.forEach((n) => (n.unread = false));
      saveAllReadIds();
      renderBadge();
      renderList();
    });
  }

  document.addEventListener("click", (e) => {
    if (
      notifPanelOpen &&
      notifPanel &&
      !notifPanel.contains(e.target) &&
      !notifBtn.contains(e.target)
    ) {
      closePanel();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && notifPanelOpen) {
      closePanel();
      notifBtn?.focus();
    }
  });

  window.NotifSystem = {
    push(notif) {
      notifications.unshift({ id: Date.now(), unread: true, ...notif });
      renderBadge();
      triggerBadgePop();
      if (notifPanelOpen) renderList();
    },
    markAll() {
      notifications.forEach((n) => (n.unread = false));
      saveAllReadIds();
      renderBadge();
      if (notifPanelOpen) renderList();
    },
  };

  loadNotifications();

  // =========================
  // RECHERCHE — command palette avec navigation clavier ↑ ↓ ↵
  // =========================
  const searchOpenBtn = document.getElementById("searchOpenBtn");
  const searchOverlay = document.getElementById("searchOverlay");
  const searchBackdrop = document.getElementById("searchBackdrop");
  const searchCloseBtn = document.getElementById("searchCloseBtn");
  const searchInput = document.querySelector("#search-input");
  const resultsContainer = document.querySelector("#search-results-container");
  const categoryFilter = document.getElementById("searchCategory");
  const ratingFilter = document.getElementById("searchRating");
  const searchCount = document.getElementById("searchCount");
  const clearSearch = document.getElementById("searchClear");
  const categoryNames = new Map(Array.from(categoryFilter.options, option => [option.value, option.text]));
  let articlesIndex = [];
  let searchOverlayOpen = false;
  let activeSearchIndex = -1;

  function syncRatingFilter() {
    const rated = ["", "Review", "filmReview", "seriesReview"].includes(categoryFilter.value);
    ratingFilter.disabled = !rated || ratingFilter.options.length < 2;
    if (ratingFilter.disabled) ratingFilter.value = "";
  }

  function searchEntry(article) {
    const isReview = article.type === "Review";
    const category = isReview
      ? (article.url.includes("/reviews/SERIES/") ? "seriesReview" : "filmReview")
      : article.type;
    const categoryName = categoryNames.get(category) || article.type;
    const rating = isReview && /^(?:[0-4](?:[.,]\d+)?|5(?:[.,]0+)?)\/5$/.test(article.rating)
      ? Number(article.rating.split("/")[0].replace(",", "."))
      : null;
    const terms = [article.title, article.type, categoryName, article.description]
      .filter(Boolean).map(value => normalizeText(value).replace(/\s+/g, ""));
    return { ...article, category, categoryName, ratingValue: rating, terms };
  }

  let indexStatus = "idle", union = [], cap = 40, batch = "", loading;
  const script3 = src => new Promise((ok,fail)=>{
    const el = document.createElement('script');
    el.src = '/magazine/'+src+'.js'; el.onload = ok; el.onerror = fail; document.head.append(el);
  });
  function open3(){
    if(loading)return;
    loading=(async()=>{
      if(!window.OC)await script3('moteur');
      if(!window.Suivi)await script3('suivi');
      const C=window.OC,S=window.Suivi,groups={};
      const make=(title,type,categoryName,url,image,aliases=[])=>C.searchable({title,type,category:type,categoryName,url,image:C.safe(image),aliases,ratingValue:null});
      function display(k,entries){
        groups[k]=entries;union=Object.values(groups).flat();
        if(searchOverlayOpen)renderSearchResults(searchInput.value.trim());
      }
      const series=rows=>display('series',S.assemble(rows).map(x=>make(x.titre,'SeriesV3',S.labels[x.statut]+' · '+x.plateforme,S.address(x),'',[x.plateforme,S.labels[x.statut],...(x.alias||[])])));
      const seed=await S.base();series(seed);
      const tasks=[
       S.live().then(d=>series(seed.concat(d.data))),
       S.request(C.base+'bande_annonces.json').then(d=>display('videos',d.items.map(x=>make(x.title,'VideoV3','Bande-annonce',C.base+'bande-annonces.html?q='+encodeURIComponent(x.title),x.thumb,x.aliases||[])))),
       (window.ocProgramme?Promise.resolve({items:window.ocProgramme}):S.request(C.api+'?format=json')).then(d=>display('dates',C.attachCalendar([],d.items).map(w=>make(w.title,'SortiesV3','Calendrier',C.base+'pages/calendrier.html?view=agenda&period=TOUS&q='+encodeURIComponent(w.title),w.image,w.dates.map(a=>a.platform))))),
       S.request(C.api+'?type=actus&semaine=derniere&page=1').then(d=>display('news',d.items.filter(C.validNews).map(x=>make(x.titre,'NewsV3','Brève · '+C.stamp(x.semaine),C.briefURL(x),x.affiche))))
      ];
      const last=await Promise.allSettled(tasks);
      if(last.some(x=>x.status==='rejected'))loading=null;
    })().catch(()=>{loading=null});
  }
  async function loadSearchIndex() {
    indexStatus = "loading";
    try {
      const response = await fetch(`${BASE}assets/data/articles_index.json`, {
        cache: "no-cache",
        signal: AbortSignal.timeout?.(10000),
      });
      if (!response.ok) throw new Error("Index indisponible");
      const data = await response.json();
      if (!Array.isArray(data) || !data.length) throw new Error("Index invalide");
      articlesIndex = data.map(searchEntry);
      const scores = new Set(articlesIndex.map(a => a.ratingValue).filter(n => n !== null));
      ratingFilter.length = 1;
      for (const n of [...scores].sort((a, b) => a - b)) {
        ratingFilter.add(new Option(`${n.toLocaleString("fr-FR")}/5 et +`, String(n)));
      }
      syncRatingFilter();
      indexStatus = "ready";
    } catch {
      indexStatus = "error";
    }
    if (searchOverlayOpen) renderSearchResults(searchInput.value.trim());
  }
  loadSearchIndex();

  function getImageSrc(img) {
    if (!img) return null;
    if (typeof img === "string") return img;
    if (typeof img === "object") return img.src || null;
    return null;
  }

  const POSTER_CACHE_KEY = "omdbPosterCache_v2";
  let posterCache = {};
  const posterRequests = new Map();
  try { posterCache = JSON.parse(localStorage.getItem(POSTER_CACHE_KEY) || "{}"); } catch (_) { posterCache = {}; }

  async function getTierListPoster(article) {
    if (!article.posterTitle) return getImageSrc(article.image);
    const cacheKey = ["any", article.posterTitle, article.posterYear || ""].join("|");
    if (Object.prototype.hasOwnProperty.call(posterCache, cacheKey)) {
      return posterCache[cacheKey] || getImageSrc(article.image);
    }
    if (posterRequests.has(cacheKey)) return posterRequests.get(cacheKey);
    const request = (async () => {
      try {
      const params = new URLSearchParams({ t: article.posterTitle });
      if (article.posterYear) params.set("y", article.posterYear);
      const response = await fetch(`/.netlify/functions/poster?${params}`);
      if (!response.ok) throw new Error("Poster request failed");
      const data = await response.json();
      const poster = data.Response === "True" && data.Poster && data.Poster !== "N/A" ? data.Poster : null;
      posterCache[cacheKey] = poster;
      try { localStorage.setItem(POSTER_CACHE_KEY, JSON.stringify(posterCache)); } catch (_) {}
      return poster || getImageSrc(article.image);
      } catch (_) {
        return getImageSrc(article.image);
      } finally {
        posterRequests.delete(cacheKey);
      }
    })();
    posterRequests.set(cacheKey, request);
    return request;
  }

  function updateActiveSearchResult() {
    if (!resultsContainer) return;
    const items = resultsContainer.querySelectorAll(".search-link");
    items.forEach((item, idx) => {
      const isSelected = idx === activeSearchIndex;
      item.classList.toggle("is-selected", isSelected);
      item.setAttribute("aria-selected", String(isSelected));
      if (isSelected) {
        searchInput.setAttribute("aria-activedescendant", item.id);
        item.scrollIntoView({ block: "nearest" });
      }
    });
  }

  function renderSearchResults(query) {
    if (!resultsContainer) return;
    activeSearchIndex = -1;
    searchInput.removeAttribute("aria-activedescendant");
    searchInput.setAttribute("aria-expanded", "false");
    resultsContainer.scrollTop = 0;
    searchCount.parentElement.hidden = true;

    if (indexStatus !== "ready" && !union.length) {
      const status = document.createElement("div");
      status.className = "search-empty";
      status.setAttribute("role", "status");
      status.textContent = indexStatus === "error"
        ? "Recherche indisponible. Ferme puis rouvre la recherche pour réessayer."
        : "Chargement de la recherche…";
      resultsContainer.replaceChildren(status);
      return;
    }

    const category = categoryFilter.value;
    const minScore = ratingFilter.value === "" ? null : Number(ratingFilter.value);
    if (!query && !category && minScore === null) {
      resultsContainer.innerHTML = '<div class="search-empty">Saisis un titre ou choisis un filtre.</div>';
      return;
    }

    const term=normalizeText(query).replace(/\s+/g,"");
    const k=JSON.stringify([query,category,minScore]);
    if(batch!==k){batch=k;cap=40}
    const C=window.OC;
    const scores=[];
    for(const a of articlesIndex.concat(union)){
      if(category&&a.category!==category&&a.type!==category)continue;
      if(minScore!==null&&(a.ratingValue===null||a.ratingValue<minScore))continue;

      const score=!term?1:C?C.score(query,a._terms?a:C.searchable({...a,aliases:[a.categoryName]})):a.terms?.some(t=>t.includes(term))?1:0;
      if(score)scores.push([term==='tierlist'&&a.type==='Tier list'?120:score,a]);
    }
    const filtered=scores.sort((a,b)=>b[0]-a[0]).slice(0,cap).map(x=>x[1]);
    searchCount.parentElement.hidden = false;
    searchCount.textContent = scores.length+' résultat'+(scores.length>1?'s':'');
    if (!filtered.length) {
      resultsContainer.innerHTML = '<div class="search-empty">Aucun résultat. Essaie un autre titre ou modifie les filtres.</div>';
      return;
    }

    searchInput.setAttribute("aria-expanded", "true");
    resultsContainer.innerHTML = filtered
      .map((a, idx) => {
        const url = typeof a.url === "string" ? a.url : "#";
        const imgSrc = getImageSrc(a.image);
        return `
          <a href="${escapeHTML(url)}" class="search-link" role="option" id="search-option-${idx}" tabindex="-1" aria-selected="false" data-idx="${idx}">
            <div class="search-item">
              <div class="search-thumb">${imgSrc ? `<img loading="lazy" decoding="async" src="${escapeHTML(imgSrc)}" alt=""${a.type === "Tier list" && a.posterTitle ? ` data-tier-poster="${idx}"` : ""}>` : ""}</div>
              <div class="search-text">
                <div class="search-title">${escapeHTML(a.title || "Sans titre")}</div>
                <div class="search-meta">${escapeHTML(a.categoryName || "")}${a.rating ? ` · ${escapeHTML(a.rating)}` : ""}</div>
              </div>
            </div>
          </a>
        `;
      })
      .join("");

    filtered.forEach((article, idx) => {
      if (article.type !== "Tier list" || !article.posterTitle) return;
      const image = resultsContainer.querySelector(`[data-tier-poster="${idx}"]`);
      if (!image) return;
      getTierListPoster(article).then((poster) => {
        if (poster && image.isConnected) image.src = poster;
      });
    });

    handleBrokenImages(resultsContainer);
    if(scores.length>cap){
      const more=document.createElement('button');more.type='button';more.textContent='Afficher la suite';
      more.style.cssText="margin:12px;padding:12px;color:var(--brass)";
      more.onclick=()=>{const old=cap;cap+=40;renderSearchResults(query);resultsContainer.querySelectorAll('.search-link')[old]?.focus()};
      resultsContainer.append(more);
    }
  }

  function openSearch() {
    if (!searchOverlay) return;
    if (notifPanelOpen) closePanel();
    searchOverlayOpen = true;
    open3();
    if (indexStatus === "error") loadSearchIndex();
    searchOverlay.classList.add("open");
    searchOverlay.showModal();
    searchOpenBtn?.setAttribute("aria-expanded", "true");
    document.body.classList.add("nav-locked");
    renderSearchResults(searchInput ? searchInput.value.trim() : "");
    requestAnimationFrame(() => searchInput?.focus());
  }

  function closeSearch() {
    if (!searchOverlay) return;
    searchOverlayOpen = false;
    searchOverlay.classList.remove("open");
    searchOverlay.close();
    searchInput?.setAttribute("aria-expanded", "false");
    searchOpenBtn?.setAttribute("aria-expanded", "false");
    document.body.classList.remove("nav-locked");
    searchOpenBtn?.focus();
  }

  if (searchOpenBtn && searchOverlay && searchInput && resultsContainer) {
    searchOpenBtn.addEventListener("click", () => {
      searchOverlayOpen ? closeSearch() : openSearch();
    });

    searchCloseBtn?.addEventListener("click", closeSearch);
    searchBackdrop?.addEventListener("click", closeSearch);
    searchOverlay.addEventListener("cancel", (event) => {
      event.preventDefault();
      closeSearch();
    });

    function refreshSearch() {
      renderSearchResults(searchInput.value.trim());
    }
    searchInput.addEventListener("input", refreshSearch);
    categoryFilter.addEventListener("change", () => {
      syncRatingFilter();
      refreshSearch();
    });
    ratingFilter.addEventListener("change", refreshSearch);
    clearSearch.addEventListener("click", () => {
      searchInput.value = categoryFilter.value = ratingFilter.value = "";
      syncRatingFilter();
      refreshSearch();
      searchInput.focus();
    });

    searchInput.addEventListener("keydown", (e) => {
      const items = resultsContainer.querySelectorAll(".search-link");
      if (!items.length) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        activeSearchIndex = (activeSearchIndex + 1) % items.length;
        updateActiveSearchResult();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        activeSearchIndex = activeSearchIndex < 0
          ? items.length - 1
          : (activeSearchIndex - 1 + items.length) % items.length;
        updateActiveSearchResult();
      } else if (e.key === "Enter" && activeSearchIndex >= 0 && items[activeSearchIndex]) {
        e.preventDefault();
        items[activeSearchIndex].click();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (document.querySelector("dialog[open]")) return;
      const tag = document.activeElement?.tagName;
      const isTyping = tag === "INPUT" || tag === "TEXTAREA" || document.activeElement?.isContentEditable;

      if ((e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) && !isTyping && !searchOverlayOpen) {
        e.preventDefault();
        openSearch();
      }
    });
  }

  // =========================
  // HEADER SCROLL STATE
  // =========================
  const headerEl = document.getElementById("siteHeader") || document.querySelector("header");

  function syncScrollState() {
    const isScrolled = window.scrollY > 50;
    if (headerEl) headerEl.classList.toggle("scrolled", isScrolled);
    document.body.classList.toggle("header-scrolled", isScrolled);
  }

  syncScrollState();
  window.addEventListener("scroll", syncScrollState, { passive: true });

  // =========================
  // BURGER MENU LOGIC (CENTRAL)
  // =========================
  const headerActions = document.querySelector(".header-actions");
  const nav = document.getElementById("mainNav");

  if (headerActions && nav && headerEl) {
    const burgerBtn = document.createElement("button");
    burgerBtn.type = "button";
    burgerBtn.className = "burger-menu";
    burgerBtn.setAttribute("aria-label", "Menu");
    burgerBtn.setAttribute("aria-haspopup", "true");
    burgerBtn.setAttribute("aria-expanded", "false");
    burgerBtn.setAttribute("aria-controls", "mainNav");
    burgerBtn.innerHTML = `
      <div class="burger-box">
        <span class="burger-line"></span>
        <span class="burger-line"></span>
        <span class="burger-line"></span>
      </div>
    `;

    headerActions.appendChild(burgerBtn);

    function getScrollbarWidth() {
      return window.innerWidth - document.documentElement.clientWidth;
    }

    function openMobileNav() {
      const sbWidth = getScrollbarWidth();
      nav.classList.add("mobile-open");
      burgerBtn.classList.add("active");
      burgerBtn.setAttribute("aria-expanded", "true");
      document.body.classList.add("nav-locked");
      document.body.style.paddingRight = `${sbWidth}px`;
      headerEl.style.paddingRight = `${sbWidth}px`;
      headerEl.classList.add("menu-open");
    }

    function closeMobileNav() {
      nav.classList.remove("mobile-open");
      burgerBtn.classList.remove("active");
      burgerBtn.setAttribute("aria-expanded", "false");
      document.body.classList.remove("nav-locked");
      document.body.style.paddingRight = "";
      headerEl.style.paddingRight = "";
      headerEl.classList.remove("menu-open");
    }

    burgerBtn.addEventListener("click", () => {
      nav.classList.contains("mobile-open") ? closeMobileNav() : openMobileNav();
    });

    nav.addEventListener("click", (e) => {
      if (e.target === nav) closeMobileNav();
    });

    nav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", closeMobileNav);
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && nav.classList.contains("mobile-open")) {
        closeMobileNav();
        burgerBtn.focus();
      }
    });
  }

  let resizeTimer;
  window.addEventListener("resize", () => {
    document.body.classList.add("resize-animation-stopper");
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      document.body.classList.remove("resize-animation-stopper");
    }, 400);
  });

  // =========================
  // ACTIVE LINK FIX (ROBUSTE & ISOLÉ)
  // =========================
  const normalizeText = (str) =>
    (str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

  const normalizePath = (path) => {
    if (!path) return "";
    try {
      const url = new URL(path, window.location.origin + window.location.pathname);
      return normalizeText(decodeURIComponent(url.pathname));
    } catch (e) {
      return normalizeText(path);
    }
  };

  const currentPath = normalizePath(window.location.pathname);

  const NAV_GROUPS = [
    {keyword:"series",patterns:["/series/"]},
    {
      keyword: "actual",
      patterns: [
        "/news/",
        "/articles/films/",
        "/articles/series/",
        "/articles/bigactualites/"
      ]
    },
    {
      keyword: "critique",
      patterns: [
        "/reviews.html",
        "/pages/critique-films.html",
        "/pages/critique-series.html",
        "/pages/tier-list",
        "/articles/reviews/"
      ]
    },
    {
      keyword: "jeux video",
      patterns: ["/pages/jeux-video.html"]
    },
    {
      keyword: "bande-annonce",
      patterns: [
        "/bande-annonces.html",
        "/bande_annonces_blocs.html"
      ]
    },
    {
      keyword: "dossiers",
      patterns: [
        "/pages/theories.html",
        "/articles/theories/"
      ]
    },
    {
      keyword: "extras",
      patterns: [
        "/extras.html",
        "/devine-le-film.html",
        "/spideytrack/"
      ]
    },
    {
      keyword: "calendrier",
      patterns: ["/pages/calendrier.html"]
    },
    {
      keyword: "propos",
      patterns: ["/a_propos.html"]
    }
  ];

  function matchesGroup(path, group) {
    return group.patterns.some((p) => path.includes(p));
  }

  const links = document.querySelectorAll(".main-nav a, .footer-nav-explorer a");

  links.forEach((a) => {
    const hrefPath = normalizePath(a.getAttribute("href"));
    const linkText = normalizeText(a.textContent);

    let isActive = hrefPath === currentPath && (!a.hash || a.hash === location.hash);

    if (!isActive) {
      const group = NAV_GROUPS.find((g) => linkText.includes(g.keyword));
      if (group && matchesGroup(currentPath, group)) {
        isActive = true;
      }
    }

    a.classList.toggle("active", isActive);
  });

  const calendarBtn = document.getElementById("calendarBtn");
  if (calendarBtn && currentPath.includes("/pages/calendrier.html")) {
    calendarBtn.classList.add("active");
  }
});
