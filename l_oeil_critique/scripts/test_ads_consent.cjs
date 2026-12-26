// node --test l_oeil_critique/scripts/test_ads_consent.cjs
// Le script réel s'exécute sans réseau, sans cookies et sans compte AdSense.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../assets/js/ads.js'), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));

function consent(overrides = {}) {
  return {
    gdprApplies: true, cmpStatus: 'loaded', eventStatus: 'useractioncomplete',
    tcString: 'simulated',
    vendor: {consents: {755: true}, legitimateInterests: {755: true}},
    purpose: {consents: {1: true, 3: true, 4: true},
              legitimateInterests: {2: true, 7: true, 9: true, 10: true}},
    ...overrides
  };
}

function page({pathname = '/l_oeil_critique/pages/critique-films.html',
               hostname = 'site.invalid', search = '', existing = false,
               channels = [], immediate = false} = {}) {
  const events = {}, scripts = [], boxes = [], intersections = [], mutations = [], signals = [];
  let onConsent, reopened = 0, subscriptions = 0;
  function element() {
    return {
      dataset: {}, style: {}, children: [], isConnected: true,
      append(child) { this.children.push(child); },
      remove() { this.isConnected = false; },
      setAttribute() {}, closest() { return null; }, getClientRects() { return [1]; },
      getBoundingClientRect() { return {bottom: 900}; },
      after(child) { boxes.push(child); },
      addEventListener(type, cb) { this[type] = cb; }
    };
  }
  const main = element(), footer = element();
  main.parentElement = element();
  const document = {
    body: element(), head: {append: s => scripts.push(s)}, readyState: 'loading',
    createElement: element, addEventListener: (type, cb) => { events[type] = cb; },
    getElementById: id => footer.children.find(e => e.id === id),
    querySelector(s) {
      if (s === 'main' || s === '.cal-data-note') return main;
      if (s.startsWith('footer')) return footer;
      if (s.includes('.oc-global-ad')) return boxes.find(b => b.isConnected);
      return null;
    }
  };
  function observer(list) {
    return class {
      constructor(cb) { this.fire = cb; list.push(this); }
      observe() {}
      disconnect() { this.stopped = true; }
    };
  }
  function tcf(command, version, cb) {
    assert.equal(command, 'addEventListener');
    assert.equal(version, 2);
    subscriptions++;
    onConsent = cb;
  }
  const win = {
    document, location: {pathname, hostname, search}, URLSearchParams, Event,
    frames: {}, scrollY: 0, matchMedia: () => ({matches: false}),
    addEventListener: (type, cb) => { events[type] = cb; },
    dispatchEvent(event) {
      if (event.type === 'oc:ads-consent') signals.push(this.ocAdsConsent);
      events[event.type]?.(event);
    },
    MutationObserver: observer(mutations),
    BroadcastChannel: class {
      constructor() { channels.push(this); }
      postMessage(data) { for (const c of channels) if (c !== this) c.onmessage({data}); }
    }
  };
  if (!immediate) win.IntersectionObserver = observer(intersections);
  if (existing) win.__tcfapi = tcf;
  win.window = win;
  vm.runInNewContext(source, win);
  events.DOMContentLoaded?.();
  return {
    win, scripts, boxes, intersections, mutations, footer, signals,
    get ads() { return scripts.filter(s => s.src.includes('adsbygoogle.js')); },
    get pushes() { return win.adsbygoogle?.length || 0; },
    get local() { return boxes.filter(b => b.isConnected && !b.hidden && b.dataset.mode === 'local').length; },
    get google() { return boxes.filter(b => b.isConnected && b.dataset.mode === 'google').length; },
    get reopened() { return reopened; },
    ready() {
      win.__tcfapi = tcf;
      win.googlefc.showRevocationMessage = () => { reopened++; };
      scripts[0]?.onload();
      for (const item of win.googlefc.callbackQueue) {
        item.CONSENT_API_READY?.();
        item.CONSENT_DATA_READY?.();
      }
      assert.equal(subscriptions, 1);
    },
    emit: (data, ok = true) => onConsent(data, ok),
    reveal: (i = 0) => intersections[i].fire([{isIntersecting: true}])
  };
}

test('CMP seule au départ, aucune autorisation implicite ou insuffisante', () => {
  const p = page();
  assert.equal(p.scripts.length, 1);
  assert.ok(/^https:\/\/fundingchoicesmessages\.google\.com\/i\/pub-\d+\?ers=1$/.test(p.scripts[0].src));
  assert.equal(p.win.ocAdsConsent, false);
  p.win.ocAdsConsent = true;
  p.win.dispatchEvent(new Event('oc:ads-consent'));
  assert.equal(p.google, 0);
  assert.equal(p.local, 1);
  p.ready();
  p.emit(consent(), false);
  p.emit(null);
  for (const change of [{eventStatus:'cmpuishown'}, {cmpStatus:'error'}, {gdprApplies:false},
    {gdprApplies:undefined}, {tcString:''}, {vendor:{}}, {purpose:{}},
    {vendor:{consents:{755:false}}}, {purpose:{consents:{1:true,3:true,4:true}}}]) {
    p.emit(consent(change));
    assert.equal(p.win.ocAdsConsent, false);
  }
  assert.equal(p.boxes.length, 1);
  assert.equal(p.local, 1);
  assert.equal(p.ads.length, 0);
});

test('accord déjà enregistré ou tardif, aucun doublon, retrait via le pied de page', async () => {
  const p = page();
  p.ready();
  p.emit(consent({eventStatus:'tcloaded'}));
  p.emit(consent());
  assert.equal(p.local, 1);
  assert.equal(p.ads.length, 0);
  p.reveal();
  p.reveal();
  assert.equal(p.ads.length, 1);
  p.ads[0].onload();
  await flush();
  assert.equal(p.pushes, 1);
  assert.equal(p.google, 1);
  p.footer.children[0].click();
  assert.equal(p.reopened, 1);
  assert.equal(p.google, 0);
  assert.equal(p.local, 1);
  assert.equal(p.win.ocAdsConsent, false);
  assert.ok(p.mutations[0].stopped);
});

test('retrait avant visibilité, y compris une notification déjà en file', () => {
  const p = page({existing:true});
  assert.equal(p.scripts.length, 0);
  p.emit(consent());
  p.emit(consent({vendor:{consents:{755:false}}}));
  assert.ok(p.intersections[0].stopped);
  p.reveal();
  assert.equal(p.google, 0);
  assert.equal(p.local, 1);
  assert.equal(p.ads.length, 0);
});

test('retrait en cours de chargement, nouvel accord, anciens callbacks ignorés', async () => {
  const p = page();
  p.ready();
  p.emit(consent());
  p.reveal();
  p.emit(consent({eventStatus:'cmpuishown'}));
  p.emit(consent());
  p.ads[0].onload();
  await flush();
  assert.equal(p.pushes, 0);
  assert.equal(p.local, 1);
  p.reveal(1);
  await flush();
  assert.equal(p.ads.length, 1);
  assert.equal(p.pushes, 1);
});

test('retrait dans un autre onglet et retrait explicite pendant le chargement', async () => {
  const channels = [];
  const a = page({channels, immediate:true}), b = page({channels, immediate:true});
  a.ready(); b.ready();
  a.emit(consent()); b.emit(consent());
  a.footer.children[0].click();
  for (const p of [a,b]) {
    assert.deepEqual(p.signals, [true, false]);
    p.ads[0].onload();
    await flush();
    assert.equal(p.pushes, 0);
    assert.equal(p.google, 0);
    assert.equal(p.local, 1);
  }
  b.emit(consent());
  b.win.ocAdsConsent = false;
  b.win.dispatchEvent(new Event('oc:ads-consent'));
  await flush();
  assert.equal(b.pushes, 0);
  assert.equal(b.local, 1);
});

test('refus explicite depuis un autre onglet sans emplacement actif', () => {
  const channels = [];
  const a = page({channels}), b = page({channels});
  a.ready(); b.ready();
  a.emit(consent());
  b.emit(consent({vendor:{consents:{755:false}}}));
  assert.equal(a.local, 1);
  assert.deepEqual(a.signals, [true, false]);
  assert.deepEqual(b.signals, [false]);
});

test('CMP ou script publicitaire indisponible', async () => {
  const p = page();
  p.scripts[0].onerror();
  assert.equal(p.google, 0);
  assert.equal(p.local, 1);
  assert.equal(p.ads.length, 0);
  const a = page({immediate:true,existing:true});
  a.emit(consent());
  a.ads[0].onerror();
  await flush();
  assert.equal(a.local, 1);
  assert.equal(a.pushes, 0);
});

test('aucun chargement sur localhost, sur les pages exclues ou avec noads', () => {
  for (const opts of [{hostname:'127.0.0.1'}, {hostname:'localhost'}, {search:'?noads'},
    {pathname:'/SpideyTrack/'}, {pathname:'/contact.html'}, {pathname:'/mentions.html'},
    {pathname:'/devine-le-film.html'}, {pathname:'/politique-de-confidentialité.html'}]) {
    assert.equal(page(opts).scripts.length, 0);
  }
});

test('annonces de base si la personnalisation est refusée, mais jamais sans la finalité 1', async () => {
  const p = page({existing:true, immediate:true});
  const data = consent();
  data.purpose.consents = {1:false, 3:true, 4:true};
  p.emit(data);
  assert.equal(p.ads.length, 0);
  data.purpose.consents = {1:true, 3:false, 4:false};
  p.emit(data);
  assert.equal(p.google, 1);
  p.ads[0].onload();
  await flush();
  assert.equal(p.pushes, 1);
  const ins = p.boxes[0].children.at(-1);
  ins.dataset.adStatus = 'unfilled';
  p.mutations[0].fire();
  assert.equal(p.google, 0);
  assert.equal(p.local, 1);
  assert.ok(!ins.isConnected);
  assert.ok(p.mutations[0].stopped);
});

test('URL Netlify, encadré sans appel AdSense et sans lien vers soi', () => {
  for (const pathname of ['/', '/l_oeil_critique/pages/calendrier', '/l_oeil_critique/reviews',
    '/l_oeil_critique/bande-annonces/', '/l_oeil_critique/bande-annonces.html']) {
    const p = page({pathname});
    assert.equal(p.local, 1);
    assert.equal(p.ads.length, 0);
    assert.notEqual(p.boxes[0].children[1].href.slice(0,-5), pathname.replace(/\/$/,'').replace(/\.html$/,''));
  }
});

test('préférences accessibles si la fonction de retrait arrive après le signal TCF', () => {
  const p = page({existing:true});
  p.emit(consent({eventStatus:'tcloaded'}));
  assert.equal(p.footer.children.length, 1);
  assert.equal(p.footer.children[0].textContent, 'Préférences publicitaires');
  p.ready();
  assert.equal(p.footer.children.length, 1);
  p.footer.children[0].click();
  assert.equal(p.reopened, 1);
  assert.equal(p.win.ocAdsConsent, false);
  assert.equal(p.local, 1);
});

test('un refus ne laisse ni publicité externe ni observateur actif', () => {
  const p = page({existing:true, immediate:true});
  p.emit(consent());
  const ad = p.boxes[0].children.at(-1);
  p.emit(consent({vendor:{consents:{755:false}}}));
  assert.equal(p.local, 1);
  assert.ok(!ad.isConnected);
  assert.equal(p.boxes.length, 1);
  assert.ok(p.mutations[0].stopped);
});
