/* Outils de lecture. Les textes, le verdict et les liens de la rédaction restent dans le HTML. */
(function(){
  'use strict';
  const content = document.querySelector('.main-content .article-content');
  if (!content || document.getElementById('oc-reader')) return;
  const main = content.closest('.main-content');
  const meta = main.querySelector('.article-meta');
  const review = location.pathname.includes('/articles/reviews/');
  const warning = Array.from(content.children).find(node => node.matches('.spoiler-warning'));
  const note = content.querySelector('.note');
  const rating = note?.querySelector('h3');
  const sections = [];
  if (warning) {
    for (let node = warning.nextElementSibling; node; node = node.nextElementSibling) {
      if (node.matches('.last-review-link')) break;
      if (!node.hidden && !node.matches('script,style,.oc-global-ad')) sections.push(node);
    }
  }
  const paragraphs = Array.from(content.querySelectorAll('p,li')).filter(p =>
    !p.closest('.article-infos,.last-review-link,.article-toc,.oc-global-ad,.spoiler-warning') &&
    !(p.matches('li') && p.querySelector('p,li')));
  const words = paragraphs.reduce((n,p) => n + (p.textContent.trim().match(/\S+/g)||[]).length,0);
  if (!words && !sections.length) return;
  const make = (name,cls,value) => {
    const node = document.createElement(name);
    if (cls) node.className = cls;
    if (value) node.textContent = value;
    return node;
  };
  function button(label,title,action){
    const btn = make('button','',label);
    btn.type = 'button';
    btn.setAttribute('aria-label',title);
    btn.title = title;
    btn.addEventListener('click',action);
    return btn;
  }
  function read(key){
    try { return localStorage.getItem(key); } catch { return null; }
  }
  const moveTo = node => {
    if (!node) return;
    if (!node.hasAttribute('tabindex') && !node.matches('a,button')) node.tabIndex = -1;
    node.focus({preventScroll:true});
    node.scrollIntoView({block:'start'});
  };
  main.classList.add('oc-article');
  document.body.classList.add('oc-reading');
  const label = make('span','oc-duration',Math.max(1,Math.ceil(words/220))+' min de lecture');
  label.title = 'Estimation pour le texte complet';
  if (meta) meta.append(label);
  if (review) {
    const back = make('a','oc-review-back','← Toutes les critiques');
    back.href = '/l_oeil_critique/reviews.html';
    main.prepend(back);
  }
  if (rating && read('oc-critiques-notes')==='non') {
    const toggle = button('Voir la note','Voir la note de cette critique',() => {
      rating.hidden = !rating.hidden;
      toggle.textContent = rating.hidden ? 'Voir la note' : 'Masquer la note';
      toggle.setAttribute('aria-label',toggle.textContent+' de cette critique');
      toggle.setAttribute('aria-expanded',String(!rating.hidden));
    });
    toggle.className = 'oc-see-note';
    toggle.setAttribute('aria-expanded','false');
    rating.before(toggle);
    rating.hidden = true;
  }
  const bar = make('div','oc-reader');
  bar.id = 'oc-reader';
  const row = make('div','oc-reader-row');
  const nav = make('nav','oc-chapters');
  nav.id = 'oc-chapters';
  nav.setAttribute('aria-label','Sommaire de l’article');
  nav.hidden = true;
  const progress = make('span','oc-progress');
  progress.setAttribute('aria-hidden','true');
  bar.append(row,nav,progress);
  const intro = meta || main.querySelector('.article-title');
  if (intro) intro.after(bar);
  else content.before(bar);
  const headings = [...content.querySelectorAll('h2')].filter(h =>
    !h.closest('.last-review-link,.article-toc,.oc-global-ad,aside') && h.textContent.trim());
  const existing = content.querySelector('.article-toc');
  let locked = sections.length>0;
  let request = 0;
  const entries = [];
  function renderProgress(){
    request = 0;
    const rect = content.getBoundingClientRect();
    const top = document.getElementById('siteHeader')?.getBoundingClientRect().bottom + bar.offsetHeight || bar.offsetHeight;
    const available = Math.max(1,rect.height - window.innerHeight + top);
    const fraction = rect.bottom<=innerHeight ? 1 : Math.max(0,Math.min(1,(top-rect.top)/available));
    progress.style.transform = 'scaleX('+(locked?0:fraction)+')';
    if (nav.hidden) return;
    let active;
    entries.forEach(({heading}) => {
      if (heading.getBoundingClientRect().top<=top+40) active=heading;
    });
    entries.forEach(({heading,link}) => {
      if (heading===active) link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
  }
  function refresh(){
    if (!request) request = requestAnimationFrame(renderProgress);
  }
  function closeMenu(){
    nav.hidden = true;
    menu.setAttribute('aria-expanded','false');
  }
  const menu = button('Sommaire','Sommaire',() => {
    if (locked) { moveTo(note || warning); return; }
    if (existing) { moveTo(existing); return; }
    nav.hidden = !nav.hidden;
    menu.setAttribute('aria-expanded',String(!nav.hidden));
    refresh();
  });
  menu.className = 'oc-chapter-toggle';
  row.append(menu);
  function setMenu(){
    closeMenu();
    const title = locked ? (note?'Le verdict ↓':'L’analyse ↓') : 'Sommaire';
    menu.textContent = title;
    menu.setAttribute('aria-label',title.replace(' ↓',''));
    menu.title = menu.getAttribute('aria-label');
    menu.hidden = !locked && !existing && headings.length<2;
    if (!locked && !existing) menu.setAttribute('aria-controls',nav.id);
    else {
      menu.removeAttribute('aria-controls');
      menu.removeAttribute('aria-expanded');
    }
    // Ne jamais afficher les titres des chapitres avant le choix du lecteur.
    if (!locked && !existing && !entries.length && headings.length>1) {
      const ol = make('ol');
      headings.forEach(heading => {
        const li = make('li');
        const link = make('a','',heading.textContent.trim());
        link.setAttribute('href','#'+encodeURIComponent(heading.id));
        link.addEventListener('click',e => {
          if (e.metaKey||e.ctrlKey||e.shiftKey||e.altKey) return;
          e.preventDefault();
          closeMenu();
          if (location.hash!==link.hash) history.pushState(null,'',link.hash);
          moveTo(heading);
        });
        entries.push({heading,link});
        li.append(link);
        ol.append(li);
      });
      nav.append(ol);
    }
    refresh();
  }
  headings.forEach((h,i) => {
    if (h.id) return;
    let key = 'chapitre-'+(i+1);
    while(document.getElementById(key)) key += '-suite';
    h.id = key;
  });
  document.addEventListener('keydown',e => {
    if (!nav.hidden && e.key==='Escape') { closeMenu(); menu.focus(); }
  });
  document.addEventListener('click',e => {
    if (!nav.hidden && !bar.contains(e.target)) closeMenu();
  });
  bar.addEventListener('focusout',e => {
    if (e.relatedTarget && !bar.contains(e.relatedTarget) && !nav.hidden) closeMenu();
  });
  if (!meta) row.append(label);
  const sizes = make('div','oc-sizes');
  sizes.setAttribute('role','group');
  sizes.setAttribute('aria-label','Taille du texte');
  const sizeKey = 'oc-taille-lecture';
  const levels = ['.9375rem','','1.25rem','1.45rem'];
  const saved = read(sizeKey);
  let level = ['0','1','2','3'].includes(saved) ? Number(saved) : 1;
  function size(delta) {
    level = Math.max(0,Math.min(levels.length-1,level+delta));
    if (delta) {
      try { localStorage.setItem(sizeKey,String(level)); } catch {}
    }
    if (levels[level]) content.style.setProperty('--reading-size',levels[level]);
    else content.style.removeProperty('--reading-size');
    content.classList.toggle('oc-resized',!!levels[level]);
    less.disabled = level===0;
    more.disabled = level===levels.length-1;
    refresh();
  }
  const less = button('A−','Réduire le texte',()=>size(-1));
  const more = button('A+','Agrandir le texte',()=>size(1));
  sizes.append(less,more);
  size(0);
  const share = button('Partager','Copier le lien de l’article',async () => {
    // Ne pas inclure les paramètres de suivi de la visite.
    const url = location.origin+location.pathname;
    try {
      await navigator.clipboard.writeText(url);
      share.textContent = 'Copié ✓';
      setTimeout(()=>{share.textContent='Partager';},2100);
    } catch { window.prompt('Copier le lien de l’article',url); }
  });
  share.setAttribute('aria-live','polite');
  row.append(sizes,share);

  function destination(){
    try {
      const id = decodeURIComponent(location.hash.slice(1));
      return headings.find(h => h.id===id);
    } catch { return null; }
  }
  function follow(){
    const h = destination();
    if (h) moveTo(locked?warning:h);
  }
  if (locked) {
    const choose = button('Lire avec spoilers','Lire la suite avec spoilers',() => {
      const open = locked;
      locked = !open;
      sections.forEach(node=>{node.hidden=locked;});
      if (locked) { nav.replaceChildren(); entries.length=0; }
      choose.setAttribute('aria-expanded',String(open));
      choose.textContent = open ? 'Masquer les spoilers' : 'Lire avec spoilers';
      choose.setAttribute('aria-label',choose.textContent);
      if (locked && destination()) history.replaceState(null,'',location.pathname+location.search);
      setMenu();
      if (open && destination()) follow();
    });
    choose.className = 'oc-unlock';
    choose.setAttribute('aria-expanded','false');
    warning.append(choose);
    sections.forEach(node => {node.hidden=true;node.classList.add('oc-protected');});
  }
  setMenu();
  window.addEventListener('scroll',refresh,{passive:true});
  window.addEventListener('resize',refresh);
  window.addEventListener('hashchange',follow);
  if (window.ResizeObserver) new ResizeObserver(refresh).observe(content);
  if (location.hash) requestAnimationFrame(follow);

  // Rapprocher uniquement des critiques publiées, sans utiliser l'historique du visiteur.
  if (!review) return;
  const root = '/l_oeil_critique/';
  const keyOf = path => path.split('/').pop().replace(/\.html$/i,'');
  const current = keyOf(location.pathname);
  const series = /\/series\//i.test(location.pathname);
  const known = new Set([current,...Array.from(main.querySelectorAll('a[href]'),a=>keyOf(a.pathname))]);
  const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris'}).format(new Date());
  async function get(url){
    const res = await fetch(url);
    if (!res.ok) throw Error(res.status);
    return res.json();
  }
  function matches(item,source) {
    const people = s => (s||'').split(',').map(p=>p.trim()).filter(Boolean);
    const director = people(item.director).find(n=>people(source.director).includes(n));
    const actor = people(item.actors).find(n=>people(source.actors).includes(n));
    const genres = (item.genres||[]).filter(g=>source.genres?.includes(g));
    const seriesName = s => (s||'').split(' (saison')[0];
    const same = series && source.alias && seriesName(source.alias)===seriesName(item.alias);
    return {points:(same?20:0)+(director?12:0)+(actor?5:0)+genres.length*2,
      reason:same?'Autre saison':director?'Réalisation · '+director:actor?'Avec '+actor:genres[0]};
  }
  async function suggest(){
    const [index,details] = await Promise.all([window.ocArticles || get(root+'assets/data/articles_index.json'),get('/magazine/films-critiques.json')]);
    const now = details[current] || {};
    const picks = [];
    for (const a of index) {
      if (a.type!=='Review' || !/^\/l_oeil_critique\/articles\/reviews\/(?:films|SERIES)\/[^/?#\\]+\.html$/i.test(a.url) ||
        !/^\d{4}-\d\d-\d\d$/.test(a.date) || a.date>today || /\/series\//i.test(a.url)!==series) continue;
      const key = keyOf(a.url);
      if (known.has(key)) continue;
      const film = details[key] || {};
      const {points,reason} = matches(film,now);
      known.add(key);
      const name = film.alias || film.name || a.title.replace(/^L['’]Œil Critique\s*\|\s*/i,'');
      picks.push({url:a.url,date:a.date,name,points,reason,image:a.image?.src||a.image});
    }
    const next = picks.sort((a,b)=>b.points-a.points || b.date.localeCompare(a.date)).slice(0,2);
    if (!next.length) return;
    const block = make('aside','oc-continue');
    block.setAttribute('aria-label','Autres critiques');
    block.append(make('h2','',series?'Côté séries':'D’autres films à découvrir'));
    const list = make('div','oc-related');
    for (const choice of next){
      const link = make('a');
      link.href = choice.url;
      if (typeof choice.image==='string' && choice.image.startsWith(root+'assets/img/')) {
        const img = make('img');
        img.loading = 'lazy';
        img.alt = '';
        img.addEventListener('error',()=>img.remove(),{once:true});
        img.src = choice.image;
        link.append(img);
      }
      const text = make('span');
      text.append(make('small','',choice.reason || 'Dans les archives'), make('strong','',choice.name+' →'));
      link.append(text);
      list.append(link);
    }
    block.append(list);
    main.append(block);
  }
  suggest().catch(()=>{}); // L'article reste utilisable même si l'index n'est pas disponible.
})();
