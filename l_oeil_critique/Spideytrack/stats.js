/* Observatoire SpideyTrack — interface du lot 2. Aucun accès en écriture à la base. */
(() => {
  'use strict';
  const keys = ['tom', 'andrew', 'tobey'];
  const names = { tom: 'Tom Holland', andrew: 'Andrew Garfield', tobey: 'Tobey Maguire' };
  const val = (c) => Number(c.weighted ?? (c.exact || 0) + (c.partial || 0) / 2);
  const pad = (n) => String(n).padStart(2, '0');
  const fmt = (v, digits = 2) => v.toFixed(digits).replace('.', ',');
  const score = (v) => String(v).replace('.', ',');
  const dateFmt = new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const date = (d) => dateFmt.format(new Date(d));
  const months = Array.from({ length: 12 }, (_, i) =>
    new Date(2026, i, 1).toLocaleString('fr-FR', { month: 'long' }),
  );
  const icon = (key) => {
    const paths = {
      random: 'M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3-2 4-4m4-5c1-2 2-3 4-3h3m-3-3 3 3-3 3',
      csv: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
      image: 'M3 4h18v16H3zM3 17l6-6 4 4 3-3 5 5M15 8h.1',
      share:
        'M8 11l8-5M8 13l8 5M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
      arrow: 'M4 12h16m-6-6 6 6-6 6',
      cup: 'M7 3h10v5c0 9-10 9-10 0zM7 5H3c0 4 1 6 5 6m9-6h4c0 4-1 6-5 6m-4 4v5m-4 1h8',
      clock: 'M3 5v5h5M3 10a9 9 0 1 1 2 8M12 7v5l3 2',
      cal: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16',
    };
    return (
      '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
      paths[key] +
      '"/></svg>'
    );
  };
  function metrics(rows, k) {
    let wins = 0,
      total = 0,
      sum = 0,
      streak = 0,
      best = 0,
      drought = 0,
      maxDrought = 0,
      last = null,
      record = null;
    for (const r of [...rows].sort((a, b) => a.date.localeCompare(b.date))) {
      const c = r.chars[k];
      if (!c) {
        streak = 0;
        drought = 0;
        continue;
      }
      total++;
      sum += val(c);
      if (!record || val(c) > val(record.chars[k])) record = r;
      if (c.result === true) {
        wins++;
        last = r.date;
        best = Math.max(best, ++streak);
        drought = 0;
      } else {
        streak = 0;
        maxDrought = Math.max(maxDrought, ++drought);
      }
    }
    return { wins, total, avg: total ? sum / total : 0, best, streak, maxDrought, last, record };
  }

  function trend(rows, k) {
    const values = rows
      .filter((r) => r.chars[k])
      .slice(-24)
      .map((r) => val(r.chars[k]));
    if (values.length < 2) return '';
    const dots = values.map((v, i) => [2 + (134 * i) / (values.length - 1), 44 - v * 5.7]);
    const line = dots.map((p) => p.join(',')).join(' ');
    const title = 'Les ' + values.length + ' derniers scores de la sélection';
    return `<svg class="st-trend" role="img" aria-label="${title}" viewBox="0 0 140 48">
      <title>${title}</title><defs><linearGradient id="st-fill-${k}" x2="0" y2="100%">
      <stop stop-color="currentColor" stop-opacity=".36"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/>
      </linearGradient></defs>
      <polygon points="2,48 ${line} 136,48" fill="url(#st-fill-${k})"/>
      <polyline points="${line}" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round"/>
      <circle cx="136" cy="${dots.at(-1)[1]}" r="3" fill="currentColor"/></svg>`;
  }
  function card(rows, k) {
    const s = metrics(rows, k);
    const line = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
    return `<article class="st-person st-${k}">
      <div class="st-line"><h4>${names[k]}</h4><span class="st-wins">${icon('cup')}${s.wins} victoire${s.wins > 1 ? 's' : ''}</span></div>
      <div class="st-line st-score">
        <div><span>Moyenne</span><b>${s.total ? fmt(s.avg) : '—'}</b> / 7</div>${trend(rows, k)}
      </div>
      <dl>
        ${line('Résultats', s.total)}
        ${line('Série actuelle / record', s.streak + ' / ' + s.best)}
        ${line('Plus longue disette', s.maxDrought + ' jour' + (s.maxDrought > 1 ? 's' : ''))}
        ${line('Dernière victoire', s.last ? date(s.last) : 'Aucune')}
      </dl>
      ${s.record ? `<button type="button" class="st-record" data-date="${s.record.date}" data-key="${k}" aria-label="Record de ${names[k]} le ${date(s.record.date)}">Record <b>${score(val(s.record.chars[k]))} / 7</b>${icon('arrow')}</button>` : ''}
    </article>`;
  }
  function duel(rows, a, b) {
    let aw = 0,
      bw = 0,
      tie = 0;
    for (const r of rows) {
      if (!r.chars[a] || !r.chars[b]) continue;
      const diff = val(r.chars[a]) - val(r.chars[b]);
      if (diff > 0) aw++;
      else if (diff < 0) bw++;
      else tie++;
    }
    const bar = (k, n) => (n ? `<i class="st-${k}" style="flex:${n}"></i>` : '');
    return `<div class="st-match">
      <div class="st-pair"><span class="st-${a}">${names[a]} <b>${aw}</b></span>
        <span>${tie} égalité${tie > 1 ? 's' : ''}</span>
        <span class="st-${b}"><b>${bw}</b> ${names[b]}</span></div>
      <div class="st-bar" aria-hidden="true">${bar(a, aw) + bar('tie', tie) + bar(b, bw)}</div>
    </div>`;
  }

  // Les semaines commencent le lundi, y compris les années bissextiles.
  function heatmap(map, year, k, compact) {
    const parts = [];
    const step = compact ? 3 : 12;
    for (let start = 0; start < 12; start += step) {
      const first = Date.UTC(year, start, 1),
        end = Date.UTC(year, start + step, 1);
      const offset = (new Date(first).getUTCDay() + 6) % 7;
      const cols = Math.ceil(((end - first) / 86400000 + offset) / 7);
      let labels = '',
        cells = '';
      for (let t = first, i = offset; t < end; t += 86400000, i++) {
        const d = new Date(t),
          iso = d.toISOString().slice(0, 10),
          col = 1 + Math.floor(i / 7);
        if (d.getUTCDate() === 1)
          labels += `<span style="grid-column:${col}">${['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][d.getUTCMonth()]}</span>`;
        const r = map.get(iso);
        const scores = (k === 'all' ? keys : [k])
          .map((id) => r?.chars[id])
          .filter(Boolean)
          .map(val);
        const v = scores.length ? scores.reduce((s, n) => s + n, 0) / scores.length : null;
        const level = v === null ? 'none' : Math.max(0, Math.min(4, Math.floor(v / 1.5)));
        const desc = date(iso) + ' · ' + (v === null ? 'Aucun score' : fmt(v) + ' / 7');
        cells += `<button type="button" class="st-cell st-level-${level}" style="grid-column:${col};grid-row:${(i % 7) + 1}"
          aria-label="${desc}" title="${desc}" ${r ? 'data-date="' + iso + '" tabindex="-1"' : 'disabled'}></button>`;
      }
      parts.push(`<div class="st-quarter" style="--cols:${cols}"><div class="st-months">${labels}</div>
        <div class="st-days" aria-hidden="true"><span>Lun</span><span>Mer</span><span>Ven</span><span>Dim</span></div>
        <div class="st-heat">${cells}</div></div>`);
    }
    return parts.join('');
  }

  function init(data) {
    const root = document.querySelector('#st-stats');
    if (!root) return;
    const rows = data
      .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.date) && Number.isFinite(Date.parse(r.date)))
      .sort((a, b) => a.date.localeCompare(b.date));
    if (!rows.length) {
      root.textContent = 'Aucune donnée disponible.';
      return;
    }
    const years = [...new Set(rows.map((r) => r.date.slice(0, 4)))].reverse();
    const map = new Map(rows.map((r) => [r.date, r]));
    const actions = [
      ['random', 'Jour aléatoire'],
      ['share', 'Partager'],
      ['csv', 'Export CSV'],
      ['image', 'Visuel PNG'],
    ];
    const people = keys.map((k) => `<option value="${k}">${names[k]}</option>`).join('');
    root.innerHTML = `
      <div class="st-date">${icon('cal')} Dernier rapport · ${date(rows.at(-1).date)}</div>
      <div class="st-tools">
        <div class="st-filters">
          <label>Année<select id="st-year">${years.map((y) => '<option>' + y + '</option>').join('')}<option value="all">Toutes</option></select></label>
          <label>Mois<select id="st-month"><option value="">Tous</option>${months.map((m, i) => `<option value="${pad(i + 1)}">${m}</option>`).join('')}</select></label>
        </div>
        <div class="st-actions">${actions.map(([key, label]) => `<button type="button" data-action="${key}">${icon(key)}${label}</button>`).join('')}</div>
      </div>
      <p id="st-message" role="status"></p>
      <div id="st-output"></div>
      <section class="st-box st-map">
        <div class="st-line"><h3 id="st-map-title"></h3>
        <select id="st-char" aria-label="Personnage de la carte"><option value="all">Tous les acteurs</option>${people}</select></div>
        <div class="st-map-body" role="group" aria-label="Scores par date. Flèches pour naviguer, Entrée pour ouvrir."></div>
        <div class="st-scale"><span id="st-hint" aria-live="polite"></span>
          <div>0 ${[0, 1, 2, 3, 4].map((i) => '<i class="st-level-' + i + '"></i>').join('')} 7 <i class="st-level-none"></i> Absence</div></div>
      </section>
      <div id="st-history"></div>`;
    const $ = (s) => root.querySelector(s);
    const narrow = window.matchMedia('(max-width: 800px)');
    let filtered = [],
      period = '';
    const mapBody = $('.st-map-body');
    const hint = 'Sélectionne un jour pour ouvrir son archive.';
    function drawMap() {
      const y = $('#st-year').value;
      const year = y === 'all' ? years[0] : y;
      $('#st-map-title').textContent = 'Carte annuelle · ' + year;
      mapBody.innerHTML = heatmap(map, +year, $('#st-char').value, narrow.matches);
      const latest = Array.from(mapBody.querySelectorAll('[data-date]')).at(-1);
      if (latest) latest.tabIndex = 0;
      $('#st-hint').textContent = hint;
    }
    function render() {
      const y = $('#st-year').value,
        m = $('#st-month').value;
      filtered = rows.filter(
        (r) => (y === 'all' || r.date.startsWith(y)) && (!m || r.date.slice(5, 7) === m),
      );
      const wins = filtered.filter((r) => keys.some((k) => r.chars[k]?.result === true)).reverse();
      period = (m ? months[+m - 1] + ' ' : '') + (y === 'all' ? 'toutes années' : y);
      const n = filtered.length,
        w = wins.length;
      $('#st-message').textContent = '';
      root.querySelectorAll('[data-action]:not([data-action="share"])').forEach((b) => (b.disabled = !n));
      $('#st-output').innerHTML = `<div class="st-line st-summary"><h3>Bilan · ${period}</h3>
        <p role="status">${n} journée${n > 1 ? 's' : ''} <span>·</span> ${w} journée${w > 1 ? 's' : ''} avec victoire</p></div>
        ${
          n
            ? `<div class="st-grid">${keys.map((k) => card(filtered, k)).join('')}</div>
        <section class="st-box st-duels"><div class="st-line"><h3>Duels</h3><span>Jours avec le meilleur score</span></div>
        ${duel(filtered, 'tom', 'andrew') + duel(filtered, 'tom', 'tobey') + duel(filtered, 'andrew', 'tobey')}</section>`
            : '<p class="st-box">Aucun résultat sur cette période.</p>'
        }`;
      const now = new Date();
      const prev = now.getFullYear() - 1 + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
      const entry = (iso, title) =>
        `<button type="button" data-date="${iso}"><span>${title}</span> <time datetime="${iso}">${date(iso)}</time>${icon('arrow')}</button>`;
      $('#st-history').innerHTML = `<section class="st-box"><h3>${icon('cup')}Panthéon</h3>
        <div class="st-list">${
          wins
            .map((r) =>
              entry(
                r.date,
                keys
                  .filter((k) => r.chars[k]?.result === true)
                  .map((k) => names[k])
                  .join(' · '),
              ),
            )
            .join('') || '<p>Aucune victoire sur cette période.</p>'
        }</div></section>
        <section class="st-box"><h3>${icon('clock')}Machine temporelle</h3>
        <div class="st-list">${map.has(prev) ? entry(prev, 'Il y a un an') : '<p>Aucune archive à cette date l’an dernier.</p>'}</div></section>`;
    }
    root.onchange = (e) => {
      if (e.target.id !== 'st-char') render();
      if (e.target.id !== 'st-month') drawMap();
    };
    if (root._stCleanup) root._stCleanup();
    narrow.addEventListener('change', drawMap);
    root._stCleanup = () => narrow.removeEventListener('change', drawMap);
    const show = (e) => {
      if (e.target.title) $('#st-hint').textContent = e.target.title;
    };
    mapBody.onpointerover = mapBody.onfocusin = show;
    mapBody.onpointerleave = mapBody.onfocusout = () => {
      $('#st-hint').textContent = hint;
    };
    mapBody.onkeydown = (e) => {
      const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[e.key];
      if (!step || !e.target.dataset.date) return;
      e.preventDefault();
      const cells = Array.from(mapBody.querySelectorAll('button'));
      let i = cells.indexOf(e.target) + step;
      while (cells[i]?.disabled) i += step;
      if (cells[i]) {
        e.target.tabIndex = -1;
        cells[i].tabIndex = 0;
        cells[i].focus();
      }
    };
    const download = (blob, name) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    root.onclick = async (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      const a = b.dataset.action;
      const iso =
        b.dataset.date || (a === 'random' && filtered[Math.floor(Math.random() * filtered.length)]?.date);
      if (iso) {
        window.SpideyCalendar?.jumpTo(iso, b.dataset.key);
        return;
      }
      if (a === 'csv') {
        const lines = ['date,jour,personnage,victoire,exacts,partiels,score'];
        for (const r of filtered)
          for (const k of keys) {
            const c = r.chars[k];
            if (c) lines.push([r.date, r.day, k, c.result, c.exact, c.partial, val(c)].join(','));
          }
        download(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }), 'spideytrack.csv');
      }
      if (a === 'share') {
        try {
          if (navigator.share) await navigator.share({ title: 'SpideyTrack', url: location.href });
          else await navigator.clipboard.writeText(location.href);
          $('#st-message').textContent = navigator.share ? 'Lien partagé.' : 'Lien copié.';
        } catch (err) {
          $('#st-message').textContent = err.name === 'AbortError' ? '' : 'Partage indisponible.';
        }
      }
      if (a === 'image') {
        const canvas = document.createElement('canvas');
        canvas.width = 1080;
        canvas.height = 600;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#0c1019';
        ctx.fillRect(0, 0, 1080, 600);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 54px sans-serif';
        ctx.fillText('SPIDEYTRACK', 52, 86);
        ctx.font = '30px sans-serif';
        ctx.fillText('Bilan · ' + period + '   /   ' + filtered.length + ' j.', 52, 142);
        keys.forEach((k, i) => {
          const s = metrics(filtered, k),
            y = 200 + i * 116;
          ctx.fillStyle = getComputedStyle($('.st-person.st-' + k))
            .getPropertyValue('--actor')
            .trim();
          ctx.fillRect(54, y, 7, 78);
          ctx.font = 'bold 34px sans-serif';
          ctx.fillText(names[k], 85, y + 50);
          ctx.fillStyle = '#fff';
          ctx.font = '30px sans-serif';
          ctx.fillText(s.wins + ' victoire' + (s.wins > 1 ? 's' : ''), 480, y + 50);
          ctx.fillText(s.total ? fmt(s.avg) + ' / 7' : '—', 830, y + 50);
        });
        canvas.toBlob((b) => {
          if (b) download(b, 'spideytrack.png');
        });
      }
    };
    render();
    drawMap();
  }
  window.SpideyStats = { init, metrics };
})();
