(() => {
  const PAGE_SIZE = 12;
  const CALENDAR_ADD_URL = 'https://script.google.com/macros/s/AKfycbwQe6wGGkeOKyNqnrSPbn4ybjaP9ktf-LkMqTTQYNDPGfGAUx6j0wAH4ELj5eH8AHVoyA/exec';

  const MONTHS_FR = {
    janvier: 1, fevrier: 2, février: 2, mars: 3, avril: 4, mai: 5, juin: 6,
    juillet: 7, aout: 8, août: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12, décembre: 12
  };

  const grid = document.getElementById('ba-grid');
  const moreBtn = document.getElementById('ba-more');
  const countEl = document.getElementById('ba-count');
  const searchEl = document.getElementById('ba-search');
  const platformEl = document.getElementById('ba-platform');
  const upcomingEl = document.getElementById('ba-upcoming');
  const sortEl = document.getElementById('ba-sort');
  const resetBtn = document.getElementById('ba-reset');
  const chips = [...document.querySelectorAll('.ba-chip')];

  const modal = document.getElementById('oc-player-modal');
  const dialogEl = modal.querySelector('.oc-modal__dialog');
  const iframe = document.getElementById('oc-player-iframe');
  const titleEl = document.getElementById('oc-player-title');
  const badgeEl = document.getElementById('oc-player-badge');
  const modalPlatformEl = document.getElementById('oc-player-platform');
  const releaseEl = document.getElementById('oc-player-release');
  const synopsisEl = document.getElementById('oc-player-synopsis');
  const calendarEl = document.getElementById('oc-player-calendar');
  const copyBtn = document.getElementById('oc-player-copy');
  const fallbackEl = document.getElementById('oc-player-fallback');
  const prevBtn = document.getElementById('oc-player-prev');
  const nextBtn = document.getElementById('oc-player-next');
  const counterEl = document.getElementById('oc-player-counter');
  const closeBtn = modal.querySelector('.oc-modal__close');

  const state = {
    all: [],
    view: [],
    shown: 0,
    kind: 'all',
    platform: 'all',
    query: '',
    sort: 'added',
    upcoming: false,
    updated: null,
    currentIndex: -1
  };

  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date());
  const versionEl = document.getElementById('ba-version');
  const versionsEl = document.getElementById('ba-versions');
  const suggestEl = document.getElementById('ba-suggest');
  const creditEl = document.getElementById('ba-credit');
  const publisher = i => i.publisher || ({allocine:'AlloCiné', tmdb:'TMDb', youtube:'YouTube', cinehorizons:'CineHorizons'}[i.source] || 'Vidéo');
  const videos = i => [i, ...(i.variants || [])].filter(v => parseVideoUrl(v.video).embed);
  const matchVersion = v => versionEl.value === 'all' || v.clip === versionEl.value ||
    (versionEl.value === 'VOST' ? /^VOST/.test(v.audio) : v.audio === versionEl.value);
  const stamp = i => i.published_iso || i.added_iso || '';
  const shortDate = iso => new Date(iso+'T12:00:00Z').toLocaleDateString('fr-FR',{day:'numeric', month:'short',year:'numeric'});
  const fold = s => norm(s).replace(/œ/g,'oe').replace(/æ/g,'ae').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
    .replace(/\b(?:saison|season|s)\s*0*(\d+)\b/g,'s$1');
  function score(i, query) {
    if (!query) return 1;
    const titles = [i.title,...(i.aliases || [])].map(fold);
    const videosText = videos(i).map(v => [publisher(v),v.audio,v.clip].join(' ')).join(' ');
    const labels = fold([resolvePlatformLabel(i),i.release_label,videosText].join(' '));
    if (titles.includes(query)) return 8;
    const tight = s => s.replace(/ /g,'');
    if (!/\bs?\d+\b/.test(query) && titles.some(t => tight(t).includes(tight(query)))) return 6;
    const tokens = query.split(' ');
    const contains = (s,w) => /^s?\d+$/.test(w) ? s.split(' ').includes(w) : s.includes(w);
    if (titles.some(t => tokens.every(w=>contains(t,w)))) return 5;
    if (tokens.every(w=>contains([...titles, labels].join(' '),w))) return 3;
    if (query.length>=4 && tokens.every(w=>contains([...titles, labels,fold(i.synopsis)].join(' '),w))) return 1;
    return 0;
  }


  let adInitialized = false;
  let lastFocusedEl = null;
  let copyTimer = null;

  const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const pad2 = n => String(n).padStart(2, '0');

  function cleanDisplayTitle(rawTitle) {
    const cleaned = (rawTitle || '')
      .replace(/\s*[\|–—-]\s*(?:nouvelle|nouveau|bande[- ]?annonce(?:\s+officielle)?|teaser(?:\s+officiel)?|trailer)\s*$/i, '')
      .replace(/\s*\|\s*$/, '')
      .trim();
    return cleaned || (rawTitle || '').trim();
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function appendHighlightedText(parent, text, rawQuery) {
    const q = (rawQuery || '').trim();
    if (!q) {
      parent.textContent = text;
      return;
    }
    const normText = norm(text);
    const normQuery = norm(q);
    const idx = normQuery ? normText.indexOf(normQuery) : -1;
    if (idx === -1) {
      parent.textContent = text;
      return;
    }
    parent.append(
      document.createTextNode(text.slice(0, idx)),
      el('mark', 'ba-highlight', text.slice(idx, idx + q.length)),
      document.createTextNode(text.slice(idx + q.length))
    );
  }

  function resolvePlatformLabel(item) {
    const raw = (item.platform || '').replace(/^[^\p{L}\p{N}]+/u, '').trim();
    if (raw && !/^s[ée]rie$/i.test(raw)) return raw;

    const text = `${item.title || ''} ${item.synopsis || ''}`;
    if (/\bnetflix\b/i.test(text)) return 'Netflix';
    if (/\bprime\s*video|amazon\s*prime\b/i.test(text)) return 'Prime Video';
    if (/\bdisney\s*\+/i.test(text)) return 'Disney+';
    if (/\bcanal\s*\+/i.test(text)) return 'Canal+';
    if (/\bapple\s*tv\s*\+?\b/i.test(text)) return 'Apple TV+';
    if (/\bhbo\s*max\b|\bsur\s+max\b/i.test(text)) return 'Max';
    if (/\bcrunchyroll\b/i.test(text)) return 'Crunchyroll';
    if (/\badn\b/i.test(text)) return 'ADN';
    if (/\bparamount\s*\+/i.test(text)) return 'Paramount+';
    return item.kind === 'film' ? 'Cinéma' : '';
  }

  function populatePlatformFilter(items) {
    const counts = new Map();
    items.forEach(item => {
      const label = resolvePlatformLabel(item);
      if (label) counts.set(label, (counts.get(label) || 0) + 1);
    });

    if (counts.size < 2) {
      platformEl.hidden = true;
      return;
    }

    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr'));
    platformEl.replaceChildren(el('option', null, 'Plateformes'));
    platformEl.firstElementChild.value = 'all';

    sorted.forEach(([label, count]) => {
      const opt = el('option', null, `${label} (${count})`);
      opt.value = label;
      platformEl.append(opt);
    });

    platformEl.hidden = false;
    if (counts.has(state.platform)) {
      platformEl.value = state.platform;
    } else {
      state.platform = 'all';
      platformEl.value = 'all';
    }
  }

  function getReleaseIso(item) {
    if (item.date_conflict) return '';
    const iso = (item.release_iso || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;

    const label = norm(item.release_label || '');
    if (!label || label === 'date inconnue') return '';

    let m = label.match(/(\d{1,2})(?:er)?\s+([a-z]+)\s+(20\d{2})/);
    if (m && MONTHS_FR[m[2]]) {
      return `${m[3]}-${pad2(MONTHS_FR[m[2]])}-${pad2(m[1])}`;
    }

    m = label.match(/(\d{1,2})[./-](\d{1,2})[./-](20\d{2})/);
    if (m) {
      return `${m[3]}-${pad2(m[2])}-${pad2(m[1])}`;
    }

    m = label.match(/([a-z]+)\s+(20\d{2})/);
    if (m && MONTHS_FR[m[1]]) {
      const year = Number(m[2]);
      const month = MONTHS_FR[m[1]];
      const lastDay = new Date(year, month, 0).getDate();
      return `${year}-${pad2(month)}-${pad2(lastDay)}`;
    }

    m = label.match(/\b(20\d{2})\b/);
    if (m) {
      return `${m[1]}-12-31`;
    }

    return '';
  }

  function isUpcomingItem(item) {
    const iso = getReleaseIso(item);
    return Boolean(iso && iso > today && !item.date_conflict);
  }

  function hasActiveFilters() {
    return Boolean(
      state.query.trim() || versionEl.value !== 'all' ||
      state.kind !== 'all' ||
      state.platform !== 'all' ||
      state.upcoming ||
      state.sort !== 'added'
    );
  }

  function resetAllFilters() {
    state.query = '';
    state.kind = 'all';
    state.platform = 'all';
    state.upcoming = false;
    state.sort = 'added';

    searchEl.value = '';
    versionEl.value = 'all';
    clearTimeout(timer);
    platformEl.value = 'all';
    upcomingEl.checked = false;
    sortEl.value = 'added';
    chips.forEach(c => c.setAttribute('aria-pressed', String(c.dataset.kind === 'all')));
    applyFilters();
  }

  function readFiltersFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const q = (params.get('q') || '').slice(0,120);
    versionEl.value = [...versionEl.options].some(o=>o.value===params.get('version')) ? params.get('version') : 'all';
    const kind = ['all', 'film', 'serie'].includes(params.get('kind')) ? params.get('kind') : 'all';
    const platform = params.get('platform') || 'all';
    const sort = ['added', 'release', 'title'].includes(params.get('sort')) ? params.get('sort') : 'added';
    const upcoming = params.get('upcoming') === '1';

    state.query = q;
    state.kind = kind;
    state.platform = platform;
    state.sort = sort;
    state.upcoming = upcoming;

    searchEl.value = q;
    sortEl.value = sort;
    upcomingEl.checked = upcoming;
    chips.forEach(c => c.setAttribute('aria-pressed', String(c.dataset.kind === kind)));
  }

  function syncFiltersToUrl() {
    const params = new URLSearchParams();
    if (state.query.trim()) params.set('q', state.query.trim());
    if (state.kind !== 'all') params.set('kind', state.kind);
    if (state.platform !== 'all') params.set('platform', state.platform);
    if (state.sort !== 'added') params.set('sort', state.sort);
    if (versionEl.value !== 'all') params.set('version',versionEl.value);
    if (state.upcoming) params.set('upcoming', '1');

    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
    resetBtn.hidden = !hasActiveFilters();
  }

  function parseVideoUrl(rawUrl) {
    if (!rawUrl) return { embed: '', external: '', ytId: '' };

    let decoded = rawUrl.trim();
    try {
      decoded = decodeURIComponent(decoded);
    } catch {
      // Garde la chaîne brute si un caractère % n'est pas encodé
    }
    let clean = decoded.replace(/&amp;/g,'&');
    if (clean.startsWith('//')) clean = 'https:' + clean;

    const ytMatch = clean.match(
      /(?:youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?v=)|youtu\.be\/)([A-Za-z0-9_-]{11})/
    );
    if (ytMatch) {
      const id = ytMatch[1];
      return {
        embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1`,
        external: `https://www.youtube.com/watch?v=${id}`,
        ytId: id
      };
    }

    const safe = /^https:\/\/player\.allocine\.fr\/\d+\.html(?:\?.*)?$/i.test(clean) ? clean : '';
    return { embed: safe, external: safe, ytId: '' };
  }

  function thumbFor(item) {
    if (/^https:\/\//i.test(item.thumb || '') && !item.thumb.includes('empty_portrait')) return item.thumb;
    const { ytId, embed } = parseVideoUrl(item.video);
    if (ytId) return `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`;
    const dm = embed.match(/dailymotion\.com\/embed\/video\/(\w+)/);
    if (dm) return `https://www.dailymotion.com/thumbnail/video/${dm[1]}`;
    return '';
  }

  function cleanCalendarTitle(rawTitle) {
    return cleanDisplayTitle(rawTitle)
      .replace(/\s*\(s[ée]rie\)\s*$/i, '')
      .trim();
  }

  function getCalendarDate(item) {
    const label = (item.release_label || '').trim();
    const iso = (item.release_iso || '').trim();

    if (!label || /^date inconnue$/i.test(label)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
        const [y, m, d] = iso.split('-');
        return `${d}/${m}/${y}`;
      }
      return '';
    }

    const yearOnly = label.match(/^(?:(?:s[ée]rie(?:\s+tv)?|film|sortie)\s*:?\s*)?(20\d{2}|19\d{2})$/i);
    if (yearOnly) return yearOnly[1];

    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      const [y, m, d] = iso.split('-');
      return `${d}/${m}/${y}`;
    }

    return label;
  }

  function detectCalendarCategory(item) {
    const title = cleanDisplayTitle(item.title);
    const text = `${title} ${item.synopsis || ''}`;

    if (/\b(ps5|ps4|playstation|xbox|nintendo switch|switch 2|steam|gameplay|jeu vid[ée]o|jeux vid[ée]o|dlc|ubisoft)\b/i.test(text)) {
      return '🎮 Jeux';
    }
    if (/\b(anim[ée]|crunchyroll|adn|wakanim|manga|shonen|seinen|isekai|studio ghibli|mappa|ufotable|toei animation)\b/i.test(text)) {
      return '🍿 Animés';
    }
    if (/\b(clip officiel|album|single|feat\.|concert|festival|exposition|spectacle|tournoi|esport|e-sport)\b/i.test(text)) {
      return /\b(clip officiel|album|single|feat\.)\b/i.test(text) ? '🎵 Music' : '🎪 Événements';
    }
    if (item.kind === 'serie' || /\b(saison\s*\d+|season\s*\d+|mini-s[ée]rie|s[ée]rie)\b/i.test(title)) {
      return '📺 Séries';
    }
    if (item.kind === 'film') {
      return '🎬 Films';
    }
    return '📦 Autre';
  }

  function detectCalendarPlatform(item, category) {
    const label = resolvePlatformLabel(item);
    const map = {
      Netflix: '📺 Netflix',
      'Prime Video': '🟦 Prime Video',
      'Disney+': '✨ Disney+',
      'Canal+': '📡 Canal+',
      'Apple TV+': '🍎 Apple TV+',
      Max: '🟣 Max',
      Crunchyroll: '🍥 Crunchyroll',
      ADN: '🎌 ADN',
      'Paramount+': '⭐ Paramount+',
      Cinéma: '🎥 Cinéma'
    };
    if (map[label]) return map[label];
    return category === '🎬 Films' ? '🎥 Cinéma' : '';
  }

  function initModalAd() {
    if (adInitialized) return;
    adInitialized = true;
    requestAnimationFrame(() => {
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch (err) {
        console.warn('AdSense lecteur ignoré :', err);
      }
    });
  }

  function updateModalNav() {
    const total = state.view.length;
    const idx = state.currentIndex;
    if (prevBtn) prevBtn.disabled = idx <= 0;
    if (nextBtn) nextBtn.disabled = idx < 0 || idx >= total - 1;
    if (counterEl) {
      counterEl.textContent = idx >= 0 && total > 0 ? `${idx + 1} / ${total}` : '';
    }
  }

  function openPlayer(item, index = -1) {
    const choices = videos(item);
    const selected = choices.find(matchVersion) || choices[0];
    if (!selected) return;
    function play(v) {
      const { embed, external } = parseVideoUrl(v.video);
      fallbackEl.href = external;
      copyBtn.dataset.url = external;
      copyBtn.textContent = 'Copier le lien';
      copyBtn.classList.remove('is-copied');
      creditEl.textContent = [publisher(v), v.clip, v.audio, v.published_iso && 'Publiée le ' + shortDate(v.published_iso)].filter(Boolean).join(' · ');
      iframe.title = item.title + ' · ' + creditEl.textContent;
      iframe.src = embed;
      [...versionsEl.children].forEach((btn,idx)=>btn.setAttribute('aria-pressed',String(choices[idx] === v)));
    }
    versionsEl.replaceChildren();
    versionsEl.hidden = choices.length < 2;
    choices.forEach((v,idx)=>{
      const label = [v.clip || 'Vidéo ' + (idx+1),v.audio,publisher(v),v.published_iso && shortDate(v.published_iso)].filter(Boolean).join(' · ');
      const btn = el('button','ba-choice',label);
      btn.type = 'button';
      btn.addEventListener('click',()=>play(v));
      versionsEl.append(btn);
    });
    const external = parseVideoUrl(selected.video).external;

    const wasClosed = !modal.classList.contains('is-open');
    if (wasClosed) {
      lastFocusedEl = document.activeElement;
    }

    const resolvedIdx = index >= 0 ? index : state.view.indexOf(item);
    state.currentIndex = resolvedIdx;
    if (resolvedIdx >= state.shown) {
      renderMore();
    }
    updateModalNav();

    const displayTitle = cleanDisplayTitle(item.title) || 'Bande-annonce';
    titleEl.textContent = displayTitle;
    badgeEl.textContent = item.kind === 'serie' ? 'Série' : 'Film';

    const platformLabel = resolvePlatformLabel(item);
    if (platformLabel) {
      modalPlatformEl.textContent = platformLabel;
      modalPlatformEl.hidden = false;
    } else {
      modalPlatformEl.hidden = true;
    }

    releaseEl.textContent = item.date_conflict ? 'Date à confirmer' :
      item.release_label && item.release_label !== 'Date inconnue'
        ? (item.kind === 'serie' ? item.release_label : `Sortie : ${item.release_label}`)
        : '';
    synopsisEl.textContent = summary(item);
    const category = item.anime ? '🍿 Animés' : detectCalendarCategory(item);
    const calParams = new URLSearchParams({
      vue: 'ajouter',
      titre: cleanCalendarTitle(item.title),
      date: getCalendarDate(item),
      categorie: category,
      plateforme: detectCalendarPlatform(item, category),
      url: external
    });
    calendarEl.href = 'pages/calendrier.html?' + new URLSearchParams({q: cleanCalendarTitle(item.title).replace(/\s*[-–(]?\s*(?:saison|s)\s*\d+\)?$/i,''),period:'TOUS',view:'agenda'});
    suggestEl.hidden = Boolean(item.verified_fr && !item.date_conflict) || (item.release_iso && item.release_iso <= today);
    if (item.date_conflict || !item.verified_fr) calParams.delete('date');
    suggestEl.href = CALENDAR_ADD_URL + '?' + calParams;
    play(selected);
    dialogEl.scrollTop = 0;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    if (wasClosed && closeBtn) {
      closeBtn.focus();
    }
    initModalAd();
  }

  function closePlayer() {
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    iframe.src = 'about:blank';
    document.body.style.overflow = '';
    state.currentIndex = -1;
    if (lastFocusedEl && typeof lastFocusedEl.focus === 'function') {
      lastFocusedEl.focus();
    }
    lastFocusedEl = null;
  }

  function trapModalFocus(e) {
    const focusables = [...dialogEl.querySelectorAll(
      'button:not([disabled]), a[href], iframe, [tabindex]:not([tabindex="-1"])'
    )].filter(node => node.offsetParent !== null);
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  copyBtn?.addEventListener('click', async () => {
    const url = copyBtn.dataset.url;
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      copyBtn.textContent = 'Lien copié ✓';
      copyBtn.classList.add('is-copied');
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {
        copyBtn.textContent = 'Copier le lien';
        copyBtn.classList.remove('is-copied');
      }, 2000);
    } catch {
      window.prompt('Copier le lien de la bande-annonce :', url);
    }
  });

  prevBtn?.addEventListener('click', () => {
    if (state.currentIndex > 0) {
      const nextIdx = state.currentIndex - 1;
      openPlayer(state.view[nextIdx], nextIdx);
    }
  });

  nextBtn?.addEventListener('click', () => {
    if (state.currentIndex >= 0 && state.currentIndex < state.view.length - 1) {
      const nextIdx = state.currentIndex + 1;
      openPlayer(state.view[nextIdx], nextIdx);
    }
  });

  modal.querySelectorAll('[data-close-player]').forEach(node => {
    node.addEventListener('click', closePlayer);
  });

  document.addEventListener('keydown', e => {
    if (!modal.classList.contains('is-open')) return;
    if (e.key === 'Tab') {
      trapModalFocus(e);
    } else if (e.key === 'Escape') {
      closePlayer();
    } else if (e.key === 'ArrowLeft' && state.currentIndex > 0) {
      const nextIdx = state.currentIndex - 1;
      openPlayer(state.view[nextIdx], nextIdx);
    } else if (e.key === 'ArrowRight' && state.currentIndex >= 0 && state.currentIndex < state.view.length - 1) {
      const nextIdx = state.currentIndex + 1;
      openPlayer(state.view[nextIdx], nextIdx);
    }
  });

  function buildMedia(item, index) {
    const displayTitle = cleanDisplayTitle(item.title) || 'Bande-annonce';
    const btn = el('button', 'ba-media');
    btn.type = 'button';
    btn.setAttribute('aria-label', `Lire la bande-annonce de ${displayTitle}`);

    const thumb = thumbFor(item);
    const fallback = () => {
      btn.querySelector('img')?.remove();
      btn.prepend(el('div', 'ba-media__fallback', [publisher(item),item.clip || 'Bande-annonce'].join(' · ')));
    };

    if (thumb) {
      const img = new Image();
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      const yt = parseVideoUrl(item.video).ytId;
      img.addEventListener('error', () => {
        if (yt && !img.src.includes('/vi/'+yt+'/')) {
          img.addEventListener('error', fallback, { once:true });
          img.src='https://i.ytimg.com/vi/'+yt+'/hqdefault.jpg';
        } else fallback();
      }, {once:true});
      img.src = thumb;
      btn.append(img);
    } else {
      btn.append(el('div', 'ba-media__fallback', [publisher(item),item.clip || 'Bande-annonce'].join(' · ')));
    }

    btn.append(el('span', 'ba-play'));
    btn.addEventListener('click', () => openPlayer(item, index));
    return btn;
  }

  function summary(item) {
    if (!item.synopsis || item.synopsis === 'Pas de synopsis') return '';
    return item.synopsis.replace(/^Découvrez la série TV .+?Synopsis\s*:\s*/i,'')
      .split(/(?:Suivez[- ]nous|Retrouvez toutes les bandes|https?:\/\/|►|Abonnez-vous|#\w)/i)[0].trim();
  }

  function buildCard(item, index) {
    const displayTitle = cleanDisplayTitle(item.title) || 'Bande-annonce';
    const card = el('article', 'ba-card');
    card.append(buildMedia(item, index));

    const body = el('div', 'ba-body');
    const meta = el('div', 'ba-meta');
    meta.append(el('span', `ba-tag ba-tag--${item.kind}`, item.kind === 'serie' ? 'Série' : 'Film'));

    const platformLabel = resolvePlatformLabel(item);
    if (platformLabel) {
      meta.append(el('span', 'ba-tag ba-tag--platform', platformLabel));
    }

    const age = (Date.parse(today) - Date.parse(stamp(item))) / 86400000;
    if (age >= 0 && age <= 2) meta.append(el('span', 'ba-tag ba-tag--new', 'Nouveau'));

    const heading = el('h2');
    appendHighlightedText(heading, displayTitle, state.query);
    body.append(meta, heading);

    if (item.date_conflict) body.append(el('p','ba-date','Date à confirmer'));
    else if (item.release_label && item.release_label !== 'Date inconnue') {
      body.append(el('p', 'ba-date', item.kind === 'serie' ? item.release_label : `Sortie : ${item.release_label}`));
    }
    if (summary(item)) {
      body.append(el('p', 'ba-syn', summary(item)));
    }
    const options = videos(item);
    const lead = options.find(matchVersion) || item;
    const line = [publisher(lead), lead.audio, options.length>1 ? options.length+' vidéos' : lead.clip].filter(Boolean).join(' · ');
    body.append(el('p','ba-source',line));
    card.append(body);
    return card;
  }

  function applyFilters() {
    syncFiltersToUrl();

    const q = fold(state.query);
    const scores = new Map(state.all.map(i=>[i,score(i,q)]));
    let list = state.all.filter(i =>
      (state.kind === 'all' || i.kind === state.kind) &&
      (state.platform === 'all' || resolvePlatformLabel(i) === state.platform) &&
      (!state.upcoming || isUpcomingItem(i)) &&
      scores.get(i)>0 && videos(i).some(matchVersion)
    );

    if (state.sort === 'title') {
      list.sort((a, b) => cleanDisplayTitle(a.title).localeCompare(cleanDisplayTitle(b.title), 'fr'));
    } else if (state.sort === 'release') {
      const rank = i => {
        const iso = getReleaseIso(i);
        if (!iso) return [2, 0];
        return iso >= today ? [0, Date.parse(iso)] : [1, -Date.parse(iso)];
      };
      list.sort((a, b) => {
        const x = rank(a), y = rank(b);
        return x[0] - y[0] || x[1] - y[1];
      });
    }

    if (state.sort === 'added') list.sort((a,b)=>scores.get(b)-scores.get(a) || stamp(b).localeCompare(stamp(a)));
    state.view = list;
    state.shown = 0;
    grid.replaceChildren();
    renderMore();
  }

  function renderMore() {
    const startIdx = state.shown;
    const next = state.view.slice(startIdx, startIdx + PAGE_SIZE);
    const frag = document.createDocumentFragment();
    next.forEach((item, offset) => frag.append(buildCard(item, startIdx + offset)));
    grid.append(frag);
    state.shown += next.length;

    if (!state.view.length) {
      const emptyBox = el('div', 'ba-empty');
      const msg = state.query
        ? `Aucun résultat pour «\u00A0${state.query}\u00A0». Essayez un autre titre ou retirez les filtres.`
        : 'Aucune bande-annonce ne correspond aux filtres sélectionnés.';
      emptyBox.append(el('p', null, msg));
      if (hasActiveFilters()) {
        const inlineReset = el('button', 'ba-empty__reset', 'Réinitialiser les filtres');
        inlineReset.type = 'button';
        inlineReset.addEventListener('click', resetAllFilters);
        emptyBox.append(inlineReset);
      }
      grid.replaceChildren(emptyBox);
    }

    const remaining = state.view.length - state.shown;
    moreBtn.hidden = remaining <= 0;
    if (remaining > 0) {
      moreBtn.textContent = `Voir plus (${remaining} restante${remaining > 1 ? 's' : ''})`;
    }

    const n = state.view.length;
    const total = state.view.reduce((sum,i)=>sum+videos(i).filter(matchVersion).length,0);
    let txt = n + (n>1 ? ' œuvres' : ' œuvre') + ' · ' + total + (total>1 ? ' vidéos' : ' vidéo');
    if (state.updated) {
      txt += ` · actualisé le ${new Date(state.updated).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}`;
    }
    countEl.textContent = txt;
  }

  let timer;
  searchEl.addEventListener('input', e => {
    clearTimeout(timer);
    timer = setTimeout(() => { state.query = e.target.value; applyFilters(); }, 150);
  });
  versionEl.addEventListener('change',applyFilters);
  platformEl.addEventListener('change', e => {
    state.platform = e.target.value;
    applyFilters();
  });
  upcomingEl.addEventListener('change', e => {
    state.upcoming = e.target.checked;
    applyFilters();
  });
  sortEl.addEventListener('change', e => { state.sort = e.target.value; applyFilters(); });
  resetBtn.addEventListener('click', resetAllFilters);
  chips.forEach(c => c.addEventListener('click', () => {
    state.kind = c.dataset.kind;
    chips.forEach(x => x.setAttribute('aria-pressed', String(x === c)));
    applyFilters();
  }));
  moreBtn.addEventListener('click', renderMore);

  async function init() {
    readFiltersFromUrl();
    try {
      const res = await fetch('bande_annonces.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      state.all = (Array.isArray(data.items) ? data.items : []).filter(i=>videos(i).length);
      for (const opt of [...versionEl.options]) {
        if (opt.value === 'all') continue;
        opt.disabled = !state.all.some(i=>videos(i).some(v=>v.clip===opt.value || v.audio===opt.value || (opt.value==='VOST' && v.audio==='VOSTFR')));
      }
      if (versionEl.selectedOptions[0]?.disabled) versionEl.value='all';
      versionEl.hidden = [...versionEl.options].slice(1).every(opt=>opt.disabled);
      state.updated = data.updated || null;
      populatePlatformFilter(state.all);
      applyFilters();
    } catch (err) {
      console.error(err);
      grid.replaceChildren(el('p', 'ba-empty',
        'Impossible de charger les bandes-annonces. Rechargez la page dans quelques instants.'));
      countEl.textContent = '';
    }
  }
  init();
})();
