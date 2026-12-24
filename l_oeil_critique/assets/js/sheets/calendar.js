// ============================================================
//   CALENDRIER SORTIES — v43.3 (Optimisé + Enrichissement Complet + API) — DOUBLONS v2
//   Améliorations v43.3 :
//   • Indexation unique de la grille & lecture ciblée des RichTextValues
//   • Enrichissement 🖼️ AFFICHES étendu aux Films (TMDB) & Animés (AniList)
//   • Dédoublonnage normalisé (accents gérés) & factorisation Mediastack/YouTube
//   • Correction CSS box-sizing sur les vues publiques
//   • Détection unifiée des doublons : ID TMDB, titres alternatifs, garde-fous suites/remakes
//   • Dates France : remplacement des dates US par la sortie française officielle TMDB
//   • Réparation de _trouverDoublonCalendrier_ manquant dans la version transmise
// ============================================================

const MOIS_NOMS = [
  "Janvier","Février","Mars","Avril","Mai","Juin",
  "Juillet","Août","Septembre","Octobre","Novembre","Décembre"
];

const CATEGORIES = ["🎬 Films","📺 Séries","🎮 Jeux","🍿 Animés","🎪 Événements","📦 Autre","🎵 Music"];
const CATEGORIE_LEGACY_FILMS_SERIES = "🎬 Films/Séries";

const PLATEFORMES = [
  "🎥 Cinéma", "📺 Netflix", "🟦 Prime Video", "✨ Disney+", "📡 Canal+",
  "🍎 Apple TV+", "🟣 Max", "🍥 Crunchyroll", "🎌 ADN", "🇯🇵 Wakanim",
  "📻 Molotov", "🌐 Pluto TV", "🎞️ OCS", "⭐ Paramount+", "📺 Twitch", "▶️ YouTube",
  "🎮 PlayStation", "🎮 PS5", "🎮 PS4", "🎮 Xbox", "🎮 Xbox Series", "🎮 Xbox One",
  "🎮 Switch", "🎮 PC", "🎮 PC / Steam", "🌀 Autre streaming", "📦 Non précisé"
];

const YEARS = [2026, 2027, 2028, 2029];
const SAISONS = ["Hiver","Printemps","Été","Automne"];
const SAISON_ORDRE = { "Hiver": 0, "Printemps": 1, "Été": 2, "Automne": 3 };

const MIN_LIGNES_PAR_MOIS = 5;
const MARGE_LIGNES_VIDES  = 3;
const LIGNES_INDETERMINE  = 15;

const OFF_JOUR        = 0;
const OFF_TITRE       = 1;
const OFF_CAT         = 2;
const OFF_PLATEFORME  = 3;
const OFF_LIEN        = 4;
const OFF_STATUT      = 5;

const COLS_PAR_MOIS   = 6;
const BLOC_WIDTH      = 7;
const GRID_COLS       = 2;
const GRID_ROWS       = 6;
const GRID_GAP_ROWS   = 1;

const GAP_AVANT_INDET = 1;
const LARGEUR_GRILLE  = GRID_COLS * BLOC_WIDTH - 1;
const HEADER_ROWS     = 5;
const GRID_START_ROW  = HEADER_ROWS + 2;

const PALETTE_MOIS = [
  "#26354A", "#315B73", "#356B63", "#477A68", "#62816A", "#7A7263",
  "#8A645A", "#9A7155", "#685B78", "#765F86", "#41485C", "#8A3F4B"
];

const COULEUR_ANNEE = { 2026: "#182433", 2027: "#243A38", 2028: "#3A2635", 2029: "#332A45" };
const COULEUR_INDETERMINE = "#59636E";

const NOM_FEUILLE                  = "📅 CALENDRIER 2026-2029";
const NOM_FEUILLE_CORBEILLE        = "🗑️ CORBEILLE";
const NOM_FEUILLE_JOURNAL_AMIS     = "🧾 JOURNAL AMIS";
const NOM_FEUILLE_DASHBOARD        = "📋 TABLEAU DE BORD";
const NOM_FEUILLE_EN_ATTENTE       = "⏳ À VALIDER";
const NOM_FEUILLE_WATCHLIST        = "🔭 À SURVEILLER";
const NOM_FEUILLE_AFFICHES         = "🖼️ AFFICHES";
const NOM_FEUILLE_AGENDA           = "🗓️ AGENDA";
const NOM_CALENDRIER_GOOGLE        = "🎬 Sorties — L'Œil Critique";

const PROP_KEY_TMDB                = "TMDB_API_KEY";
const PROP_KEY_IGDB_CLIENT_ID      = "IGDB_CLIENT_ID";
const PROP_KEY_IGDB_CLIENT_SECRET  = "IGDB_CLIENT_SECRET";
const PROP_KEY_IGDB_TOKEN          = "IGDB_ACCESS_TOKEN";
const PROP_KEY_IGDB_TOKEN_EXPIRE   = "IGDB_TOKEN_EXPIRE";
const PROP_KEY_MEDIASTACK          = "MEDIASTACK_API_KEY";
const PROP_KEY_YOUTUBE             = "YOUTUBE_API_KEY";
const PROP_KEY_GEMINI              = "GEMINI_API_KEY";
const PROP_KEY_GEMINI_MODELE       = "GEMINI_MODEL";
const MODELE_GEMINI_DEFAUT         = "gemini-2.5-flash";
const MODELE_GEMINI_FALLBACK       = "gemini-3.5-flash-lite";
const MODELE_GEMINI_SECOURS        = "gemini-flash-latest";
const PROP_KEY_CODE_AMIS           = "CODE_ACCES_AMIS";
const PROP_KEY_API_TOKEN           = "API_TOKEN";
const PROP_KEY_RECENTS             = "AJOUTS_RECENTS";
const PROP_KEY_HIGHLIGHTS          = "HIGHLIGHTS_PRECEDENTS";
const NB_RECENTS_MAX               = 6;
const MAX_PROPOSITIONS_PAR_HEURE   = 30;
const MAX_ENTREES_GENERATEUR     = 120;

const FUSEAU_FR = "Europe/Paris";
const JOURS_FR_LONG  = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
const JOURS_FR_COURT = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];

const CACHE_KEY_JSON = "calendrier_json_v10";
const CACHE_KEY_PAGE = "calendrier_page_v3";
const CACHE_TTL_SECONDS = 1800;


function _anilistAutoriseCalendrier_() {
  // Désactivé volontairement : ce calendrier inclut un suivi anime et peut être concurrent.
  // Ne réactiver qu'après autorisation écrite explicite d'AniList.
  return false;
}

function diagnostiquerAPIs() {
  const props = PropertiesService.getScriptProperties();
  const lignes = [];

  // 1. Drapeaux & clés
  const tmdb = props.getProperty(PROP_KEY_TMDB) || "";
  const tmdbLic = props.getProperty("TMDB_COMMERCIAL_LICENSED");
  const igdbId = props.getProperty(PROP_KEY_IGDB_CLIENT_ID) || "";
  const igdbSec = props.getProperty(PROP_KEY_IGDB_CLIENT_SECRET) || "";
  const mediaKey = props.getProperty(PROP_KEY_MEDIASTACK) || "";
  const ytKey = props.getProperty(PROP_KEY_YOUTUBE) || "";

  lignes.push(`AniList autorisé : ${_anilistAutoriseCalendrier_()}`);
  lignes.push(`TMDB_COMMERCIAL_LICENSED : ${tmdbLic}`);
  lignes.push(`TMDB clé : ${tmdb ? (tmdb.startsWith("eyJ") ? "⚠️ Token v4 détecté (il faut la clé v3 !)" : `OK (${tmdb.length} car.)`) : "MANQUANTE"}`);

  // 2. Test TMDB
  if (tmdb) {
    try {
      const r = UrlFetchApp.fetch(`https://api.themoviedb.org/3/search/movie?api_key=${encodeURIComponent(tmdb)}&language=fr-FR&query=Dune`, { muteHttpExceptions: true });
      lignes.push(`Test TMDB HTTP : ${r.getResponseCode()}${r.getResponseCode() !== 200 ? " -> " + r.getContentText().slice(0, 120) : ""}`);
    } catch (e) { lignes.push(`Test TMDB erreur : ${e.message}`); }
  }

  // 3. Test IGDB
  if (igdbId && igdbSec) {
    try {
      const tokResp = UrlFetchApp.fetch(`https://id.twitch.tv/oauth2/token?client_id=${encodeURIComponent(igdbId)}&client_secret=${encodeURIComponent(igdbSec)}&grant_type=client_credentials`, { method: "post", muteHttpExceptions: true });
      lignes.push(`Test IGDB OAuth HTTP : ${tokResp.getResponseCode()}`);
      if (tokResp.getResponseCode() === 200) {
        const tok = JSON.parse(tokResp.getContentText()).access_token;
        const gResp = UrlFetchApp.fetch("https://api.igdb.com/v4/games", {
          method: "post",
          contentType: "text/plain",
          headers: { "Client-ID": igdbId, "Authorization": `Bearer ${tok}` },
          payload: 'search "Zelda"; fields name,cover.image_id; limit 1;',
          muteHttpExceptions: true
        });
        lignes.push(`Test IGDB Games HTTP : ${gResp.getResponseCode()}${gResp.getResponseCode() !== 200 ? " -> " + gResp.getContentText().slice(0, 120) : ""}`);
      } else {
        lignes.push(`  Détail Twitch : ${tokResp.getContentText().slice(0, 120)}`);
      }
    } catch (e) { lignes.push(`Test IGDB erreur : ${e.message}`); }
  } else {
    lignes.push("IGDB clés : MANQUANTES");
  }

  // 4. Test YouTube
  if (ytKey) {
    try {
      const r = UrlFetchApp.fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&q=Dune+trailer&type=video&maxResults=1&key=${encodeURIComponent(ytKey)}`, { muteHttpExceptions: true });
      lignes.push(`Test YouTube HTTP : ${r.getResponseCode()}${r.getResponseCode() !== 200 ? " -> " + r.getContentText().slice(0, 120) : ""}`);
    } catch (e) { lignes.push(`Test YouTube erreur : ${e.message}`); }
  } else {
    lignes.push("YouTube clé : MANQUANTE");
  }

  // 5. Test Mediastack (endpoint v1)
  if (mediaKey) {
    try {
      const r = UrlFetchApp.fetch(`https://api.apilayer.net/mediastack/v1/news?access_key=${encodeURIComponent(mediaKey)}&languages=fr&limit=1`, { headers: { "apikey": mediaKey }, muteHttpExceptions: true });
      lignes.push(`Test Mediastack (apilayer v1) HTTP : ${r.getResponseCode()}${r.getResponseCode() !== 200 ? " -> " + r.getContentText().slice(0, 120) : ""}`);
    } catch (e) { lignes.push(`Test Mediastack erreur : ${e.message}`); }
  } else {
    lignes.push("Mediastack clé : MANQUANTE");
  }

  const msg = lignes.join("\n");
  Logger.log(msg);
  _alerte("🩺 Diagnostic API :\n\n" + msg);
}

// ============================================================
//   CACHE & UTILITAIRES
// ============================================================

function _invaliderUnCache(cle) {
  try {
    const cache = CacheService.getScriptCache();
    const countStr = cache.get(cle + "_count");
    if (countStr) {
      const count = parseInt(countStr, 10);
      if (Number.isInteger(count) && count > 0) {
        const keys = [cle + "_count", cle];
        for (let i = 0; i < count; i++) keys.push(cle + "_" + i);
        cache.removeAll(keys);
        return;
      }
    }
    cache.remove(cle);
  } catch (e) {
    Logger.log("Erreur _invaliderUnCache (" + cle + "): " + e.toString());
  }
}

function _invaliderCacheJSON() {
  _invaliderUnCache(CACHE_KEY_JSON);
  _invaliderUnCache(CACHE_KEY_PAGE);
}

function _sauvegarderCacheDecoupe(jsonStr, cle) {
  cle = cle || CACHE_KEY_JSON;
  try {
    if (typeof jsonStr !== "string") jsonStr = JSON.stringify(jsonStr);
    const cache = CacheService.getScriptCache();
    const chunkSize = 20000;
    const chunks = Math.ceil(jsonStr.length / chunkSize);
    if (chunks > 90) {
      Logger.log("Cache ignoré (trop volumineux): " + jsonStr.length + " chars");
      return;
    }

    const entries = {};
    entries[cle + "_count"] = String(chunks);
    for (let i = 0; i < chunks; i++) {
      entries[cle + "_" + i] = jsonStr.substring(i * chunkSize, (i + 1) * chunkSize);
    }
    cache.putAll(entries, CACHE_TTL_SECONDS);
  } catch (e) {
    Logger.log("Erreur lors de la sauvegarde du cache (" + cle + ") : " + e.toString());
  }
}

function _lireCacheDecoupe(cle) {
  cle = cle || CACHE_KEY_JSON;
  try {
    const cache = CacheService.getScriptCache();
    const countStr = cache.get(cle + "_count");
    if (!countStr) return null;
    const count = parseInt(countStr, 10);
    if (!Number.isInteger(count) || count < 1 || count > 100) return null;

    const keys = [];
    for (let i = 0; i < count; i++) keys.push(cle + "_" + i);
    const map = cache.getAll(keys);

    let jsonStr = "";
    for (let i = 0; i < count; i++) {
      const chunk = map[cle + "_" + i];
      if (chunk === undefined || chunk === null) return null;
      jsonStr += chunk;
    }
    return jsonStr;
  } catch (e) {
    return null;
  }
}

function _normSimple(s) {
  if (!s) return "";
  let t = s.toString().toLowerCase();
  try { t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (e) {}
  return t.trim();
}

function _escapeHtml(str) {
  if (str === null || str === undefined) return "";
  return str.toString()
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function _neutraliserFormule(v) {
  const s = (v === null || v === undefined) ? "" : v.toString();
  return /^[=+\-@\t\r]/.test(s) ? " " + s : s;
}

function _urlSure(u) {
  const s = (u || "").toString().trim();
  return /^https?:\/\/[^\s<>"']+$/i.test(s) ? s.slice(0, 500) : "";
}

function _extraireNumJour(val) {
  const s = (val || "").toString().trim();
  if (!s || s === "?") return null;
  const m = s.match(/^(\d{1,2})/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return (n >= 1 && n <= 31) ? n : null;
}

function _pad2(n) { return String(n).padStart(2, "0"); }
function _fmtJJMMAAAA(d) { return `${_pad2(d.getDate())}/${_pad2(d.getMonth() + 1)}/${d.getFullYear()}`; }
function _cleJour(d) { return `${d.getFullYear()}-${_pad2(d.getMonth() + 1)}-${_pad2(d.getDate())}`; }
function _fmtCourt(d) { return `${d.getDate()} ${MOIS_NOMS[d.getMonth()].toLowerCase()}`; }
function _lundiDe(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)); }

function _parseDateSouple(s) {
  s = (s || "").toString().trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  return null;
}

function _formaterCelluleJour(jourNum, annee, moisIdx) {
  if (jourNum === null || isNaN(jourNum)) return "?";
  const d = new Date(annee, moisIdx, jourNum);
  const jCourt = JOURS_FR_COURT[d.getDay()];
  return `${_pad2(jourNum)} (${jCourt})`;
}

function _labelLienPropre(url) {
  const u = (url || "").toLowerCase();
  if (u.includes("themoviedb.org")) return "🎬 TMDB";
  if (u.includes("anilist.co")) return "🍿 AniList";
  if (u.includes("myanimelist.net")) return "🍿 MAL";
  if (u.includes("igdb.com")) return "🎮 IGDB";
  if (u.includes("steampowered.com")) return "🎮 Steam";
  if (u.includes("youtube.com") || u.includes("youtu.be")) return "🎥 YouTube";
  if (u.includes("netflix.com")) return "📺 Netflix";
  if (u.includes("crunchyroll.com")) return "🍥 Crunchyroll";
  if (u.includes("disneyplus.com")) return "✨ Disney+";
  if (u.includes("primevideo.com")) return "🟦 Prime";
  return "🔗 Ouvrir";
}

function _extraireUrlsDepuisRange(sheet, ligneDebut, colDebut, nbLignes) {
  if (!sheet || nbLignes < 1) return [];
  const rtvs = sheet.getRange(ligneDebut, colDebut + OFF_LIEN, nbLignes, 1).getRichTextValues();
  return rtvs.map(row => {
    const rtv = row[0];
    if (!rtv) return "";
    const link = rtv.getLinkUrl();
    if (link) return link;
    const txt = (rtv.getText() || "").trim();
    return /^https?:\/\//i.test(txt) ? txt : "";
  });
}

function _dateLocaleValide_(annee, mois, jour) {
  if (!Number.isInteger(annee) || !Number.isInteger(mois) || !Number.isInteger(jour)) return false;
  if (annee < 1 || mois < 1 || mois > 12 || jour < 1 || jour > 31) return false;
  const d = new Date(0);
  d.setHours(12, 0, 0, 0);
  d.setFullYear(annee, mois - 1, jour);
  return d.getFullYear() === annee && d.getMonth() === mois - 1 && d.getDate() === jour;
}

function _statutEstVu_(valeur) {
  return ["✔️", "✔", "✓", "✅", "☑️", "☑"].includes((valeur || "").toString().trim());
}

function _exigerContexteTableur() {
  try { SpreadsheetApp.getUi(); }
  catch (e) { throw new Error("Action réservée au propriétaire du tableur."); }
}

function _alerte(msg) {
  try { SpreadsheetApp.getUi().alert(msg); }
  catch (e) { Logger.log(msg); }
}

function _toast(msg, titre, secondes) {
  try { SpreadsheetApp.getActiveSpreadsheet().toast(msg, titre || "Calendrier", secondes || 5); }
  catch (e) { Logger.log(msg); }
}

function _supprimerTriggersParFonction_(handlerName) {
  let count = 0;
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === handlerName) {
      ScriptApp.deleteTrigger(t);
      count++;
    }
  });
  return count;
}

function _getOrCreateCorbeille(ss) {
  let f = ss.getSheetByName(NOM_FEUILLE_CORBEILLE);
  if (!f) {
    f = ss.insertSheet(NOM_FEUILLE_CORBEILLE);
    f.setTabColor("#e63946");
    f.getRange(1, 1, 1, 7).setValues([["TITRE", "DATE RESTAURATION", "CATÉGORIE", "PLATEFORME", "LIEN", "STATUT", "SUPPRIMÉ LE"]])
      .setFontWeight("bold").setBackground("#2B1D1D").setFontColor("#FFFFFF");
    f.setColumnWidths(1, 7, 140);
    f.setFrozenRows(1);
    f.hideSheet();
  }
  return f;
}

function _getOrCreateWatchlist(ss) {
  let f = ss.getSheetByName(NOM_FEUILLE_WATCHLIST);
  if (!f) {
    f = ss.insertSheet(NOM_FEUILLE_WATCHLIST);
    f.setTabColor("#4f46e5");
    f.getRange(1, 1, 1, 7).setValues([["TITRE À SURVEILLER", "TYPE (film / serie / jeu / anime)", "DERNIÈRE VÉRIFICATION", "DERNIER STATUT", "SOURCE", "DATE CANDIDATE", "FIABILITÉ"]])
      .setFontWeight("bold").setBackground("#1e1e34").setFontColor("#ffffff");
    f.setColumnWidths(1, 1, 260);
    f.setColumnWidths(2, 1, 220);
    f.setColumnWidths(3, 1, 170);
    f.setColumnWidths(4, 1, 260);
    f.setFrozenRows(1);
    f.getRange(2, 2, 200, 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(["film", "serie", "jeu", "anime"], true).setAllowInvalid(true).build()
    );
  }
  const headers = ["TITRE À SURVEILLER", "TYPE (film / serie / jeu / anime)", "DERNIÈRE VÉRIFICATION", "DERNIER STATUT", "SOURCE", "DATE CANDIDATE", "FIABILITÉ"];
  if (f.getMaxColumns() < headers.length) f.insertColumnsAfter(f.getMaxColumns(), headers.length - f.getMaxColumns());
  f.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold").setBackground("#1e1e34").setFontColor("#ffffff");
  f.setColumnWidth(5, 250); f.setColumnWidth(6, 130); f.setColumnWidth(7, 210);
  return f;
}

function _appliquerModificationsBatch(sheet, fullData, modifs) {
  if (!modifs || modifs.length === 0 || !fullData || fullData.length === 0) return;
  const blocsTouches = new Set();

  modifs.forEach(m => {
    const r = m.ligneAbs - 1;
    const c = m.colDebut - 1;
    if (!fullData[r]) return;
    if (m.lien !== undefined) fullData[r][c + OFF_LIEN] = _neutraliserFormule(m.lien);
    if (m.plateforme !== undefined) fullData[r][c + OFF_PLATEFORME] = _neutraliserFormule(m.plateforme);
    if (m.annee !== undefined) {
      blocsTouches.add(m.indetermine ? `${m.annee}_indet` : `${m.annee}_${m.mois}`);
    }
  });

  sheet.getRange(1, 1, fullData.length, fullData[0].length).setValues(fullData);

  blocsTouches.forEach(key => {
    const [aStr, mStr] = key.split("_");
    const annee = parseInt(aStr, 10);
    if (mStr === "indet") {
      const infoI = _infoIndetermine(fullData, annee);
      _stylerBlocIndetermine(sheet, infoI);
    } else {
      const mIdx = parseInt(mStr, 10);
      const info = _infoMois(fullData, annee, mIdx);
      _stylerBlocMois(sheet, info, mIdx, null, annee);
    }
  });
}

// ============================================================
//   INTÉGRATION GEMINI (IA)
// ============================================================

function configurerCleGemini() {
  const ui = SpreadsheetApp.getUi();
  const rep = ui.prompt("🤖 Clé API Gemini", "Colle ta clé API Gemini :", ui.ButtonSet.OK_CANCEL);
  if (rep.getSelectedButton() === ui.Button.OK && rep.getResponseText().trim()) {
    PropertiesService.getScriptProperties().setProperty(PROP_KEY_GEMINI, rep.getResponseText().trim());
    ui.alert("✅ Clé Gemini enregistrée avec succès !");
  }
}

function configurerModeleGemini() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();
  const actuel = props.getProperty(PROP_KEY_GEMINI_MODELE) || MODELE_GEMINI_DEFAUT;
  const rep = ui.prompt(
    "🤖 Modèle Gemini",
    `Modèle actuel : ${actuel}\n\nSaisis le nom d'un modèle (ex : ${MODELE_GEMINI_DEFAUT}) ou laisse vide pour revenir au défaut :`,
    ui.ButtonSet.OK_CANCEL
  );
  if (rep.getSelectedButton() !== ui.Button.OK) return;
  const m = rep.getResponseText().trim().replace(/^models\//, "");
  if (m) props.setProperty(PROP_KEY_GEMINI_MODELE, m);
  else props.deleteProperty(PROP_KEY_GEMINI_MODELE);
  ui.alert(`✅ Modèle : ${m || MODELE_GEMINI_DEFAUT}`);
}

function _erreurModeleIndisponible(err) {
  if (!err) return false;
  const msg = (err.message || "").toLowerCase();
  return err.code === 404 || msg.includes("no longer available") || msg.includes("not found") || msg.includes("is not supported");
}

function _appelerGemini(modele, apiKey, payload) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modele)}:generateContent`;
  try {
    const resp = UrlFetchApp.fetch(url, {
      method: "post",
      contentType: "application/json",
      headers: { "x-goog-api-key": apiKey },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    const codeHttp = resp.getResponseCode();
    let json;
    try { json = JSON.parse(resp.getContentText()); }
    catch (e) {
      json = { error: { code: codeHttp, message: "Réponse non JSON de l'API Gemini." } };
    }
    // Conserve le code HTTP réel même si la réponse API est incomplète.
    if (!json._httpCode) json._httpCode = codeHttp;
    return json;
  } catch (e) {
    // Les erreurs réseau de UrlFetch doivent aussi pouvoir être retentées.
    return { error: { code: 0, message: e && e.message ? e.message : String(e) }, _httpCode: 0 };
  }
}

function _geminiExtraireDelaiRetryMs_(json, tentative) {
  const details = json && json.error && Array.isArray(json.error.details) ? json.error.details : [];
  for (const detail of details) {
    if (!detail) continue;
    const type = (detail["@type"] || "").toString();
    const valeur = (detail.retryDelay || detail.retry_delay || "").toString();
    if (type.includes("RetryInfo") && valeur) {
      const m = valeur.match(/([0-9]+(?:\.[0-9]+)?)s/i);
      if (m) return Math.max(1000, Math.min(30000, Math.ceil(Number(m[1]) * 1000)));
    }
  }
  // Repli exponentiel avec léger aléatoire, plafonné à 20 secondes.
  const base = Math.min(20000, 1800 * Math.pow(2, Math.max(0, tentative - 1)));
  return Math.min(22000, base + Math.floor(Math.random() * 900));
}

function _geminiEstQuotaDefinitif_(json) {
  const err = json && json.error ? json.error : {};
  const msg = (err.message || "").toLowerCase();
  // Une limite de facturation ou un quota configuré à zéro ne se résout pas en attendant.
  return msg.includes("billing") || msg.includes("limit: 0") || msg.includes("free_tier_requests") || msg.includes("free tier requests") || msg.includes("check your plan") || msg.includes("enable billing");
}

function _geminiEstSurchargeTransitoire_(json) {
  const err = json && json.error ? json.error : {};
  const code = Number(err.code || json._httpCode || 0);
  const msg = (err.message || "").toLowerCase();
  if (code === 503 || code === 500 || code === 502 || code === 504 || code === 0) return true;
  if (code === 429) {
    if (_geminiEstQuotaDefinitif_(json)) return false;
    const details = Array.isArray(err.details) ? err.details : [];
    const hasRetryInfo = details.some(d => d && (d["@type"] || "").includes("RetryInfo"));
    return hasRetryInfo || /rate|per minute|requests per|too many|resource exhausted|overloaded|high demand|try again|quota/.test(msg);
  }
  return msg.includes("high demand") || msg.includes("overloaded") || msg.includes("temporarily unavailable");
}

function analyserTexteAvecGemini(texteBrut) {
  const props = PropertiesService.getScriptProperties();
  const apiKey = props.getProperty(PROP_KEY_GEMINI);
  if (!apiKey) throw new Error("Clé API Gemini non configurée (menu ⚙️ Configuration & API).");

  const aujourdhui = Utilities.formatDate(new Date(), FUSEAU_FR, "dd/MM/yyyy");
  const payload = {
    system_instruction: {
      parts: [{
        text: `Tu extrais les informations d'une annonce de sortie (tweet, post, article) pour un calendrier.
Date du jour : ${aujourdhui}. Réponds UNIQUEMENT par un objet JSON valide, sans texte autour.
Champs :
- "titre" : nom propre de l'œuvre, sans hashtags ni mentions (ex : "Spider-Man: Brand New Day").
- "date" : au format JJ/MM/AAAA si le jour est connu, sinon MM/AAAA, sinon "Saison AAAA" (Hiver, Printemps, Été, Automne), sinon AAAA. Si l'année est absente, déduis la plus probable à partir de la date du jour.
- "categorie" : exactement une valeur parmi ${JSON.stringify(CATEGORIES)}.
- "plateforme" : support ou plateforme, de préférence exactement une valeur parmi ${JSON.stringify(PLATEFORMES)} ; sinon chaîne vide.`
      }]
    },
    contents: [{ parts: [{ text: texteBrut }] }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          titre: { type: "STRING" },
          date: { type: "STRING" },
          categorie: { type: "STRING" },
          plateforme: { type: "STRING" }
        },
        required: ["titre", "date", "categorie"]
      },
      temperature: 0.1
    }
  };

  const modelePrincipal = props.getProperty(PROP_KEY_GEMINI_MODELE) || MODELE_GEMINI_DEFAUT;
  // Deux appels maximum, sans pause automatique : modèle choisi puis secours.
  // Les longues boucles de retries bloquaient inutilement l'ajout d'une annonce.
  const modeles = [...new Set([modelePrincipal, MODELE_GEMINI_FALLBACK])].slice(0, 2);
  let derniereErreur = null;

  for (let i = 0; i < modeles.length; i++) {
    const modele = modeles[i];
    const json = _appelerGemini(modele, apiKey, payload);

    if (!json.error) {
      const cand = json.candidates && json.candidates[0];
      const texte = cand && cand.content && cand.content.parts && cand.content.parts.map(p => p.text || "").join("");
      if (!texte) {
        const raison = (cand && cand.finishReason) || (json.promptFeedback && json.promptFeedback.blockReason) || "inconnue";
        throw new Error(`Réponse Gemini vide ou bloquée (raison : ${raison}).`);
      }
      return _normaliserExtraction(_lireJsonTolerant(texte));
    }

    derniereErreur = json.error;
    if (_geminiEstQuotaDefinitif_(json)) {
      throw new Error(`Quota Gemini ou facturation indisponible : ${json.error.message || "vérifie les quotas de ton projet Google AI Studio"}. Le calendrier n'a pas été modifié.`);
    }

    const erreurModele = _erreurModeleIndisponible(json.error);
    const erreurTransitoire = _geminiEstSurchargeTransitoire_(json);
    if (i === 0 && (erreurModele || erreurTransitoire)) {
      // Bascule immédiatement sur le modèle de secours, sans attendre ni reboucler.
      continue;
    }

    const code = json.error.code || json._httpCode || "inconnu";
    if (!erreurModele && !erreurTransitoire) {
      throw new Error(`Erreur API Gemini (${code}) : ${json.error.message || "réponse non détaillée"}. Le calendrier n'a pas été modifié.`);
    }
    break;
  }

  const codeFinal = derniereErreur && derniereErreur.code ? derniereErreur.code : "429/503";
  const detailFinal = derniereErreur && derniereErreur.message ? ` Détail Google : ${derniereErreur.message}` : "";
  throw new Error(`Gemini est temporairement indisponible (code ${codeFinal}). Deux modèles maximum ont été essayés, sans attente automatique. Le calendrier n'a pas été modifié. Réessaie un peu plus tard.${detailFinal}`);
}

function _lireJsonTolerant(texte) {
  let t = (texte || "").toString().replace(/```json|```/gi, "").trim();
  try { return JSON.parse(t); }
  catch (e) {
    const debut = t.indexOf("{"), fin = t.lastIndexOf("}");
    if (debut !== -1 && fin > debut) {
      try { return JSON.parse(t.slice(debut, fin + 1)); } catch (e2) {}
    }
    throw new Error("Gemini a renvoyé un JSON illisible (réponse tronquée ?).");
  }
}

function _normaliserExtraction(x) {
  x = x || {};
  const titre = (x.titre || "").toString().replace(/^[#@]+/, "").trim();
  const date = (x.date || "").toString().trim();
  if (!titre) throw new Error("Gemini n'a pas trouvé de titre dans le texte.");
  if (!date) throw new Error("Gemini n'a pas trouvé de date dans le texte.");

  const catBrute = (x.categorie || "").toString().trim();
  const categorie = CATEGORIES.includes(catBrute)
    ? catBrute
    : (CATEGORIES.find(c => _normSimple(c).includes(_normSimple(catBrute).replace(/[^a-z]/g, "")) && catBrute) || CATEGORIES[0]);

  const platBrute = (x.plateforme || "").toString().trim();
  const plateforme = PLATEFORMES.find(p => p === platBrute)
    || PLATEFORMES.find(p => platBrute && _normSimple(p).includes(_normSimple(platBrute).replace(/^[^a-z0-9]+/, "")))
    || platBrute;

  return { titre, date, categorie, plateforme };
}

function ajouterDepuisPostRS() {
  const ui = SpreadsheetApp.getUi();
  const rep = ui.prompt(
    "🤖 Ajouter via annonce Gemini",
    "Colle le texte du tweet / post (ex: 'FIRST LOOK: Spider-Man...'):",
    ui.ButtonSet.OK_CANCEL
  );
  if (rep.getSelectedButton() !== ui.Button.OK) return;
  const texte = rep.getResponseText().trim();
  if (!texte) return;

  try {
    _toast("Gemini analyse l'annonce…", "🤖 IA", 15);
    const x = analyserTexteAvecGemini(texte);

    const conf = ui.alert(
      "🤖 Vérifie avant d'ajouter",
      `• Titre : ${x.titre}\n• Date : ${x.date}\n• Catégorie : ${x.categorie}\n• Support : ${x.plateforme || "—"}\n\nAjouter cette sortie au calendrier ?`,
      ui.ButtonSet.YES_NO
    );
    if (conf !== ui.Button.YES) return;

    const msg = insererEntree_(x.titre, x.date, x.categorie, x.plateforme, "", "❌");
    mettreEnValeurProchaineSortie();
    ui.alert(msg);
  } catch (err) {
    ui.alert("❌ Erreur Gemini : " + err.message);
  }
}

// ============================================================
//   ANALYSE & NORMALISATION DE TITRES
// ============================================================

function _extraireNomBaseAnime(titreBrut, eclater) {
  let t = (titreBrut || "").toString().trim();
  t = t.replace(/\[.*?\]/g, " ");
  t = t.replace(/\s*[-–—]\s*(ep|ép|jour|part|cour).*$/i, " ");
  t = t.replace(/\b(saison|season|cour|partie|part)\b.*$/i, " ");
  t = t.replace(/\b(ep|ép|episode|épisode)\.?\s*\d+.*$/i, " ");
  t = t.replace(/\bs\d+\b.*$/i, " ");
  if (eclater !== false) t = t.replace(/([a-z])([A-Z])/g, "$1 $2");
  t = t.replace(/[:\-–—\s]+$/, "");
  return t.replace(/\s+/g, " ").trim();
}

function _essaisRechercheAnime(titreOriginal) {
  const base = _extraireNomBaseAnime(titreOriginal);
  if (!base) return [titreOriginal];
  const brut = _extraireNomBaseAnime(titreOriginal, false);
  const compact = brut.replace(/[\s:]/g, "").toLowerCase();
  const essais = [base];
  if (compact === "rezero") essais.unshift("Re:Zero");
  else if (compact === "snk") essais.unshift("Attack on Titan", "Shingeki no Kyojin");
  else if (compact === "danmachi") essais.unshift("DanMachi");
  if (brut && brut !== base) essais.push(brut);
  return [...new Set(essais.filter(Boolean))];
}

function _normaliserTitre(s) {
  if (!s) return "";
  let t = s.toString().toLowerCase();
  try { t = t.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (e) {}
  t = t.replace(/\[.*?\]/g, " ");
  t = t.replace(/\s*-\s*ep(isode)?\.?\s*\d+/gi, " ");
  t = t.replace(/\bep(isode)?\.?\s*\d+\b/gi, " ");
  t = t.replace(/\s*-\s*jour\s*\d+/gi, " ");
  t = t.replace(/\b(cour|partie|part|pt)\.?\s*\d+\b/gi, " ");
  t = t.replace(/\b(vostfr|vost|vf|vff|vfq|uncut|oav|ova|ona)\b/gi, " ");
  t = t.replace(/[:\/]/g, " ");
  t = t.replace(/\s*-\s*\s+/g, " ");
  t = t.replace(/[^a-z0-9\s\-]/g, " ");
  return t.replace(/\s+/g, " ").trim();
}

function _essaisRecherche(titreOriginal) {
  const t = (titreOriginal || "").toString().trim();
  const norm = _normaliserTitre(t);
  const mSaison = t.match(/\b(?:saison|season|s)\s*(\d+)\b/i);
  const numSaison = mSaison ? mSaison[1] : null;
  const titreRacine = norm.replace(/\b(saison|season|s)\s*\d+\b/gi, "").replace(/\s+/g, " ").trim();

  const essais = [];
  if (numSaison && titreRacine) {
    essais.push(`${titreRacine} Season ${numSaison}`);
    essais.push(`${titreRacine} ${numSaison}`);
  }
  if (norm) essais.push(norm);
  if (titreRacine && titreRacine !== norm) essais.push(titreRacine);
  return [...new Set(essais.filter(Boolean))];
}

function _extraireTitreSansEpisode(titre) {
  let t = (titre || "").toString().trim();
  t = t.replace(/\s*[-–—:]\s*(ep|ép|episode|épisode|jour|partie|part|pt)\.?\s*\d+.*$/i, "");
  t = t.replace(/\s+(ep|ép|episode|épisode)\.?\s*\d+\s*$/i, "");
  return t.trim();
}

// ============================================================
//   MOTEUR DYNAMIQUE (Grille & Indexation Optimisée)
// ============================================================

function _indexerGrille(fullData) {
  const index = { annees: {}, mois: {}, indet: {} };
  if (!fullData || fullData.length === 0) return index;

  const moisNorms = MOIS_NOMS.map(m => _normSimple(m));
  let anneeCourante = null;

  for (let r = 0; r < fullData.length; r++) {
    const valLeft = _normSimple(fullData[r][0]);
    if (valLeft.includes("sorties")) {
      const mAn = valLeft.match(/sorties\s+(\d{4})/);
      if (mAn) {
        anneeCourante = parseInt(mAn[1], 10);
        index.annees[anneeCourante] = r + 1;
        continue;
      }
    }
    if (!anneeCourante || !YEARS.includes(anneeCourante)) continue;

    if (valLeft.includes("date indeterminee")) {
      const ligneTitre = r + 1;
      const ligneData = ligneTitre + 2;
      let rNext = -1;
      for (let rr = r + 2; rr < fullData.length; rr++) {
        if (_normSimple(fullData[rr][0]).includes("sorties")) { rNext = rr; break; }
      }
      let lastNonEmpty = (rNext !== -1 ? rNext - 1 : fullData.length - 1);
      while (lastNonEmpty >= ligneData && fullData[lastNonEmpty].slice(0, COLS_PAR_MOIS).every(v => v === "")) {
        lastNonEmpty--;
      }
      const nbLignesData = Math.max(LIGNES_INDETERMINE, lastNonEmpty - ligneData + 1);
      index.indet[anneeCourante] = {
        ligneTitre, ligneHeaders: ligneTitre + 1, ligneData,
        nbLignesData, colDebut: 1, ligneAnnee: index.annees[anneeCourante] || -1
      };
      continue;
    }

    for (let gridCol = 0; gridCol < GRID_COLS; gridCol++) {
      const cIdx = gridCol * BLOC_WIDTH;
      const cellNorm = _normSimple(fullData[r][cIdx] || "");
      if (!cellNorm) continue;

      const mIdx = moisNorms.findIndex(mn => cellNorm === mn || cellNorm.startsWith(mn + " "));
      if (mIdx !== -1) {
        const ligneTitreMois = r + 1;
        const ligneData = ligneTitreMois + 2;
        let rNext = -1;
        for (let rr = r + 2; rr < fullData.length; rr++) {
          const txtL = _normSimple(fullData[rr][0]);
          const txtR = _normSimple(fullData[rr][BLOC_WIDTH] || "");
          const estEntete = moisNorms.some(n => txtL === n || txtL.startsWith(n + " ") || txtR === n || txtR.startsWith(n + " "))
            || txtL.includes("date indeterminee") || txtL.includes("sorties");
          if (estEntete) { rNext = rr; break; }
        }

        let nbLignesData = MIN_LIGNES_PAR_MOIS;
        if (rNext !== -1) {
          const rowBefore = fullData[rNext - 1] || [];
          nbLignesData = rowBefore.slice(0, LARGEUR_GRILLE).every(v => v === "")
            ? (rNext - 1) - (r + 2)
            : rNext - (r + 2);
        } else {
          let lastRow = fullData.length - 1;
          while (lastRow >= r + 2) {
            if (!fullData[lastRow].slice(0, LARGEUR_GRILLE).every(v => v === "")) break;
            lastRow--;
          }
          nbLignesData = Math.max(MIN_LIGNES_PAR_MOIS, lastRow - (r + 2) + 1);
        }

        index.mois[`${anneeCourante}_${mIdx}`] = {
          ligneTitreMois, ligneHeaders: ligneTitreMois + 1, ligneData,
          nbLignesData: Math.max(1, nbLignesData), colDebut: 1 + cIdx,
          ligneAnnee: index.annees[anneeCourante] || -1
        };
      }
    }
  }

  return index;
}

function _infoMois(sheetOrData, annee, m) {
  const fullData = (sheetOrData instanceof Array) ? sheetOrData : sheetOrData.getDataRange().getValues();
  const gridCol = m % GRID_COLS;
  const colDebut = 1 + gridCol * BLOC_WIDTH;
  const idx = _indexerGrille(fullData);
  return idx.mois[`${annee}_${m}`] || { ligneTitreMois: -1, ligneHeaders: -1, ligneData: -1, nbLignesData: MIN_LIGNES_PAR_MOIS, colDebut };
}

function _infoIndetermine(sheetOrData, annee) {
  const fullData = (sheetOrData instanceof Array) ? sheetOrData : sheetOrData.getDataRange().getValues();
  const idx = _indexerGrille(fullData);
  return idx.indet[annee] || { ligneTitre: -1, ligneHeaders: -1, ligneData: -1, nbLignesData: LIGNES_INDETERMINE, colDebut: 1 };
}

function _ligneVide(couleur) { return Array(COLS_PAR_MOIS).fill(couleur); }

function _parseDateEntree(dateStr) {
  if (!dateStr) return { type: "invalide", raison: "Date vide" };
  if (dateStr instanceof Date && !isNaN(dateStr.getTime())) {
    const annee = dateStr.getFullYear();
    if (!YEARS.includes(annee)) return { type: "invalide", raison: `Année ${annee} hors calendrier (${YEARS.join(", ")})` };
    return { type: "mois", jour: String(dateStr.getDate()).padStart(2, "0"), mois: dateStr.getMonth() + 1, annee };
  }

  const s = dateStr.toString().trim();

  const mIso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (mIso) {
    const aa = parseInt(mIso[1], 10), mm = parseInt(mIso[2], 10), jj = parseInt(mIso[3], 10);
    if (mm < 1 || mm > 12) return { type: "invalide", raison: "Mois invalide" };
    if (jj < 1 || jj > 31) return { type: "invalide", raison: "Jour invalide" };
    if (!YEARS.includes(aa)) return { type: "invalide", raison: `Année ${aa} hors calendrier (${YEARS.join(", ")})` };
    if (!_dateLocaleValide_(aa, mm, jj)) return { type: "invalide", raison: "Date inexistante : vérifie le jour et le mois" };
    return { type: "mois", jour: String(jj).padStart(2, "0"), mois: mm, annee: aa };
  }

  const dParsed = new Date(s);
  if (s.length > 15 && !isNaN(dParsed.getTime()) && /GMT|UTC|[A-Z][a-z]{2}\s+[A-Z][a-z]{2}/.test(s)) {
    const annee = dParsed.getFullYear();
    if (!YEARS.includes(annee)) return { type: "invalide", raison: `Année ${annee} hors calendrier (${YEARS.join(", ")})` };
    return { type: "mois", jour: String(dParsed.getDate()).padStart(2, "0"), mois: dParsed.getMonth() + 1, annee };
  }

  for (const saison of SAISONS) {
    const m = s.match(new RegExp("^" + saison + "\\s+(\\d{4})$", "i"));
    if (m) {
      const annee = parseInt(m[1], 10);
      if (!YEARS.includes(annee)) return { type: "invalide", raison: `Année ${annee} non prise en compte` };
      return { type: "saison", saison, annee };
    }
  }

  const sNorm = _normSimple(s);
  for (let i = 0; i < MOIS_NOMS.length; i++) {
    const mTextSeul = sNorm.match(new RegExp("^" + _normSimple(MOIS_NOMS[i]) + "\\s+(\\d{4})$"));
    if (mTextSeul) {
      const annee = parseInt(mTextSeul[1], 10);
      if (!YEARS.includes(annee)) return { type: "invalide", raison: `Année ${annee} non prise en charge` };
      return { type: "mois", jour: "?", mois: i + 1, annee };
    }
    const mJourText = sNorm.match(new RegExp("^(\\d{1,2})\\s+" + _normSimple(MOIS_NOMS[i]) + "\\s+(\\d{4})$"));
    if (mJourText) {
      const j = parseInt(mJourText[1], 10);
      const annee = parseInt(mJourText[2], 10);
      if (j < 1 || j > 31) return { type: "invalide", raison: "Jour invalide" };
      if (!YEARS.includes(annee)) return { type: "invalide", raison: `Année ${annee} non prise en charge` };
      if (!_dateLocaleValide_(annee, i + 1, j)) return { type: "invalide", raison: "Date inexistante : vérifie le jour et le mois" };
      return { type: "mois", jour: String(j).padStart(2, "0"), mois: i + 1, annee };
    }
  }

  if (/^\d{4}$/.test(s)) {
    const annee = parseInt(s, 10);
    if (!YEARS.includes(annee)) return { type: "invalide", raison: `Année ${annee} hors limites` };
    return { type: "annee", annee };
  }

  const mQ = s.match(/^\?[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (mQ) {
    const mm = parseInt(mQ[1], 10), aa = parseInt(mQ[2], 10);
    if (mm < 1 || mm > 12) return { type: "invalide", raison: "Mois invalide" };
    if (!YEARS.includes(aa)) return { type: "invalide", raison: `Année ${aa} hors calendrier` };
    return { type: "mois", jour: "?", mois: mm, annee: aa };
  }

  // Formats américains explicites : MM/DD/YYYY n'est reconnu comme US que
  // lorsque le deuxième nombre dépasse 12 (ex. 12/18/2027). Les dates
  // ambiguës (ex. 04/05/2027) restent interprétées en format français JJ/MM.
  const mUsNumeric = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (mUsNumeric) {
    const premier = parseInt(mUsNumeric[1], 10);
    const second = parseInt(mUsNumeric[2], 10);
    const anneeUS = parseInt(mUsNumeric[3], 10);
    if (premier >= 1 && premier <= 12 && second > 12 && second <= 31) {
      if (!YEARS.includes(anneeUS)) return { type: "invalide", raison: `Année ${anneeUS} hors calendrier (${YEARS.join(", ")})` };
      if (!_dateLocaleValide_(anneeUS, premier, second)) return { type: "invalide", raison: "Date américaine inexistante" };
      return { type: "mois", jour: String(second).padStart(2, "0"), mois: premier, annee: anneeUS, formatSource: "US" };
    }
  }

  // Dates anglaises non ambiguës : December 18, 2027 / Dec 18, 2027.
  const moisEN = {
    jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
    apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
    aug: 8, august: 8, sep: 9, sept: 9, september: 9,
    oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12
  };
  const mUsText = s.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/);
  if (mUsText && moisEN[mUsText[1].toLowerCase()]) {
    const m = moisEN[mUsText[1].toLowerCase()];
    const j = parseInt(mUsText[2], 10);
    const a = parseInt(mUsText[3], 10);
    if (!YEARS.includes(a)) return { type: "invalide", raison: `Année ${a} hors calendrier (${YEARS.join(", ")})` };
    if (!_dateLocaleValide_(a, m, j)) return { type: "invalide", raison: "Date américaine inexistante" };
    return { type: "mois", jour: String(j).padStart(2, "0"), mois: m, annee: a, formatSource: "US" };
  }

  const parts = s.split(/[\/\-.]/);
  if (parts.length === 2) {
    const m = parseInt(parts[0], 10);
    const a = parseInt(parts[1], 10);
    if (m >= 1 && m <= 12 && YEARS.includes(a)) return { type: "mois", jour: "?", mois: m, annee: a };
  }
  if (parts.length === 3) {
    const j = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    const a = parseInt(parts[2], 10);
    if (isNaN(j) || j < 1 || j > 31) return { type: "invalide", raison: "Jour invalide" };
    if (isNaN(m) || m < 1 || m > 12) return { type: "invalide", raison: "Mois invalide" };
    if (!YEARS.includes(a)) return { type: "invalide", raison: `Année ${a} hors calendrier` };
    if (!_dateLocaleValide_(a, m, j)) return { type: "invalide", raison: "Date inexistante : vérifie le jour et le mois" };
    return { type: "mois", jour: String(j).padStart(2, "0"), mois: m, annee: a };
  }

  return { type: "invalide", raison: "Format non reconnu (utiliser JJ/MM/AAAA, MM/AAAA ou Saison AAAA)" };
}

function _cleSortPeriode(periodeStr) {
  const s = (periodeStr || "").toString().trim();
  for (const saison of SAISONS) {
    if (s.indexOf(saison) === 0) return SAISON_ORDRE[saison];
  }
  return 99;
}

function _couleurMois(i) { return PALETTE_MOIS[i % 12]; }
function _assombrir(hex) { return "#" + [0,2,4].map(k => Math.round(parseInt(hex.slice(k+1, k+3), 16) * 0.62).toString(16).padStart(2,"0")).join(""); }
function _bgCouleurCat(cat) {
  return {
    "🎬 Films": "#E8EEF8", "📺 Séries": "#E5F2F1", "🎮 Jeux": "#E8F0E8",
    "🍿 Animés": "#FFF1DF", "🎪 Événements": "#F5E7EC", "📦 Autre": "#ECEDEF", "🎵 Music": "#EEE8F6"
  }[cat] || "#FFFFFF";
}

function _appliquerValidationCategorie(range) { range.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(CATEGORIES, true).setAllowInvalid(true).build()); }
function _appliquerValidationPlateforme(range) { range.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(PLATEFORMES, true).setAllowInvalid(true).build()); }

function _estFilmOuSerie(cat) { return cat === "🎬 Films" || cat === "📺 Séries" || cat === CATEGORIE_LEGACY_FILMS_SERIES; }
function _estJeu(cat) { return cat === "🎮 Jeux"; }
function _estAnime(cat) {
  const c = (cat || "").toString().toLowerCase();
  return c.includes("anime") || c.includes("animé") || c.includes("🍿");
}

function _mapProviderVersPlateforme(nomProvider) {
  const n = (nomProvider || "").toLowerCase();
  if (n.includes("netflix")) return "📺 Netflix";
  if (n.includes("prime video") || n.includes("amazon")) return "🟦 Prime Video";
  if (n.includes("disney")) return "✨ Disney+";
  if (n.includes("canal+")) return "📡 Canal+";
  if (n.includes("apple tv")) return "🍎 Apple TV+";
  if (n.includes("max") || n.includes("hbo")) return "🟣 Max";
  if (n.includes("crunchyroll")) return "🍥 Crunchyroll";
  if (n === "adn" || n.includes("animation digital network")) return "🎌 ADN";
  if (n.includes("wakanim")) return "🇯🇵 Wakanim";
  return nomProvider ? `🌀 ${nomProvider}` : "🌀 Autre streaming";
}

function _mapPlateformesJeu(liste) {
  if (!liste || liste.length === 0) return "";
  const courtes = liste.slice(0, 3).map(p => {
    const n = (p || "").toLowerCase();
    if (n.includes("playstation 5")) return "PS5";
    if (n.includes("playstation 4")) return "PS4";
    if (n.includes("xbox series")) return "Xbox Series";
    if (n.includes("nintendo switch")) return "Switch";
    if (n.includes("pc")) return "PC";
    return p;
  });
  return "🎮 " + [...new Set(courtes)].join(" / ");
}

// ============================================================
//   PARCOURS GLOBAL (Indexation Unique + Colonnes Liens Ciblées)
// ============================================================

function _parcourirEntrees(sheetOrData, matchFn) {
  const resultats = [];
  const isSheet = !(sheetOrData instanceof Array);
  const sheet = isSheet ? sheetOrData : SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
  if (!sheet && !sheetOrData) return resultats;
  const fullData = isSheet ? sheet.getDataRange().getValues() : sheetOrData;
  if (!fullData || fullData.length === 0) return resultats;

  const rtvCols = {};
  if (sheet && fullData.length > 0) {
    for (let c = 0; c < GRID_COLS; c++) {
      const colLien = 1 + c * BLOC_WIDTH + OFF_LIEN;
      if (colLien <= sheet.getMaxColumns()) {
        try {
          rtvCols[colLien] = sheet.getRange(1, colLien, fullData.length, 1).getRichTextValues();
        } catch (e) {}
      }
    }
  }

  const index = _indexerGrille(fullData);

  YEARS.forEach(annee => {
    for (let m = 0; m < 12; m++) {
      const info = index.mois[`${annee}_${m}`];
      if (!info || info.ligneData === -1) continue;
      const rStart = info.ligneData - 1;
      const cStart = info.colDebut - 1;
      const colLienAbs = info.colDebut + OFF_LIEN;
      const rtvCol = rtvCols[colLienAbs] || null;

      for (let r = 0; r < info.nbLignesData; r++) {
        if (!fullData[rStart + r]) continue;
        const titre = (fullData[rStart + r][cStart + OFF_TITRE] || "").toString().trim();
        if (!titre) continue;

        let lienBrut = (fullData[rStart + r][cStart + OFF_LIEN] || "").toString().trim();
        if (rtvCol && rtvCol[rStart + r] && rtvCol[rStart + r][0]) {
          const urlCachee = rtvCol[rStart + r][0].getLinkUrl();
          if (urlCachee) lienBrut = urlCachee;
        }

        const jNum = _extraireNumJour(fullData[rStart + r][cStart + OFF_JOUR]);
        const entry = {
          titre, annee, mois: m, indetermine: false,
          jourActuel: jNum !== null ? _pad2(jNum) : "?",
          jourNum: jNum,
          cat: (fullData[rStart + r][cStart + OFF_CAT] || "").toString().trim(),
          plateforme: (fullData[rStart + r][cStart + OFF_PLATEFORME] || "").toString().trim(),
          lien: lienBrut,
          statut: (fullData[rStart + r][cStart + OFF_STATUT] || "").toString().trim(),
          ligneAbs: info.ligneData + r, colDebut: info.colDebut
        };
        if (!matchFn || matchFn(entry)) resultats.push(entry);
      }
    }

    const infoI = index.indet[annee];
    if (infoI && infoI.ligneData !== -1) {
      const rStartI = infoI.ligneData - 1;
      const rtvColI = rtvCols[1 + OFF_LIEN] || null;
      for (let r = 0; r < infoI.nbLignesData; r++) {
        if (!fullData[rStartI + r]) continue;
        const titre = (fullData[rStartI + r][OFF_TITRE] || "").toString().trim();
        if (!titre) continue;

        let lienBrutI = (fullData[rStartI + r][OFF_LIEN] || "").toString().trim();
        if (rtvColI && rtvColI[rStartI + r] && rtvColI[rStartI + r][0]) {
          const urlCacheeI = rtvColI[rStartI + r][0].getLinkUrl();
          if (urlCacheeI) lienBrutI = urlCacheeI;
        }

        const entry = {
          titre, annee, mois: null, indetermine: true,
          periodeActuelle: (fullData[rStartI + r][OFF_JOUR] || "").toString().trim(),
          cat: (fullData[rStartI + r][OFF_CAT] || "").toString().trim(),
          plateforme: (fullData[rStartI + r][OFF_PLATEFORME] || "").toString().trim(),
          lien: lienBrutI,
          statut: (fullData[rStartI + r][OFF_STATUT] || "").toString().trim(),
          ligneAbs: infoI.ligneData + r, colDebut: 1
        };
        if (!matchFn || matchFn(entry)) resultats.push(entry);
      }
    }
  });

  return resultats;
}

// ============================================================
//   MENU CALENDRIER
// ============================================================


function creerMenuCalendrier(ui) {
  ui = ui || SpreadsheetApp.getUi();

  // 1. FILE D'ATTENTE
  const menuValidation = ui.createMenu("⏳ À valider")
    .addItem("👀 Ouvrir les propositions en attente", "voirFeuilleEnAttente")
    .addItem("📰 Valider l'annonce détectée sélectionnée", "validerAnnonceVeilleSelectionnee")
    .addItem("🔍 Actualiser les doublons", "analyserDoublonsEnAttente")
    .addSeparator()
    .addItem("☑️ Valider les lignes sélectionnées", "validerSelectionEnAttente")
    .addItem("✅ Tout valider (hors doublons)", "validerToutEnAttenteSansDoublons")
    .addItem("❌ Refuser les lignes sélectionnées", "refuserSelectionEnAttente")
    .addSeparator()
    .addItem("🧹 Nettoyer les doublons en attente", "nettoyerDoublonsEnAttente");

  // 2. GESTION DES SORTIES
  const menuGestion = ui.createMenu("🎬 Gérer les sorties")
    .addItem("⚡ Générateur d'épisodes", "ouvrirGenerateurEpisodes")
    .addItem("⏩ Décaler une série", "decalerEpisodesSerie")
    .addSeparator()
    .addItem("✏️ Modifier une date", "modifierDate")
    .addItem("✅ Modifier le statut (Vu / Pas vu)", "marquerStatutSortie")
    .addSeparator()
    .addItem("🗑️ Supprimer une sortie", "supprimerSortie")
    .addItem("♻️ Restaurer une sortie", "restaurerSortie");

  // 3. ENRICHISSEMENT ET WATCHLIST
  const menuEnrichissement = ui.createMenu("🤖 Enrichissement & Watchlist")
    .addItem("🚀 Enrichir au choix (Films, séries et jeux autorisés)", "enrichirAuChoix")
    .addSeparator()
    .addItem("🖼️ Enrichir les films et séries (TMDB)", "recupererInfosTMDB")
    .addItem("🎮 Enrichir les jeux (IGDB)", "recupererInfosJeuxIGDB")
    .addSeparator()
    .addItem("🖼️ Récupérer toutes les affiches et résumés", "recupererAffiches")
    .addItem("🎥 Lier les bandes-annonces (YouTube)", "enrichirLiensAvecYoutube")
    .addItem("📰 Lier les articles aux sorties", "enrichirLiensAvecMediastack")
    .addItem("🗞️ Générer l'onglet Actualités", "genererOngletNews")
    .addSeparator()
    .addItem("🔭 Ajouter un titre à surveiller", "ajouterALaWatchlist")
    .addItem("📋 Consulter ma Watchlist", "voirWatchlist")
    .addItem("🤖 Rechercher les nouvelles sorties", "synchroniserSortiesAutomatiquement");

  // 4. SYNCHRONISATION
  const menuSync = ui.createMenu("🔄 Synchronisation")
    .addItem("📆 Synchroniser Google Calendar", "synchroniserGoogleCalendar")
    .addItem("📋 Actualiser le tableau de bord", "actualiserTableauDeBord")
    .addSeparator()
    .addItem("⏰ Activer la mise à jour quotidienne", "activerTriggerQuotidien")
    .addItem("🛑 Désactiver la mise à jour quotidienne", "desactiverTriggerQuotidien")
    .addItem("⚡ Activer la MAJ complète (agenda + surbrillance)", "activerMajQuotidienneComplete")
    .addSeparator()
    .addItem("✉️ Activer les rappels email", "activerRappelEmail")
    .addItem("🛑 Désactiver les rappels email", "desactiverRappelEmail")
    .addSeparator()
    .addItem("🤖 Activer la veille automatique (quotidienne + hebdo)", "activerSyncAutoHebdo")
    .addItem("🛑 Désactiver la recherche automatique hebdomadaire", "desactiverSyncAutoHebdo");

  
  // 5. OUTILS ET CONFIGURATION

  // Maintenance du calendrier
  const menuMaintenance = ui.createMenu("🧹 Maintenance")
    .addItem("🧬 Détecter les doublons cachés", "detecterDoublonsCalendrier")
    .addItem("🇫🇷 Corriger les dates françaises (TMDB)", "corrigerDatesFilmsVersFrance")
    .addItem("🧪 Auditer la fiabilité des données", "auditerFiabiliteCalendrier")
    .addItem("📰 Ouvrir les annonces détectées", "ouvrirAnnoncesVeille")
    .addItem("📡 Ouvrir les sources de veille", "ouvrirSourcesVeille")
    .addItem("▶️ Lancer la veille RSS maintenant", "lancerVeilleRSSMaintenant")
    .addItem("🇫🇷 Détecter les changements de dates France", "detecterChangementsDatesFrance")
    .addItem("🔁 Appliquer les dates France sélectionnées", "appliquerDatesFranceSelectionnees")
    .addSeparator()
    .addItem("🔄 Retrier et formater les mois", "retrierTousLesMois")
    .addItem("🎨 Griser les sorties déjà vues", "appliquerMiseEnFormeConditionnelle")
    .addItem("❌ Remplir les statuts vides", "remplirCasesVidesParCroix")
    .addItem("📏 Redimensionner la grille", "ajusterLargeurColonnes")
    .addSeparator()
    .addItem("📤 Exporter le calendrier en CSV", "exporterCalendrierVersCSV")
    .addItem("🧾 Voir le journal des ajouts", "voirJournalAmis");

  // API et services externes
  const menuAPI = ui.createMenu("🔑 API & Services")
    .addItem("🌐 Configurer l'URL du calendrier Web", "configurerUrlWebApp")
    .addItem("🔐 Configurer le token API", "configurerTokenAPI")
    .addItem("🧪 Tester l'API JSON", "testerAPI")
    .addSeparator()
    .addItem("🤖 Configurer la clé Gemini", "configurerCleGemini")
    .addItem("🤖 Choisir le modèle Gemini", "configurerModeleGemini")
    .addItem("🔑 Configurer la clé TMDB", "configurerCleTMDB")
    .addItem("🔑 Configurer la clé IGDB", "configurerCleIGDB")
    .addItem("📰 Configurer la clé Mediastack", "configurerCleMediastack")
    .addItem("⚖️ Configurer les autorisations API commerciales", "configurerAutorisationsCommerciales")
    .addItem("🎥 Configurer la clé YouTube", "configurerCleYoutube");

  // Accès et partage
  const menuAcces = ui.createMenu("🌐 Accès & Partage")
    .addItem("🔑 Configurer le code d'accès amis", "configurerCodeAmis")
    .addSeparator()
    .addItem("🔗 Obtenir le lien du calendrier public", "obtenirLienCalendrierAmis")
    .addItem("📱 Obtenir le lien de la page mobile", "obtenirLienPageMobile");

  // Menu regroupant les outils
  const menuOutils = ui.createMenu("🧰 Outils & Configuration")
    .addSubMenu(menuMaintenance)
    .addSubMenu(menuAPI)
    .addSubMenu(menuAcces)
    .addSeparator()
    .addSubMenu(creerSousMenuExtras_(ui));


  // MENU PRINCIPAL
  ui.createMenu("🗓️ Calendrier")
  .addItem("➕ Ajouter une sortie", "ouvrirFormulaire")
  .addItem("🤖 Ajouter depuis un post / tweet (IA)", "ajouterDepuisPostRS")
  .addItem("🔎 Rechercher une sortie", "rechercherSortieRapide")
  .addItem("🧭 Ouvrir l'Explorateur", "ouvrirExplorateur")
  .addItem("🔥 Voir les sorties du jour", "allerAuxSortiesDuJour")
  .addItem("🎯 Aller au mois en cours", "allerAuMoisEnCours")
  .addItem("🗓️ Ouvrir la vue Agenda", "genererVueAgenda")
  .addSeparator()

    // Sous-menus
    .addSubMenu(menuValidation)
    .addSubMenu(menuGestion)
    .addSubMenu(menuEnrichissement)
    .addSubMenu(menuSync)
    .addSubMenu(menuOutils)

    .addSeparator()
    .addItem("✨ Initialiser le calendrier", "initialiserCalendrier")
    .addToUi();
}

function ouvrirFormulaire() {
  SpreadsheetApp.getUi().showSidebar(HtmlService.createHtmlOutputFromFile('Formulaire').setTitle('Ajouter une sortie').setWidth(520));
}

function allerAuxSortiesDuJour() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(NOM_FEUILLE);
  if (!sheet) return;

  const d = new Date();
  const annee = d.getFullYear();
  const m = d.getMonth();
  const jour = d.getDate();

  const fullData = sheet.getDataRange().getValues();
  const info = _infoMois(fullData, annee, m);
  if (info.ligneData === -1) return SpreadsheetApp.getUi().alert("ℹ️ Mois actuel non trouvé dans le calendrier.");

  const cIdx = info.colDebut - 1;
  const sortiesAujourdhui = [];

  for (let r = 0; r < info.nbLignesData; r++) {
    const row = fullData[info.ligneData - 1 + r];
    if (!row) continue;
    const t = (row[cIdx + OFF_TITRE] || "").toString().trim();
    const j = _extraireNumJour(row[cIdx + OFF_JOUR]);
    if (t && j === jour) {
      sortiesAujourdhui.push({ titre: t, ligne: info.ligneData + r, col: info.colDebut });
    }
  }

  if (sortiesAujourdhui.length > 0) {
    ss.setActiveSheet(sheet);
    sheet.setActiveRange(sheet.getRange(sortiesAujourdhui[0].ligne, sortiesAujourdhui[0].col));
    SpreadsheetApp.getUi().alert(`🎉 ${sortiesAujourdhui.length} sortie(s) aujourd'hui :\n\n` + sortiesAujourdhui.map(s => `• ${s.titre}`).join("\n"));
  } else {
    SpreadsheetApp.getUi().alert("ℹ️ Aucune sortie aujourd'hui. Redirection vers le mois en cours.");
    allerAuMoisEnCours();
  }
}

function allerAuMoisEnCours() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(NOM_FEUILLE);
  if (!sheet) return;
  const d = new Date();
  const annee = d.getFullYear();
  const m = d.getMonth();
  if (!YEARS.includes(annee)) return SpreadsheetApp.getUi().alert(`❌ L'année en cours (${annee}) n'est pas dans le calendrier.`);

  ss.setActiveSheet(sheet);
  const info = _infoMois(sheet, annee, m);
  if (info.ligneTitreMois !== -1) {
    sheet.getRange(info.ligneTitreMois, info.colDebut).activate();
  }
}

function ajusterLargeurColonnes() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
  if (!sheet) return;
  for (let c = 0; c < GRID_COLS; c++) {
    const colDebut = 1 + c * BLOC_WIDTH;
    sheet.setColumnWidth(colDebut + OFF_JOUR,        72);
    sheet.setColumnWidth(colDebut + OFF_TITRE,      275);
    sheet.setColumnWidth(colDebut + OFF_CAT,        125);
    sheet.setColumnWidth(colDebut + OFF_PLATEFORME, 150);
    sheet.setColumnWidth(colDebut + OFF_LIEN,       120);
    sheet.setColumnWidth(colDebut + OFF_STATUT,      45);
    if (c < GRID_COLS - 1) sheet.setColumnWidth(colDebut + COLS_PAR_MOIS, 18);
  }
  _alerte("✅ Largeurs réappliquées !");
}

// ============================================================
//   INITIALISATION & NAVIGATION FIGÉE
// ============================================================

function initialiserCalendrier() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ui = SpreadsheetApp.getUi();

  const feuilleARemplacer = ss.getSheetByName(NOM_FEUILLE);

  if (feuilleARemplacer) {
    const confirmation = ui.alert(
      "⚠️ Réinitialiser le calendrier ?",
      "Le calendrier va être entièrement reconstruit. Toutes tes données seront sauvegardées et réinjectées proprement. Continuer ?",
      ui.ButtonSet.YES_NO
    );
    if (confirmation !== ui.Button.YES) return;
  }

  let sauvegarde = [];
  const horodatage = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd_HH'h'mm");

  if (feuilleARemplacer) {
    sauvegarde = _sauvegarderDonneesGenerique(feuilleARemplacer);
    feuilleARemplacer.setName(`🗄️ BACKUP_${horodatage}`);
    feuilleARemplacer.hideSheet();
  } else {
    YEARS.forEach(annee => {
      const s = ss.getSheetByName("🗓️ " + annee);
      if (s) {
        sauvegarde.push(..._sauvegarderDonneesGenerique(s));
        s.setName(`🗄️ BACKUP_${horodatage}_${annee}`);
        s.hideSheet();
      }
    });
  }

  const compteurs = {};
  sauvegarde.forEach(d => {
    const p = _parseDateEntree(d.date);
    if (p.type === "mois") {
      const k = `${p.annee}_${p.mois - 1}`;
      compteurs[k] = (compteurs[k] || 0) + 1;
    } else if (p.type === "saison" || p.type === "annee") {
      const k = `${p.annee}_indet`;
      compteurs[k] = (compteurs[k] || 0) + 1;
    }
  });

  const fCal = ss.insertSheet(NOM_FEUILLE);
  fCal.setTabColor("#e63946");
  fCal.setHiddenGridlines(true);

  const colsNecessaires = LARGEUR_GRILLE + 1;
  if (fCal.getMaxColumns() < colsNecessaires) {
    fCal.insertColumnsAfter(fCal.getMaxColumns(), colsNecessaires - fCal.getMaxColumns());
  }

  ajusterLargeurColonnes();
  _creerHeader(fCal);

  let rowCurseur = GRID_START_ROW;
  const blocInfoMap = {};
  const yearRows = {};

  YEARS.forEach(annee => {
    yearRows[annee] = rowCurseur;
    rowCurseur = _creerBlocAnneeDynamique(fCal, annee, rowCurseur, compteurs, blocInfoMap);
  });

  _ajouterNavBarAnnees(fCal, yearRows);

  const res = _injecterSauvegardeEnBloc(fCal, sauvegarde, blocInfoMap);
  _rafraichirCompteursRapide(fCal);

  _getOrCreateFeuilleEnAttente(ss);
  _getOrCreateCorbeille(ss);
  _getOrCreateWatchlist(ss);
  appliquerMiseEnFormeConditionnelle(true);
  mettreEnValeurProchaineSortie();
  _invaliderCacheJSON();
  SpreadsheetApp.flush();

  ui.alert(`✅ Calendrier reconstruit sur une feuille unique !\n${res.total - res.echecs} sorties réinjectées.` + (res.echecs > 0 ? `\n\n⚠️ ${res.echecs} doublons / dates invalides ignorés (détail dans le BACKUP).` : ""));
}

function _creerHeader(sheet) {
  sheet.setRowHeight(1, 50);
  sheet.getRange(1, 1, 1, LARGEUR_GRILLE).merge()
    .setValue("📅  CALENDRIER DES SORTIES")
    .setBackground("#182433").setFontColor("#FFFFFF")
    .setFontSize(22).setFontWeight("bold")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");

  sheet.setRowHeight(2, 30);
  sheet.getRange(2, 1, 1, LARGEUR_GRILLE).merge()
    .setValue(`${YEARS.join(" • ")}   —   ${CATEGORIES.join("    ")}   —   ➕ Menu : 🗓️ Calendrier`)
    .setBackground("#F1F3F5").setFontColor("#68727D")
    .setFontSize(10).setFontStyle("italic")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");

  sheet.setRowHeight(3, 10);
  sheet.getRange(3, 1, 1, LARGEUR_GRILLE).setBackground("#FFFFFF");

  sheet.setRowHeight(4, 34);
  sheet.setRowHeight(5, 16);
  sheet.getRange(4, 1, 2, LARGEUR_GRILLE).merge()
    .setValue("⭐ Prochaine sortie : —")
    .setBackground("#FFF3CD").setFontColor("#765600")
    .setFontWeight("bold").setFontSize(14)
    .setHorizontalAlignment("center").setVerticalAlignment("middle");
}

function _ajouterNavBarAnnees(sheet, yearRows) {
  const sheetId = sheet.getSheetId();
  let texteFinal = "";
  const ranges = [];

  YEARS.forEach((annee, i) => {
    const label = "🗓️ ALLER À L'ANNÉE " + annee;
    const start = texteFinal.length;
    texteFinal += label;
    const end = texteFinal.length;
    ranges.push({ start, end, url: `#gid=${sheetId}&range=A${yearRows[annee]}` });
    if (i < YEARS.length - 1) texteFinal += "    ▶    ";
  });

  const rtv = SpreadsheetApp.newRichTextValue().setText(texteFinal);
  ranges.forEach(r => {
    rtv.setLinkUrl(r.start, r.end, r.url);
    rtv.setTextStyle(r.start, r.end, SpreadsheetApp.newTextStyle().setForegroundColor("#F5B82E").setBold(true).build());
  });

  sheet.setRowHeight(3, 30);
  sheet.getRange(3, 1, 1, LARGEUR_GRILLE).merge()
    .setRichTextValue(rtv.build())
    .setBackground("#1a1a2e").setFontSize(11)
    .setHorizontalAlignment("center").setVerticalAlignment("middle");

  sheet.setFrozenRows(5);
}

function _creerBlocAnneeDynamique(sheet, annee, rowStart, compteurs, blocInfoMap) {
  sheet.setRowHeight(rowStart, 48);
  sheet.getRange(rowStart, 1, 1, LARGEUR_GRILLE).merge()
    .setValue(`🗓️  SORTIES ${annee}`)
    .setBackground(COULEUR_ANNEE[annee] || "#182433")
    .setFontColor("#ffffff").setFontSize(19).setFontWeight("bold")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");

  let rCurseur = rowStart + 1;
  for (let r = 0; r < GRID_ROWS; r++) {
    const m1 = r * 2;
    const m2 = r * 2 + 1;
    const n1 = compteurs[`${annee}_${m1}`] || 0;
    const n2 = compteurs[`${annee}_${m2}`] || 0;
    const nbLignesPair = Math.max(MIN_LIGNES_PAR_MOIS, Math.max(n1, n2) + MARGE_LIGNES_VIDES);

    _creerBlocMoisDynamique(sheet, m1, rCurseur, nbLignesPair);
    _creerBlocMoisDynamique(sheet, m2, rCurseur, nbLignesPair);

    if (blocInfoMap) {
      blocInfoMap[`${annee}_${m1}`] = { ligneTitreMois: rCurseur, ligneData: rCurseur + 2, colDebut: 1, nbLignesData: nbLignesPair, annee, mois: m1 };
      blocInfoMap[`${annee}_${m2}`] = { ligneTitreMois: rCurseur, ligneData: rCurseur + 2, colDebut: 1 + BLOC_WIDTH, nbLignesData: nbLignesPair, annee, mois: m2 };
    }
    rCurseur += 2 + nbLignesPair + GRID_GAP_ROWS;
  }

  rCurseur += GAP_AVANT_INDET;
  const nbIndetNecessaire = Math.max(LIGNES_INDETERMINE, (compteurs[`${annee}_indet`] || 0) + MARGE_LIGNES_VIDES);
  _creerBlocIndetermineDynamique(sheet, annee, rCurseur, nbIndetNecessaire);
  if (blocInfoMap) blocInfoMap[`${annee}_indet`] = { ligneTitre: rCurseur, ligneData: rCurseur + 2, colDebut: 1, nbLignesData: nbIndetNecessaire, annee };

  rCurseur += 2 + nbIndetNecessaire;
  sheet.setRowHeight(rCurseur, 10);
  sheet.getRange(rCurseur, 1, 1, LARGEUR_GRILLE).setBackground("#E63946");

  return rCurseur + 1;
}

function _injecterSauvegardeEnBloc(sheet, sauvegarde, blocInfoMap) {
  const groupes = {};
  const titresVus = {};
  const echecs = [];

  sauvegarde.forEach(d => {
    const nom = (d.titre || "").toString().trim();
    if (!nom) return;

    const parsed = _parseDateEntree(d.date);
    let key, ligne;

    if (parsed.type === "annee" || parsed.type === "saison") {
      key = `${parsed.annee}_indet`;
      ligne = {
        periode: parsed.type === "saison" ? `${parsed.saison} ${parsed.annee}` : `${parsed.annee}`,
        titre: nom, cat: d.cat || CATEGORIES[0], plateforme: d.plateforme || "",
        lien: d.lien || "", statut: (d.statut && d.statut.toString().trim()) ? d.statut.toString().trim() : "❌",
        sortKey: parsed.type === "saison" ? SAISON_ORDRE[parsed.saison] : 99
      };
    } else if (parsed.type === "mois") {
      key = `${parsed.annee}_${parsed.mois - 1}`;
      const jourNum = (parsed.jour === "?" || parsed.jour === "") ? 99 : parseInt(parsed.jour, 10);
      ligne = {
        jour: jourNum === 99 ? "?" : _formaterCelluleJour(jourNum, parsed.annee, parsed.mois - 1),
        titre: nom, cat: d.cat || CATEGORIES[0], plateforme: d.plateforme || "",
        lien: d.lien || "", statut: (d.statut && d.statut.toString().trim()) ? d.statut.toString().trim() : "❌", sortKey: jourNum
      };
    } else {
      echecs.push(`${nom} (Date invalide: ${d.date})`);
      return;
    }

    if (!titresVus[key]) titresVus[key] = new Set();
    const nomNorm = _normSimple(nom);
    if (titresVus[key].has(nomNorm)) {
      echecs.push(`${nom}`);
      return;
    }
    titresVus[key].add(nomNorm);

    if (!groupes[key]) groupes[key] = [];
    groupes[key].push(ligne);
  });

  Object.keys(groupes).forEach(key => {
    const info = blocInfoMap[key];
    if (!info) return;

    const lignes = groupes[key].sort((a, b) => a.sortKey - b.sortKey);
    const estIndet = key.endsWith("_indet");

    const vals = lignes.map(l => [
      estIndet ? l.periode : l.jour,
      _neutraliserFormule(l.titre),
      l.cat,
      _neutraliserFormule(l.plateforme),
      _neutraliserFormule(l.lien),
      l.statut
    ]);
    while (vals.length < info.nbLignesData) vals.push(["", "", "", "", "", ""]);

    sheet.getRange(info.ligneData, info.colDebut, info.nbLignesData, COLS_PAR_MOIS).setValues(vals.slice(0, info.nbLignesData));

    if (estIndet) {
      _stylerBlocIndetermine(sheet, info, vals);
    } else {
      _stylerBlocMois(sheet, info, parseInt(key.split("_")[1], 10), vals, info.annee);
    }
  });

  return { total: sauvegarde.length, echecs: echecs.length, detailsEchecs: echecs };
}

function _creerBlocMoisDynamique(sheet, m, rowStart, nbLignes) {
  const colDebut = 1 + (m % GRID_COLS) * BLOC_WIDTH;
  const couleur = _couleurMois(m);

  sheet.setRowHeight(rowStart, 36);
  sheet.getRange(rowStart, colDebut, 1, COLS_PAR_MOIS).merge().setValue(MOIS_NOMS[m].toUpperCase()).setBackground(couleur).setFontColor("#ffffff").setFontSize(14).setFontWeight("bold").setHorizontalAlignment("center").setVerticalAlignment("middle");

  sheet.setRowHeight(rowStart + 1, 24);
  sheet.getRange(rowStart + 1, colDebut, 1, COLS_PAR_MOIS).setValues([["JOUR","TITRE","CATÉGORIE","OÙ VOIR","LIEN","STATUT"]]).setBackground(_assombrir(couleur)).setFontColor("#ffffff").setFontWeight("bold").setFontSize(9).setHorizontalAlignment("center").setVerticalAlignment("middle");

  const lineDataStart = rowStart + 2;
  sheet.setRowHeights(lineDataStart, nbLignes, 32);

  const bgRows = [];
  for (let r = 0; r < nbLignes; r++) bgRows.push(_ligneVide(r % 2 === 0 ? "#FFFFFF" : "#F6F7F8"));
  sheet.getRange(lineDataStart, colDebut, nbLignes, COLS_PAR_MOIS).setBackgrounds(bgRows);

  sheet.getRange(lineDataStart, colDebut + OFF_JOUR, nbLignes, 1).setHorizontalAlignment("center").setFontSize(10);
  sheet.getRange(lineDataStart, colDebut + OFF_TITRE, nbLignes, 1).setFontSize(11);
  sheet.getRange(lineDataStart, colDebut + OFF_CAT, nbLignes, 1).setHorizontalAlignment("center").setFontSize(10);
  sheet.getRange(lineDataStart, colDebut + OFF_PLATEFORME, nbLignes, 1).setHorizontalAlignment("center").setFontSize(10);
  sheet.getRange(lineDataStart, colDebut + OFF_LIEN, nbLignes, 1).setHorizontalAlignment("center").setFontSize(9);
  sheet.getRange(lineDataStart, colDebut + OFF_STATUT, nbLignes, 1).setHorizontalAlignment("center").setFontSize(13);

  _appliquerValidationCategorie(sheet.getRange(lineDataStart, colDebut + OFF_CAT, nbLignes, 1));
  _appliquerValidationPlateforme(sheet.getRange(lineDataStart, colDebut + OFF_PLATEFORME, nbLignes, 1));

  sheet.getRange(rowStart, colDebut, 2 + nbLignes, COLS_PAR_MOIS).setBorder(true,true,true,true,false,false,"#D9DEE3",SpreadsheetApp.BorderStyle.SOLID);
}

function _creerBlocIndetermineDynamique(sheet, annee, rowStart, nbLignes) {
  const nbL = nbLignes || LIGNES_INDETERMINE;
  sheet.setRowHeight(rowStart, 30);
  sheet.getRange(rowStart, 1, 1, LARGEUR_GRILLE).merge().setValue(`📆 DATE INDÉTERMINÉE / SAISON   (${annee})`).setBackground(COULEUR_INDETERMINE).setFontColor("#ffffff").setFontSize(12).setFontWeight("bold").setHorizontalAlignment("center").setVerticalAlignment("middle");

  sheet.setRowHeight(rowStart + 1, 22);
  sheet.getRange(rowStart + 1, 1, 1, COLS_PAR_MOIS).setValues([["PÉRIODE","TITRE","CATÉGORIE","OÙ VOIR","LIEN","STATUT"]]).setBackground(_assombrir(COULEUR_INDETERMINE)).setFontColor("#ffffff").setFontWeight("bold").setFontSize(9).setHorizontalAlignment("center").setVerticalAlignment("middle");

  const lineDataStart = rowStart + 2;
  sheet.setRowHeights(lineDataStart, nbL, 26);

  const bgRowsI = [];
  for (let r = 0; r < nbL; r++) bgRowsI.push(_ligneVide(r % 2 === 0 ? "#FFFFFF" : "#F6F7F8"));
  sheet.getRange(lineDataStart, 1, nbL, COLS_PAR_MOIS).setBackgrounds(bgRowsI);

  sheet.getRange(lineDataStart, 1 + OFF_JOUR, nbL, 1).setHorizontalAlignment("center").setFontSize(10);
  sheet.getRange(lineDataStart, 1 + OFF_TITRE, nbL, 1).setFontSize(10);
  sheet.getRange(lineDataStart, 1 + OFF_CAT, nbL, 1).setHorizontalAlignment("center").setFontSize(10);
  sheet.getRange(lineDataStart, 1 + OFF_PLATEFORME, nbL, 1).setHorizontalAlignment("center").setFontSize(10);
  sheet.getRange(lineDataStart, 1 + OFF_LIEN, nbL, 1).setHorizontalAlignment("center").setFontSize(9);
  sheet.getRange(lineDataStart, 1 + OFF_STATUT, nbL, 1).setHorizontalAlignment("center").setFontSize(13);

  _appliquerValidationCategorie(sheet.getRange(lineDataStart, 1 + OFF_CAT, nbL, 1));
  _appliquerValidationPlateforme(sheet.getRange(lineDataStart, 1 + OFF_PLATEFORME, nbL, 1));

  sheet.getRange(rowStart, 1, 2 + nbL, COLS_PAR_MOIS).setBorder(true,true,true,true,false,false,"#D9DEE3",SpreadsheetApp.BorderStyle.SOLID);
}

function _sauvegarderDonneesGenerique(sheet) {
  const maxRow = sheet.getMaxRows();
  const maxCol = sheet.getMaxColumns();
  if (maxRow === 0 || maxCol === 0) return [];

  const values = sheet.getRange(1, 1, maxRow, maxCol).getValues();
  const rtvs = sheet.getRange(1, 1, maxRow, maxCol).getRichTextValues();
  const anchors = [];

  for (let r = 0; r < values.length; r++) {
    for (let c = 0; c < values[r].length; c++) {
      if (typeof values[r][c] !== "string") continue;
      const txtNorm = _normSimple(values[r][c]);
      if (txtNorm === "") continue;

      const mAnnee = txtNorm.match(/sorties\s+(\d{4})/);
      if (mAnnee) { anchors.push({ row: r, type: "annee", annee: parseInt(mAnnee[1], 10), col: c }); continue; }

      const idxMois = MOIS_NOMS.findIndex(m => {
        const mn = _normSimple(m);
        return txtNorm === mn || txtNorm.startsWith(mn + " ");
      });
      if (idxMois !== -1) { anchors.push({ row: r, type: "mois", mois: idxMois, col: c }); continue; }

      if (txtNorm.includes("date indeterminee")) anchors.push({ row: r, type: "indet", col: c });
    }
  }
  anchors.sort((a, b) => a.row - b.row);

  let anneeCourante = null;
  const blocs = [];

  anchors.forEach(a => {
    if (a.type === "annee") { anneeCourante = a.annee; return; }
    blocs.push({ row: a.row, col: a.col, type: a.type, mois: a.mois, annee: anneeCourante });
  });

  const lignesAncrages = anchors.map(a => a.row).sort((x, y) => x - y);
  function _finDeBloc(ligneTitre) {
    for (let i = 0; i < lignesAncrages.length; i++) {
      if (lignesAncrages[i] > ligneTitre) return lignesAncrages[i] - 1;
    }
    return values.length - 1;
  }

  const sauvegarde = [];
  blocs.forEach(b => {
    if (b.annee === null || !YEARS.includes(b.annee)) return;

    const ligneDataDebut = b.row + 2;
    const ligneDataFin = _finDeBloc(b.row);
    if (ligneDataFin < ligneDataDebut) return;

    for (let r = ligneDataDebut; r <= ligneDataFin; r++) {
      if (!values[r]) break;
      const jourOuPeriode = (values[r][b.col + 0] || "").toString().trim();
      const titre = (values[r][b.col + 1] || "").toString().trim();
      const cat = (values[r][b.col + 2] || "").toString().trim();

      if (titre === "") continue;

      const plateforme = (values[r][b.col + 3] || "").toString().trim();
      let lien = (values[r][b.col + 4] || "").toString().trim();
      if (rtvs[r] && rtvs[r][b.col + 4] && rtvs[r][b.col + 4].getLinkUrl()) {
        lien = rtvs[r][b.col + 4].getLinkUrl();
      }
      const statut = (values[r][b.col + 5] || "").toString().trim();

      if (b.type === "indet") {
        sauvegarde.push({ titre, date: jourOuPeriode || `${b.annee}`, cat: cat || CATEGORIES[0], plateforme, lien, statut: statut || "❌" });
      } else {
        const jNum = _extraireNumJour(jourOuPeriode);
        sauvegarde.push({
          titre,
          date: `${jNum === null ? "?" : _pad2(jNum)}/${_pad2(b.mois+1)}/${b.annee}`,
          cat: cat || CATEGORIES[0], plateforme, lien, statut: statut || "❌"
        });
      }
    }
  });
  return sauvegarde;
}

function ajouterSortieDepuisHTML(data) {
  _exigerContexteTableur();
  const msg = insererEntree_(data.nom, data.date, data.categorie, data.plateforme, data.lien, data.vu);
  if (msg.startsWith("✅")) {
    enregistrerAjoutRecent_({ titre: data.nom.toString().trim(), dateStr: data.date.toString().trim() });
  }
  mettreEnValeurProchaineSortie();
  return msg;
}

// ============================================================
//   STYLING AVANCÉ (Compteurs, Liens Propres, Jours & Notes)
// ============================================================

function _rafraichirCompteursRapide(sheet) {
  if (!sheet) sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
  if (!sheet) return;
  const fullData = sheet.getDataRange().getValues();
  const index = _indexerGrille(fullData);

  YEARS.forEach(annee => {
    let totalAnnee = 0;
    let vusAnnee = 0;
    let ligneTitreAnnee = index.annees[annee] || -1;

    for (let m = 0; m < 12; m++) {
      const info = index.mois[`${annee}_${m}`];
      if (!info || info.ligneTitreMois === -1) continue;
      if (info.ligneAnnee) ligneTitreAnnee = info.ligneAnnee;

      let totalMois = 0;
      let vusMois = 0;
      const rStart = info.ligneData - 1;
      const cStart = info.colDebut - 1;

      for (let r = 0; r < info.nbLignesData; r++) {
        if (!fullData[rStart + r]) continue;
        const titre = (fullData[rStart + r][cStart + OFF_TITRE] || "").toString().trim();
        if (titre) {
          totalMois++;
          if (_statutEstVu_(fullData[rStart + r][cStart + OFF_STATUT])) vusMois++;
        }
      }

      totalAnnee += totalMois;
      vusAnnee += vusMois;

      const titreMois = totalMois > 0
        ? `${MOIS_NOMS[m].toUpperCase()}   (${totalMois} • ${vusMois} ✔️)`
        : MOIS_NOMS[m].toUpperCase();
      sheet.getRange(info.ligneTitreMois, info.colDebut).setValue(titreMois);
    }

    const infoI = index.indet[annee];
    if (infoI && infoI.ligneData !== -1) {
      let totalIndet = 0;
      let vusIndet = 0;
      const rStartI = infoI.ligneData - 1;
      for (let r = 0; r < infoI.nbLignesData; r++) {
        if (!fullData[rStartI + r]) continue;
        const titre = (fullData[rStartI + r][OFF_TITRE] || "").toString().trim();
        if (titre) {
          totalIndet++;
          if (_statutEstVu_(fullData[rStartI + r][OFF_STATUT])) vusIndet++;
        }
      }
      totalAnnee += totalIndet;
      vusAnnee += vusIndet;
      const titreIndet = totalIndet > 0
        ? `📆 DATE INDÉTERMINÉE / SAISON   (${annee})   —   ${totalIndet} sortie(s)`
        : `📆 DATE INDÉTERMINÉE / SAISON   (${annee})`;
      sheet.getRange(infoI.ligneTitre, 1).setValue(titreIndet);
    }

    if (ligneTitreAnnee !== -1) {
      const titreAnnee = totalAnnee > 0
        ? `🗓️  SORTIES ${annee}   —   ${totalAnnee} sortie(s) • ${vusAnnee} ✔️`
        : `🗓️  SORTIES ${annee}`;
      sheet.getRange(ligneTitreAnnee, 1).setValue(titreAnnee);
    }
  });
}

function _stylerBlocMois(sheet, info, numMois, valsExistants, anneeOpt) {
  if (!info || info.ligneData === -1) return;
  const range = sheet.getRange(info.ligneData, info.colDebut, info.nbLignesData, COLS_PAR_MOIS);
  const vals = valsExistants || range.getValues();
  const urlsExistantes = _extraireUrlsDepuisRange(sheet, info.ligneData, info.colDebut, info.nbLignesData);
  const couleurMois = _couleurMois(numMois);

  const bgs = [], fcs = [], fws = [], rtvLiens = [], notesJour = [];
  const auj = new Date(); auj.setHours(0, 0, 0, 0);
  const annee = anneeOpt || info.annee || new Date().getFullYear();

  vals.forEach((row, r) => {
    const titre = (row[OFF_TITRE] || "").toString().trim();
    const bgRow = r % 2 === 0 ? "#ffffff" : "#f6f7f8";

    if (titre) {
      const bgCat = _bgCouleurCat(row[OFF_CAT]);
      const jNum = _extraireNumJour(row[OFF_JOUR]);
      let bgJour = couleurMois;
      let noteTxt = "";

      if (jNum !== null && annee) {
        row[OFF_JOUR] = _formaterCelluleJour(jNum, annee, numMois);
        const dSortie = new Date(annee, numMois, jNum);
        dSortie.setHours(0, 0, 0, 0);
        const dow = dSortie.getDay();
        if (dow === 0 || dow === 6) bgJour = _assombrir(couleurMois);

        const diff = Math.round((dSortie.getTime() - auj.getTime()) / 86400000);
        const rel = diff === 0 ? "Aujourd'hui !" : diff === 1 ? "Demain" : diff > 1 ? `Dans ${diff} jours` : `Sorti il y a ${-diff} j.`;
        noteTxt = `${JOURS_FR_LONG[dow]} ${jNum} ${MOIS_NOMS[numMois].toLowerCase()} ${annee}\n${rel}`;
      }

      bgs.push([bgJour, bgCat, bgCat, bgCat, bgCat, bgCat]);
      fcs.push(["#ffffff", "#1a1a2e", "#20252b", "#20252b", "#1155cc", "#20252b"]);
      fws.push(["bold", "bold", "normal", "normal", "bold", "normal"]);
      notesJour.push([noteTxt]);

      const rawVal = (row[OFF_LIEN] || "").toString().trim();
      const urlFinale = /^https?:\/\//i.test(rawVal) ? rawVal : (urlsExistantes[r] || "");
      const rtv = SpreadsheetApp.newRichTextValue();
      if (urlFinale) {
        rtv.setText(_labelLienPropre(urlFinale)).setLinkUrl(urlFinale);
      } else {
        rtv.setText(rawVal);
      }
      rtvLiens.push([rtv.build()]);
    } else {
      bgs.push(Array(COLS_PAR_MOIS).fill(bgRow));
      fcs.push(Array(COLS_PAR_MOIS).fill("#20252b"));
      fws.push(Array(COLS_PAR_MOIS).fill("normal"));
      notesJour.push([""]);
      rtvLiens.push([SpreadsheetApp.newRichTextValue().setText("").build()]);
    }
  });

  range.setValues(vals);
  range.setBackgrounds(bgs);
  range.setFontColors(fcs);
  range.setFontWeights(fws);
  sheet.getRange(info.ligneData, info.colDebut + OFF_JOUR, info.nbLignesData, 1).setNotes(notesJour);
  sheet.getRange(info.ligneData, info.colDebut + OFF_LIEN, info.nbLignesData, 1).setRichTextValues(rtvLiens);
}

function _stylerBlocIndetermine(sheet, info, valsExistants) {
  if (!info || info.ligneData === -1) return;
  const range = sheet.getRange(info.ligneData, 1, info.nbLignesData, COLS_PAR_MOIS);
  const vals = valsExistants || range.getValues();
  const urlsExistantes = _extraireUrlsDepuisRange(sheet, info.ligneData, 1, info.nbLignesData);
  const bgs = [], fcs = [], fws = [], rtvLiens = [];

  vals.forEach((row, r) => {
    const titre = (row[OFF_TITRE] || "").toString().trim();
    const bgRow = r % 2 === 0 ? "#ffffff" : "#f6f7f8";
    if (titre) {
      const bgCat = _bgCouleurCat(row[OFF_CAT]);
      bgs.push([COULEUR_INDETERMINE, bgCat, bgCat, bgCat, bgCat, bgCat]);
      fcs.push(["#ffffff", "#1a1a2e", "#20252b", "#20252b", "#1155cc", "#20252b"]);
      fws.push(["bold", "bold", "normal", "normal", "bold", "normal"]);

      const rawVal = (row[OFF_LIEN] || "").toString().trim();
      const urlFinale = /^https?:\/\//i.test(rawVal) ? rawVal : (urlsExistantes[r] || "");
      const rtv = SpreadsheetApp.newRichTextValue();
      if (urlFinale) {
        rtv.setText(_labelLienPropre(urlFinale)).setLinkUrl(urlFinale);
      } else {
        rtv.setText(rawVal);
      }
      rtvLiens.push([rtv.build()]);
    } else {
      bgs.push(Array(COLS_PAR_MOIS).fill(bgRow));
      fcs.push(Array(COLS_PAR_MOIS).fill("#20252b"));
      fws.push(Array(COLS_PAR_MOIS).fill("normal"));
      rtvLiens.push([SpreadsheetApp.newRichTextValue().setText("").build()]);
    }
  });

  range.setValues(vals);
  range.setBackgrounds(bgs);
  range.setFontColors(fcs);
  range.setFontWeights(fws);
  sheet.getRange(info.ligneData, 1 + OFF_LIEN, info.nbLignesData, 1).setRichTextValues(rtvLiens);
}

// ============================================================
//   INSERTION, SUPPRESSION & REMPLISSAGE STATUT ❌
// ============================================================

function insererEntree_(nom, dateStr, cat, plateforme, lien, statut, options) {
  options = options || {};
  nom = (nom || "").toString().trim();
  if (!nom) return "❌ Le nom est vide.";

  cat = (cat && cat.toString().trim()) ? cat.toString().trim() : CATEGORIES[0];
  plateforme = (plateforme || "").toString().trim();
  lien = (lien || "").toString().trim();
  statut = (statut && statut.toString().trim()) ? statut.toString().trim() : "❌";

  let parsed = _parseDateEntree(dateStr);
  if (parsed.type === "invalide") return `❌ Date invalide : "${dateStr}" (${parsed.raison || "Format non reconnu"})`;

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(NOM_FEUILLE);
  if (!sheet) return `❌ Onglet "${NOM_FEUILLE}" introuvable.`;

  // Identité TMDB : pour les films, elle sert aussi à récupérer la date de sortie
  // officielle en France. La date US ou internationale saisie par la source n'est
  // jamais simplement décalée de deux jours : on utilise la vraie date française.
  const utiliserLot = !options.autoriserMajIndet && !options.sansLot;
  let identiteNouvelle = _extraireTMDBIdentite_(lien);
  if (!identiteNouvelle && !options.skipDateFranceNormalization && !options.skipDuplicateCheck) {
    identiteNouvelle = _rechercherIdentiteTMDBDoublon_(nom, cat, parsed.annee);
  } else if (!identiteNouvelle && utiliserLot && !options.skipDuplicateCheck) {
    identiteNouvelle = _rechercherIdentiteTMDBDoublon_(nom, cat, parsed.annee);
  }

  let dateFranceAppliquee = false;
  let dateFranceRetenue = null;
  if (!options.skipDateFranceNormalization && _typeTMDBDoublonDepuisCategorie_(cat) === "movie") {
    const normalisation = _normaliserDateFilmVersFrance_(nom, cat, lien, identiteNouvelle, parsed);
    if (normalisation.identite) identiteNouvelle = normalisation.identite;
    if (normalisation.dateFrance && normalisation.parsedFrance) {
      dateStr = normalisation.dateFrance;
      parsed = normalisation.parsedFrance;
      dateFranceAppliquee = true;
      dateFranceRetenue = normalisation.dateFrance;
    }
  }

  // Conserver le lien TMDB vérifié pour les prochaines détections et normalisations.
  if (identiteNouvelle && !lien) {
    lien = identiteNouvelle.url || `https://www.themoviedb.org/${identiteNouvelle.type}/${identiteNouvelle.id}`;
  }

  // Recherche sur tout le calendrier : les liens TMDB permettent aussi de repérer
  // une même œuvre déplacée d'une année à l'autre. Sans ID, le rapprochement textuel
  // reste volontairement limité à la même année pour éviter les remakes.
  const doublon = options.skipDuplicateCheck
    ? null
    : _trouverDoublonCalendrier_(sheet, nom, parsed.annee, cat, utiliserLot, lien, identiteNouvelle);
  if (doublon) {
    const locEx = doublon.indetermine
      ? `${doublon.periodeActuelle || doublon.annee}`
      : `${doublon.jourNum !== null ? _pad2(doublon.jourNum) + "/" : "?/"}${_pad2(doublon.mois + 1)}/${doublon.annee}`;

    // Si TMDB confirme qu'il s'agit exactement du même film et qu'une date France
    // officielle vient d'être trouvée, on corrige l'entrée existante au lieu de
    // bloquer l'opération en laissant l'ancienne date US dans le calendrier.
    if (dateFranceAppliquee && doublon._raisonDoublon === "TMDB") {
      const memeDate = _dateEntreeEgaleDateParse_(doublon, parsed);
      if (!memeDate) {
        const titreConserve = doublon.titre;
        const catConservee = doublon.cat || cat;
        const plateformeConservee = doublon.plateforme || plateforme;
        const lienConserve = doublon.lien || lien;
        const statutConserve = doublon.statut || statut;
        supprimerEntreeInterne_(ss, doublon, false, { skipRefresh: true });
        const resultatDeplacement = insererEntree_(titreConserve, dateFranceRetenue, catConservee,
          plateformeConservee, lienConserve, statutConserve, {
            sansLot: true,
            skipDuplicateCheck: true,
            skipDateFranceNormalization: true,
            skipRefresh: true
          });
        _rafraichirCompteursRapide(sheet);
        _invaliderCacheJSON();
        if (String(resultatDeplacement || "").startsWith("✅")) {
          return `🔄 DOUBLON RECONNU : « ${titreConserve} » existait déjà (${locEx}). Sa date a été corrigée vers la sortie française officielle : ${dateFranceRetenue}.`;
        }
        return `⚠️ L'ancienne entrée a été retirée, mais le déplacement vers ${dateFranceRetenue} a échoué : ${resultatDeplacement}`;
      }
    }

    const existantSansJourPrecis = doublon.indetermine || doublon.jourNum === null;
    const nouvelleDatePrecise = parsed.type === "mois" && parsed.jour !== "?";

    if (existantSansJourPrecis && nouvelleDatePrecise && options.autoriserMajIndet) {
      if (!plateforme && doublon.plateforme) plateforme = doublon.plateforme;
      if (!lien && doublon.lien) lien = doublon.lien;
      supprimerEntreeInterne_(ss, doublon, false, { skipRefresh: !!options.skipRefresh });
    } else {
      return `⚠️ DOUBLON : "${doublon.titre}" existe déjà (${locEx})${dateFranceAppliquee ? ` • date France TMDB : ${dateFranceRetenue}` : ""}.`;
    }
  }
  // Pas de mémoire de lot séparée : chaque ajout est immédiatement écrit dans la grille,
  // et la prochaine insertion relit donc déjà l'entrée précédente.

  if (parsed.type === "annee" || parsed.type === "saison") {
    return _insererEntreeIndetermine(sheet, nom, parsed, cat, plateforme, lien, statut, options);
  }

  const jourNum = (parsed.jour === "?" || parsed.jour === "") ? 99 : parseInt(parsed.jour, 10);
  const info = _infoMois(sheet, parsed.annee, parsed.mois - 1);
  if (info.ligneData === -1) return `❌ Bloc introuvable pour ${MOIS_NOMS[parsed.mois - 1]} ${parsed.annee}.`;

  const colDebut = info.colDebut;
  let range = sheet.getRange(info.ligneData, colDebut, info.nbLignesData, COLS_PAR_MOIS);
  let vals = range.getValues();
  let urlsActuelles = _extraireUrlsDepuisRange(sheet, info.ligneData, colDebut, info.nbLignesData);

  for (let i = 0; i < vals.length; i++) {
    if (urlsActuelles[i]) vals[i][OFF_LIEN] = urlsActuelles[i];
  }

  let ligneInsert = -1, dernierRempli = -1;
  for (let i = 0; i < vals.length; i++) {
    const t = vals[i][OFF_TITRE];
    if (t !== "" && t !== null && t !== undefined) {
      dernierRempli = i;
      const jEx = _extraireNumJour(vals[i][OFF_JOUR]);
      const jourEx = jEx === null ? 99 : jEx;
      if (ligneInsert === -1 && jourNum <= jourEx) ligneInsert = i;
    }
  }

  if (dernierRempli >= info.nbLignesData - 1) {
    const ligneDernierData = info.ligneData + info.nbLignesData - 1;
    sheet.insertRowAfter(ligneDernierData);
    sheet.setRowHeight(ligneDernierData + 1, 32);

    for (let c = 0; c < GRID_COLS; c++) {
      const colD = 1 + c * BLOC_WIDTH;
      _appliquerValidationCategorie(sheet.getRange(ligneDernierData + 1, colD + OFF_CAT, 1, 1));
      _appliquerValidationPlateforme(sheet.getRange(ligneDernierData + 1, colD + OFF_PLATEFORME, 1, 1));
      sheet.getRange(info.ligneTitreMois, colD, 2 + info.nbLignesData + 1, COLS_PAR_MOIS).setBorder(true,true,true,true,false,false,"#D9DEE3",SpreadsheetApp.BorderStyle.SOLID);
    }
    info.nbLignesData += 1;
    range = sheet.getRange(info.ligneData, colDebut, info.nbLignesData, COLS_PAR_MOIS);
    vals = range.getValues();
    urlsActuelles = _extraireUrlsDepuisRange(sheet, info.ligneData, colDebut, info.nbLignesData);
    for (let i = 0; i < vals.length; i++) {
      if (urlsActuelles[i]) vals[i][OFF_LIEN] = urlsActuelles[i];
    }
  }

  if (ligneInsert === -1) ligneInsert = dernierRempli + 1;
  if (ligneInsert < 0) ligneInsert = 0;

  const cellJour = jourNum === 99 ? "?" : _formaterCelluleJour(jourNum, parsed.annee, parsed.mois - 1);
  vals.splice(ligneInsert, 0, [cellJour, _neutraliserFormule(nom), cat, _neutraliserFormule(plateforme), _neutraliserFormule(lien), statut]);
  if (vals.length > info.nbLignesData) vals.pop();

  range.setValues(vals);
  _stylerBlocMois(sheet, info, parsed.mois - 1, vals, parsed.annee);
  if (!options.skipRefresh) {
    _rafraichirCompteursRapide(sheet);
    _invaliderCacheJSON();
  }
  return dateFranceAppliquee
    ? `✅ "${nom}" ajouté !\n🇫🇷 Date française officielle TMDB retenue : ${dateFranceRetenue}.`
    : `✅ "${nom}" ajouté !`;
}

function _insererEntreeIndetermine(sheet, nom, parsed, cat, plateforme, lien, statut, options) {
  options = options || {};
  const annee = parsed.annee;
  const info = _infoIndetermine(sheet, annee);
  if (info.ligneData === -1) return `❌ Bloc indéterminé introuvable pour ${annee}.`;

  const periodeAff = parsed.type === "saison" ? `${parsed.saison} ${annee}` : `${annee}`;
  const cleSort = parsed.type === "saison" ? SAISON_ORDRE[parsed.saison] : 99;

  let range = sheet.getRange(info.ligneData, 1, info.nbLignesData, COLS_PAR_MOIS);
  let vals = range.getValues();
  let urlsActuelles = _extraireUrlsDepuisRange(sheet, info.ligneData, 1, info.nbLignesData);

  for (let i = 0; i < vals.length; i++) {
    if (urlsActuelles[i]) vals[i][OFF_LIEN] = urlsActuelles[i];
  }

  let ligneInsert = -1, dernierRempli = -1;
  for (let i = 0; i < vals.length; i++) {
    const t = vals[i][OFF_TITRE];
    if (t !== "" && t !== null && t !== undefined) {
      dernierRempli = i;
      const cleEx = _cleSortPeriode(vals[i][OFF_JOUR]);
      if (ligneInsert === -1 && cleSort <= cleEx) ligneInsert = i;
    }
  }

  if (dernierRempli >= info.nbLignesData - 1) {
    const ligneDernierData = info.ligneData + info.nbLignesData - 1;
    sheet.insertRowAfter(ligneDernierData);
    sheet.setRowHeight(ligneDernierData + 1, 26);

    _appliquerValidationCategorie(sheet.getRange(ligneDernierData + 1, 1 + OFF_CAT, 1, 1));
    _appliquerValidationPlateforme(sheet.getRange(ligneDernierData + 1, 1 + OFF_PLATEFORME, 1, 1));
    sheet.getRange(info.ligneTitre, 1, 2 + info.nbLignesData + 1, COLS_PAR_MOIS).setBorder(true,true,true,true,false,false,"#D9DEE3",SpreadsheetApp.BorderStyle.SOLID);

    info.nbLignesData += 1;
    range = sheet.getRange(info.ligneData, 1, info.nbLignesData, COLS_PAR_MOIS);
    vals = range.getValues();
    urlsActuelles = _extraireUrlsDepuisRange(sheet, info.ligneData, 1, info.nbLignesData);
    for (let i = 0; i < vals.length; i++) {
      if (urlsActuelles[i]) vals[i][OFF_LIEN] = urlsActuelles[i];
    }
  }

  if (ligneInsert === -1) ligneInsert = dernierRempli + 1;
  if (ligneInsert < 0) ligneInsert = 0;

  vals.splice(ligneInsert, 0, [periodeAff, _neutraliserFormule(nom), cat, _neutraliserFormule(plateforme), _neutraliserFormule(lien), statut]);
  if (vals.length > info.nbLignesData) vals.pop();

  range.setValues(vals);
  _stylerBlocIndetermine(sheet, info, vals);
  if (!options.skipRefresh) {
    _rafraichirCompteursRapide(sheet);
    _invaliderCacheJSON();
  }
  return `✅ "${nom}" ajouté (date indéterminée)`;
}

function remplirCasesVidesParCroix() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
  if (!sheet) return _alerte(`❌ Onglet "${NOM_FEUILLE}" introuvable.`);

  const fullData = sheet.getDataRange().getValues();
  const vides = _parcourirEntrees(fullData, e => !e.statut);

  if (vides.length > 0) {
    vides.forEach(e => {
      fullData[e.ligneAbs - 1][e.colDebut - 1 + OFF_STATUT] = "❌";
    });
    sheet.getRange(1, 1, fullData.length, fullData[0].length).setValues(fullData);
  }

  _invaliderCacheJSON();
  _alerte(`✅ ${vides.length} statut(s) vide(s) remplacé(s) par ❌.`);
}

function supprimerEntreeInterne_(ss, cible, archiver, options) {
  options = options || {};
  if (archiver) {
    const horodatage = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm");
    const dateRestaurable = cible.indetermine
      ? (cible.periodeActuelle || `${cible.annee}`)
      : `${cible.jourNum !== null ? cible.jourNum : "?"}/${cible.mois + 1}/${cible.annee}`;
    const fC = _getOrCreateCorbeille(ss);
    const rowC = fC.getLastRow() + 1;
    fC.getRange(rowC, 2).setNumberFormat("@");
    fC.getRange(rowC, 1, 1, 7).setValues([[
      _neutraliserFormule(cible.titre),
      _neutraliserFormule(dateRestaurable),
      cible.cat,
      _neutraliserFormule(cible.plateforme),
      _neutraliserFormule(cible.lien),
      cible.statut,
      horodatage
    ]]);
  }

  const sheet = ss.getSheetByName(NOM_FEUILLE);
  const infoRef = cible.indetermine ? _infoIndetermine(sheet, cible.annee) : _infoMois(sheet, cible.annee, cible.mois);
  const offsetLigne = cible.ligneAbs - infoRef.ligneData;

  const range = sheet.getRange(infoRef.ligneData, cible.colDebut, infoRef.nbLignesData, COLS_PAR_MOIS);
  const vals = range.getValues();
  const urlsActuelles = _extraireUrlsDepuisRange(sheet, infoRef.ligneData, cible.colDebut, infoRef.nbLignesData);
  for (let i = 0; i < vals.length; i++) {
    if (urlsActuelles[i]) vals[i][OFF_LIEN] = urlsActuelles[i];
  }

  if (offsetLigne >= 0 && offsetLigne < vals.length) {
    vals.splice(offsetLigne, 1);
    vals.push(["", "", "", "", "", ""]);
    range.setValues(vals);
  }

  if (cible.indetermine) _stylerBlocIndetermine(sheet, infoRef, vals);
  else _stylerBlocMois(sheet, infoRef, cible.mois, vals, cible.annee);

  if (!options.skipRefresh) {
    _rafraichirCompteursRapide(sheet);
    _invaliderCacheJSON();
  }
}

// ============================================================
//   GESTION PROCHAINE SORTIE & SORTIES DU JOUR (J-0)
// ============================================================

function mettreEnValeurProchaineSortie() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
  if (!sheet) return;
  _invaliderCacheJSON();

  const props = PropertiesService.getScriptProperties();
  const anciensHighlightsStr = props.getProperty(PROP_KEY_HIGHLIGHTS);
  if (anciensHighlightsStr) {
    try {
      const anciens = JSON.parse(anciensHighlightsStr);
      anciens.forEach(a => {
        if (a.ligne && a.col) {
          sheet.getRange(a.ligne, a.col, 1, COLS_PAR_MOIS).setBorder(false, false, false, false, false, false);
        }
        if (a.indet) {
          _stylerBlocIndetermine(sheet, _infoIndetermine(sheet, a.annee));
        } else {
          _stylerBlocMois(sheet, _infoMois(sheet, a.annee, a.mois), a.mois, null, a.annee);
        }
      });
    } catch (e) {}
  }

  const aujourdhui = new Date();
  aujourdhui.setHours(0, 0, 0, 0);
  const candidats = [];
  const fullData = sheet.getDataRange().getValues();
  const index = _indexerGrille(fullData);

  YEARS.forEach(annee => {
    for (let m = 0; m < 12; m++) {
      const info = index.mois[`${annee}_${m}`];
      if (!info || info.ligneData === -1) continue;
      const rStart = info.ligneData - 1;
      const cStart = info.colDebut - 1;

      for (let r = 0; r < info.nbLignesData; r++) {
        if (!fullData[rStart + r]) continue;
        const titre = (fullData[rStart + r][cStart + OFF_TITRE] || "").toString().trim();
        const jour = _extraireNumJour(fullData[rStart + r][cStart + OFF_JOUR]);
        const statut = (fullData[rStart + r][cStart + OFF_STATUT] || "").toString().trim();

        if (titre && jour !== null && !_statutEstVu_(statut)) {
          const dateSortie = new Date(annee, m, jour);
          dateSortie.setHours(0, 0, 0, 0);
          if (dateSortie >= aujourdhui) {
            candidats.push({ date: dateSortie, ligne: info.ligneData + r, col: info.colDebut, titre, annee, mois: m, indet: false });
          }
        }
      }
    }
  });

  if (candidats.length === 0) {
    sheet.getRange(4, 1).setValue("⭐ Prochaine sortie : —");
    sheet.getRange(4, 1, 2, LARGEUR_GRILLE).setBackground("#FFF3CD").setFontColor("#765600");
    props.deleteProperty(PROP_KEY_HIGHLIGHTS);
    return;
  }

  candidats.sort((a, b) => a.date - b.date);
  const dateCible = candidats[0].date.getTime();
  const prochaines = candidats.filter(c => c.date.getTime() === dateCible);
  const estAujourdhui = (dateCible === aujourdhui.getTime());

  const jourFormate = String(candidats[0].date.getDate()).padStart(2, "0");
  const moisFormate = String(candidats[0].date.getMonth() + 1).padStart(2, "0");
  const anneeFormate = candidats[0].date.getFullYear();

  if (estAujourdhui) {
    prochaines.forEach(c => {
      sheet.getRange(c.ligne, c.col, 1, COLS_PAR_MOIS).setBackground("#E8F5E9").setBorder(true, true, true, true, false, false, "#2E7D32", SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
      sheet.getRange(c.ligne, c.col + OFF_JOUR).setBackground("#2E7D32").setFontColor("#FFFFFF").setFontWeight("bold");
      sheet.getRange(c.ligne, c.col + OFF_TITRE).setFontWeight("bold").setFontColor("#1B5E20");
    });

    const headerText = `🎉 SORTIE(S) DU JOUR (${jourFormate}/${moisFormate}) : ${prochaines.map(c => c.titre).join(", ")}`;
    sheet.getRange(4, 1).setValue(headerText);
    sheet.getRange(4, 1, 2, LARGEUR_GRILLE).setBackground("#D1E7DD").setFontColor("#0F5132");
  } else {
    prochaines.forEach(c => {
      sheet.getRange(c.ligne, c.col, 1, COLS_PAR_MOIS).setBackground("#FFF8C5").setBorder(true, true, true, true, false, false, "#F0B429", SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
      sheet.getRange(c.ligne, c.col + OFF_JOUR).setBackground("#F0B429").setFontColor("#1A1A2E").setFontWeight("bold");
      sheet.getRange(c.ligne, c.col + OFF_TITRE).setFontWeight("bold").setFontColor("#7D4E00");
    });

    const diffJours = Math.round((candidats[0].date - aujourdhui) / 86400000);
    const headerText = `⭐ Prochaine sortie (dans ${diffJours} j. • ${jourFormate}/${moisFormate}/${anneeFormate}) : ${prochaines.map(c => c.titre).join(", ")}`;
    sheet.getRange(4, 1).setValue(headerText);
    sheet.getRange(4, 1, 2, LARGEUR_GRILLE).setBackground("#FFF3CD").setFontColor("#765600");
  }

  props.setProperty(PROP_KEY_HIGHLIGHTS, JSON.stringify(prochaines.map(p => ({ ligne: p.ligne, col: p.col, annee: p.annee, mois: p.mois, indet: p.indet }))));
}

function _choisirParmiResultats(ui, resultats) {
  if (resultats.length === 0) return null;
  if (resultats.length === 1) return resultats[0];

  const liste = resultats.map((r, i) => `${i + 1}. ${r.titre}  —  ${r.indetermine ? r.periodeActuelle + ' ' + r.annee : MOIS_NOMS[r.mois] + ' ' + r.annee + ' (jour: ' + r.jourActuel + ')'}`).join("\n");
  const repChoix = ui.prompt("Plusieurs résultats trouvés", `Indique le numéro souhaité :\n\n${liste}`, ui.ButtonSet.OK_CANCEL);

  if (repChoix.getSelectedButton() !== ui.Button.OK) return null;
  const idx = parseInt(repChoix.getResponseText().trim(), 10) - 1;

  if (isNaN(idx) || idx < 0 || idx >= resultats.length) { ui.alert("❌ Numéro invalide."); return null; }
  return resultats[idx];
}

function rechercherSortieRapide() {
  const ui = SpreadsheetApp.getUi();
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
  const rep = ui.prompt("🔎 Recherche globale", "Nom :", ui.ButtonSet.OK_CANCEL);
  if (rep.getSelectedButton() !== ui.Button.OK) return;

  const recherche = _normSimple(rep.getResponseText());
  const res = _parcourirEntrees(sheet, e => _normSimple(e.titre).includes(recherche));

  if (res.length === 0) return ui.alert(`❌ Aucun résultat pour "${rep.getResponseText().trim()}".`);

  const liste = res.map(r => `• ${r.titre}  —  ${r.indetermine ? r.periodeActuelle + ' ' + r.annee : r.jourActuel + '/' + (r.mois+1) + '/' + r.annee}  —  ${r.cat}  ${r.statut}`).join("\n");
  ui.alert(`🔎 ${res.length} résultat(s)`, liste, ui.ButtonSet.OK);
}

function modifierDate() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(NOM_FEUILLE);
  const ui = SpreadsheetApp.getUi();

  const repNom = ui.prompt("✏️ Modifier une date", "Nom de l'œuvre :", ui.ButtonSet.OK_CANCEL);
  if (repNom.getSelectedButton() !== ui.Button.OK) return;

  const q = _normSimple(repNom.getResponseText());
  const cible = _choisirParmiResultats(ui, _parcourirEntrees(sheet, e => _normSimple(e.titre).includes(q)));
  if (!cible) return;

  const repDate = ui.prompt(`✏️ Nouvelle date pour "${cible.titre}"`, "JJ/MM/AAAA, MM/AAAA ou Saison AAAA...", ui.ButtonSet.OK_CANCEL);
  if (repDate.getSelectedButton() !== ui.Button.OK) return;

  const nvDate = repDate.getResponseText().trim();
  if (!nvDate) return ui.alert("❌ Date vide.");

  const verif = _parseDateEntree(nvDate);
  if (verif.type === "invalide") return ui.alert(`❌ Date invalide : "${nvDate}" (${verif.raison})`);

  const ancDate = cible.indetermine ? (cible.periodeActuelle || `${cible.annee}`) : `${cible.jourNum !== null ? cible.jourNum : "?"}/${cible.mois + 1}/${cible.annee}`;
  supprimerEntreeInterne_(ss, cible, false);

  const msg = insererEntree_(cible.titre, nvDate, cible.cat, cible.plateforme, cible.lien, cible.statut);
  if (!msg.startsWith("✅")) {
    insererEntree_(cible.titre, ancDate, cible.cat, cible.plateforme, cible.lien, cible.statut);
    return ui.alert(`${msg}\n\n↩️ Remis à l'origine (${ancDate}).`);
  }

  mettreEnValeurProchaineSortie();
  ui.alert(msg);
}

function marquerStatutSortie() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(NOM_FEUILLE);
  const ui = SpreadsheetApp.getUi();

  const repNom = ui.prompt("✅ Statut", "Nom :", ui.ButtonSet.OK_CANCEL);
  if (repNom.getSelectedButton() !== ui.Button.OK) return;

  const q = _normSimple(repNom.getResponseText());
  const cible = _choisirParmiResultats(ui, _parcourirEntrees(sheet, e => _normSimple(e.titre).includes(q)));
  if (!cible) return;

  const rep = ui.prompt(`Statut de "${cible.titre}"`, "1 = ✔️ Vu\n2 = ❌ Pas vu\n3 = Effacer", ui.ButtonSet.OK_CANCEL);
  if (rep.getSelectedButton() !== ui.Button.OK) return;

  const val = {"1":"✔️", "2":"❌"}[rep.getResponseText().trim()] || "";
  sheet.getRange(cible.ligneAbs, cible.colDebut + OFF_STATUT).setValue(val);

  mettreEnValeurProchaineSortie();
  _rafraichirCompteursRapide(sheet);
  _invaliderCacheJSON();
  ui.alert("✅ Statut mis à jour !");
}

function supprimerSortie() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(NOM_FEUILLE);
  const ui = SpreadsheetApp.getUi();

  const repNom = ui.prompt("🗑️ Supprimer", "Nom :", ui.ButtonSet.OK_CANCEL);
  if (repNom.getSelectedButton() !== ui.Button.OK) return;

  const q = _normSimple(repNom.getResponseText());
  const cible = _choisirParmiResultats(ui, _parcourirEntrees(sheet, e => _normSimple(e.titre).includes(q)));
  if (!cible) return;

  supprimerEntreeInterne_(ss, cible, true);
  mettreEnValeurProchaineSortie();
  ui.alert(`✅ "${cible.titre}" déplacé dans la corbeille.`);
}

function restaurerSortie() {
  const ui = SpreadsheetApp.getUi();
  const fCorbeille = _getOrCreateCorbeille(SpreadsheetApp.getActiveSpreadsheet());
  const data = fCorbeille.getDataRange().getValues();

  if (data.length <= 1) return ui.alert("♻️ Corbeille vide.");

  const rep = ui.prompt("♻️ Restaurer", `Indique le numéro :\n\n${data.slice(1).map((r, i) => `${i + 1}. ${r[0]} (${r[1]})`).join("\n")}`, ui.ButtonSet.OK_CANCEL);
  if (rep.getSelectedButton() !== ui.Button.OK) return;

  const idx = parseInt(rep.getResponseText().trim(), 10) - 1;
  if (isNaN(idx) || idx < 0 || idx >= data.length - 1) return ui.alert("❌ Numéro invalide.");

  const row = data[idx + 1];
  const msg = insererEntree_(row[0], row[1], row[2], row[3], row[4], row[5]);

  if (!msg.startsWith("✅")) return ui.alert(`❌ Erreur lors de la restauration : ${msg}`);

  fCorbeille.deleteRow(idx + 2);
  mettreEnValeurProchaineSortie();
  ui.alert(msg);
}

// ============================================================
//   MOTEUR D'ENRICHISSEMENT OPTIMISÉ (Jeux, Séries, Films & Animés)
// ============================================================

function _cleAffiche_(titre) {
  return _normaliserTitre(_extraireTitreSansEpisode(titre))
    .replace(/\b(saison|season|s)\s*\d+\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function _nettoyerHtmlTexte_(html) {
  return (html || "")
    .toString()
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function _getOrCreateAffiches(ss) {
  let f = ss.getSheetByName(NOM_FEUILLE_AFFICHES);
  if (!f) {
    f = ss.insertSheet(NOM_FEUILLE_AFFICHES);
    f.setTabColor("#d4a949");
    f.getRange(1, 1, 1, 9).setValues([["CLÉ (auto)", "TITRE", "CATÉGORIE", "AFFICHE (URL)", "NOTE /10", "RÉSUMÉ", "BANDE-ANNONCE", "SOURCE (« manuel » = protégé)", "MISE À JOUR"]])
      .setFontWeight("bold").setBackground("#1e1e34").setFontColor("#ffffff");
    f.setColumnWidths(1, 1, 170);
    f.setColumnWidths(2, 1, 220);
    f.setColumnWidths(3, 1, 110);
    f.setColumnWidths(4, 1, 320);
    f.setColumnWidths(5, 1, 80);
    f.setColumnWidths(6, 1, 320);
    f.setColumnWidths(7, 1, 220);
    f.setColumnWidths(8, 1, 170);
    f.setColumnWidths(9, 1, 140);
    f.setFrozenRows(1);
  }
  return f;
}

function _lireAffiches_() {
  const map = {};
  try {
    const f = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE_AFFICHES);
    if (!f || f.getLastRow() < 2) return map;
    f.getRange(2, 1, f.getLastRow() - 1, 9).getValues().forEach(r => {
      const url = _urlSure(r[3]);
      if (r[0] && url) map[r[0]] = { affiche: url, note: (r[4] === "" || isNaN(Number(r[4]))) ? null : Number(r[4]), resume: (r[5] || "").toString(), trailer: _urlSure(r[6]) };
    });
  } catch (e) { Logger.log("Erreur _lireAffiches_: " + e.message); }
  return map;
}

function _meilleurJeuIGDB_(liste, titre, annee) {
  const n = x => _normaliserTitre(x).replace(/[^a-z0-9]/g, "");
  const tg = n(titre);
  let best = null, bestScore = -1, bestTitre = false;
  liste.forEach((g, i) => {
    const noms = [g.name].concat((g.alternative_names || []).map(a => a.name)).map(n).filter(Boolean);
    const exact = noms.indexOf(tg) >= 0;
    const proche = noms.some(x => tg && (x.indexOf(tg) >= 0 || tg.indexOf(x) >= 0));
    const an = g.first_release_date ? new Date(g.first_release_date * 1000).getUTCFullYear() : 0;
    const s = (exact ? 4 : proche ? 2 : 0) + (annee && an && Math.abs(an - annee) <= 1 ? 1.5 : 0) + (g.cover ? 0.5 : 0) - i * 0.01;
    if (s > bestScore) { bestScore = s; best = g; bestTitre = exact || proche; }
  });
  return (best && best.cover && (bestTitre || bestScore >= 2)) ? best : null;
}

function _affichesJeux_(items, clientId, token) {
  const hdr = { "Client-ID": clientId, "Authorization": `Bearer ${token}` };
  const champs = "fields name,alternative_names.name,summary,total_rating,first_release_date,cover.image_id,videos.video_id,videos.name; limit 6;";
  for (let passe = 0; passe < 2; passe++) {
    const cibles = items.filter(x => !x.res).map(x => ({ x: x, q: _essaisRecherche(x.titre)[passe] })).filter(o => o.q);
    for (let i = 0; i < cibles.length; i += 10) {
      const lot = cibles.slice(i, i + 10);
      const corps = lot.map((o, k) => `query games "q${k}" { search "${o.q.replace(/"/g, '\\"')}"; ${champs} };`).join("\n");
      let liste = null;
      try {
        const resp = _fetchRetry_({ url: "https://api.igdb.com/v4/multiquery", method: "post", headers: hdr, payload: corps, muteHttpExceptions: true }, 300);
        if (resp.getResponseCode() === 200) liste = JSON.parse(resp.getContentText());
      } catch (err) { Logger.log("IGDB affiches: " + err.message); }
      if (!Array.isArray(liste)) continue;
      liste.forEach(r => {
        const k = parseInt(String(r.name).slice(1), 10);
        const o = lot[k];
        if (!o || !r.result || !r.result.length) return;
        const g = _meilleurJeuIGDB_(r.result, o.x.titre, o.x.annee);
        if (!g) return;
        const vids = g.videos || [];
        const v = vids.filter(z => /trailer/i.test(z.name || ""))[0] || vids[0];
        o.x.res = {
          affiche: `https://images.igdb.com/igdb/image/upload/t_cover_big/${g.cover.image_id}.jpg`,
          note: g.total_rating ? Math.round(g.total_rating) / 10 : "",
          resume: (g.summary || "").slice(0, 600),
          trailer: v ? "https://www.youtube.com/watch?v=" + v.video_id : "",
          source: "igdb"
        };
      });
    }
  }
}

function _affichesSeries_(items, apiKey) {
  if (PropertiesService.getScriptProperties().getProperty("TMDB_COMMERCIAL_LICENSED") !== "true") { Logger.log("Affiches TMDB suspendues : licence commerciale non confirmée."); return; }
  for (let passe = 0; passe < 2; passe++) {
    const cibles = [];
    items.filter(x => !x.res).forEach(x => {
      const m = (x.lien || "").match(/themoviedb\.org\/tv\/(\d+)/);
      const essais = _essaisRecherche(x.titre);
      if (passe === 0 && m) {
        cibles.push({ x: x, direct: true, req: { url: `https://api.themoviedb.org/3/tv/${m[1]}?api_key=${apiKey}&language=fr-FR&append_to_response=videos`, muteHttpExceptions: true } });
      } else if (essais[passe]) {
        cibles.push({ x: x, direct: false, req: { url: `https://api.themoviedb.org/3/search/tv?api_key=${apiKey}&language=fr-FR&query=${encodeURIComponent(essais[passe])}`, muteHttpExceptions: true } });
      }
    });
    if (!cibles.length) continue;
    const reps = _fetchAllTMDBParLots_(cibles.map(o => o.req));
    const aCompleterVideos = [];

    cibles.forEach((o, idx) => {
      const resp = reps[idx];
      if (!resp || resp.getResponseCode() !== 200) return;
      try {
        const json = JSON.parse(resp.getContentText());
        const d = o.direct ? json : (json.results || []).filter(r => r.poster_path)[0];
        if (!d || !d.poster_path) return;
        const vids = (d.videos && d.videos.results) || [];
        const yt = vids.find(v => v.site === "YouTube" && v.type === "Trailer") || vids.find(v => v.site === "YouTube");
        o.x.res = {
          affiche: "https://image.tmdb.org/t/p/w500" + d.poster_path,
          note: d.vote_average ? Math.round(d.vote_average * 10) / 10 : "",
          resume: (d.overview || "").slice(0, 600),
          trailer: yt ? "https://www.youtube.com/watch?v=" + yt.key : "",
          source: "tmdb:tv:" + d.id
        };
        if (!o.direct && !yt) {
          aCompleterVideos.push({ x: o.x, req: { url: `https://api.themoviedb.org/3/tv/${d.id}/videos?api_key=${apiKey}`, muteHttpExceptions: true } });
        }
      } catch (err) {}
    });

    if (aCompleterVideos.length) {
      const vidReps = _fetchAllTMDBParLots_(aCompleterVideos.map(v => v.req));
      vidReps.forEach((vResp, vIdx) => {
        if (!vResp || vResp.getResponseCode() !== 200) return;
        try {
          const vids = JSON.parse(vResp.getContentText()).results || [];
          const yt = vids.find(v => v.site === "YouTube" && (v.type === "Trailer" || v.type === "Teaser")) || vids.find(v => v.site === "YouTube");
          if (yt) aCompleterVideos[vIdx].x.res.trailer = "https://www.youtube.com/watch?v=" + yt.key;
        } catch (e) {}
      });
    }
  }
}

function _affichesFilms_(items, apiKey) {
  if (PropertiesService.getScriptProperties().getProperty("TMDB_COMMERCIAL_LICENSED") !== "true") { Logger.log("Affiches TMDB suspendues : licence commerciale non confirmée."); return; }
  for (let passe = 0; passe < 2; passe++) {
    const cibles = [];
    items.filter(x => !x.res).forEach(x => {
      const m = (x.lien || "").match(/themoviedb\.org\/movie\/(\d+)/);
      const essais = _essaisRecherche(x.titre);
      if (passe === 0 && m) {
        cibles.push({ x: x, direct: true, req: { url: `https://api.themoviedb.org/3/movie/${m[1]}?api_key=${apiKey}&language=fr-FR&append_to_response=videos`, muteHttpExceptions: true } });
      } else if (essais[passe]) {
        const anneeParam = (passe === 0 && x.annee) ? `&primary_release_year=${x.annee}` : "";
        cibles.push({ x: x, direct: false, req: { url: `https://api.themoviedb.org/3/search/movie?api_key=${apiKey}&language=fr-FR&query=${encodeURIComponent(essais[passe])}${anneeParam}`, muteHttpExceptions: true } });
      }
    });
    if (!cibles.length) continue;
    const reps = _fetchAllTMDBParLots_(cibles.map(o => o.req));
    const aCompleterVideos = [];

    cibles.forEach((o, idx) => {
      const resp = reps[idx];
      if (!resp || resp.getResponseCode() !== 200) return;
      try {
        const json = JSON.parse(resp.getContentText());
        const d = o.direct ? json : (json.results || []).filter(r => r.poster_path)[0];
        if (!d || !d.poster_path) return;
        const vids = (d.videos && d.videos.results) || [];
        const yt = vids.find(v => v.site === "YouTube" && v.type === "Trailer") || vids.find(v => v.site === "YouTube");
        o.x.res = {
          affiche: "https://image.tmdb.org/t/p/w500" + d.poster_path,
          note: d.vote_average ? Math.round(d.vote_average * 10) / 10 : "",
          resume: (d.overview || "").slice(0, 600),
          trailer: yt ? "https://www.youtube.com/watch?v=" + yt.key : "",
          source: "tmdb:movie:" + d.id
        };
        if (!o.direct && !yt) {
          aCompleterVideos.push({ x: o.x, req: { url: `https://api.themoviedb.org/3/movie/${d.id}/videos?api_key=${apiKey}`, muteHttpExceptions: true } });
        }
      } catch (err) {}
    });

    if (aCompleterVideos.length) {
      const vidReps = _fetchAllTMDBParLots_(aCompleterVideos.map(v => v.req));
      vidReps.forEach((vResp, vIdx) => {
        if (!vResp || vResp.getResponseCode() !== 200) return;
        try {
          const vids = JSON.parse(vResp.getContentText()).results || [];
          const yt = vids.find(v => v.site === "YouTube" && (v.type === "Trailer" || v.type === "Teaser")) || vids.find(v => v.site === "YouTube");
          if (yt) aCompleterVideos[vIdx].x.res.trailer = "https://www.youtube.com/watch?v=" + yt.key;
        } catch (e) {}
      });
    }
  }
}

function _affichesAnimes_(items) {
  if (!_anilistAutoriseCalendrier_()) { Logger.log("AniList désactivé : autorisation écrite compatible requise pour un calendrier commercial."); return; }
  const TAILLE = 5;
  for (let i = 0; i < items.length; i += TAILLE) {
    const lot = items.slice(i, i + TAILLE);
    const vars = {};
    lot.forEach((x, k) => { vars["s" + k] = _extraireNomBaseAnime(x.titre); });
    const decl = lot.map((x, k) => `$s${k}: String`).join(", ");
    const corps = lot.map((x, k) => `
      a${k}: Page(perPage: 1) {
        media(search: $s${k}, type: ANIME, sort: SEARCH_MATCH) {
          id
          coverImage { extraLarge large }
          averageScore
          description(asHtml: false)
          trailer { id site }
        }
      }`).join("\n");

    let data = null;
    try {
      const resp = _fetchRetry_({
        url: "https://graphql.anilist.co",
        method: "post",
        contentType: "application/json",
        muteHttpExceptions: true,
        payload: JSON.stringify({ query: `query (${decl}) {\n${corps}\n}`, variables: vars })
      }, i === 0 ? 0 : 750);
      if (resp.getResponseCode() === 200) data = JSON.parse(resp.getContentText()).data || null;
    } catch (err) { Logger.log("AniList affiches: " + err.message); }

    if (!data) continue;
    lot.forEach((x, k) => {
      const m = data["a" + k] && data["a" + k].media && data["a" + k].media[0];
      if (!m || !m.coverImage) return;
      const img = m.coverImage.extraLarge || m.coverImage.large || "";
      if (!img) return;
      const tr = (m.trailer && m.trailer.site === "youtube" && m.trailer.id)
        ? `https://www.youtube.com/watch?v=${m.trailer.id}`
        : "";
      x.res = {
        affiche: img,
        note: m.averageScore ? Math.round(m.averageScore) / 10 : "",
        resume: _nettoyerHtmlTexte_(m.description).slice(0, 600),
        trailer: tr,
        source: "anilist:" + m.id
      };
    });
  }
}

function _enrichirAffichesCore(forcer) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(NOM_FEUILLE);
  const fAff = _getOrCreateAffiches(ss);
  const props = PropertiesService.getScriptProperties();
  const tmdbKey = props.getProperty(PROP_KEY_TMDB);
  const igdbId = props.getProperty(PROP_KEY_IGDB_CLIENT_ID);
  const igdbSecret = props.getProperty(PROP_KEY_IGDB_CLIENT_SECRET);
  const igdbToken = (igdbId && igdbSecret) ? _obtenirTokenIGDB(igdbId, igdbSecret) : null;

  const last = fAff.getLastRow();
  const vals = last >= 2 ? fAff.getRange(2, 1, last - 1, 9).getValues() : [];
  const ligne = {};
  vals.forEach((r, i) => { ligne[r[0]] = { row: i + 2, url: !!r[3], manuel: String(r[7]).trim().toLowerCase() === "manuel" }; });

  const aTraiter = [], vus = {};
  _parcourirEntrees(sheet, e => _estJeu(e.cat) || _estFilmOuSerie(e.cat) || _estAnime(e.cat)).forEach(e => {
    const cle = _cleAffiche_(e.titre);
    if (!cle || vus[cle]) return;
    vus[cle] = true;
    const ex = ligne[cle];
    if (ex && (ex.manuel || (ex.url && !forcer))) return;
    aTraiter.push({ cle: cle, cat: e.cat, annee: e.annee, titre: e.titre, lien: e.lien || "", res: null });
  });
  if (!aTraiter.length) return { trouvees: 0, introuvables: [], ignore: "" };

  const jeux = aTraiter.filter(x => _estJeu(x.cat));
  const series = aTraiter.filter(x => x.cat === "📺 Séries");
  const films = aTraiter.filter(x => x.cat === "🎬 Films" || x.cat === CATEGORIE_LEGACY_FILMS_SERIES);
  const animes = aTraiter.filter(x => _estAnime(x.cat));

  let ignore = "";
  const tmdbAutorise = props.getProperty("TMDB_COMMERCIAL_LICENSED") === "true";
  if (jeux.length) {
    if (igdbId && igdbSecret && igdbToken) _affichesJeux_(jeux, igdbId, igdbToken);
    else ignore += (igdbId && igdbSecret) ? "Jeux ignorés (échec token IGDB). " : "Jeux ignorés (clés IGDB manquantes). ";
  }
  if (series.length) {
    if (!tmdbKey) ignore += "Séries ignorées (clé TMDB manquante). ";
    else if (!tmdbAutorise) ignore += "Séries ignorées (TMDB_COMMERCIAL_LICENSED ≠ true). ";
    else _affichesSeries_(series, tmdbKey);
  }
  if (films.length) {
    if (!tmdbKey) ignore += "Films ignorés (clé TMDB manquante). ";
    else if (!tmdbAutorise) ignore += "Films ignorés (TMDB_COMMERCIAL_LICENSED ≠ true). ";
    else _affichesFilms_(films, tmdbKey);
  }
  if (animes.length) {
    if (_anilistAutoriseCalendrier_()) _affichesAnimes_(animes);
    else ignore += "Animés ignorés (AniList désactivé dans le code). ";
  }

  const maintenant = Utilities.formatDate(new Date(), FUSEAU_FR, "dd/MM/yyyy HH:mm");
  const ajouts = [];
  let trouvees = 0;
  const introuvables = [];
  aTraiter.forEach(x => {
    const r = x.res;
    if (r) trouvees++; else introuvables.push(_extraireTitreSansEpisode(x.titre));
    const titreBase = _extraireTitreSansEpisode(x.titre).replace(/\[.*?\]/g, " ").replace(/\s+/g, " ").trim();
    const rowVals = [
      x.cle,
      _neutraliserFormule(titreBase),
      x.cat,
      r ? _neutraliserFormule(r.affiche) : "",
      r ? r.note : "",
      r ? _neutraliserFormule(r.resume) : "",
      r ? _neutraliserFormule(r.trailer) : "",
      r ? r.source : "introuvable",
      maintenant
    ];
    const ex = ligne[x.cle];
    if (ex) fAff.getRange(ex.row, 1, 1, 9).setValues([rowVals]);
    else ajouts.push(rowVals);
  });
  if (ajouts.length) fAff.getRange(fAff.getLastRow() + 1, 1, ajouts.length, 9).setValues(ajouts);
  return { trouvees: trouvees, introuvables: introuvables, ignore: ignore };
}

function recupererAffiches() { enrichirAuChoix("5"); }

function enrichirAuChoix(choixPre) {
  const ui = SpreadsheetApp.getUi();
  let choix = (typeof choixPre === "string") ? choixPre : null;

  if (!choix) {
    const repChoix = ui.prompt("🚀 Enrichissement global", "1 = 🍿 Animés\n2 = 🖼️ Films & Séries\n3 = 🎮 Jeux\n4 = 🔥 TOUT (inclut les affiches)\n5 = 🖼️ Affiches, notes & résumés (Tous types)", ui.ButtonSet.OK_CANCEL);
    if (repChoix.getSelectedButton() !== ui.Button.OK) return;
    choix = repChoix.getResponseText().trim();
  }

  const repForcer = ui.alert("⚙️ Mode", "Réécrire les infos existantes même si elles sont déjà remplies ?", ui.ButtonSet.YES_NO_CANCEL);
  if (repForcer === ui.Button.CANCEL) return;
  const forcer = repForcer === ui.Button.YES;

  const props = PropertiesService.getScriptProperties();
  const tmdbKey = props.getProperty(PROP_KEY_TMDB);
  const igdbId = props.getProperty(PROP_KEY_IGDB_CLIENT_ID);
  const igdbSecret = props.getProperty(PROP_KEY_IGDB_CLIENT_SECRET);

  const rapport = [];

  if (["1", "4"].includes(choix)) {
    const r = _enrichirAnimesCore(forcer);
    rapport.push(`🍿 Animés: ${r.majPlat} plateformes, ${r.majLien} liens`);
  }

  if (["2", "4"].includes(choix)) {
    if (!tmdbKey) ui.alert("🔑 Clé TMDB manquante.");
    else {
      const r = _enrichirTMDBCore(tmdbKey, forcer);
      rapport.push(`🖼️ Films/Séries: ${r.majPlat} plateformes, ${r.majLien} liens`);
    }
  }

  if (["3", "4"].includes(choix)) {
    if (!igdbId || !igdbSecret) ui.alert("🔑 Clés IGDB manquantes.");
    else {
      const tok = _obtenirTokenIGDB(igdbId, igdbSecret);
      if (tok) {
        const r = _enrichirIGDBCore(igdbId, tok, forcer);
        rapport.push(`🎮 Jeux: ${r.majPlat} plateformes, ${r.majLien} liens`);
      }
    }
  }

  if (["4", "5"].includes(choix)) {
    const r = _enrichirAffichesCore(forcer);
    let l = `🖼️ Affiches: ${r.trouvees} trouvée(s), ${r.introuvables.length} introuvable(s)`;
    if (r.introuvables.length) l += " (" + r.introuvables.slice(0, 8).join(", ") + (r.introuvables.length > 8 ? "…" : "") + ")";
    if (r.ignore) l += "\n⚠️ " + r.ignore;
    rapport.push(l);
  }

  _invaliderCacheJSON();
  SpreadsheetApp.flush();
  ui.alert("✅ Terminé !\n" + rapport.join("\n"));
}

function _rechercherUnAnimeAniList_(q) {
  if (!_anilistAutoriseCalendrier_()) return null;
  try {
    const resp = _fetchRetry_({
      url: "https://graphql.anilist.co", method: "post", contentType: "application/json", muteHttpExceptions: true,
      payload: JSON.stringify({
        query: `query ($s: String) { Page(perPage: 1) { media(search: $s, type: ANIME, sort: SEARCH_MATCH) { siteUrl externalLinks { url site type } } } }`,
        variables: { s: q }
      })
    }, 1000);
    if (resp.getResponseCode() !== 200) return null;
    const m = JSON.parse(resp.getContentText()).data?.Page?.media?.[0];
    return m ? { siteUrl: m.siteUrl, liensExternes: m.externalLinks || [] } : null;
  } catch (err) { return null; }
}

function _chercherAnimesAniList_(entries) {
  if (!_anilistAutoriseCalendrier_()) return new Array(entries.length).fill(null);
  const TAILLE = 6;
  const out = new Array(entries.length).fill(null);
  for (let i = 0; i < entries.length; i += TAILLE) {
    const lot = entries.slice(i, i + TAILLE);
    const vars = {};
    lot.forEach((e, k) => { vars["s" + k] = _extraireNomBaseAnime(e.titre); });
    const decl = lot.map((e, k) => `$s${k}: String`).join(", ");
    const corps = lot.map((e, k) => `a${k}: Page(perPage: 1) { media(search: $s${k}, type: ANIME, sort: SEARCH_MATCH) { siteUrl externalLinks { url site type } } }`).join("\n");
    let data = null;
    try {
      const resp = _fetchRetry_({
        url: "https://graphql.anilist.co", method: "post", contentType: "application/json", muteHttpExceptions: true,
        payload: JSON.stringify({ query: `query (${decl}) {\n${corps}\n}`, variables: vars })
      }, i === 0 ? 0 : 700);
      if (resp.getResponseCode() === 200) data = JSON.parse(resp.getContentText()).data || null;
    } catch (err) {}
    if (data) {
      lot.forEach((e, k) => {
        const m = data["a" + k] && data["a" + k].media && data["a" + k].media[0];
        if (m) out[i + k] = { siteUrl: m.siteUrl, liensExternes: m.externalLinks || [] };
      });
    } else {
      lot.forEach((e, k) => { out[i + k] = _rechercherUnAnimeAniList_(vars["s" + k]); });
    }
  }
  return out;
}

function _enrichirAnimesCore(forcer) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
  const fullData = sheet.getDataRange().getValues();
  const entries = _parcourirEntrees(sheet, e => _estAnime(e.cat) && (forcer || !e.plateforme || !e.lien));
  if (entries.length === 0) return { majPlat: 0, majLien: 0, echecs: 0 };

  let majPlat = 0, majLien = 0, echecs = 0;
  const modifs = [];

  const resultats = _chercherAnimesAniList_(entries);

  entries.forEach((e, idx) => {
    const res = resultats[idx];

    if (res) {
      const m = { ligneAbs: e.ligneAbs, colDebut: e.colDebut, annee: e.annee, mois: e.mois, indetermine: e.indetermine };
      if ((forcer || !e.lien) && res.siteUrl) {
        m.lien = res.siteUrl;
        majLien++;
      }
      if (forcer || !e.plateforme) {
        const plat = _plateformeDepuisAniList(res.liensExternes);
        if (plat) {
          m.plateforme = plat;
          majPlat++;
        }
      }
      if (m.lien !== undefined || m.plateforme !== undefined) modifs.push(m);
    } else {
      echecs++;
    }
  });

  _appliquerModificationsBatch(sheet, fullData, modifs);
  return { majPlat, majLien, echecs };
}

function _rechercherProchainEpisodeAniList(titre) {
  if (!_anilistAutoriseCalendrier_()) return null;
  const requetes = _essaisRechercheAnime(titre);

  for (const q of requetes) {
    try {
      const resp = UrlFetchApp.fetch("https://graphql.anilist.co", {
        method: "post",
        contentType: "application/json",
        muteHttpExceptions: true,
        payload: JSON.stringify({
          query: `query ($search: String) {
            Page(perPage: 5) {
              media(search: $search, type: ANIME, sort: SEARCH_MATCH) {
                siteUrl
                status
                title { romaji english }
                nextAiringEpisode { airingAt episode }
                externalLinks { url site type }
              }
            }
          }`,
          variables: { search: q }
        })
      });

      if (resp.getResponseCode() === 200) {
        const liste = JSON.parse(resp.getContentText()).data?.Page?.media;
        if (liste && liste.length > 0) {
          const match = liste.find(m => m.nextAiringEpisode) || null;
          if (match && match.nextAiringEpisode) {
            return {
              siteUrl: match.siteUrl,
              liensExternes: match.externalLinks || [],
              episode: match.nextAiringEpisode.episode,
              airingAt: match.nextAiringEpisode.airingAt
            };
          }
        }
      }
    } catch (e) {
      Logger.log(`Erreur AniList nextEp (${q}): ` + e.message);
    }
  }
  return null;
}

function _enrichirTMDBCore(apiKey, forcer) {
  if (PropertiesService.getScriptProperties().getProperty("TMDB_COMMERCIAL_LICENSED") !== "true") {
    Logger.log("Enrichissement TMDB suspendu : licence commerciale non confirmée.");
    return { majPlat: 0, majLien: 0, echecs: 0, suspendu: true };
  }
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
  const fullData = sheet.getDataRange().getValues();
  const entries = _parcourirEntrees(sheet, e => _estFilmOuSerie(e.cat) && (forcer || !e.plateforme || !e.lien));
  if (entries.length === 0) return { majPlat: 0, majLien: 0, echecs: 0 };

  let majPlat = 0, majLien = 0, echecs = 0;
  const modifsMap = {};

  const searchRequests = entries.map(e => {
    const type = e.cat === "📺 Séries" ? "tv" : "movie";
    const q = _essaisRecherche(e.titre)[0] || e.titre;
    const anneeParam = type === "movie" ? `&primary_release_year=${e.annee}` : "";
    return {
      url: `https://api.themoviedb.org/3/search/${type}?api_key=${apiKey}&language=fr-FR&query=${encodeURIComponent(q)}${anneeParam}`,
      muteHttpExceptions: true
    };
  });

  const searchResponses = _fetchAllTMDBParLots_(searchRequests);
  const foundItems = [];
  const providerRequests = [];

  entries.forEach((e, idx) => {
    const resp = searchResponses[idx];
    let res = null;
    if (resp && resp.getResponseCode() === 200) {
      try {
        const json = JSON.parse(resp.getContentText());
        if (json.results && json.results.length > 0) {
          const type = e.cat === "📺 Séries" ? "tv" : "movie";
          res = { type, id: json.results[0].id, entryIdx: idx };
        }
      } catch (err) {}
    }

    if (res) {
      foundItems.push(res);
      if (forcer || !e.lien) {
        modifsMap[idx] = { ligneAbs: e.ligneAbs, colDebut: e.colDebut, annee: e.annee, mois: e.mois, indetermine: e.indetermine, lien: `https://www.themoviedb.org/${res.type}/${res.id}` };
        majLien++;
      }
      providerRequests.push({
        url: `https://api.themoviedb.org/3/${res.type}/${res.id}/watch/providers?api_key=${apiKey}`,
        muteHttpExceptions: true
      });
    } else {
      echecs++;
    }
  });

  if (providerRequests.length > 0) {
    const providerResponses = _fetchAllTMDBParLots_(providerRequests);
    providerResponses.forEach((pResp, pIdx) => {
      if (pResp && pResp.getResponseCode() === 200) {
        try {
          const json = JSON.parse(pResp.getContentText());
          if (json.results && json.results.FR && json.results.FR.flatrate && json.results.FR.flatrate.length > 0) {
            const plat = _mapProviderVersPlateforme(json.results.FR.flatrate[0].provider_name);
            if (plat) {
              const eIdx = foundItems[pIdx].entryIdx;
              const origEntry = entries[eIdx];
              if (!modifsMap[eIdx]) modifsMap[eIdx] = { ligneAbs: origEntry.ligneAbs, colDebut: origEntry.colDebut, annee: origEntry.annee, mois: origEntry.mois, indetermine: origEntry.indetermine };
              modifsMap[eIdx].plateforme = plat;
              majPlat++;
            }
          }
        } catch (err) {}
      }
    });
  }

  _appliquerModificationsBatch(sheet, fullData, Object.values(modifsMap));
  return { majPlat, majLien, echecs };
}

function _isoVersJJMMAAAA(iso) {
  const p = (iso || "").toString().slice(0, 10).split("-");
  return (p.length === 3 && p[0].length === 4) ? `${p[2]}/${p[1]}/${p[0]}` : null;
}

function _dateReleaseFR(res, apiKey) {
  if (!res) return null;

  if (res.type === "movie") {
    try {
      const url = `https://api.themoviedb.org/3/movie/${res.id}/release_dates?api_key=${apiKey}`;
      const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
      const json = JSON.parse(resp.getContentText());
      const fr = (json.results || []).find(r => r.iso_3166_1 === "FR");

      if (fr && fr.release_dates && fr.release_dates.length > 0) {
        const priorites = [3, 2, 4, 5, 6, 1];
        let choisie = null;
        for (const p of priorites) {
          choisie = fr.release_dates.find(d => d.type === p);
          if (choisie) break;
        }
        if (choisie && choisie.release_date) return _isoVersJJMMAAAA(choisie.release_date);
      }
    } catch (e) {
      Logger.log("Erreur _dateReleaseFR (movie): " + e.message);
    }
  }

  return _isoVersJJMMAAAA(res.dateSortie);
}

/**
 * Extrait uniquement une date de sortie officiellement enregistrée pour la France.
 * Contrairement à _dateReleaseFR(), cette fonction ne retombe JAMAIS sur la date
 * mondiale/américaine lorsqu'aucune date FR n'est disponible.
 */
function _extraireDateFranceOfficielle_(json) {
  const pays = (json && json.results || []).find(r => r.iso_3166_1 === "FR");
  if (!pays || !Array.isArray(pays.release_dates) || !pays.release_dates.length) return null;

  // Priorité au cinéma français : sortie cinéma, puis sortie limitée, puis
  // numérique/physique/TV si aucun calendrier cinéma n'est renseigné.
  const priorites = [3, 2, 4, 5, 6, 1];
  for (const type of priorites) {
    const dates = pays.release_dates
      .filter(x => x.type === type && x.release_date && /^\d{4}-\d{2}-\d{2}/.test(x.release_date))
      .sort((a, b) => a.release_date.localeCompare(b.release_date));
    if (dates.length) return _isoVersJJMMAAAA(dates[0].release_date);
  }
  return null;
}

function _cleCacheDateFranceTMDB_(id) {
  return "TMDB_FR_DATE_MOVIE_" + String(id);
}

/**
 * Récupère les dates France TMDB pour une liste d'identifiants film, avec cache
 * et requêtes groupées. Retourne une Map id -> JJ/MM/AAAA ou null.
 */
function _chargerDatesFranceFilmsTMDB_(identites, apiKey) {
  const resultat = new Map();
  const uniques = [...new Map((identites || [])
    .filter(x => x && x.type === "movie" && x.id)
    .map(x => [String(x.id), { type: "movie", id: String(x.id) }])).values()];
  if (!uniques.length || !apiKey) return resultat;

  const cache = CacheService.getScriptCache();
  const cles = uniques.map(x => _cleCacheDateFranceTMDB_(x.id));
  const cacheValeurs = cache.getAll(cles) || {};
  const aCharger = [];

  uniques.forEach(x => {
    const cle = _cleCacheDateFranceTMDB_(x.id);
    const valeur = cacheValeurs[cle];
    if (valeur !== undefined) {
      resultat.set(x.id, valeur === "__AUCUNE_DATE_FR__" ? null : valeur);
    } else {
      aCharger.push(x);
    }
  });

  if (aCharger.length) {
    const requetes = aCharger.map(x => ({
      url: `https://api.themoviedb.org/3/movie/${encodeURIComponent(x.id)}/release_dates?api_key=${encodeURIComponent(apiKey)}`,
      muteHttpExceptions: true
    }));
    let reponses = [];
    try {
      reponses = _fetchAllTMDBParLots_(requetes);
    } catch (e) {
      Logger.log("Erreur récupération des dates françaises TMDB : " + e.message);
      aCharger.forEach(x => resultat.set(x.id, null));
      return resultat;
    }

    const aMettreEnCache = {};
    aCharger.forEach((x, i) => {
      let dateFR = null;
      const resp = reponses[i];
      // Ne mémoriser l'absence de date FR que si TMDB a réellement répondu 200.
      // Une panne, une clé invalide ou un quota dépassé ne doit pas bloquer les essais suivants.
      if (resp && resp.getResponseCode() === 200) {
        try {
          dateFR = _extraireDateFranceOfficielle_(JSON.parse(resp.getContentText()));
          aMettreEnCache[_cleCacheDateFranceTMDB_(x.id)] = dateFR || "__AUCUNE_DATE_FR__";
        } catch (e) {
          Logger.log(`Réponse release_dates illisible (${x.id}) : ${e.message}`);
        }
      }
      resultat.set(x.id, dateFR);
    });
    try { cache.putAll(aMettreEnCache, 21600); } catch (e) {}
  }
  return resultat;
}

function _dateEntreeEgaleDateParse_(entree, parsed) {
  if (!entree || !parsed || parsed.type !== "mois" || parsed.jour === "?") return false;
  return !entree.indetermine && Number(entree.annee) === Number(parsed.annee)
    && Number(entree.mois) === Number(parsed.mois - 1)
    && Number(entree.jourNum) === Number(parsed.jour);
}

/**
 * Normalise la date d'un film vers sa date France TMDB lorsqu'elle existe.
 * L'identification doit être confirmée par un ID TMDB direct ou par la recherche
 * stricte déjà utilisée par le moteur de dédoublonnage.
 */
function _normaliserDateFilmVersFrance_(titre, cat, lien, identiteConnue, parsedSource) {
  if (_typeTMDBDoublonDepuisCategorie_(cat) !== "movie") {
    return { identite: identiteConnue || _extraireTMDBIdentite_(lien), dateFrance: null, appliquee: false };
  }
  const apiKey = PropertiesService.getScriptProperties().getProperty(PROP_KEY_TMDB);
  if (!apiKey) return { identite: identiteConnue || _extraireTMDBIdentite_(lien), dateFrance: null, appliquee: false, raison: "clé TMDB absente" };

  let identite = identiteConnue || _extraireTMDBIdentite_(lien);
  if (!identite) identite = _rechercherIdentiteTMDBDoublon_(titre, cat, parsedSource && parsedSource.annee);
  if (!identite || identite.type !== "movie" || !identite.id) {
    return { identite: null, dateFrance: null, appliquee: false, raison: "identité TMDB non confirmée" };
  }

  const dates = _chargerDatesFranceFilmsTMDB_([identite], apiKey);
  const dateFrance = dates.get(String(identite.id)) || null;
  if (!dateFrance) return { identite, dateFrance: null, appliquee: false, raison: "aucune date France TMDB" };

  const parsedFrance = _parseDateEntree(dateFrance);
  if (parsedFrance.type !== "mois" || parsedFrance.jour === "?") {
    return { identite, dateFrance: null, appliquee: false, raison: "date France invalide" };
  }
  if (!YEARS.includes(parsedFrance.annee)) {
    return { identite, dateFrance, appliquee: false, raison: `date France hors calendrier (${parsedFrance.annee})` };
  }

  return {
    identite,
    dateFrance,
    parsedFrance,
    appliquee: !_dateEntreeEgaleDateParse_({
      annee: parsedSource.annee,
      mois: parsedSource.mois - 1,
      jourNum: parsedSource.jour === "?" ? null : Number(parsedSource.jour),
      indetermine: parsedSource.type !== "mois"
    }, parsedFrance)
  };
}

/**
 * Outil de rattrapage : corrige les dates déjà inscrites dans le calendrier.
 * Il ne supprime aucune œuvre et ne fusionne aucun doublon : il déplace chaque
 * entrée ayant un ID TMDB confirmé vers la date France officielle.
 */
function corrigerDatesFilmsVersFrance() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ui = SpreadsheetApp.getUi();
  const sheet = ss.getSheetByName(NOM_FEUILLE);
  const apiKey = PropertiesService.getScriptProperties().getProperty(PROP_KEY_TMDB);
  if (!sheet) return ui.alert(`❌ Onglet « ${NOM_FEUILLE} » introuvable.`);
  if (!apiKey) return ui.alert("❌ Clé TMDB manquante. Configure-la dans ⚙️ Configuration & API.");

  const entries = _parcourirEntrees(sheet, e => _typeTMDBDoublonDepuisCategorie_(e.cat) === "movie");
  if (!entries.length) return ui.alert("Aucun film à analyser.");

  const resolues = [];
  let sansIdentite = 0;
  let sansDateFrance = 0;
  let horsPeriode = 0;
  let recherchesSansLien = 0;

  entries.forEach(e => {
    let identite = _extraireTMDBIdentite_(e.lien || "");
    // Les lignes qui n'ont pas encore de lien TMDB peuvent tout de même être
    // reconnues, mais on limite ces recherches pour éviter de vider le quota.
    if (!identite && recherchesSansLien < 25) {
      recherchesSansLien++;
      identite = _rechercherIdentiteTMDBDoublon_(e.titre, e.cat, e.annee);
    }
    if (!identite || identite.type !== "movie") { sansIdentite++; return; }
    resolues.push({ entree: e, identite });
  });

  if (!resolues.length) {
    return ui.alert(`Aucun ID TMDB fiable trouvé.\nFilms analysés : ${entries.length}\nSans identité TMDB : ${sansIdentite}\n\nLance d'abord « Enrichir Films/Séries (TMDB) » pour ajouter les liens TMDB.`);
  }

  const datesFR = _chargerDatesFranceFilmsTMDB_(resolues.map(x => x.identite), apiKey);
  const corrections = [];
  resolues.forEach(x => {
    const dateFR = datesFR.get(String(x.identite.id));
    if (!dateFR) { sansDateFrance++; return; }
    const parsedFR = _parseDateEntree(dateFR);
    if (parsedFR.type !== "mois" || parsedFR.jour === "?") { sansDateFrance++; return; }
    if (!YEARS.includes(parsedFR.annee)) { horsPeriode++; return; }
    if (!_dateEntreeEgaleDateParse_(x.entree, parsedFR)) {
      corrections.push({ entree: x.entree, identite: x.identite, dateFR, parsedFR });
    }
  });

  if (!corrections.length) {
    return ui.alert(`✅ Vérification terminée.\nFilms analysés : ${entries.length}\nDéjà à la date France : ${entries.length - sansDateFrance - horsPeriode - sansIdentite}\nÀ corriger : 0\nSans date France : ${sansDateFrance}\nSans ID TMDB fiable : ${sansIdentite}\nHors période du calendrier : ${horsPeriode}`);
  }

  const confirmation = ui.alert(
    "🇫🇷 Corriger les dates vers la France ?",
    `${corrections.length} film(s) seront déplacés vers leur date France officielle TMDB.\n\nAucun doublon ne sera supprimé ; titres, catégories, plateformes, liens et statuts seront conservés. Une copie de sauvegarde de l'onglet sera créée avant les modifications.\n\nContinuer ?`,
    ui.ButtonSet.YES_NO
  );
  if (confirmation !== ui.Button.YES) return;

  const backupName = _creerBackupDatesFrance_(ss, sheet);
  let corrigees = 0, erreurs = 0;
  // Rechercher chaque ligne juste avant son déplacement : les insertions précédentes
  // peuvent modifier l'ordre des entrées dans un même bloc mensuel.
  corrections.forEach(c => {
    try {
      const current = _parcourirEntrees(sheet, e => {
        if (e.titre !== c.entree.titre || e.cat !== c.entree.cat) return false;
        if (e.indetermine !== c.entree.indetermine) return false;
        if (Number(e.annee) !== Number(c.entree.annee)) return false;
        if (!e.indetermine && (Number(e.mois) !== Number(c.entree.mois) || Number(e.jourNum) !== Number(c.entree.jourNum))) return false;
        const idActuel = _extraireTMDBIdentite_(e.lien || "");
        if (idActuel) return idActuel.type === c.identite.type && String(idActuel.id) === String(c.identite.id);
        return e.lien === c.entree.lien;
      })[0];
      if (!current) { erreurs++; return; }

      const lienFinal = current.lien || c.identite.url || `https://www.themoviedb.org/movie/${c.identite.id}`;
      supprimerEntreeInterne_(ss, current, false);
      const resultat = insererEntree_(current.titre, c.dateFR, current.cat, current.plateforme, lienFinal, current.statut, {
        sansLot: true,
        skipDuplicateCheck: true,
        skipDateFranceNormalization: true,
        skipRefresh: true
      });
      if (String(resultat || "").startsWith("✅")) corrigees++;
      else erreurs++;
    } catch (e) {
      Logger.log(`Erreur correction date France (${c.entree.titre}) : ${e.message}`);
      erreurs++;
    }
  });

  _rafraichirCompteursRapide(sheet);
  mettreEnValeurProchaineSortie();
  _invaliderCacheJSON();
  SpreadsheetApp.flush();
  ui.alert(
    `🇫🇷 Correction terminée.\n\n✅ Dates corrigées : ${corrigees}\n⚠️ Erreurs : ${erreurs}\nℹ️ Sans date France TMDB : ${sansDateFrance}\nℹ️ Sans ID TMDB fiable : ${sansIdentite}\nℹ️ Dates hors période ${YEARS[0]}–${YEARS[YEARS.length - 1]} : ${horsPeriode}\n\nSauvegarde créée : ${backupName}\nLes doublons éventuels ont été conservés : utilise ensuite « Détecter les doublons cachés » pour les examiner.`
  );
}

function _creerBackupDatesFrance_(ss, sourceSheet) {
  const timezone = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone();
  const timestamp = Utilities.formatDate(new Date(), timezone, "yyyyMMdd_HHmmss");
  let name = "BACKUP_DATES_FR_" + timestamp;
  let suffix = 1;
  while (ss.getSheetByName(name)) name = "BACKUP_DATES_FR_" + timestamp + "_" + suffix++;
  const backup = sourceSheet.copyTo(ss);
  backup.setName(name);
  backup.setTabColor("#64748b");
  return name;
}

function _rechercherSortieRecenteTMDB(titre, cat, apiKey) {
  const type = "movie";
  const anneeMin = Math.min(...YEARS);
  const anneeMax = Math.max(...YEARS);

  for (const q of _essaisRecherche(titre)) {
    try {
      const url = `https://api.themoviedb.org/3/search/${type}?api_key=${apiKey}&language=fr-FR&query=${encodeURIComponent(q)}`;
      const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
      const json = JSON.parse(resp.getContentText());
      if (!json.results || json.results.length === 0) continue;

      const candidats = json.results.slice(0, 8);
      for (const cand of candidats) {
        const dateFR = _dateReleaseFR({ type, id: cand.id, dateSortie: cand.release_date }, apiKey);
        if (dateFR) {
          const annee = parseInt(dateFR.split("/")[2], 10);
          if (annee >= anneeMin && annee <= anneeMax) return { type, id: cand.id, dateFR };
        }
      }
    } catch (e) {
      Logger.log("Erreur _rechercherSortieRecenteTMDB: " + e.message);
    }
  }
  return null;
}

function _rechercherSerieTMDB(titre, apiKey) {
  const anneeMin = Math.min(...YEARS);
  const anneeMax = Math.max(...YEARS);
  const dansPlage = iso => { const a = parseInt((iso || "").slice(0, 4), 10); return a >= anneeMin && a <= anneeMax; };

  for (const q of _essaisRecherche(titre)) {
    try {
      const url = `https://api.themoviedb.org/3/search/tv?api_key=${apiKey}&language=fr-FR&query=${encodeURIComponent(q)}`;
      const json = JSON.parse(UrlFetchApp.fetch(url, { muteHttpExceptions: true }).getContentText());
      if (!json.results || json.results.length === 0) continue;

      for (const cand of json.results.slice(0, 5)) {
        const r = UrlFetchApp.fetch(`https://api.themoviedb.org/3/tv/${cand.id}?api_key=${apiKey}&language=fr-FR`, { muteHttpExceptions: true });
        if (r.getResponseCode() !== 200) continue;
        const tv = JSON.parse(r.getContentText());

        const ne = tv.next_episode_to_air;
        if (ne && ne.air_date && dansPlage(ne.air_date)) {
          return { type: "tv", id: tv.id, dateFR: _isoVersJJMMAAAA(ne.air_date), episode: ne.episode_number, saison: ne.season_number, prochainEp: true };
        }
        if (tv.first_air_date && dansPlage(tv.first_air_date)) {
          return { type: "tv", id: tv.id, dateFR: _isoVersJJMMAAAA(tv.first_air_date), prochainEp: false };
        }
      }
    } catch (e) {
      Logger.log("Erreur _rechercherSerieTMDB: " + e.message);
    }
  }
  return null;
}

function _erreurQuotaUrlFetch_(err) {
  return /trop d'appels|too many|rate limit|quota/i.test((err && err.message) || "");
}

function _delaiRetryAfter_(resp, defautMs) {
  try {
    const h = resp.getHeaders();
    const v = parseInt(h["Retry-After"] || h["retry-after"], 10);
    if (v > 0) return Math.min(v, 65) * 1000 + 500;
  } catch (e) {}
  return defautMs;
}

function _fetchRetry_(req, pauseAvantMs) {
  const opts = Object.assign({}, req);
  const url = opts.url;
  delete opts.url;
  let resp = null;
  for (let essai = 0; essai < 4; essai++) {
    if (pauseAvantMs > 0) Utilities.sleep(pauseAvantMs);
    try {
      resp = UrlFetchApp.fetch(url, opts);
    } catch (err) {
      if (!_erreurQuotaUrlFetch_(err) || essai === 3) throw err;
      Utilities.sleep(1500 * (essai + 1));
      continue;
    }
    if (resp.getResponseCode() !== 429) return resp;
    Utilities.sleep(_delaiRetryAfter_(resp, 1100 * (essai + 1)));
  }
  return resp;
}

function _fetchAllParLots_(requests, tailleLot, pauseMs) {
  const resultats = new Array(requests.length);
  for (let i = 0; i < requests.length; i += tailleLot) {
    const lot = requests.slice(i, i + tailleLot);
    let reps = null;
    for (let essai = 0; essai < 4 && !reps; essai++) {
      try {
        reps = UrlFetchApp.fetchAll(lot);
      } catch (err) {
        if (!_erreurQuotaUrlFetch_(err)) throw err;
        Utilities.sleep(1500 * (essai + 1));
      }
    }
    if (!reps) throw new Error("Quota UrlFetch dépassé : réessaie dans quelques minutes.");
    reps.forEach((r, k) => {
      resultats[i + k] = (r.getResponseCode() === 429) ? _fetchRetry_(lot[k], pauseMs) : r;
    });
    if (i + tailleLot < requests.length) Utilities.sleep(pauseMs);
  }
  return resultats;
}

function _fetchAvecRetryIGDB_(req) { return _fetchRetry_(req, 260); }
function _fetchAllIGDBParLots_(requests) { return _fetchAllParLots_(requests, 4, 1100); }
function _fetchAllAniListParLots_(requests) { return _fetchAllParLots_(requests, 3, 2200); }
function _fetchAllTMDBParLots_(requests) { return _fetchAllParLots_(requests, 25, 250); }

function _chercherJeuxIGDB_(entries, clientId, token) {
  const TAILLE = 10;
  const hdr = { "Client-ID": clientId, "Authorization": `Bearer ${token}` };
  const champs = "fields name,url,platforms.name,first_release_date;";
  const out = new Array(entries.length).fill(null);
  const mapper = g => g ? { siteUrl: g.url, plateformes: (g.platforms || []).map(p => p.name) } : null;
  const qTitre = e => (_essaisRecherche(e.titre)[0] || e.titre).replace(/"/g, '\\"');

  for (let i = 0; i < entries.length; i += TAILLE) {
    const lot = entries.slice(i, i + TAILLE);
    const corps = lot.map((e, k) => `query games "q${k}" { search "${qTitre(e)}"; ${champs} limit 1; };`).join("\n");
    let liste = null;
    try {
      const resp = _fetchRetry_({ url: "https://api.igdb.com/v4/multiquery", method: "post", headers: hdr, payload: corps, muteHttpExceptions: true }, i === 0 ? 0 : 300);
      if (resp.getResponseCode() === 200) liste = JSON.parse(resp.getContentText());
    } catch (err) {}
    if (Array.isArray(liste)) {
      liste.forEach(r => {
        const k = parseInt(String(r.name).slice(1), 10);
        if (!isNaN(k) && k < lot.length) out[i + k] = mapper(r.result && r.result[0]);
      });
    } else {
      lot.forEach((e, k) => {
        try {
          const resp = _fetchAvecRetryIGDB_({ url: "https://api.igdb.com/v4/games", method: "post", headers: hdr, payload: `search "${qTitre(e)}"; ${champs} limit 1;`, muteHttpExceptions: true });
          if (resp.getResponseCode() === 200) { const j = JSON.parse(resp.getContentText()); out[i + k] = mapper(j && j[0]); }
        } catch (err) {}
      });
    }
  }
  return out;
}

function _enrichirIGDBCore(clientId, token, forcer) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
  const fullData = sheet.getDataRange().getValues();
  const entries = _parcourirEntrees(sheet, e => _estJeu(e.cat) && (forcer || !e.plateforme || !e.lien));
  if (entries.length === 0) return { majPlat: 0, majLien: 0, echecs: 0 };

  let majPlat = 0, majLien = 0, echecs = 0;
  const modifs = [];

  const resultats = _chercherJeuxIGDB_(entries, clientId, token);

  entries.forEach((e, idx) => {
    const res = resultats[idx];

    if (res) {
      const m = { ligneAbs: e.ligneAbs, colDebut: e.colDebut, annee: e.annee, mois: e.mois, indetermine: e.indetermine };
      if ((forcer || !e.lien) && res.siteUrl) {
        m.lien = res.siteUrl;
        majLien++;
      }
      if (forcer || !e.plateforme) {
        const plat = _mapPlateformesJeu(res.plateformes);
        if (plat) {
          m.plateforme = plat;
          majPlat++;
        }
      }
      if (m.lien !== undefined || m.plateforme !== undefined) modifs.push(m);
    } else {
      echecs++;
    }
  });

  _appliquerModificationsBatch(sheet, fullData, modifs);
  return { majPlat, majLien, echecs };
}

function _rechercherSortieRecenteIGDB(titre, clientId, token) {
  const anneeMin = Math.min(...YEARS);
  const anneeMax = Math.max(...YEARS);

  for (const q of _essaisRecherche(titre)) {
    try {
      const resp = _fetchAvecRetryIGDB_({
        url: "https://api.igdb.com/v4/games",
        method: "post",
        headers: { "Client-ID": clientId, "Authorization": `Bearer ${token}` },
        payload: `search "${q.replace(/"/g, '\\"')}"; fields name,url,platforms.name,first_release_date; limit 10;`,
        muteHttpExceptions: true
      });
      if (resp.getResponseCode() !== 200) continue;

      const json = JSON.parse(resp.getContentText());
      if (!json || json.length === 0) continue;

      for (const cand of json) {
        if (!cand.first_release_date) continue;
        const d = new Date(cand.first_release_date * 1000);
        const annee = d.getUTCFullYear();
        if (annee >= anneeMin && annee <= anneeMax) {
          const dateFR = Utilities.formatDate(d, FUSEAU_FR, "dd/MM/yyyy");
          return {
            siteUrl: cand.url,
            plateformes: (cand.platforms || []).map(p => p.name),
            dateFR
          };
        }
      }
    } catch (e) {
      Logger.log("Erreur _rechercherSortieRecenteIGDB: " + e.message);
    }
  }
  return null;
}

function recupererInfosAnimesAniList() { enrichirAuChoix("1"); }
function recupererInfosTMDB() { enrichirAuChoix("2"); }
function recupererInfosJeuxIGDB() { enrichirAuChoix("3"); }

function _plateformeDepuisAniList(liensExternes) {
  if (!liensExternes || liensExternes.length === 0) return "";
  const streaming = liensExternes.filter(l => l.type === "STREAMING" || /crunchyroll|netflix|adn|wakanim|prime|disney/i.test(l.site || ""));
  if (streaming.length === 0) return "";
  return _mapProviderVersPlateforme(streaming[0].site);
}

// ============================================================
//   WATCHLIST & RECHERCHE AUTOMATIQUE DES SORTIES
// ============================================================

function ajouterALaWatchlist() {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const f = _getOrCreateWatchlist(ss);

  const repTitre = ui.prompt("🔭 Ajouter à la watchlist", "Titre exact à surveiller (ex: Dune 3, GTA VI, One Piece...) :", ui.ButtonSet.OK_CANCEL);
  if (repTitre.getSelectedButton() !== ui.Button.OK) return;
  const titre = repTitre.getResponseText().trim();
  if (!titre) return ui.alert("❌ Titre vide.");

  const repType = ui.prompt("Type de contenu", "1 = 🎬 Film\n2 = 📺 Série\n3 = 🎮 Jeu\n4 = 🍿 Anime", ui.ButtonSet.OK_CANCEL);
  if (repType.getSelectedButton() !== ui.Button.OK) return;
  const type = { "1": "film", "2": "serie", "3": "jeu", "4": "anime" }[repType.getResponseText().trim()];
  if (!type) return ui.alert("❌ Choix invalide (1 à 4 attendu).");

  const lastRow = f.getLastRow() + 1;
  f.getRange(lastRow, 1, 1, 2).setValues([[_neutraliserFormule(titre), type]]);
  f.getRange(lastRow, 2, 1, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(["film", "serie", "jeu", "anime"], true).setAllowInvalid(true).build()
  );

  ui.alert(`✅ "${titre}" (${type}) ajouté à la watchlist.\n\nLance "🤖 Rechercher les nouvelles sorties" quand tu veux vérifier sa date.`);
}

function voirWatchlist() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const f = _getOrCreateWatchlist(ss);
  f.showSheet();
  ss.setActiveSheet(f);
}

// ============================================================
//   VEILLE AUTOMATISÉE — PROPOSITIONS SOURCÉES, JAMAIS PUBLIÉES SANS VALIDATION
// ============================================================

const NOM_FEUILLE_JOURNAL_VEILLE = "🛰️ JOURNAL DE VEILLE";
const MAX_WATCHLIST_PAR_EXECUTION = 40;

function _getOrCreateJournalVeille_(ss) {
  let f = ss.getSheetByName(NOM_FEUILLE_JOURNAL_VEILLE);
  const headers = ["VÉRIFIÉ LE", "TITRE SURVEILLÉ", "TYPE", "RÉSULTAT", "DATE CANDIDATE", "NIVEAU", "SOURCE", "URL SOURCE"];
  if (!f) {
    f = ss.insertSheet(NOM_FEUILLE_JOURNAL_VEILLE);
    f.setTabColor("#0F766E");
    f.setFrozenRows(1);
  }
  f.getRange(1, 1, 1, headers.length).setValues([headers])
    .setFontWeight("bold").setBackground("#102A43").setFontColor("#FFFFFF");
  [155, 240, 100, 260, 130, 180, 130, 300].forEach((w, i) => f.setColumnWidth(i + 1, w));
  return f;
}

function _normaliserTitreVeille_(s) {
  return _normaliserTitreDoublon_(String(s || "").replace(/\s*\([^)]*\)\s*$/, ""));
}

function _titreCorrespondVeille_(titreRecherche, candidats) {
  const cible = _normaliserTitreVeille_(titreRecherche);
  if (!cible) return null;
  for (const c of (candidats || [])) {
    const titres = [c.title, c.name, c.original_title, c.original_name, c.romaji, c.english].filter(Boolean);
    if (titres.some(t => _normaliserTitreVeille_(t) === cible)) return c;
  }
  return null;
}

function _dateCandidateDansCalendrier_(dateCandidate) {
  const p = _parseDateEntree(dateCandidate);
  if (p.type === "invalide") return false;
  return YEARS.includes(p.annee);
}

function _chercherFilmVeille_(titre, apiKey) {
  if (PropertiesService.getScriptProperties().getProperty("TMDB_COMMERCIAL_LICENSED") !== "true") return { status: "Recherche TMDB suspendue jusqu'à confirmation de la licence commerciale.", level: "Licence TMDB requise" };
  const requete = `https://api.themoviedb.org/3/search/movie?api_key=${encodeURIComponent(apiKey)}&language=fr-FR&include_adult=false&query=${encodeURIComponent(titre)}`;
  const resp = UrlFetchApp.fetch(requete, { muteHttpExceptions: true });
  if (resp.getResponseCode() !== 200) throw new Error(`TMDB ${resp.getResponseCode()} (recherche film)`);
  const json = JSON.parse(resp.getContentText());
  const cand = _titreCorrespondVeille_(titre, json.results || []);
  if (!cand) return { status: "Aucun résultat exact sur TMDB", level: "Non trouvé" };

  const url = `https://www.themoviedb.org/movie/${cand.id}/releases`;
  const rel = UrlFetchApp.fetch(`https://api.themoviedb.org/3/movie/${cand.id}/release_dates?api_key=${encodeURIComponent(apiKey)}`, { muteHttpExceptions: true });
  if (rel.getResponseCode() !== 200) throw new Error(`TMDB ${rel.getResponseCode()} (dates France)`);
  const dateFR = _extraireDateFranceOfficielle_(JSON.parse(rel.getContentText()));
  if (dateFR) {
    const p = _parseDateEntree(dateFR);
    if (_dateCandidateDansCalendrier_(dateFR)) return { date: dateFR, url, status: "Date France trouvée dans TMDB", level: "France — date référencée par TMDB (à recouper)" };
    return { url, status: `Date France hors fenêtre du calendrier (${p.annee})`, level: "À étendre" };
  }

  const dateMonde = String(cand.release_date || "").slice(0, 10);
  const annee = dateMonde.match(/^\d{4}/);
  if (annee && _dateCandidateDansCalendrier_(annee[0])) {
    return { date: annee[0], url: `https://www.themoviedb.org/movie/${cand.id}`, status: "Pas de date France TMDB ; année mondiale proposée en indicatif", level: "Indicatif — hors France" };
  }
  return { url, status: "Aucune date France exploitable dans TMDB", level: "À vérifier manuellement" };
}

function _chercherSerieVeille_(titre, apiKey) {
  if (PropertiesService.getScriptProperties().getProperty("TMDB_COMMERCIAL_LICENSED") !== "true") return { status: "Recherche TMDB suspendue jusqu'à confirmation de la licence commerciale.", level: "Licence TMDB requise" };
  const url = `https://api.themoviedb.org/3/search/tv?api_key=${encodeURIComponent(apiKey)}&language=fr-FR&query=${encodeURIComponent(titre)}`;
  const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (resp.getResponseCode() !== 200) throw new Error(`TMDB ${resp.getResponseCode()} (recherche série)`);
  const json = JSON.parse(resp.getContentText());
  const cand = _titreCorrespondVeille_(titre, json.results || []);
  if (!cand) return { status: "Aucun résultat exact sur TMDB", level: "Non trouvé" };
  const annee = String(cand.first_air_date || "").slice(0, 4);
  const source = `https://www.themoviedb.org/tv/${cand.id}`;
  if (annee && _dateCandidateDansCalendrier_(annee)) {
    return { date: annee, url: source, status: "Première diffusion internationale — année indicative, France non confirmée", level: "Indicatif — pas une date France" };
  }
  return { url: source, status: "Pas d'année de diffusion exploitable", level: "À vérifier manuellement" };
}

function _chercherAnimeVeille_(titre) {
  return { status: "Veille AniList désactivée : autorisation écrite compatible requise. Utiliser une source officielle RSS.", level: "Source API suspendue" };
  /*
  const query = `query ($search: String) { Media(search: $search, type: ANIME) { id siteUrl startDate { year } title { romaji english native } } }`;
  const resp = UrlFetchApp.fetch("https://graphql.anilist.co", {
    method: "post", contentType: "application/json",
    payload: JSON.stringify({ query, variables: { search: titre } }), muteHttpExceptions: true
  });
  if (resp.getResponseCode() !== 200) throw new Error(`AniList ${resp.getResponseCode()}`);
  const json = JSON.parse(resp.getContentText());
  const media = json && json.data && json.data.Media;
  if (!media || !_titreCorrespondVeille_(titre, [
    { romaji: media.title && media.title.romaji, english: media.title && media.title.english, name: media.title && media.title.native }
  ])) return { status: "Aucun résultat exact sur AniList", level: "Non trouvé" };
  const annee = media.startDate && media.startDate.year ? String(media.startDate.year) : "";
  if (annee && _dateCandidateDansCalendrier_(annee)) {
    return { date: annee, url: media.siteUrl || `https://anilist.co/anime/${media.id}`, status: "Année de début de diffusion — disponibilité France non confirmée", level: "Indicatif — pas une date France" };
  }
  return { url: media.siteUrl || `https://anilist.co/anime/${media.id}`, status: "Pas d'année de diffusion exploitable", level: "À vérifier manuellement" };
  */
}

function _chercherJeuVeille_(titre) {
  if (PropertiesService.getScriptProperties().getProperty("IGDB_COMMERCIAL_PARTNER_APPROVED") !== "true") return { status: "Recherche IGDB suspendue jusqu'à acceptation au programme partenaire commercial.", level: "Partenariat IGDB requis" };
  const props = PropertiesService.getScriptProperties();
  const clientId = props.getProperty(PROP_KEY_IGDB_CLIENT_ID);
  const secret = props.getProperty(PROP_KEY_IGDB_CLIENT_SECRET);
  if (!clientId || !secret) return { status: "Clés IGDB absentes — configurer IGDB", level: "Configuration requise" };
  const token = _obtenirTokenIGDB(clientId, secret);
  if (!token) throw new Error("Impossible d'obtenir le jeton IGDB");
  const q = titre.replace(/"/g, "\\\"");
  const resp = _fetchAvecRetryIGDB_({
    url: "https://api.igdb.com/v4/games", method: "post",
    headers: { "Client-ID": clientId, Authorization: `Bearer ${token}` },
    payload: `search "${q}"; fields name,url,first_release_date; limit 10;`, muteHttpExceptions: true
  });
  if (resp.getResponseCode() !== 200) throw new Error(`IGDB ${resp.getResponseCode()}`);
  const jeux = JSON.parse(resp.getContentText()) || [];
  const cand = _titreCorrespondVeille_(titre, jeux);
  if (!cand) return { status: "Aucun résultat exact sur IGDB", level: "Non trouvé" };
  const annee = cand.first_release_date ? String(new Date(cand.first_release_date * 1000).getUTCFullYear()) : "";
  if (annee && _dateCandidateDansCalendrier_(annee)) {
    return { date: annee, url: cand.url || "https://www.igdb.com/", status: "Année de sortie mondiale — date France non confirmée", level: "Indicatif — pas une date France" };
  }
  return { url: cand.url || "https://www.igdb.com/", status: "Pas d'année de sortie exploitable", level: "À vérifier manuellement" };
}

function _lireIndexTitresVeille_(sheetCal, sheetPending) {
  const cal = new Set();
  const pending = new Set();
  if (sheetCal) _parcourirEntrees(sheetCal, () => true).forEach(e => {
    cal.add(`${_normaliserTitreVeille_(e.titre)}|${e.annee}`);
  });
  if (sheetPending && sheetPending.getLastRow() > 1) {
    sheetPending.getRange(2, 1, sheetPending.getLastRow() - 1, 10).getDisplayValues().forEach(r => {
      const p = _parseDateEntree(r[4]);
      if (r[3] && p.type !== "invalide") pending.add(`${_normaliserTitreVeille_(r[3])}|${p.annee}`);
    });
  }
  return { cal, pending };
}

function _ajouterPropositionVeille_(pendingSheet, auteur, titre, date, categorie, sourceUrl, index) {
  const row = pendingSheet.getLastRow() + 1;
  pendingSheet.getRange(row, 1, 1, 10).setValues([[
    false, false, auteur, _neutraliserFormule(titre), date, categorie, "📦 Non précisé", "", new Date(), "À analyser"
  ]]);
  if (sourceUrl) {
    const rich = SpreadsheetApp.newRichTextValue().setText("Consulter la source").setLinkUrl(sourceUrl).build();
    pendingSheet.getRange(row, 8).setRichTextValue(rich);
  }
  index.pending.add(`${_normaliserTitreVeille_(titre)}|${_parseDateEntree(date).annee}`);
  return row;
}

function synchroniserSortiesAutomatiquement(silencieux) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    _toast("Une autre synchronisation est déjà en cours.", "Veille automatique", 5);
    return { ok: false, raison: "verrou" };
  }
  const propsAutorisation = PropertiesService.getScriptProperties();
  const providerReady = propsAutorisation.getProperty("TMDB_COMMERCIAL_LICENSED") === "true" || propsAutorisation.getProperty("IGDB_COMMERCIAL_PARTNER_APPROVED") === "true";
  if (!providerReady) {
    lock.releaseLock();
    if (!silencieux) _alerte("Veille API suspendue : aucune autorisation commerciale TMDB/IGDB n'est configurée. La veille RSS reste disponible.");
    return { suspendu: true, raison: "Autorisation commerciale TMDB/IGDB non confirmée" };
  }
  propsAutorisation.setProperty("LAST_WATCHLIST_CHECK", new Date().toISOString());
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const watch = _getOrCreateWatchlist(ss);
  const pending = _getOrCreateFeuilleEnAttente(ss);
  const journal = _getOrCreateJournalVeille_(ss);
  const cal = ss.getSheetByName(NOM_FEUILLE);
  const props = PropertiesService.getScriptProperties();
  const tmdbKey = props.getProperty(PROP_KEY_TMDB);
  const last = watch.getLastRow();
  let verifiees = 0, ajoutees = 0, erreurs = 0, ignorees = 0;
  const lignesJournal = [];
  const now = new Date();
  try {
    const data = last >= 2 ? watch.getRange(2, 1, last - 1, Math.max(7, watch.getLastColumn())).getValues() : [];
    if (!data.length && !silencieux) _toast("Watchlist vide : contrôle des dates France du calendrier uniquement.", "Veille automatique", 5);
    const index = _lireIndexTitresVeille_(cal, pending);
    const limite = Math.min(data.length, MAX_WATCHLIST_PAR_EXECUTION);
    const curseur = data.length ? (parseInt(props.getProperty("WATCHLIST_CURSOR") || "0", 10) % data.length) : 0;
    for (let j = 0; j < limite; j++) {
      const i = (curseur + j) % data.length;
      const row = i + 2;
      const titre = String(data[i][0] || "").trim();
      const type = String(data[i][1] || "").trim().toLowerCase();
      if (!titre || !["film", "serie", "jeu", "anime"].includes(type)) { ignorees++; continue; }
      let result = null;
      try {
        if ((type === "film" || type === "serie") && !tmdbKey) throw new Error("Clé TMDB absente — configurer la clé TMDB");
        if (type === "film") result = _chercherFilmVeille_(titre, tmdbKey);
        else if (type === "serie") result = _chercherSerieVeille_(titre, tmdbKey);
        else if (type === "anime") result = _chercherAnimeVeille_(titre);
        else result = _chercherJeuVeille_(titre);
        verifiees++;
        let statut = result.status || "Vérification terminée";
        let dateCandidate = result.date || "";
        const categorie = ({ film: "🎬 Films", serie: "📺 Séries", jeu: "🎮 Jeux", anime: "🍿 Animés" })[type];
        if (dateCandidate) {
          const key = `${_normaliserTitreVeille_(titre)}|${_parseDateEntree(dateCandidate).annee}`;
          if (index.cal.has(key)) {
            statut += " • déjà présent au calendrier";
          } else if (index.pending.has(key)) {
            statut += " • proposition déjà en attente";
          } else {
            const auteur = result.level && result.level.indexOf("France —") === 0 ? "AUTO • TMDB FR" : `AUTO • ${result.level || "INDICATIF"}`;
            _ajouterPropositionVeille_(pending, auteur, titre, dateCandidate, categorie, result.url || "", index);
            ajoutees++;
            statut += " • proposition créée dans À VALIDER";
          }
        }
        watch.getRange(row, 3, 1, 5).setValues([[now, statut, result.url || "", dateCandidate, result.level || ""]]);
        watch.getRange(row, 3).setNumberFormat("dd/MM/yyyy HH:mm");
        if (result.url) {
          watch.getRange(row, 5).setRichTextValue(SpreadsheetApp.newRichTextValue().setText("Consulter la source").setLinkUrl(result.url).build());
        }
        lignesJournal.push([now, titre, type, statut, dateCandidate, result.level || "", result.url ? "Source externe" : "—", result.url || ""]);
      } catch (err) {
        erreurs++;
        const statutErreur = `Erreur : ${String(err.message || err).slice(0, 180)}`;
        watch.getRange(row, 3, 1, 5).setValues([[now, statutErreur, "", "", "Erreur"]]);
        lignesJournal.push([now, titre, type, statutErreur, "", "Erreur", "—", ""]);
        Logger.log(`Veille ${titre} (${type}) : ${err.stack || err}`);
      }
      Utilities.sleep(120);
    }
    if (data.length) props.setProperty("WATCHLIST_CURSOR", String((curseur + limite) % data.length));
    if (lignesJournal.length) {
      journal.getRange(journal.getLastRow() + 1, 1, lignesJournal.length, 8).setValues(lignesJournal);
      journal.getRange(journal.getLastRow() - lignesJournal.length + 1, 1, lignesJournal.length, 1).setNumberFormat("dd/MM/yyyy HH:mm");
    }
    if (ajoutees) {
      _toast(`${ajoutees} proposition(s) ajoutée(s) à la file de validation.`, "Veille automatique", 8);
    }
    let changementsDates = 0;
    try { changementsDates = detecterChangementsDatesFrance(true).detectes || 0; }
    catch (e) { Logger.log("Surveillance des changements de dates France : " + e.message); }
    if (!silencieux) _alerte(`Veille terminée.\n\n• Titres vérifiés : ${verifiees}\n• Propositions créées : ${ajoutees}\n• Changements de dates France détectés : ${changementsDates}\n• Erreurs : ${erreurs}\n• Lignes ignorées : ${ignorees}\n\nAucune sortie n'a été publiée automatiquement : les propositions restent à valider.`);
    return { ok: true, verifiees, ajoutees, changementsDates, erreurs, ignorees };
  } finally {
    lock.releaseLock();
  }
}

const NOM_FEUILLE_DATES_A_CONFIRMER = "🔁 DATES À CONFIRMER";
const MAX_CONTROLES_DATES_FR = 40;

function _getOrCreateFeuilleDatesConfirmer_(ss) {
  let f = ss.getSheetByName(NOM_FEUILLE_DATES_A_CONFIRMER);
  const headers = ["APPLIQUER ?", "TITRE", "DATE ACTUELLE", "DATE FR TMDB", "SOURCE TMDB", "ID TMDB", "LIGNE CALENDRIER", "STATUT"];
  if (!f) {
    f = ss.insertSheet(NOM_FEUILLE_DATES_A_CONFIRMER);
    f.setTabColor("#D97706");
    f.setFrozenRows(1);
  }
  if (f.getMaxColumns() < headers.length) f.insertColumnsAfter(f.getMaxColumns(), headers.length - f.getMaxColumns());
  f.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold").setBackground("#7C2D12").setFontColor("#FFFFFF");
  [90, 250, 140, 140, 260, 100, 130, 180].forEach((w, i) => f.setColumnWidth(i + 1, w));
  return f;
}

function _dateLisibleEntreeVeille_(e) {
  if (e.indetermine) return String(e.periodeActuelle || e.annee);
  if (e.jourNum !== null && e.jourNum !== undefined) return `${_pad2(e.jourNum)}/${_pad2(e.mois + 1)}/${e.annee}`;
  return `${_pad2(e.mois + 1)}/${e.annee}`;
}

function detecterChangementsDatesFrance(silencieux) {
  if (PropertiesService.getScriptProperties().getProperty("TMDB_COMMERCIAL_LICENSED") !== "true") { Logger.log("Contrôle TMDB suspendu : licence commerciale non confirmée."); return { controles: 0, detectes: 0, raison: "Licence commerciale TMDB non confirmée" }; }
  PropertiesService.getScriptProperties().setProperty("LAST_TMDB_DATE_CHECK", new Date().toISOString());
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(NOM_FEUILLE);
  if (!sheet) throw new Error(`Onglet ${NOM_FEUILLE} introuvable`);
  const props = PropertiesService.getScriptProperties();
  const apiKey = props.getProperty(PROP_KEY_TMDB);
  if (!apiKey) throw new Error("Clé TMDB absente");
  const f = _getOrCreateFeuilleDatesConfirmer_(ss);
  const toutesEntrees = _parcourirEntrees(sheet, e => _estFilmOuSerie(e.cat) && String(e.cat).includes("Films") && !!_extraireTMDBIdentite_(e.lien) && _extraireTMDBIdentite_(e.lien).type === "movie")
    .filter(e => e.annee >= Math.min(...YEARS) && !e.indetermine);
  const propsCursor = PropertiesService.getScriptProperties();
  const curseurDates = toutesEntrees.length ? (parseInt(propsCursor.getProperty("DATES_FR_CURSOR") || "0", 10) % toutesEntrees.length) : 0;
  const entries = toutesEntrees.length
    ? Array.from({ length: Math.min(toutesEntrees.length, MAX_CONTROLES_DATES_FR) }, (_, i) => toutesEntrees[(curseurDates + i) % toutesEntrees.length])
    : [];
  if (!entries.length) {
    if (!silencieux) _alerte("Aucun film lié à un identifiant TMDB n'est à contrôler.");
    return { controles: 0, detectes: 0 };
  }
  propsCursor.setProperty("DATES_FR_CURSOR", String((curseurDates + entries.length) % toutesEntrees.length));
  const ids = entries.map(e => _extraireTMDBIdentite_(e.lien));
  const dates = _chargerDatesFranceFilmsTMDB_(ids, apiKey);
  const existants = new Set();
  if (f.getLastRow() > 1) {
    f.getRange(2, 1, f.getLastRow() - 1, 8).getValues().forEach(r => {
      if (r[5] && r[3] && String(r[7]) !== "Appliquée") existants.add(`${r[5]}|${r[3]}`);
    });
  }
  const rows = [];
  entries.forEach(e => {
    const identite = _extraireTMDBIdentite_(e.lien);
    if (!identite || identite.type !== "movie") return;
    const dateFR = dates.get(identite.id);
    if (!dateFR) return;
    const parsed = _parseDateEntree(dateFR);
    if (parsed.type === "invalide" || !YEARS.includes(parsed.annee)) return;
    const ancienne = _dateLisibleEntreeVeille_(e);
    const memeDate = (!e.indetermine && e.jourNum !== null)
      ? (e.jourNum === parseInt(parsed.jour, 10) && e.mois + 1 === parsed.mois && e.annee === parsed.annee)
      : false;
    if (memeDate) return;
    const cle = `${identite.id}|${dateFR}`;
    if (existants.has(cle)) return;
    rows.push([false, e.titre, ancienne, dateFR, `https://www.themoviedb.org/movie/${identite.id}/releases`, identite.id, e.ligneAbs, "À examiner"]);
    existants.add(cle);
  });
  if (rows.length) {
    const start = f.getLastRow() + 1;
    f.getRange(start, 1, rows.length, 8).setValues(rows);
    f.getRange(start, 1, rows.length, 1).insertCheckboxes();
    rows.forEach((r, i) => {
      const rich = SpreadsheetApp.newRichTextValue().setText("Voir les dates France TMDB").setLinkUrl(r[4]).build();
      f.getRange(start + i, 5).setRichTextValue(rich);
    });
  }
  if (!silencieux) _alerte(`${entries.length} film(s) contrôlé(s). ${rows.length} différence(s) de date détectée(s).\\n\\nLes dates ne sont pas modifiées automatiquement : coche les lignes à appliquer puis utilise le menu Maintenance.`);
  return { controles: entries.length, detectes: rows.length };
}

function appliquerDatesFranceSelectionnees() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const f = ss.getActiveSheet();
  if (!f || f.getName() !== NOM_FEUILLE_DATES_A_CONFIRMER) {
    return _alerte(`Ouvre d'abord l'onglet « ${NOM_FEUILLE_DATES_A_CONFIRMER} » et sélectionne les lignes à appliquer.`);
  }
  const rangeList = f.getActiveRangeList();
  if (!rangeList) return _alerte("Sélectionne les lignes à traiter.");
  const rows = new Set();
  rangeList.getRanges().forEach(r => {
    for (let n = r.getRow(); n < r.getRow() + r.getNumRows(); n++) if (n > 1) rows.add(n);
  });
  let appliquees = 0, echec = 0;
  [...rows].sort((a, b) => b - a).forEach(row => {
    const v = f.getRange(row, 1, 1, 8).getValues()[0];
    if (v[0] !== true || String(v[7]) !== "À examiner") return;
    const identite = v[5] ? { type: "movie", id: String(v[5]) } : null;
    const entries = _parcourirEntrees(SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE), e => {
      const idCourant = _extraireTMDBIdentite_(e.lien);
      return idCourant && idCourant.type === "movie" && idCourant.id === String(identite && identite.id) && _normaliserTitreVeille_(e.titre) === _normaliserTitreVeille_(v[1]);
    });
    const cible = entries[0];
    if (!identite || !cible) {
      f.getRange(row, 8).setValue("Conflit : entrée modifiée depuis le contrôle"); echec++; return;
    }
    const resultat = insererEntree_(cible.titre, String(v[3]), cible.cat, cible.plateforme, cible.lien, cible.statut, { autoriserMajIndet: true, sansLot: true });
    if (String(resultat || "").startsWith("🔄") || String(resultat || "").startsWith("✅")) {
      f.getRange(row, 8).setValue("Appliquée");
      f.getRange(row, 1).setValue(false);
      appliquees++;
    } else {
      f.getRange(row, 8).setValue(`Échec : ${String(resultat).slice(0, 130)}`); echec++;
    }
  });
  _invaliderCacheJSON();
  _alerte(`Corrections traitées : ${appliquees} appliquée(s), ${echec} conflit(s)/échec(s).`);
}

function activerSyncAutoHebdo() {
  _supprimerTriggersParFonction_("synchroniserSortiesAutomatiquement");
  _supprimerTriggersParFonction_("veilleQuotidienne");
  _supprimerTriggersParFonction_("veilleCompleteHebdomadaire");
  ScriptApp.newTrigger("veilleQuotidienne").timeBased().everyDays(1).atHour(7).create();
  ScriptApp.newTrigger("veilleCompleteHebdomadaire").timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(8).create();
  _alerte("Veille automatique activée : contrôle quotidien des flux et rappels à 7 h, revue complète de la watchlist chaque lundi à 8 h. Les annonces restent à valider.");
}

function desactiverSyncAutoHebdo() {
  const a = _supprimerTriggersParFonction_("synchroniserSortiesAutomatiquement");
  const b = _supprimerTriggersParFonction_("veilleQuotidienne");
  const c = _supprimerTriggersParFonction_("veilleCompleteHebdomadaire");
  _alerte(a + b + c > 0 ? "Veille automatique désactivée." : "Aucune veille automatique active.");
}

// ============================================================
//   SÉLECTION FACTORISÉE POUR ENRICHISSEMENT DE LIENS
// ============================================================

function _selectionnerCiblesLien_(ui, sheet, titreBoite) {
  const repMode = ui.prompt(
    titreBoite,
    "Choisis le mode :\n1 = Uniquement la ligne actuellement sélectionnée\n2 = Toutes les sorties du calendrier sans lien",
    ui.ButtonSet.OK_CANCEL
  );
  if (repMode.getSelectedButton() !== ui.Button.OK) return null;

  const mode = repMode.getResponseText().trim();
  if (mode === "1") {
    const activeRange = sheet.getActiveRange();
    if (!activeRange) { ui.alert("❌ Aucune cellule sélectionnée."); return null; }
    const row = activeRange.getRow();
    const trouve = _parcourirEntrees(sheet, e => e.ligneAbs === row)[0];
    if (!trouve) { ui.alert("❌ Aucune sortie reconnue sur la ligne sélectionnée."); return null; }
    return { mode: "1", cibles: [trouve] };
  }
  if (mode === "2") {
    const cibles = _parcourirEntrees(sheet, e => !e.lien);
    if (cibles.length === 0) { ui.alert("ℹ️ Toutes les sorties ont déjà un lien."); return null; }
    return { mode: "2", cibles };
  }
  ui.alert("❌ Choix invalide (1 ou 2).");
  return null;
}

// ============================================================
//   ENRICHISSEMENT MEDIASTACK (PRESSE & ARTICLES)
// ============================================================

function configurerCleMediastack() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();
  const cleActuelle = props.getProperty(PROP_KEY_MEDIASTACK) || "";

  const rep = ui.prompt(
    "🔑 Clé API Mediastack",
    `Colle ta clé API Mediastack (Actuelle : ${cleActuelle ? cleActuelle.slice(0, 6) + "..." : "Aucune"}) :`,
    ui.ButtonSet.OK_CANCEL
  );
  if (rep.getSelectedButton() === ui.Button.OK) {
    const cle = rep.getResponseText().trim();
    if (cle) {
      props.setProperty(PROP_KEY_MEDIASTACK, cle);
      ui.alert("✅ Clé Mediastack enregistrée avec succès !");
    }
  }
}

function enrichirLiensAvecMediastack() {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(NOM_FEUILLE);
  if (!sheet) return ui.alert(`❌ Onglet "${NOM_FEUILLE}" introuvable.`);

  const props = PropertiesService.getScriptProperties();
  let apiKey = props.getProperty(PROP_KEY_MEDIASTACK);

  if (!apiKey) {
    const rep = ui.alert("🔑 Clé manquante", "La clé API Mediastack n'est pas configurée. Veux-tu la renseigner maintenant ?", ui.ButtonSet.YES_NO);
    if (rep === ui.Button.YES) configurerCleMediastack();
    apiKey = props.getProperty(PROP_KEY_MEDIASTACK);
    if (!apiKey) return;
  }

  const sel = _selectionnerCiblesLien_(ui, sheet, "📰 Recherche d'articles Mediastack");
  if (!sel) return;
  const { mode, cibles } = sel;

  if (mode === "2") {
    const conf = ui.alert("⚠️ Quota API", `${cibles.length} sortie(s) à traiter.\nContinuer la recherche ?`, ui.ButtonSet.YES_NO);
    if (conf !== ui.Button.YES) return;
  }

  const fullData = sheet.getDataRange().getValues();
  let ajouts = 0;
  let nonTrouves = 0;
  const modifs = [];

  const requests = cibles.map(e => {
    const q = _essaisRecherche(e.titre)[0] || e.titre;
    return {
      url: `https://api.apilayer.net/mediastack/news?access_key=${apiKey}&keywords=${encodeURIComponent(q)}&languages=fr&limit=1`,
      headers: { "apikey": apiKey },
      muteHttpExceptions: true
    };
  });

  const responses = mode === "1"
    ? UrlFetchApp.fetchAll(requests)
    : _fetchAllParLots_(requests, 15, 300);

  cibles.forEach((e, idx) => {
    const resp = responses[idx];
    let res = null;
    if (resp && resp.getResponseCode() === 200) {
      try {
        const article = JSON.parse(resp.getContentText()).data?.[0];
        if (article && article.url) {
          res = { url: article.url, source: article.source || "Presse" };
        }
      } catch (err) {}
    }

    if (res) {
      const m = { ligneAbs: e.ligneAbs, colDebut: e.colDebut, annee: e.annee, mois: e.mois, indetermine: e.indetermine, lien: res.url };
      if (!e.plateforme && res.source) {
        m.plateforme = `📰 ${res.source}`;
      }
      modifs.push(m);
      ajouts++;
    } else {
      nonTrouves++;
    }
  });

  _appliquerModificationsBatch(sheet, fullData, modifs);
  _invaliderCacheJSON();
  SpreadsheetApp.flush();

  ui.alert(`✅ Terminé !\n• ${ajouts} article(s) lié(s)\n• ${nonTrouves} non trouvé(s)`);
}

function genererOngletNews() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const key = PropertiesService.getScriptProperties().getProperty(PROP_KEY_MEDIASTACK);
  if (!key) return SpreadsheetApp.getUi().alert("Configure d'abord la clé Mediastack.");

  let fNews = ss.getSheetByName("📰 ACTUALITÉS");
  if (!fNews) {
    fNews = ss.insertSheet("📰 ACTUALITÉS");
    fNews.setTabColor("#ff9900");
  }
  fNews.clear();

  const url = `https://api.apilayer.net/mediastack/news?access_key=${key}&categories=entertainment&languages=fr&limit=15`;
  const response = UrlFetchApp.fetch(url, { headers: { "apikey": key }, muteHttpExceptions: true });

  if (response.getResponseCode() !== 200) {
    return SpreadsheetApp.getUi().alert(`❌ Erreur Mediastack (HTTP ${response.getResponseCode()}).`);
  }

  let data = [];
  try {
    data = JSON.parse(response.getContentText()).data || [];
  } catch (e) {
    return SpreadsheetApp.getUi().alert("❌ Réponse Mediastack invalide.");
  }

  fNews.getRange(1, 1, 1, 4).setValues([["DATE", "TITRE", "SOURCE", "LIEN"]])
    .setFontWeight("bold").setBackground("#1a1a2e").setFontColor("#fff");

  if (data.length > 0) {
    const rows = data.map(a => [
      (a.published_at || "").slice(0, 10),
      _neutraliserFormule(a.title),
      _neutraliserFormule(a.source),
      _neutraliserFormule(a.url)
    ]);
    fNews.getRange(2, 1, rows.length, 4).setValues(rows);
    fNews.autoResizeColumns(1, 4);
  }
  SpreadsheetApp.getUi().alert(`✅ ${data.length} articles récupérés !`);
}

// ============================================================
//   ENRICHISSEMENT YOUTUBE (BANDES-ANNONCES / CHAÎNES)
// ============================================================

function configurerCleYoutube() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();
  const cleActuelle = props.getProperty(PROP_KEY_YOUTUBE) || "";

  const rep = ui.prompt(
    "🔑 Clé API YouTube",
    `Colle ta clé API YouTube (Actuelle : ${cleActuelle ? cleActuelle.slice(0, 6) + "..." : "Aucune"}) :`,
    ui.ButtonSet.OK_CANCEL
  );
  if (rep.getSelectedButton() === ui.Button.OK) {
    const cle = rep.getResponseText().trim();
    if (cle) {
      props.setProperty(PROP_KEY_YOUTUBE, cle);
      ui.alert("✅ Clé YouTube enregistrée avec succès !");
    }
  }
}

function enrichirLiensAvecYoutube() {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(NOM_FEUILLE);
  if (!sheet) return ui.alert(`❌ Onglet "${NOM_FEUILLE}" introuvable.`);

  const props = PropertiesService.getScriptProperties();
  let apiKey = props.getProperty(PROP_KEY_YOUTUBE);

  if (!apiKey) {
    const rep = ui.alert("🔑 Clé manquante", "La clé API YouTube n'est pas configurée. Veux-tu la renseigner maintenant ?", ui.ButtonSet.YES_NO);
    if (rep === ui.Button.YES) configurerCleYoutube();
    apiKey = props.getProperty(PROP_KEY_YOUTUBE);
    if (!apiKey) return;
  }

  const sel = _selectionnerCiblesLien_(ui, sheet, "🎥 Recherche de bandes-annonces YouTube");
  if (!sel) return;
  const { mode, cibles } = sel;

  if (mode === "2") {
    const nbRecherches = cibles.length;
    const msgQuota = nbRecherches > 45
      ? `${cibles.length} sortie(s), mais le quota gratuit YouTube ne permet qu'environ 50 à 100 recherches/jour.\nContinuer quand même ?`
      : `${cibles.length} sortie(s) à traiter.\nContinuer la recherche ?`;
    const conf = ui.alert("⚠️ Quota API", msgQuota, ui.ButtonSet.YES_NO);
    if (conf !== ui.Button.YES) return;
  }

  const fullData = sheet.getDataRange().getValues();
  let ajouts = 0;
  let nonTrouves = 0;
  const modifs = [];

  const requests = cibles.map(e => {
    const q = e.titre + " bande annonce trailer";
    return {
      url: "https://www.googleapis.com/youtube/v3/search"
        + "?part=snippet&q=" + encodeURIComponent(q)
        + "&type=video&maxResults=1&order=relevance&relevanceLanguage=fr&safeSearch=moderate&key=" + apiKey,
      muteHttpExceptions: true
    };
  });

  const responses = mode === "1"
    ? UrlFetchApp.fetchAll(requests)
    : _fetchAllParLots_(requests, 10, 400);

  cibles.forEach((e, idx) => {
    const resp = responses[idx];
    let res = null;
    if (resp && resp.getResponseCode() === 200) {
      try {
        const item = JSON.parse(resp.getContentText()).items?.[0];
        if (item && item.id?.videoId) {
          res = "https://www.youtube.com/watch?v=" + item.id.videoId;
        }
      } catch (err) {}
    }

    if (res) {
      modifs.push({ ligneAbs: e.ligneAbs, colDebut: e.colDebut, annee: e.annee, mois: e.mois, indetermine: e.indetermine, lien: res });
      ajouts++;
    } else {
      nonTrouves++;
    }
  });

  _appliquerModificationsBatch(sheet, fullData, modifs);
  _invaliderCacheJSON();
  SpreadsheetApp.flush();

  ui.alert(`✅ Terminé !\n• ${ajouts} bande(s)-annonce(s) liée(s)\n• ${nonTrouves} non trouvé(s)`);
}

// ============================================================
//   CONFIGURATIONS & FILE D'ATTENTE
// ============================================================

function configurerUrlWebApp() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();
  const rep = ui.prompt("🌐 URL Web App", "Colle l'URL se terminant par /exec :", ui.ButtonSet.OK_CANCEL);
  if (rep.getSelectedButton() === ui.Button.OK) {
    const url = rep.getResponseText().trim().split("?")[0];
    if (url) { props.setProperty("WEBAPP_URL", url); ui.alert("✅ Enregistré !"); }
  }
}

function configurerCleTMDB() {
  const ui = SpreadsheetApp.getUi();
  const rep = ui.prompt("🔑 Clé API TMDB", "Clé :", ui.ButtonSet.OK_CANCEL);
  if (rep.getSelectedButton() === ui.Button.OK) {
    PropertiesService.getScriptProperties().setProperty(PROP_KEY_TMDB, rep.getResponseText().trim());
    ui.alert("✅ Enregistré !");
  }
}

function configurerCleIGDB() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();
  const repId = ui.prompt("🔑 IGDB Client ID", "Client ID :", ui.ButtonSet.OK_CANCEL);
  if (repId.getSelectedButton() !== ui.Button.OK) return;
  const repSecret = ui.prompt("🔑 IGDB Client Secret", "Client Secret :", ui.ButtonSet.OK_CANCEL);
  if (repSecret.getSelectedButton() !== ui.Button.OK) return;
  const id = repId.getResponseText().trim();
  const secret = repSecret.getResponseText().trim();
  if (id && secret) {
    props.setProperty(PROP_KEY_IGDB_CLIENT_ID, id);
    props.setProperty(PROP_KEY_IGDB_CLIENT_SECRET, secret);
    props.deleteProperty(PROP_KEY_IGDB_TOKEN);
    props.deleteProperty(PROP_KEY_IGDB_TOKEN_EXPIRE);
    ui.alert("✅ Enregistré !");
  }
}

function _obtenirTokenIGDB(clientId, clientSecret) {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty(PROP_KEY_IGDB_TOKEN);
  const exp = parseInt(props.getProperty(PROP_KEY_IGDB_TOKEN_EXPIRE) || "0", 10);

  if (token && Date.now() < exp) return token;

  const resp = UrlFetchApp.fetch(`https://id.twitch.tv/oauth2/token?client_id=${clientId}&client_secret=${clientSecret}&grant_type=client_credentials`, { method: "post", muteHttpExceptions: true });
  if (resp.getResponseCode() !== 200) return null;

  const json = JSON.parse(resp.getContentText());
  props.setProperty(PROP_KEY_IGDB_TOKEN, json.access_token);
  props.setProperty(PROP_KEY_IGDB_TOKEN_EXPIRE, String(Date.now() + (json.expires_in * 1000) - 60000));

  return json.access_token;
}

function configurerCodeAmis() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();
  const rep = ui.prompt("🔑 Code d'accès Amis", "Code secret (vide = aucun code) :", ui.ButtonSet.OK_CANCEL);
  if (rep.getSelectedButton() === ui.Button.OK) {
    const code = rep.getResponseText().trim();
    if (code) props.setProperty(PROP_KEY_CODE_AMIS, code);
    else props.deleteProperty(PROP_KEY_CODE_AMIS);
    ui.alert("✅ Enregistré.");
  }
}

function obtenirLienCalendrierAmis() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();
  let url = props.getProperty("WEBAPP_URL") || ScriptApp.getService().getUrl();

  if (!url || url.includes("/dev")) {
    configurerUrlWebApp();
    url = props.getProperty("WEBAPP_URL");
  }

  if (!url) return;
  url = url.split("?")[0];
  const code = props.getProperty(PROP_KEY_CODE_AMIS);
  ui.alert("🌐 Liens d'accès", `Formulaire d'ajout :\n${url}?vue=ajouter\n\nCalendrier (WebApp) :\n${url}\n\nAPI JSON :\n${url}?format=json\n\nCode secret actuel : ${code || "Aucun"}`, ui.ButtonSet.OK);
}

function _getOrCreateJournalAmis_(ss) {
  let f = ss.getSheetByName(NOM_FEUILLE_JOURNAL_AMIS);
  if (!f) {
    f = ss.insertSheet(NOM_FEUILLE_JOURNAL_AMIS);
    f.getRange(1, 1, 1, 4).setValues([["DATE AJOUT", "AUTEUR", "TITRE", "DATE SORTIE"]]).setFontWeight("bold");
    f.hideSheet();
  }
  return f;
}

function journaliserAjoutPublic_(a, t, d) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const f = _getOrCreateJournalAmis_(ss);
  f.appendRow([Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm"), _neutraliserFormule(a), _neutraliserFormule(t), _neutraliserFormule(d)]);
}

function _journaliserAjoutsPublicBatch_(propositions) {
  if (!propositions || !propositions.length) return;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const f = _getOrCreateJournalAmis_(ss);
  const horodatage = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm");
  const lignes = propositions.map(p => [horodatage, _neutraliserFormule(p.a), _neutraliserFormule(p.t), _neutraliserFormule(p.d)]);
  f.getRange(f.getLastRow() + 1, 1, lignes.length, 4).setValues(lignes);
}

function _preparerDonneesValidation_(sheetPending) {
  const lastRow = sheetPending.getLastRow();
  if (lastRow < 2) return new Map();
  const nb = lastRow - 1;
  const lignes = sheetPending.getRange(2, 1, nb, 10).getDisplayValues();
  const cases = sheetPending.getRange(2, 1, nb, 2).getValues();
  const liens = sheetPending.getRange(2, 8, nb, 1).getRichTextValues();
  const resultat = new Map();
  for (let i = 0; i < nb; i++) {
    const rich = liens[i] && liens[i][0];
    const url = rich && rich.getLinkUrl ? rich.getLinkUrl() : "";
    resultat.set(i + 2, { data: lignes[i], cases: cases[i], lien: url || lignes[i][7] || "" });
  }
  return resultat;
}

function _supprimerLignesEnAttenteBatch_(sheetPending, rows) {
  const uniques = [...new Set((rows || []).filter(r => Number.isInteger(r) && r > 1))].sort((a, b) => b - a);
  if (!uniques.length) return 0;
  let debut = uniques[0];
  let nombre = 1;
  let supprimees = 0;
  for (let i = 1; i < uniques.length; i++) {
    const ligne = uniques[i];
    if (ligne === debut - nombre) {
      nombre++;
    } else {
      sheetPending.deleteRows(debut - nombre + 1, nombre);
      supprimees += nombre;
      debut = ligne;
      nombre = 1;
    }
  }
  sheetPending.deleteRows(debut - nombre + 1, nombre);
  supprimees += nombre;
  return supprimees;
}

function voirJournalAmis() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const f = ss.getSheetByName(NOM_FEUILLE_JOURNAL_AMIS);
  if (!f) return SpreadsheetApp.getUi().alert("🧾 Aucun ajout enregistré.");
  f.showSheet();
  ss.setActiveSheet(f);
}

function obtenirLienPageMobile() { obtenirLienCalendrierAmis(); }

function _getOrCreateFeuilleEnAttente(ss) {
  let f = ss.getSheetByName(NOM_FEUILLE_EN_ATTENTE);
  const headers = ["VALIDER ?", "REFUSER ?", "AUTEUR", "TITRE", "DATE SORTIE", "CATÉGORIE", "OÙ VOIR", "LIEN", "PROPOSÉ LE", "DIAGNOSTIC DOUBLON"];
  if (!f) {
    f = ss.insertSheet(NOM_FEUILLE_EN_ATTENTE);
    f.setTabColor("#f5b82e");
    f.getRange(1, 1, 1, headers.length).setValues([headers])
      .setFontWeight("bold").setBackground("#1e1e34").setFontColor("#ffffff");
    [75, 75, 110, 240, 115, 115, 130, 120, 125, 260].forEach((w, idx) => f.setColumnWidth(idx + 1, w));
    f.setFrozenRows(1);
  } else if (f.getMaxColumns() < headers.length || f.getRange(1, 10).getValue() === "") {
    if (f.getMaxColumns() < headers.length) f.insertColumnsAfter(f.getMaxColumns(), headers.length - f.getMaxColumns());
    f.getRange(1, 10).setValue("DIAGNOSTIC DOUBLON").setFontWeight("bold").setBackground("#1e1e34").setFontColor("#ffffff");
    f.setColumnWidth(10, 260);
  }
  return f;
}

function _quotaPropositionsAtteint() {
  const cache = CacheService.getScriptCache();
  const cle = "propositions_heure";
  const n = parseInt(cache.get(cle) || "0", 10);
  if (n >= MAX_PROPOSITIONS_PAR_HEURE) return true;
  cache.put(cle, String(n + 1), 3600);
  return false;
}

function _infosPropositionAvecCache_(cacheLocal, titre, cat, annee, lien) {
  const info = _infosDoublon_(titre, lien || "");
  if (info.tmdbIdentity) return info;

  const type = _typeTMDBDoublonDepuisCategorie_(cat);
  if (!type || !titre) return info;

  const cle = _cleCacheTMDBDoublon_(titre, type, annee);
  if (cacheLocal.has(cle)) {
    const identiteMemoire = cacheLocal.get(cle);
    if (identiteMemoire) info.tmdbIdentity = identiteMemoire;
    return info;
  }

  const identite = _rechercherIdentiteTMDBDoublon_(titre, cat, annee);
  cacheLocal.set(cle, identite || null);
  if (identite) info.tmdbIdentity = identite;
  return info;
}

function _diagnostiquerProposition_(nom, dateStr, cat, entriesCal, lignesFile, indexDansFile, lienProposition, cacheIdentitesLocal) {
  const parsed = _parseDateEntree(dateStr);
  if (parsed.type === "invalide") {
    return { type: "erreur", label: `❌ Date invalide (${parsed.raison || ""})`, bg: "#FEE2E2", fc: "#B91C1C" };
  }

  const cacheIdentites = cacheIdentitesLocal || new Map();
  const infoProp = _infosPropositionAvecCache_(cacheIdentites, nom, cat, parsed.annee, lienProposition);

  let meilleurMatchCal = null;
  let meilleurScoreCal = 0;
  let meilleureRaisonCal = "titre";

  entriesCal.forEach(e => {
    const infoEx = e._info || _infosDoublon_(e.titre, e.lien || "");
    const score = _scoreEntreesDoublon_(
      { titre: nom, annee: parsed.annee, cat: cat, _info: infoProp },
      Object.assign({}, e, { _info: infoEx })
    );
    if (score >= SEUIL_SIMILARITE_DOUBLON && score > meilleurScoreCal) {
      meilleurScoreCal = score;
      meilleureRaisonCal = (infoProp.tmdbIdentity && infoEx.tmdbIdentity) ? "TMDB" : "titre";
      meilleurMatchCal = e;
    }
  });

  if (meilleurMatchCal) {
    const loc = meilleurMatchCal.indetermine
      ? `${meilleurMatchCal.periodeActuelle || meilleurMatchCal.annee}`
      : `${meilleurMatchCal.jourNum !== null ? _pad2(meilleurMatchCal.jourNum) + "/" : "?/"}${_pad2(meilleurMatchCal.mois + 1)}/${meilleurMatchCal.annee}`;

    const existantSansJour = meilleurMatchCal.indetermine || meilleurMatchCal.jourNum === null;
    const propAvecJour = parsed.type === "mois" && parsed.jour !== "?";

    if (existantSansJour && propAvecJour) {
      return {
        type: "maj_indet",
        label: `🔄 MAJ date (remplace ${meilleurMatchCal.titre} • ${loc})`,
        bg: "#E0F2FE",
        fc: "#0369A1",
        cible: meilleurMatchCal,
        raison: meilleureRaisonCal
      };
    }
    return {
      type: "doublon_cal",
      label: `⚠️ Déjà au calendrier : ${meilleurMatchCal.titre} (${loc})${meilleureRaisonCal === "TMDB" ? " • même ID TMDB" : ""}`,
      bg: "#FEE2E2",
      fc: "#B91C1C",
      cible: meilleurMatchCal,
      raison: meilleureRaisonCal
    };
  }

  // Vérification parmi les propositions précédentes : même ID TMDB si disponible,
  // sinon comparaison textuelle prudente pour une même année.
  for (let k = 0; k < indexDansFile; k++) {
    const autre = lignesFile[k];
    const autreTitre = (autre[3] || "").toString().trim();
    if (!autreTitre) continue;
    const parsedAutre = _parseDateEntree(autre[4]);
    const infoAutre = _infosPropositionAvecCache_(
      cacheIdentites,
      autreTitre,
      (autre[5] || "").toString().trim(),
      parsedAutre.type === "invalide" ? parsed.annee : parsedAutre.annee,
      autre[7] || ""
    );
    const scoreFile = _scoreEntreesDoublon_(
      { titre: nom, annee: parsed.annee, cat: cat, _info: infoProp },
      { titre: autreTitre, annee: parsedAutre.type === "invalide" ? parsed.annee : parsedAutre.annee, cat: (autre[5] || "").toString().trim(), lien: autre[7] || "", _info: infoAutre }
    );
    if (scoreFile >= SEUIL_SIMILARITE_DOUBLON) {
      return {
        type: "doublon_file",
        label: `🔁 Doublon dans la file (ligne ${k + 2} : ${autreTitre})`,
        bg: "#FEF3C7",
        fc: "#B45309"
      };
    }
  }

  return { type: "ok", label: "✅ OK (nouveau)", bg: "#DCFCE7", fc: "#15803D" };
}

function analyserDoublonsEnAttente(silencieux) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const f = _getOrCreateFeuilleEnAttente(ss);
  const lastRow = f.getLastRow();
  if (lastRow < 2) {
    if (!silencieux) _alerte("ℹ️ La file « ⏳ À VALIDER » est vide.");
    return { total: 0, ok: 0, maj: 0, doublons: 0, erreurs: 0 };
  }

  const sheetCal = ss.getSheetByName(NOM_FEUILLE);
  const entriesCal = sheetCal ? _parcourirEntrees(sheetCal, () => true).map(e => {
    e._info = _infosDoublon_(e.titre, e.lien || "");
    return e;
  }) : [];

  const lignes = f.getRange(2, 1, lastRow - 1, 10).getDisplayValues();
  // getDisplayValues() ne renvoie que le libellé du lien (ex. « TMDB »), pas son URL.
  // On récupère donc séparément l'URL masquée de la colonne LIEN.
  const liensRichText = f.getRange(2, 8, lastRow - 1, 1).getRichTextValues();
  lignes.forEach((row, i) => {
    const rich = liensRichText[i] && liensRichText[i][0];
    const url = rich && rich.getLinkUrl ? rich.getLinkUrl() : "";
    if (url) row[7] = url;
  });
  const colDiagVals = [];
  const colDiagBgs = [];
  const colDiagFcs = [];
  const cacheIdentitesLocal = new Map();
  let ok = 0, maj = 0, doublons = 0, erreurs = 0;

  lignes.forEach((row, idx) => {
    const diag = _diagnostiquerProposition_(row[3], row[4], row[5], entriesCal, lignes, idx, row[7], cacheIdentitesLocal);
    colDiagVals.push([diag.label]);
    colDiagBgs.push([diag.bg]);
    colDiagFcs.push([diag.fc]);
    if (diag.type === "ok") ok++;
    else if (diag.type === "maj_indet") maj++;
    else if (diag.type === "doublon_cal" || diag.type === "doublon_file") doublons++;
    else erreurs++;
  });

  const rngDiag = f.getRange(2, 10, lignes.length, 1);
  rngDiag.setValues(colDiagVals).setBackgrounds(colDiagBgs).setFontColors(colDiagFcs).setFontWeight("bold");

  if (!silencieux) {
    _alerte(`🔍 Analyse terminée (${lignes.length} proposition(s)) :\n\n• ✅ Nouvelles : ${ok}\n• 🔄 MAJ de date : ${maj}\n• ⚠️ Doublons détectés : ${doublons}\n• ❌ Dates invalides : ${erreurs}`);
  }
  return { total: lignes.length, ok, maj, doublons, erreurs };
}

function gererEditionValidation(e, sheet) {
  if (!e || !e.range || !sheet) return;
  const startRow = e.range.getRow();
  const startCol = e.range.getColumn();
  const numRows = e.range.getNumRows();
  const numCols = e.range.getNumColumns();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetCal = ss.getSheetByName(NOM_FEUILLE);

  if (startCol <= 5 && (startCol + numCols - 1) >= 4) {
    analyserDoublonsEnAttente(true);
    return;
  }
  if (startCol > 2) return;

  let nbValides = 0;
  let nbRefuses = 0;
  const lignesASupprimer = [];
  const journal = [];

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const donnees = _preparerDonneesValidation_(sheet);
    for (let r = numRows - 1; r >= 0; r--) {
      const rowIdx = startRow + r;
      if (rowIdx <= 1) continue;
      const ligne = donnees.get(rowIdx);
      if (!ligne) continue;
      const valCol1 = ligne.cases[0];
      const valCol2 = ligne.cases[1];

      if (valCol1 === true || String(valCol1).toUpperCase() === "TRUE") {
        const res = _validerLigneEnAttente(sheet, rowIdx, true, {
          data: ligne.data, lien: ligne.lien, deferDelete: true,
          lignesASupprimer, journal
        });
        if (res.ok) nbValides++;
      } else if (valCol2 === true || String(valCol2).toUpperCase() === "TRUE") {
        lignesASupprimer.push(rowIdx);
        nbRefuses++;
      }
    }
    _supprimerLignesEnAttenteBatch_(sheet, lignesASupprimer);
  } finally {
    lock.releaseLock();
  }

  try { _journaliserAjoutsPublicBatch_(journal); } catch (err) { Logger.log("Journal amis : " + err.message); }
  if (nbValides > 0) {
    if (sheetCal) _rafraichirCompteursRapide(sheetCal);
    mettreEnValeurProchaineSortie();
    _invaliderCacheJSON();
  }
  if (nbValides > 0 || nbRefuses > 0) {
    ss.toast(`✅ ${nbValides} validée(s) • 🗑️ ${nbRefuses} refusée(s)`);
  }
}

function _validerLigneEnAttente(sheetPending, row, modeBatch, options) {
  options = options || {};
  const donneesPrechargees = options.data;
  const data = donneesPrechargees || sheetPending.getRange(row, 1, 1, 10).getDisplayValues()[0];
  let lien = options.lien;
  if (lien === undefined) {
    const rich = sheetPending.getRange(row, 8).getRichTextValue();
    lien = rich && rich.getLinkUrl ? (rich.getLinkUrl() || data[7]) : data[7];
  }
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const msg = insererEntree_(data[3], data[4], data[5], data[6], lien || "", "❌", {
    autoriserMajIndet: true,
    skipRefresh: !!modeBatch
  });

  if (msg.startsWith("✅")) {
    if (options.journal) options.journal.push({ a: data[2], t: data[3], d: data[4] });
    else {
      try { journaliserAjoutPublic_(data[2], data[3], data[4]); } catch (err) { Logger.log("Journal amis : " + err.message); }
    }
    if (options.deferDelete && options.lignesASupprimer) options.lignesASupprimer.push(row);
    else sheetPending.deleteRow(row);
    if (!modeBatch) {
      mettreEnValeurProchaineSortie();
      ss.toast(`✅ Validé : ${data[3]}`);
    }
    return { ok: true, msg };
  } else {
    sheetPending.getRange(row, 1).setValue(false);
    sheetPending.getRange(row, 10).setValue(msg).setBackground("#FEE2E2").setFontColor("#B91C1C").setFontWeight("bold");
    if (!modeBatch) ss.toast(`⚠️ ${msg}`);
    return { ok: false, msg };
  }
}

function validerToutEnAttenteSansDoublons() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const f = _getOrCreateFeuilleEnAttente(ss);
  const lastRow = f.getLastRow();
  if (lastRow < 2) return _alerte("ℹ️ Rien à valider dans « ⏳ À VALIDER ».");

  analyserDoublonsEnAttente(true);

  const sheetCal = ss.getSheetByName(NOM_FEUILLE);
  const donnees = _preparerDonneesValidation_(f);
  const lignesASupprimer = [];
  const journal = [];
  let valides = 0, ignores = 0;

  for (let row = lastRow; row >= 2; row--) {
    const ligne = donnees.get(row);
    if (!ligne) continue;
    const diagTxt = (ligne.data[9] || "").toString();
    if (diagTxt.startsWith("✅") || diagTxt.startsWith("🔄")) {
      const res = _validerLigneEnAttente(f, row, true, {
        data: ligne.data, lien: ligne.lien, deferDelete: true,
        lignesASupprimer, journal
      });
      if (res.ok) valides++;
      else ignores++;
    } else {
      ignores++;
    }
  }
  _supprimerLignesEnAttenteBatch_(f, lignesASupprimer);
  try { _journaliserAjoutsPublicBatch_(journal); } catch (err) { Logger.log("Journal amis : " + err.message); }

  if (valides > 0) {
    if (sheetCal) _rafraichirCompteursRapide(sheetCal);
    mettreEnValeurProchaineSortie();
    _invaliderCacheJSON();
  }
  SpreadsheetApp.flush();

  _alerte(`✅ Validation en lot terminée !\n\n• ${valides} sortie(s) ajoutée(s) / mise(s) à jour\n• ${ignores} doublon(s) ou ligne(s) invalide(s) laissé(s) dans l'onglet`);
}

function validerSelectionEnAttente() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const f = _getOrCreateFeuilleEnAttente(ss);
  if (ss.getActiveSheet().getName() !== NOM_FEUILLE_EN_ATTENTE) {
    voirFeuilleEnAttente();
    return _alerte("ℹ️ Sélectionne d'abord les lignes à valider dans « ⏳ À VALIDER », puis relance cette action.");
  }

  const rangeList = f.getActiveRangeList();
  if (!rangeList) return _alerte("❌ Aucune ligne sélectionnée.");

  const rowsSet = new Set();
  rangeList.getRanges().forEach(rng => {
    const start = rng.getRow();
    const end = start + rng.getNumRows() - 1;
    for (let r = start; r <= end; r++) {
      if (r > 1 && r <= f.getLastRow()) rowsSet.add(r);
    }
  });

  const rows = [...rowsSet].sort((a, b) => b - a);
  if (rows.length === 0) return _alerte("❌ Sélectionne au moins une ligne de proposition (ligne 2 ou plus).");

  const donnees = _preparerDonneesValidation_(f);
  const lignesASupprimer = [];
  const journal = [];
  let valides = 0, echecs = 0;
  rows.forEach(r => {
    const ligne = donnees.get(r);
    if (!ligne) return;
    const res = _validerLigneEnAttente(f, r, true, {
      data: ligne.data, lien: ligne.lien, deferDelete: true,
      lignesASupprimer, journal
    });
    if (res.ok) valides++;
    else echecs++;
  });
  _supprimerLignesEnAttenteBatch_(f, lignesASupprimer);
  try { _journaliserAjoutsPublicBatch_(journal); } catch (err) { Logger.log("Journal amis : " + err.message); }

  if (valides > 0) {
    const sheetCal = ss.getSheetByName(NOM_FEUILLE);
    if (sheetCal) _rafraichirCompteursRapide(sheetCal);
    mettreEnValeurProchaineSortie();
    _invaliderCacheJSON();
  }
  SpreadsheetApp.flush();
  _alerte(`☑️ Sélection traitée :\n• ${valides} validée(s)\n• ${echecs} bloquée(s) (doublon ou date invalide)`);
}

function refuserSelectionEnAttente() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const f = _getOrCreateFeuilleEnAttente(ss);
  if (ss.getActiveSheet().getName() !== NOM_FEUILLE_EN_ATTENTE) {
    voirFeuilleEnAttente();
    return _alerte("ℹ️ Sélectionne d'abord les lignes à refuser dans « ⏳ À VALIDER », puis relance cette action.");
  }

  const rangeList = f.getActiveRangeList();
  if (!rangeList) return _alerte("❌ Aucune ligne sélectionnée.");

  const rowsSet = new Set();
  rangeList.getRanges().forEach(rng => {
    const start = rng.getRow();
    const end = start + rng.getNumRows() - 1;
    for (let r = start; r <= end; r++) {
      if (r > 1 && r <= f.getLastRow()) rowsSet.add(r);
    }
  });

  const rows = [...rowsSet].sort((a, b) => b - a);
  if (rows.length === 0) return;

  const supprimees = _supprimerLignesEnAttenteBatch_(f, rows);
  _alerte(`🗑️ ${supprimees} proposition(s) supprimée(s).`);
}

function nettoyerDoublonsEnAttente() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const f = _getOrCreateFeuilleEnAttente(ss);
  const lastRow = f.getLastRow();
  if (lastRow < 2) return _alerte("ℹ️ La file « ⏳ À VALIDER » est vide.");

  analyserDoublonsEnAttente(true);
  const lignes = f.getRange(2, 1, lastRow - 1, 10).getDisplayValues();
  let supprimes = 0;

  const lignesASupprimer = [];
  for (let i = lignes.length - 1; i >= 0; i--) {
    const diagTxt = (lignes[i][9] || "").toString();
    if (diagTxt.startsWith("⚠️") || diagTxt.startsWith("🔁")) lignesASupprimer.push(i + 2);
  }
  supprimes = _supprimerLignesEnAttenteBatch_(f, lignesASupprimer);

  _alerte(`🧹 ${supprimes} doublon(s) supprimé(s) de « ⏳ À VALIDER » !`);
}

function voirFeuilleEnAttente() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const f = _getOrCreateFeuilleEnAttente(ss);
  f.showSheet();
  ss.setActiveSheet(f);
  analyserDoublonsEnAttente(true);
}

// ============================================================
//   VEILLE RSS FRANCE
// ============================================================
const NOM_FEUILLE_SOURCES_VEILLE = "📡 SOURCES DE VEILLE";
const NOM_FEUILLE_ANNONCES_VEILLE = "📰 ANNONCES DÉTECTÉES";

function _googleNewsRss_(query) {
  return "https://news.google.com/rss/search?q=" + encodeURIComponent(query) + "&hl=fr&gl=FR&ceid=FR:fr";
}

function _getOrCreateSourcesVeille_(ss) {
  let f = ss.getSheetByName(NOM_FEUILLE_SOURCES_VEILLE);
  if (!f) {
    f = ss.insertSheet(NOM_FEUILLE_SOURCES_VEILLE);
    f.setTabColor("#2563EB");
    f.setFrozenRows(1);
    const headers = ["ACTIVE ?", "CATÉGORIE", "NOM DE LA SOURCE", "URL RSS", "NIVEAU", "DERNIER CONTRÔLE", "STATUT"];
    f.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold").setBackground("#172554").setFontColor("#FFFFFF");
    const defaults = [
      [true, "🎬 Films", "Découverte — sorties cinéma France", _googleNewsRss_('("date de sortie" OR "sortie cinéma") film France distributeur'), "Découverte — non officiel", "", "À contrôler"],
      [true, "🎬 Films", "Découverte — reports cinéma France", _googleNewsRss_('film France (reporté OR repoussé OR "nouvelle date") sortie'), "Découverte — non officiel", "", "À contrôler"],
      [true, "📺 Séries", "Découverte — annonces séries France", _googleNewsRss_('(série OR saison) (annoncée OR renouvelée OR "date de sortie") France plateforme'), "Découverte — non officiel", "", "À contrôler"],
      [true, "🍿 Animés", "Découverte — annonces anime France", _googleNewsRss_('(anime OR animé) (annonce OR diffusion OR sortie) France date'), "Découverte — non officiel", "", "À contrôler"],
      [true, "🎮 Jeux", "Découverte — sorties jeux vidéo France", _googleNewsRss_('jeu vidéo ("date de sortie" OR "sortira") France annonce'), "Découverte — non officiel", "", "À contrôler"],
      [true, "🎵 Music", "Découverte — sorties musicales France", _googleNewsRss_('(album OR single OR musique) ("date de sortie" OR sortira) France annonce'), "Découverte — non officiel", "", "À contrôler"],
      [true, "🎪 Événements", "Découverte — festivals et événements", _googleNewsRss_('(festival cinéma OR événement cinéma) France dates annonce'), "Découverte — non officiel", "", "À contrôler"]
    ];
    f.getRange(2, 1, Math.max(100, defaults.length), 1).insertCheckboxes();
    f.getRange(2, 1, defaults.length, 7).setValues(defaults);
    [75, 120, 260, 440, 190, 160, 260].forEach((w, i) => f.setColumnWidth(i + 1, w));
  }
  return f;
}

function _getOrCreateAnnoncesVeille_(ss) {
  let f = ss.getSheetByName(NOM_FEUILLE_ANNONCES_VEILLE);
  const headers = ["DÉTECTÉ LE", "CATÉGORIE", "TITRE DE L'ANNONCE", "SOURCE / ÉDITEUR", "URL", "PUBLIÉ LE", "STATUT", "ID TECHNIQUE"];
  if (!f) {
    f = ss.insertSheet(NOM_FEUILLE_ANNONCES_VEILLE);
    f.setTabColor("#0F766E");
    f.setFrozenRows(1);
  }
  if (f.getMaxColumns() < headers.length) f.insertColumnsAfter(f.getMaxColumns(), headers.length - f.getMaxColumns());
  f.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold").setBackground("#134E4A").setFontColor("#FFFFFF");
  [155, 130, 360, 220, 360, 155, 220, 260].forEach((w, i) => f.setColumnWidth(i + 1, w));
  return f;
}

function _rssChildText_(node, name) {
  const child = node.getChild(name);
  return child ? String(child.getText() || "").trim() : "";
}

function _fingerprintAnnonce_(title, url) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(title || "") + "|" + String(url || ""));
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/g, "");
}

function surveillerFluxAnnonces(silencieux) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sources = _getOrCreateSourcesVeille_(ss);
  const annonces = _getOrCreateAnnoncesVeille_(ss);
  const last = sources.getLastRow();
  if (last < 2) return { flux: 0, nouvelles: 0, erreurs: 0 };
  const sourceRows = sources.getRange(2, 1, last - 1, 7).getValues();
  const known = new Set();
  if (annonces.getLastRow() > 1) {
    annonces.getRange(2, 8, annonces.getLastRow() - 1, 1).getDisplayValues().forEach(r => { if (r[0]) known.add(String(r[0])); });
  }
  const now = new Date();
  const cutoff = now.getTime() - 14 * 86400000;
  const newRows = [], categories = {};
  let flux = 0, erreurs = 0;
  sourceRows.forEach((row, idx) => {
    if (row[0] !== true || !row[3]) return;
    flux++;
    const sourceRow = idx + 2;
    try {
      const response = UrlFetchApp.fetch(String(row[3]), { muteHttpExceptions: true, followRedirects: true, headers: { "User-Agent": "LoeilCritiqueCalendar/1.0" } });
      if (response.getResponseCode() !== 200) throw new Error("HTTP " + response.getResponseCode());
      const document = XmlService.parse(response.getContentText());
      const root = document.getRootElement();
      const channel = root.getChild("channel");
      const items = channel ? channel.getChildren("item") : root.getChildren("entry");
      let addedForFeed = 0;
      items.slice(0, 20).forEach(item => {
        if (addedForFeed >= 10) return;
        const title = _rssChildText_(item, "title");
        let link = _rssChildText_(item, "link");
        if (!link) {
          const linkNode = item.getChild("link");
          if (linkNode && linkNode.getAttribute("href")) link = linkNode.getAttribute("href").getValue();
        }
        if (!title || !link || !_urlSure(link)) return;
        const pubText = _rssChildText_(item, "pubDate") || _rssChildText_(item, "published") || _rssChildText_(item, "updated");
        const parsedPublished = pubText ? new Date(pubText) : now;
        const published = parsedPublished instanceof Date && !isNaN(parsedPublished.getTime()) ? parsedPublished : now;
        if (published.getTime() < cutoff) return;
        const source = _rssChildText_(item, "source") || String(row[2] || "Flux RSS");
        const fp = _fingerprintAnnonce_(title, link);
        if (known.has(fp)) return;
        known.add(fp);
        const niveau = String(row[4] || "").toLowerCase();
        const statutAnnonce = niveau.indexOf("source officielle") >= 0
          ? "À vérifier — flux officiel déclaré, date non confirmée"
          : "À vérifier — découverte non officielle, date non confirmée";
        newRows.push([now, String(row[1] || "📦 Autre"), _neutraliserFormule(title), _neutraliserFormule(source), link, published, statutAnnonce, fp]);
        categories[String(row[1] || "📦 Autre")] = (categories[String(row[1] || "📦 Autre")] || 0) + 1;
        addedForFeed++;
      });
      sources.getRange(sourceRow, 6, 1, 2).setValues([[now, `${addedForFeed} nouvelle(s) annonce(s) repérée(s)`]]);
    } catch (err) {
      erreurs++;
      sources.getRange(sourceRow, 6, 1, 2).setValues([[now, "Erreur : " + String(err.message || err).slice(0, 180)]]);
      Logger.log("Flux RSS " + row[2] + " : " + err.message);
    }
  });
  if (newRows.length) {
    const start = annonces.getLastRow() + 1;
    annonces.getRange(start, 1, newRows.length, 8).setValues(newRows);
    annonces.getRange(start, 1, newRows.length, 1).setNumberFormat("dd/MM/yyyy HH:mm");
    annonces.getRange(start, 6, newRows.length, 1).setNumberFormat("dd/MM/yyyy HH:mm");
  }
  if (!silencieux) _alerte(`Veille RSS terminée.\n\n• Flux contrôlés : ${flux}\n• Nouvelles annonces : ${newRows.length}\n• Erreurs : ${erreurs}\n\nLes annonces sont classées « À vérifier » et ne sont jamais publiées automatiquement.`);
  return { flux, nouvelles: newRows.length, erreurs };
}

function validerAnnonceVeilleSelectionnee() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(NOM_FEUILLE_ANNONCES_VEILLE);
  const ui = SpreadsheetApp.getUi();
  if (!sheet) return ui.alert("Aucune annonce détectée. Lance d'abord la veille RSS.");
  const active = sheet.getActiveRange();
  if (!active || active.getSheet().getName() !== NOM_FEUILLE_ANNONCES_VEILLE || active.getRow() < 2) return ui.alert("Sélectionne d'abord une ligne dans « Annonces détectées ».");
  const row = active.getRow();
  const values = sheet.getRange(row, 1, 1, 8).getValues()[0];
  if (String(values[6] || "").startsWith("Validée")) return ui.alert("Cette annonce a déjà été validée.");
  const titreRep = ui.prompt("Titre exact de l'œuvre", String(values[2] || "Corrige le titre de l'œuvre si nécessaire."), ui.ButtonSet.OK_CANCEL);
  if (titreRep.getSelectedButton() !== ui.Button.OK) return;
  const titre = String(titreRep.getResponseText() || "").trim();
  if (!titre) return ui.alert("Le titre ne peut pas être vide.");
  const dateRep = ui.prompt("Date française à publier", "Saisis JJ/MM/AAAA, MM/AAAA, Saison AAAA ou AAAA. Vérifie la date sur la source avant de continuer.", ui.ButtonSet.OK_CANCEL);
  if (dateRep.getSelectedButton() !== ui.Button.OK) return;
  const date = String(dateRep.getResponseText() || "").trim();
  const parsed = _parseDateEntree(date);
  if (parsed.type === "invalide") return ui.alert("Date invalide : " + parsed.raison);
  const categorie = CATEGORIES.includes(String(values[1] || "")) ? String(values[1]) : "📦 Autre";
  const lien = _urlSure(values[4]) || "";
  const result = insererEntree_(titre, date, categorie, "", lien, "❌");
  if (!String(result).startsWith("✅")) return ui.alert(result);
  sheet.getRange(row, 7).setValue("Validée — ajoutée au calendrier");
  _invaliderCacheJSON();
  ui.alert("Annonce ajoutée au calendrier. La source et la date restent consultables dans la fiche.");
}

function lancerVeilleRSSMaintenant() {
  const result = surveillerFluxAnnonces(false);
  Logger.log(JSON.stringify(result));
}

function ouvrirAnnoncesVeille() {
  const f = _getOrCreateAnnoncesVeille_(SpreadsheetApp.getActiveSpreadsheet());
  f.showSheet(); SpreadsheetApp.getActiveSpreadsheet().setActiveSheet(f);
}
function ouvrirSourcesVeille() {
  const f = _getOrCreateSourcesVeille_(SpreadsheetApp.getActiveSpreadsheet());
  f.showSheet(); SpreadsheetApp.getActiveSpreadsheet().setActiveSheet(f);
}

function configurerAutorisationsCommerciales() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();
  const ask = (title, question, key) => {
    const r = ui.alert(title, question, ui.ButtonSet.YES_NO);
    props.setProperty(key, r === ui.Button.YES ? "true" : "false");
    return r === ui.Button.YES;
  };
  const tmdb = ask("Licence TMDB", "As-tu obtenu une autorisation/licence commerciale écrite de TMDB pour l'utilisation avec publicité ?", "TMDB_COMMERCIAL_LICENSED");
  const igdb = ask("Partenariat IGDB", "Ton projet a-t-il été accepté au programme partenaire commercial IGDB ?", "IGDB_COMMERCIAL_PARTNER_APPROVED");
  ui.alert(`Autorisations enregistrées.\nTMDB : ${tmdb ? "activé" : "suspendu"}\nIGDB : ${igdb ? "activé" : "suspendu"}\nAniList : désactivé dans cette version.`);
}

function nettoyerAncienneConfigurationNotifications() {
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty("NETLIFY_PUSH_SEND_URL");
  props.deleteProperty("NETLIFY_PUSH_ADMIN_TOKEN");
  SpreadsheetApp.getUi().alert("Ancienne configuration des notifications supprimée.");
}

function veilleQuotidienne() {
  const rss = surveillerFluxAnnonces(true);
  let watch = { suspendu: true, raison: "Autorisation commerciale TMDB/IGDB non confirmée" };
  const tmdb = PropertiesService.getScriptProperties().getProperty("TMDB_COMMERCIAL_LICENSED") === "true";
  const igdb = PropertiesService.getScriptProperties().getProperty("IGDB_COMMERCIAL_PARTNER_APPROVED") === "true";
  if (tmdb || igdb) {
    try { watch = synchroniserSortiesAutomatiquement(true); }
    catch (e) { Logger.log("Contrôle quotidien watchlist : " + e.message); }
  }
  Logger.log(`Veille quotidienne : RSS=${rss.nouvelles}, watchlist=${JSON.stringify(watch)}`);
  return { rss, watch };
}

function veilleCompleteHebdomadaire() {
  const rss = surveillerFluxAnnonces(true);
  const props = PropertiesService.getScriptProperties();
  const providerReady = props.getProperty("TMDB_COMMERCIAL_LICENSED") === "true" || props.getProperty("IGDB_COMMERCIAL_PARTNER_APPROVED") === "true";
  const watch = providerReady ? synchroniserSortiesAutomatiquement(true) : { suspendu: true, raison: "Autorisation commerciale TMDB/IGDB non confirmée" };
  Logger.log(`Veille hebdomadaire : ${JSON.stringify({ rss, watch })}`);
  return { rss, watch };
}

function _apiActiviteVeille_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const annoncesSheet = ss.getSheetByName(NOM_FEUILLE_ANNONCES_VEILLE);
  const datesSheet = ss.getSheetByName(NOM_FEUILLE_DATES_A_CONFIRMER);
  const toIso = v => v instanceof Date && !isNaN(v.getTime()) ? v.toISOString() : (v ? String(v) : "");
  const annonces = [];
  if (annoncesSheet && annoncesSheet.getLastRow() > 1) {
    const rows = annoncesSheet.getRange(2, 1, annoncesSheet.getLastRow() - 1, 8).getValues();
    rows.slice(-40).reverse().forEach(r => {
      if (!r[2] || String(r[6] || "").startsWith("Validée") || String(r[6] || "").startsWith("Refusée")) return;
      annonces.push({ date: toIso(r[0]), category: String(r[1] || ""), title: String(r[2]), source: String(r[3] || ""), url: _urlSure(r[4]), status: String(r[6] || "") });
    });
  }
  const dates = [];
  if (datesSheet && datesSheet.getLastRow() > 1) {
    const range = datesSheet.getRange(2, 1, datesSheet.getLastRow() - 1, 8);
    const rows = range.getValues();
    const rich = range.getRichTextValues();
    rows.slice(-40).reverse().forEach((r, revIndex) => {
      if (!r[1] || !r[3] || String(r[7]) === "Appliquée") return;
      const originalIndex = rows.length - 1 - revIndex;
      const richLink = rich[originalIndex] && rich[originalIndex][4] ? rich[originalIndex][4].getLinkUrl() : "";
      dates.push({ date: toIso(new Date()), title: String(r[1]), from: String(r[2] || ""), to: String(r[3] || ""), url: _urlSure(richLink || r[4]), status: String(r[7] || "À examiner") });
    });
  }
  const props = PropertiesService.getScriptProperties();
  const sourcesSheet = ss.getSheetByName(NOM_FEUILLE_SOURCES_VEILLE);
  let lastRssCheck = "";
  if (sourcesSheet && sourcesSheet.getLastRow() > 1) {
    const checks = sourcesSheet.getRange(2, 6, sourcesSheet.getLastRow() - 1, 1).getValues().flat().filter(v => v instanceof Date && !isNaN(v.getTime()));
    if (checks.length) lastRssCheck = new Date(Math.max.apply(null, checks.map(v => v.getTime()))).toISOString();
  }
  return {
    ok: true, version: API_VERSION,
    lastRssCheck,
    lastDateCheck: props.getProperty("LAST_TMDB_DATE_CHECK") || "",
    lastWatchlistCheck: props.getProperty("LAST_WATCHLIST_CHECK") || "",
    tmdbLicensed: props.getProperty("TMDB_COMMERCIAL_LICENSED") === "true",
    annonces: annonces.slice(0, 10), dates: dates.slice(0, 10)
  };
}

// ============================================================
//   TRIGGERS & SYNCHRONISATIONS
// ============================================================

function _majQuotidienne() {
  _majQuotidienneComplete();
}

function activerTriggerQuotidien() {
  _supprimerTriggersParFonction_("_majQuotidienne");
  _supprimerTriggersParFonction_("_majQuotidienneComplete");
  ScriptApp.newTrigger("_majQuotidienne").timeBased().everyDays(1).atHour(6).create();
  _alerte("Mise à jour quotidienne activée à 6 h : surbrillance, vue agenda et synchronisation Google Calendar.");
}

function desactiverTriggerQuotidien() {
  const a = _supprimerTriggersParFonction_("_majQuotidienne");
  const b = _supprimerTriggersParFonction_("_majQuotidienneComplete");
  _alerte(a + b > 0 ? "Mise à jour quotidienne désactivée." : "Aucune mise à jour quotidienne active.");
}

function activerRappelEmail() {
  _supprimerTriggersParFonction_("envoyerRappelsSorties");
  ScriptApp.newTrigger("envoyerRappelsSorties").timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(9).create();
  SpreadsheetApp.getUi().alert("✅ Rappels email activés (Dimanche 9h).");
}

function desactiverRappelEmail() {
  const count = _supprimerTriggersParFonction_("envoyerRappelsSorties");
  SpreadsheetApp.getUi().alert(count > 0 ? `🛑 Rappels email désactivés.` : "ℹ️ Aucun rappel actif.");
}

function envoyerRappelsSorties() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
  const em = Session.getEffectiveUser().getEmail() || Session.getActiveUser().getEmail();
  if (!em || !sheet) return;

  const t = new Date(); t.setHours(0,0,0,0);
  const aRap = _parcourirEntrees(sheet, e => !e.indetermine && e.jourNum !== null && !_statutEstVu_(e.statut)).filter(e => {
    const d = new Date(e.annee, e.mois, e.jourNum);
    d.setHours(0,0,0,0);
    const diff = Math.round((d - t) / 86400000);
    return diff >= 0 && diff <= 7;
  });

  if (aRap.length > 0) {
    MailApp.sendEmail(em, `📅 Rappel : ${aRap.length} sorties prévues dans les 7 jours`, aRap.map(e => `• ${e.titre} - ${_pad2(e.jourNum)}/${_pad2(e.mois+1)}/${e.annee} (${e.cat})`).join("\n"));
  }
}

function retrierTousLesMois() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
  if (!sheet) return;

  const fullData = sheet.getDataRange().getValues();
  const index = _indexerGrille(fullData);

  YEARS.forEach(annee => {
    for (let m = 0; m < 12; m++) {
      const info = index.mois[`${annee}_${m}`];
      if (!info || info.ligneData === -1) continue;

      const vals = sheet.getRange(info.ligneData, info.colDebut, info.nbLignesData, COLS_PAR_MOIS).getValues();
      const urls = _extraireUrlsDepuisRange(sheet, info.ligneData, info.colDebut, info.nbLignesData);
      for (let i = 0; i < vals.length; i++) {
        if (urls[i]) vals[i][OFF_LIEN] = urls[i];
      }

      const remplis = vals.filter(r => (r[OFF_TITRE] || "").toString().trim() !== "");
      if (remplis.length > 0) {
        remplis.sort((a, b) => {
          const ja = _extraireNumJour(a[OFF_JOUR]) || 99;
          const jb = _extraireNumJour(b[OFF_JOUR]) || 99;
          return ja - jb;
        });

        const vides = Array(info.nbLignesData - remplis.length).fill(0).map(() => Array(COLS_PAR_MOIS).fill(""));
        const blocFinal = [...remplis, ...vides];
        sheet.getRange(info.ligneData, info.colDebut, info.nbLignesData, COLS_PAR_MOIS).setValues(blocFinal);
        _stylerBlocMois(sheet, info, m, blocFinal, annee);
      }
    }

    const infoI = index.indet[annee];
    if (infoI && infoI.ligneData !== -1) {
      const valsI = sheet.getRange(infoI.ligneData, 1, infoI.nbLignesData, COLS_PAR_MOIS).getValues();
      const urlsI = _extraireUrlsDepuisRange(sheet, infoI.ligneData, 1, infoI.nbLignesData);
      for (let i = 0; i < valsI.length; i++) {
        if (urlsI[i]) valsI[i][OFF_LIEN] = urlsI[i];
      }

      const remplisI = valsI.filter(r => (r[OFF_TITRE] || "").toString().trim() !== "");
      if (remplisI.length > 0) {
        remplisI.sort((a, b) => _cleSortPeriode(a[OFF_JOUR]) - _cleSortPeriode(b[OFF_JOUR]));
        const videsI = Array(infoI.nbLignesData - remplisI.length).fill(0).map(() => Array(COLS_PAR_MOIS).fill(""));
        const blocFinalI = [...remplisI, ...videsI];
        sheet.getRange(infoI.ligneData, 1, infoI.nbLignesData, COLS_PAR_MOIS).setValues(blocFinalI);
        _stylerBlocIndetermine(sheet, infoI, blocFinalI);
      }
    }
  });

  _rafraichirCompteursRapide(sheet);
  mettreEnValeurProchaineSortie();
  _invaliderCacheJSON();
  SpreadsheetApp.getUi().alert("✅ Tous les mois ont été triés, formatés et mis à jour !");
}


// ============================================================
//   AUDIT ÉDITORIAL — QUALITÉ DES DONNÉES PUBLIÉES
// ============================================================

function auditerFiabiliteCalendrier() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const source = ss.getSheetByName(NOM_FEUILLE);
  if (!source) return SpreadsheetApp.getUi().alert(`❌ Onglet « ${NOM_FEUILLE} » introuvable.`);

  const entries = _parcourirEntrees(source, () => true);
  const auditName = "🧪 QUALITÉ DES DONNÉES";
  let audit = ss.getSheetByName(auditName);
  if (!audit) audit = ss.insertSheet(auditName);
  audit.clear();
  audit.setTabColor("#d4a949");

  const now = new Date();
  const rows = [];
  let datesPrecises = 0, datesImprecises = 0, sourcesAssociees = 0, sortiesPasseesNonVues = 0;

  entries.forEach(e => {
    const precise = !e.indetermine && e.jourNum !== null;
    if (precise) datesPrecises++; else datesImprecises++;
    if (e.lien) sourcesAssociees++;

    const dateLabel = e.indetermine
      ? `${(e.periodeActuelle || "Période à préciser")} ${e.annee}`
      : (e.jourNum !== null
        ? `${_pad2(e.jourNum)}/${_pad2(e.mois + 1)}/${e.annee}`
        : `${MOIS_NOMS[e.mois]} ${e.annee}`);

    const issues = [];
    if (!precise) issues.push("Date à préciser");
    if (!e.lien) issues.push("Source / lien à renseigner");
    if (precise) {
      const d = new Date(e.annee, e.mois, e.jourNum);
      d.setHours(0, 0, 0, 0);
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      if (d < today && !_statutEstVu_(e.statut)) {
        issues.push("Sortie passée : statut à actualiser");
        sortiesPasseesNonVues++;
      }
    }

    if (issues.length) {
      rows.push([
        e.titre, dateLabel, e.cat, e.plateforme || "",
        e.lien || "", e.statut || "", e.ligneAbs,
        issues.join(" · ")
      ]);
    }
  });

  const total = entries.length;
  const pct = n => total ? Math.round(n / total * 100) : 0;
  audit.getRange(1, 1, 1, 8).merge()
    .setValue("L’ŒIL CRITIQUE — AUDIT DE FIABILITÉ DU CALENDRIER")
    .setFontWeight("bold").setFontSize(15)
    .setBackground("#182433").setFontColor("#ffffff");
  audit.getRange(2, 1, 1, 8).merge()
    .setValue(`Généré le ${Utilities.formatDate(now, FUSEAU_FR, "dd/MM/yyyy à HH:mm")} · Cet audit repère les informations à compléter ; il ne certifie pas les annonces.`)
    .setFontColor("#59636e").setFontStyle("italic");

  audit.getRange(4, 1, 2, 4).setValues([
    ["Sorties analysées", total, "Dates au jour précis", `${datesPrecises} (${pct(datesPrecises)} %) `],
    ["Dates imprécises", `${datesImprecises} (${pct(datesImprecises)} %)`, "Liens associés", `${sourcesAssociees} (${pct(sourcesAssociees)} %)`]
  ]);
  audit.getRange(6, 1, 1, 4).setValues([["Sorties passées non marquées vues", sortiesPasseesNonVues, "Entrées à contrôler", rows.length]]);
  audit.getRange(4, 1, 3, 4).setBackground("#f2ede2").setFontColor("#182433");
  audit.getRange(4, 1, 3, 4).setFontWeight("bold");

  const headers = [["Titre", "Date affichée", "Catégorie", "Plateforme", "Lien associé", "Statut", "Ligne source", "Points à contrôler"]];
  audit.getRange(8, 1, 1, 8).setValues(headers)
    .setFontWeight("bold").setBackground("#26354A").setFontColor("#ffffff");
  if (rows.length) {
    audit.getRange(9, 1, rows.length, 8).setValues(rows);
    audit.getRange(9, 5, rows.length, 1).setFontColor("#1a73e8");
  } else {
    audit.getRange(9, 1, 1, 8).merge().setValue("Aucun point de contrôle détecté. Cela ne remplace pas une vérification des annonces auprès des distributeurs.");
  }

  audit.setFrozenRows(8);
  audit.setColumnWidth(1, 280);
  audit.setColumnWidth(2, 145);
  audit.setColumnWidth(3, 150);
  audit.setColumnWidth(4, 170);
  audit.setColumnWidth(5, 280);
  audit.setColumnWidth(6, 90);
  audit.setColumnWidth(7, 95);
  audit.setColumnWidth(8, 310);
  audit.getRange(1, 1, Math.max(9, 8 + rows.length), 8).setVerticalAlignment("middle");
  audit.getRange(9, 1, Math.max(1, rows.length), 8).setWrap(true);
  ss.setActiveSheet(audit);
  SpreadsheetApp.getUi().alert(
    `Audit terminé.\n\nSorties analysées : ${total}\nDates précises : ${datesPrecises}\nDates à préciser : ${datesImprecises}\nLiens associés : ${sourcesAssociees}\nSorties passées non vues : ${sortiesPasseesNonVues}\n\nConsulte l’onglet « ${auditName} ».`
  );
}


// ============================================================
//   TABLEAU DE BORD VISUEL (KPI + BARRES + PLATEFORMES + 7 JOURS)
// ============================================================

function _getOrCreateDashboard(ss) {
  let f = ss.getSheetByName(NOM_FEUILLE_DASHBOARD);
  if (!f) {
    f = ss.insertSheet(NOM_FEUILLE_DASHBOARD);
    f.setTabColor("#2d6a4f");
  }
  return f;
}

function _barreProgression(ratio, longueur) {
  longueur = longueur || 14;
  const pleins = Math.round(Math.max(0, Math.min(1, ratio)) * longueur);
  return "█".repeat(pleins) + "░".repeat(longueur - pleins);
}

function actualiserTableauDeBord() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(NOM_FEUILLE);
  if (!sheet) return;
  const f = _getOrCreateDashboard(ss);
  f.getRange(1, 1, f.getMaxRows(), f.getMaxColumns()).breakApart();
  f.clear();
  f.setHiddenGridlines(true);

  const entries = _parcourirEntrees(sheet, () => true);
  const auj = new Date(); auj.setHours(0, 0, 0, 0);
  const DAY = 86400000;

  const total = entries.length;
  const vus = entries.filter(e => _statutEstVu_(e.statut)).length;
  const aVoir = total - vus;
  const pctGlobal = total > 0 ? Math.round((vus / total) * 100) : 0;

  const cetteSemaine = entries.filter(e => {
    if (e.indetermine || e.jourNum === null || _statutEstVu_(e.statut)) return false;
    const d = new Date(e.annee, e.mois, e.jourNum);
    d.setHours(0, 0, 0, 0);
    const diff = Math.round((d - auj) / DAY);
    return diff >= 0 && diff <= 7;
  }).sort((a, b) => new Date(a.annee, a.mois, a.jourNum) - new Date(b.annee, b.mois, b.jourNum));

  [180, 110, 110, 150, 30, 180, 140, 110].forEach((w, i) => f.setColumnWidth(i + 1, w));

  f.setRowHeight(1, 48);
  f.getRange(1, 1, 1, 8).merge()
    .setValue("📊  TABLEAU DE BORD  —  L'ŒIL CRITIQUE")
    .setBackground("#182433").setFontColor("#FFFFFF").setFontSize(18).setFontWeight("bold")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");

  f.setRowHeight(2, 26);
  f.getRange(2, 1, 1, 8).merge()
    .setValue(`Dernière actualisation : ${Utilities.formatDate(new Date(), FUSEAU_FR, "dd/MM/yyyy à HH:mm")}`)
    .setBackground("#F1F3F5").setFontColor("#68727D").setFontSize(10).setFontStyle("italic")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");

  f.setRowHeight(3, 14);

  const kpis = [
    { col: 1, span: 2, label: "📦 TOTAL SORTIES", val: total, bg: "#26354A" },
    { col: 3, span: 2, label: "✔️ DÉJÀ VUES", val: `${vus} (${pctGlobal}%)`, bg: "#2D6A4F" },
    { col: 5, span: 2, label: "⏳ À VOIR", val: aVoir, bg: "#8A645A" },
    { col: 7, span: 2, label: "🔥 CETTE SEMAINE (J-7)", val: cetteSemaine.length, bg: "#B5651D" }
  ];
  f.setRowHeight(4, 24);
  f.setRowHeight(5, 38);
  kpis.forEach(k => {
    f.getRange(4, k.col, 1, k.span).merge().setValue(k.label)
      .setBackground(k.bg).setFontColor("#E2E8F0").setFontSize(9).setFontWeight("bold")
      .setHorizontalAlignment("center").setVerticalAlignment("middle");
    f.getRange(5, k.col, 1, k.span).merge().setValue(k.val)
      .setBackground(_assombrir(k.bg)).setFontColor("#FFFFFF").setFontSize(18).setFontWeight("bold")
      .setHorizontalAlignment("center").setVerticalAlignment("middle");
  });

  f.setRowHeight(6, 16);

  f.setRowHeight(7, 30);
  f.getRange(7, 1, 1, 4).merge().setValue("🎭 RÉPARTITION & PROGRESSION PAR CATÉGORIE")
    .setBackground("#1a1a2e").setFontColor("#F5B82E").setFontSize(11).setFontWeight("bold")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");

  f.setRowHeight(8, 24);
  f.getRange(8, 1, 1, 4).setValues([["CATÉGORIE", "VUS / TOTAL", "TAUX", "PROGRESSION"]])
    .setBackground("#313b4c").setFontColor("#FFFFFF").setFontSize(9).setFontWeight("bold")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");

  CATEGORIES.forEach((cat, idx) => {
    const r = 9 + idx;
    f.setRowHeight(r, 26);
    const itemsCat = entries.filter(e => e.cat === cat);
    const vusCat = itemsCat.filter(e => _statutEstVu_(e.statut)).length;
    const totCat = itemsCat.length;
    const ratio = totCat > 0 ? vusCat / totCat : 0;
    const bgRow = idx % 2 === 0 ? "#FFFFFF" : "#F6F7F8";

    f.getRange(r, 1, 1, 4).setValues([[cat, `${vusCat} / ${totCat}`, `${Math.round(ratio * 100)}%`, _barreProgression(ratio, 14)]])
      .setBackground(bgRow).setFontColor("#1a1a2e").setFontSize(10).setVerticalAlignment("middle");
    f.getRange(r, 1).setFontWeight("bold");
    f.getRange(r, 2, 1, 2).setHorizontalAlignment("center");
    f.getRange(r, 4).setFontColor("#2D6A4F").setFontWeight("bold").setHorizontalAlignment("center");
  });

  f.getRange(7, 6, 1, 3).merge().setValue("📡 TOP PLATEFORMES / SUPPORTS")
    .setBackground("#1a1a2e").setFontColor("#F5B82E").setFontSize(11).setFontWeight("bold")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");

  f.getRange(8, 6, 1, 3).setValues([["PLATEFORME", "SORTIES", "PART"]])
    .setBackground("#313b4c").setFontColor("#FFFFFF").setFontSize(9).setFontWeight("bold")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");

  const mapPlat = {};
  entries.forEach(e => {
    const p = e.plateforme || "📦 Non précisé";
    mapPlat[p] = (mapPlat[p] || 0) + 1;
  });
  const topPlats = Object.entries(mapPlat).sort((a, b) => b[1] - a[1]).slice(0, CATEGORIES.length);

  topPlats.forEach(([plat, count], idx) => {
    const r = 9 + idx;
    const bgRow = idx % 2 === 0 ? "#FFFFFF" : "#F6F7F8";
    const pct = total > 0 ? Math.round((count / total) * 100) : 0;
    f.getRange(r, 6, 1, 3).setValues([[_neutraliserFormule(plat), count, `${pct}%`]])
      .setBackground(bgRow).setFontColor("#1a1a2e").setFontSize(10).setVerticalAlignment("middle");
    f.getRange(r, 6).setFontWeight("bold");
    f.getRange(r, 7, 1, 2).setHorizontalAlignment("center");
  });

  const rowSemaine = 9 + CATEGORIES.length + 1;
  f.setRowHeight(rowSemaine - 1, 16);

  f.setRowHeight(rowSemaine, 30);
  f.getRange(rowSemaine, 1, 1, 8).merge().setValue("🔥 SORTIES DES 7 PROCHAINS JOURS (À VOIR)")
    .setBackground("#26354A").setFontColor("#FFFFFF").setFontSize(11).setFontWeight("bold")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");

  f.setRowHeight(rowSemaine + 1, 24);
  f.getRange(rowSemaine + 1, 1, 1, 4).setValues([["DATE", "TITRE", "CATÉGORIE", "OÙ VOIR"]])
    .setBackground("#313b4c").setFontColor("#FFFFFF").setFontSize(9).setFontWeight("bold")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");
  f.getRange(rowSemaine + 1, 5, 1, 4).merge().setValue("DÉLAI")
    .setBackground("#313b4c").setFontColor("#FFFFFF").setFontSize(9).setFontWeight("bold")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");

  if (cetteSemaine.length === 0) {
    f.setRowHeight(rowSemaine + 2, 28);
    f.getRange(rowSemaine + 2, 1, 1, 8).merge().setValue("Aucune sortie prévue dans les 7 prochains jours 🎉")
      .setHorizontalAlignment("center").setVerticalAlignment("middle").setFontColor("#68727D");
  } else {
    cetteSemaine.forEach((e, idx) => {
      const r = rowSemaine + 2 + idx;
      f.setRowHeight(r, 26);
      const d = new Date(e.annee, e.mois, e.jourNum);
      d.setHours(0, 0, 0, 0);
      const diff = Math.round((d - auj) / DAY);
      const delai = diff === 0 ? "🔥 Aujourd'hui" : diff === 1 ? "Demain" : `Dans ${diff} jours`;
      const dateAff = `${JOURS_FR_COURT[d.getDay()]} ${_pad2(e.jourNum)}/${_pad2(e.mois + 1)}`;
      const bg = diff === 0 ? "#D1E7DD" : (idx % 2 === 0 ? "#FFFFFF" : "#F6F7F8");

      f.getRange(r, 1, 1, 4).setValues([[dateAff, _neutraliserFormule(e.titre), e.cat, _neutraliserFormule(e.plateforme || "—")]])
        .setBackground(bg).setFontSize(10).setVerticalAlignment("middle");
      f.getRange(r, 1).setHorizontalAlignment("center").setFontWeight("bold");
      f.getRange(r, 2).setFontWeight("bold");
      f.getRange(r, 3, 1, 2).setHorizontalAlignment("center");
      f.getRange(r, 5, 1, 4).merge().setValue(delai)
        .setBackground(bg).setFontSize(10).setFontWeight("bold")
        .setFontColor(diff === 0 ? "#0F5132" : "#765600")
        .setHorizontalAlignment("center").setVerticalAlignment("middle");
    });
  }

  ss.setActiveSheet(f);
  SpreadsheetApp.getUi().alert("✅ Tableau de bord visuel actualisé !");
}

function synchroniserGoogleCalendar() {
  let count = 0;
  const cal = CalendarApp.getCalendarsByName(NOM_CALENDRIER_GOOGLE)[0] || CalendarApp.createCalendar(NOM_CALENDRIER_GOOGLE);
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
  if (!sheet) return;

  _parcourirEntrees(sheet, e => !e.indetermine && e.jourNum !== null).forEach(e => {
    const d = new Date(e.annee, e.mois, e.jourNum);
    if (!cal.getEventsForDay(d).some(ev => ev.getTitle() === e.titre)) {
      cal.createAllDayEvent(e.titre, d, { description: e.plateforme });
      count++;
    }
  });
  SpreadsheetApp.getUi().alert(`📆 Synchronisé : ${count} événements ajoutés.`);
}

function enregistrerAjoutRecent_(e) {
  const p = PropertiesService.getUserProperties();
  let l = [];
  try { l = JSON.parse(p.getProperty(PROP_KEY_RECENTS) || "[]"); } catch (ex) {}
  l.unshift({ id: Utilities.getUuid(), titre: e.titre, ts: Date.now() });
  p.setProperty(PROP_KEY_RECENTS, JSON.stringify(l.slice(0, NB_RECENTS_MAX)));
}

function obtenirDernieresSorties() {
  _exigerContexteTableur();
  try { return JSON.parse(PropertiesService.getUserProperties().getProperty(PROP_KEY_RECENTS) || "[]"); } catch (e) { return []; }
}

function annulerAjoutDepuisSidebar(id) {
  _exigerContexteTableur();
  const p = PropertiesService.getUserProperties();
  const l = JSON.parse(p.getProperty(PROP_KEY_RECENTS) || "[]");
  const it = l.find(x => x.id === id);
  if (!it) return { erreur: "Élément introuvable ou trop ancien." };

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(NOM_FEUILLE);
  const res = _parcourirEntrees(sheet, e => _normSimple(e.titre).includes(_normSimple(it.titre)));
  if (res.length > 0) {
    supprimerEntreeInterne_(ss, res[0], true);
    mettreEnValeurProchaineSortie();
  }
  p.setProperty(PROP_KEY_RECENTS, JSON.stringify(l.filter(x => x.id !== id)));
  return { ok: true, titre: it.titre };
}

// ============================================================
//   DÉTECTEUR DE DOUBLONS CACHÉS
// ============================================================

// Le rapprochement textuel est volontairement strict : les titres d'une même saga
// ne sont pas des doublons simplement parce qu'ils partagent le nom de la franchise.
// Une identité TMDB identique, elle, confirme le doublon même si les titres sont traduits.
const SEUIL_SIMILARITE_DOUBLON = 0.90;

function _romainsVersArabes_(str) {
  const map = { ii: "2", iii: "3", iv: "4", v: "5", vi: "6", vii: "7", viii: "8", ix: "9", x: "10" };
  return String(str || "").replace(/\b(ii|iii|iv|v|vi|vii|viii|ix|x)\b/gi, m => map[m.toLowerCase()] || m);
}

function _categoriesCompatibles_(catA, catB) {
  if (!catA || !catB || catA === catB) return true;
  const legacy = [CATEGORIE_LEGACY_FILMS_SERIES, "🎬 Films", "📺 Séries"];
  return legacy.includes(catA) && legacy.includes(catB);
}

function _extraireTMDBIdentite_(url) {
  const s = String(url || "").trim();
  if (!s) return null;
  const m = s.match(/themoviedb\.org\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(movie|tv)\/(\d+)/i);
  return m ? { type: m[1].toLowerCase(), id: String(m[2]), key: m[1].toLowerCase() + ":" + String(m[2]) } : null;
}

function _typeTMDBDoublonDepuisCategorie_(cat) {
  const c = String(cat || "").toLowerCase();
  if (c.includes("film") || c.includes("🎬")) return "movie";
  if (c.includes("série") || c.includes("serie") || c.includes("anim") || c.includes("🍿") || c.includes("📺")) return "tv";
  return "";
}

function _normaliserTitreDoublon_(valeur) {
  let t = String(valeur || "").toLowerCase();
  try { t = t.normalize("NFKD").replace(/[\u0300-\u036f]/g, ""); } catch (e) {}
  return t
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/[’'`]/g, " ")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function _infosDoublon_(titreBrut, lien) {
  let t = String(titreBrut || "").trim();
  t = t.replace(/\s*\[(hebdo.*?|quotidien.*?|season finale)\]\s*/gi, " ").trim();

  let saison = null, episode = null, cour = null, partie = null;
  let releaseYear = null;
  const mYear = t.match(/\s*\(((?:19|20)\d{2})\)\s*$/);
  if (mYear) {
    releaseYear = Number(mYear[1]);
    t = t.replace(/\s*\(((?:19|20)\d{2})\)\s*$/, "").trim();
  }

  const mSE = t.match(/\bS0*(\d{1,3})E0*(\d{1,3})\b/i);
  if (mSE) {
    saison = parseInt(mSE[1], 10);
    episode = parseInt(mSE[2], 10);
  } else {
    const mS = t.match(/\b(?:saison|season)\s*0*(\d{1,3})\b/i);
    if (mS) saison = parseInt(mS[1], 10);
    const mE = t.match(/\b(?:ep|ép|episode|épisode)\.?\s*0*(\d{1,3})\b/i);
    if (mE) episode = parseInt(mE[1], 10);
  }

  const mCour = t.match(/\bcour\s*0*(\d{1,3})\b/i);
  if (mCour) cour = parseInt(mCour[1], 10);

  const mPartie = t.match(/\b(?:partie|part|pt|volume|vol)\.?\s*0*(\d{1,3}|ii|iii|iv|v|vi|vii|viii|ix|x)\b/i);
  if (mPartie) partie = parseInt(_romainsVersArabes_(mPartie[1]), 10);

  let base = t;
  base = base.replace(/\bS0*\d{1,3}E0*\d{1,3}\b/i, " ");
  base = base.replace(/\s*[-–—:]\s*(ep|ép|episode|épisode)\.?\s*\d+(?:\s*(?:[-–—]|à|a)\s*\d+)?\s*$/i, " ");
  base = base.replace(/\s+(ep|ép|episode|épisode)\.?\s*\d+(?:\s*(?:[-–—]|à|a)\s*\d+)?\s*$/i, " ");
  base = base.replace(/\b(?:saison|season)\s*0*\d{1,3}\b/gi, " ");
  base = base.replace(/\bcour\s*0*\d{1,3}\b/gi, " ");

  let numeroSuite = partie;
  // « Dune 2 » et « Dune Part II » représentent le même numéro de suite.
  const mPartDansBase = base.match(/\b(?:partie|part|pt|volume|vol)\.?\s*(\d{1,2}|ii|iii|iv|v|vi|vii|viii|ix|x)\b/i);
  if (mPartDansBase && numeroSuite === null) numeroSuite = parseInt(_romainsVersArabes_(mPartDansBase[1]), 10);
  base = base.replace(/\b(?:partie|part|pt|volume|vol)\.?\s*(?:\d{1,2}|ii|iii|iv|v|vi|vii|viii|ix|x)\b/gi, " ");

  let baseNorm = _normaliserTitreDoublon_(base);
  baseNorm = _romainsVersArabes_(baseNorm);

  // Un chiffre final court est traité comme numéro de suite, mais jamais une année
  // ou un nombre à quatre chiffres (ex. Blade Runner 2049).
  const mFinNum = baseNorm.match(/^(.+?)\s+(\d{1,2})$/);
  if (mFinNum && mFinNum[1].length >= 3 && numeroSuite === null && saison === null) {
    numeroSuite = parseInt(mFinNum[2], 10);
    baseNorm = mFinNum[1].trim();
  }

  const articles = new Set(["the", "le", "la", "les", "l", "un", "une", "des", "a", "an"]);
  const tokens = baseNorm.split(/\s+/).filter(Boolean);
  const tokensSansArticles = tokens.filter(x => !articles.has(x));
  const sansArticle = tokensSansArticles.join(" ");
  const compact = baseNorm.replace(/\s+/g, "");
  const compactSansArticle = sansArticle.replace(/\s+/g, "");
  const tmdbIdentity = _extraireTMDBIdentite_(lien);

  return {
    baseNorm, sansArticle, compact, compactSansArticle,
    tokens: tokensSansArticles,
    tokenSort: tokensSansArticles.slice().sort().join(" "),
    saison, episode, cour, partie, numeroSuite, releaseYear,
    tmdbIdentity
  };
}

function _diceTokensDoublon_(a, b) {
  const aa = new Set((a || []).filter(Boolean));
  const bb = new Set((b || []).filter(Boolean));
  if (!aa.size || !bb.size) return 0;
  let communs = 0;
  aa.forEach(t => { if (bb.has(t)) communs++; });
  return (2 * communs) / (aa.size + bb.size);
}

function _calculerScoreDoublon_(a, b, catA, catB) {
  if (!a || !b || !a.baseNorm || !b.baseNorm) return 0;
  if (a.baseNorm.length < 3 || b.baseNorm.length < 3) return 0;

  // L'ID TMDB est l'arbitre principal : même ID = même œuvre ; IDs différents = œuvres distinctes.
  if (a.tmdbIdentity && b.tmdbIdentity) {
    return a.tmdbIdentity.type === b.tmdbIdentity.type && a.tmdbIdentity.id === b.tmdbIdentity.id ? 1 : 0;
  }

  // Ne jamais fusionner des épisodes, saisons, cours ou numéros de suite différents.
  if ((a.episode !== null || b.episode !== null) && a.episode !== b.episode) return 0;
  if ((a.saison !== null || b.saison !== null) && a.saison !== b.saison) return 0;
  if ((a.cour !== null || b.cour !== null) && a.cour !== b.cour) return 0;
  if ((a.numeroSuite !== null || b.numeroSuite !== null) && a.numeroSuite !== b.numeroSuite) return 0;
  if (a.releaseYear !== null && b.releaseYear !== null && a.releaseYear !== b.releaseYear) return 0;

  if (!_categoriesCompatibles_(catA, catB)) return 0;

  if (a.baseNorm === b.baseNorm || a.compact === b.compact) return 1;
  if (a.sansArticle && a.sansArticle === b.sansArticle) return 0.995;
  if (a.tokenSort && a.tokenSort === b.tokenSort) return 0.99;

  const sNorm = _similariteTitres_(a.baseNorm, b.baseNorm);
  const sComp = _similariteTitres_(a.compact, b.compact);
  const sTokens = _diceTokensDoublon_(a.tokens, b.tokens);
  const scoreTexte = Math.max(sNorm, sComp);

  // Une simple racine commune (« Jumanji ») ne suffit pas : il faut une vraie
  // proximité de titre, soutenue à la fois par les caractères et les mots.
  if (scoreTexte >= 0.90 && sTokens >= 0.78) return Math.max(scoreTexte, sTokens);
  if (sTokens >= 0.94 && scoreTexte >= 0.82) return Math.max(scoreTexte, sTokens);
  return 0;
}

function _scoreEntreesDoublon_(entreeA, entreeB) {
  if (!entreeA || !entreeB) return 0;
  const infoA = entreeA._info || _infosDoublon_(entreeA.titre, entreeA.lien || "");
  const infoB = entreeB._info || _infosDoublon_(entreeB.titre, entreeB.lien || "");

  // Les identifiants TMDB restent valables même si la date du calendrier a changé d'année.
  if (infoA.tmdbIdentity && infoB.tmdbIdentity) {
    return _calculerScoreDoublon_(infoA, infoB, entreeA.cat, entreeB.cat);
  }

  // Sans identité fiable, on ne rapproche textuellement que des entrées de la même année.
  if (Number(entreeA.annee) !== Number(entreeB.annee)) return 0;
  return _calculerScoreDoublon_(infoA, infoB, entreeA.cat, entreeB.cat);
}

function _cleCacheTMDBDoublon_(titre, type, anneeReference) {
  const brut = `${type}|${anneeReference || ""}|${_normaliserTitreDoublon_(titre)}`;
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, brut);
  return "TMDB_DBL_" + Utilities.base64EncodeWebSafe(digest).replace(/=+$/g, "").slice(0, 40);
}

function _rechercherIdentiteTMDBDoublon_(titre, cat, anneeReference) {
  const type = _typeTMDBDoublonDepuisCategorie_(cat);
  const apiKey = PropertiesService.getScriptProperties().getProperty(PROP_KEY_TMDB);
  const qOriginal = String(titre || "").trim();
  if (!type || !apiKey || qOriginal.length < 3) return null;

  const cache = CacheService.getScriptCache();
  const infoTitrePourAnnee = _infosDoublon_(qOriginal, "");
  const anneeTMDB = infoTitrePourAnnee.releaseYear || (Number.isInteger(Number(anneeReference)) ? Number(anneeReference) : null);
  const cacheKey = _cleCacheTMDBDoublon_(qOriginal, type, anneeTMDB);
  const cached = cache.get(cacheKey);
  if (cached) {
    try {
      const valeurCachee = JSON.parse(cached);
      if (valeurCachee && valeurCachee.id && valeurCachee.type) return valeurCachee;
      return null;
    } catch (e) {}
  }

  const infoRecherche = _infosDoublon_(qOriginal, "");
  const requetes = [...new Set([qOriginal].concat(_essaisRecherche(qOriginal) || []).filter(Boolean))].slice(0, 2);
  let meilleur = null;

  for (const langue of ["fr-FR", "en-US"]) {
    for (const q of requetes) {
      const filtreAnnee = type === "movie" && anneeTMDB ? `&primary_release_year=${encodeURIComponent(anneeTMDB)}` : "";
      const params = `api_key=${encodeURIComponent(apiKey)}&language=${encodeURIComponent(langue)}&include_adult=false&query=${encodeURIComponent(q)}${filtreAnnee}`;
      const url = `https://api.themoviedb.org/3/search/${type}?${params}`;
      let json;
      try {
        const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
        if (resp.getResponseCode() !== 200) continue;
        json = JSON.parse(resp.getContentText());
      } catch (e) {
        Logger.log("Recherche d'identité TMDB impossible : " + e.message);
        continue;
      }

      const resultats = (json.results || []).slice(0, 5);
      resultats.forEach(item => {
        const noms = [item.title, item.original_title, item.name, item.original_name].filter(Boolean);
        let score = 0;
        noms.forEach(n => {
          const infoNom = _infosDoublon_(n, "");
          score = Math.max(score, _similariteTitres_(infoRecherche.baseNorm, infoNom.baseNorm), _diceTokensDoublon_(infoRecherche.tokens, infoNom.tokens));
        });
        if (!meilleur || score > meilleur.score) meilleur = { type, id: String(item.id), score, url: `https://www.themoviedb.org/${type}/${item.id}` };
      });

      // Une correspondance textuelle forte suffit ; sinon on essaie l'autre langue/requête.
      if (meilleur && meilleur.score >= 0.94) break;
    }
    if (meilleur && meilleur.score >= 0.94) break;
  }

  // Seuil élevé : ne jamais enregistrer un ID TMDB sur la base d'un simple nom de saga.
  if (meilleur && meilleur.score >= 0.90) {
    const result = { type: meilleur.type, id: meilleur.id, key: meilleur.type + ":" + meilleur.id, url: meilleur.url };
    cache.put(cacheKey, JSON.stringify(result), 21600);
    return result;
  }

  cache.put(cacheKey, "{}", 1800);
  return null;
}

function _trouverDoublonCalendrier_(sheet, titre, annee, cat, utiliserLot, lien, identiteConnue) {
  if (!sheet || !titre) return null;
  const identite = identiteConnue || _extraireTMDBIdentite_(lien) || (utiliserLot === false ? null : _rechercherIdentiteTMDBDoublon_(titre, cat, annee));
  const infoNouveau = _infosDoublon_(titre, lien || (identite && identite.url) || "");
  if (identite) infoNouveau.tmdbIdentity = identite;

  const entries = _parcourirEntrees(sheet, () => true);
  let meilleur = null;
  let meilleurScore = 0;

  entries.forEach(e => {
    const infoEx = _infosDoublon_(e.titre, e.lien || "");
    const score = _scoreEntreesDoublon_(
      { titre, annee, cat, lien: lien || "", _info: infoNouveau },
      Object.assign({}, e, { _info: infoEx })
    );
    if (score >= SEUIL_SIMILARITE_DOUBLON && score > meilleurScore) {
      meilleurScore = score;
      meilleur = e;
      meilleur._scoreDoublon = score;
      meilleur._raisonDoublon = (infoNouveau.tmdbIdentity && infoEx.tmdbIdentity) ? "TMDB" : "titre";
    }
  });
  return meilleur;
}

function _detecterCandidatsDoublons_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
  if (!sheet) return [];

  const enrichies = _parcourirEntrees(sheet, () => true).map(e => Object.assign({}, e, {
    _info: _infosDoublon_(e.titre, e.lien || "")
  }));

  // Blocage par ID TMDB (toutes années) et par début de titre + année (sans ID).
  // Cela évite de comparer chaque ligne avec toutes les autres sur de gros calendriers.
  const groupes = new Map();
  enrichies.forEach((e, idx) => {
    const info = e._info;
    const keys = [];
    if (info.tmdbIdentity) {
      keys.push("id|" + info.tmdbIdentity.type + "|" + info.tmdbIdentity.id);
    }
    // Le bucket textuel reste utile quand une seule des deux lignes possède un lien TMDB.
    const premierMot = (info.tokens && info.tokens[0]) || info.baseNorm.slice(0, 3);
    if (premierMot) keys.push("txt|" + e.annee + "|" + premierMot.slice(0, 2));
    keys.forEach(key => {
      if (!groupes.has(key)) groupes.set(key, []);
      groupes.get(key).push(idx);
    });
  });

  const paires = new Set();
  const candidats = [];
  groupes.forEach(indices => {
    for (let i = 0; i < indices.length; i++) {
      for (let j = i + 1; j < indices.length; j++) {
        const ia = indices[i], ib = indices[j];
        const cle = ia < ib ? ia + "|" + ib : ib + "|" + ia;
        if (paires.has(cle)) continue;
        paires.add(cle);
        const a = enrichies[ia], b = enrichies[ib];
        const score = _scoreEntreesDoublon_(a, b);
        if (score < SEUIL_SIMILARITE_DOUBLON) continue;
        const raison = (a._info.tmdbIdentity && b._info.tmdbIdentity) ? "TMDB" : "titre";
        candidats.push({ a, b, score, raison });
      }
    }
  });

  candidats.sort((x, y) => y.score - x.score);
  return candidats;
}

function _distanceLevenshtein_(a, b) {
  const la = a.length, lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;
  let prev = new Array(lb + 1);
  let curr = new Array(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    for (let j = 1; j <= lb; j++) {
      const cout = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cout);
    }
    const tmp = prev; prev = curr; curr = tmp;
  }
  return prev[lb];
}

function _similariteTitres_(a, b) {
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - _distanceLevenshtein_(a, b) / maxLen;
}

function _cleDoublonPaire_(a, b) {
  const ka = `${_normSimple(a.titre)}|${a.annee}|${a.mois}|${a.indetermine ? 1 : 0}|${a.jourNum}`;
  const kb = `${_normSimple(b.titre)}|${b.annee}|${b.mois}|${b.indetermine ? 1 : 0}|${b.jourNum}`;
  return ka < kb ? `${ka}::${kb}` : `${kb}::${ka}`;
}

// Identité stable d'une fiche : les numéros de ligne ne sont pas utilisés comme
// identifiant, car supprimer une fiche compacte le bloc et décale les suivantes.
function _cleIdentiteEntreeDoublon_(e) {
  const lien = String(e.lien || "").trim().toLowerCase();
  const periode = e.indetermine ? String(e.periodeActuelle || "") : "";
  return [
    _normaliserTitreDoublon_(e.titre), Number(e.annee) || "",
    e.indetermine ? "I" : "M", e.mois === null || e.mois === undefined ? "" : e.mois,
    e.jourNum === null || e.jourNum === undefined ? "" : e.jourNum,
    _normaliserTitreDoublon_(e.cat), _normaliserTitreDoublon_(e.plateforme),
    lien, _normaliserTitreDoublon_(e.statut), _normaliserTitreDoublon_(periode)
  ].join("¦");
}

function _formaterEntreeDoublon_(e) {
  const dateAff = e.indetermine
    ? `${e.periodeActuelle || e.annee} ${e.annee}`
    : `${e.jourNum !== null ? _pad2(e.jourNum) + "/" : "?/"}${_pad2((e.mois || 0) + 1)}/${e.annee}`;
  return {
    cleEntree: _cleIdentiteEntreeDoublon_(e),
    titre: e.titre, dateAff, cat: e.cat, plateforme: e.plateforme || "—", statut: e.statut || "",
    lien: e.lien || "", ligneAbs: e.ligneAbs, colDebut: e.colDebut, annee: e.annee, mois: e.mois,
    indetermine: e.indetermine, jourNum: e.jourNum, periodeActuelle: e.periodeActuelle || ""
  };
}

// Le calcul des paires est effectué UNE SEULE FOIS à l'ouverture du détecteur.
// La liste est ensuite parcourue dans le navigateur : « garder les deux » ne
// déclenche aucun nouvel appel Apps Script ni aucune nouvelle comparaison.
function obtenirCandidatsDoublonsSession() {
  _exigerContexteTableur();
  const candidats = _detecterCandidatsDoublons_();
  return {
    total: candidats.length,
    candidats: candidats.map(c => ({
      cle: _cleDoublonPaire_(c.a, c.b),
      score: Math.round(c.score * 100),
      raison: c.raison || "titre",
      a: _formaterEntreeDoublon_(c.a),
      b: _formaterEntreeDoublon_(c.b)
    }))
  };
}

// Compatibilité avec les éventuels anciens appels externes.
function obtenirProchainDoublon(ignoresJson) {
  _exigerContexteTableur();
  let ignores = [];
  try { ignores = JSON.parse(ignoresJson || "[]"); } catch (e) {}
  const ignoresSet = new Set(ignores);
  const candidats = _detecterCandidatsDoublons_();
  for (const c of candidats) {
    const cle = _cleDoublonPaire_(c.a, c.b);
    if (ignoresSet.has(cle)) continue;
    return {
      cle, score: Math.round(c.score * 100), raison: c.raison || "titre", restants: candidats.length,
      a: _formaterEntreeDoublon_(c.a), b: _formaterEntreeDoublon_(c.b)
    };
  }
  return null;
}

// Retrouve la fiche dans la grille au moment du clic. Cela évite de supprimer
// la mauvaise ligne après qu'une suppression précédente a décalé les fiches.
function _retrouverFicheDoublonCourante_(entreeData) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
  if (!sheet) throw new Error(`Onglet « ${NOM_FEUILLE} » introuvable.`);
  const cle = entreeData.cleEntree || _cleIdentiteEntreeDoublon_(entreeData);
  const entrees = _parcourirEntrees(sheet, () => true);
  const correspondantes = entrees.filter(e => _cleIdentiteEntreeDoublon_(e) === cle);
  if (!correspondantes.length) {
    throw new Error(`La fiche « ${entreeData.titre} » n'a pas été retrouvée. Relance le détecteur pour actualiser les résultats.`);
  }
  // Si plusieurs lignes sont strictement identiques, supprimer la première est
  // sans conséquence sur l'identité de la fiche conservée.
  return correspondantes[0];
}

function supprimerEntreeChoisieDoublon(entreeData) {
  _exigerContexteTableur();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const cible = _retrouverFicheDoublonCourante_(entreeData);
  supprimerEntreeInterne_(ss, cible, true);
  // Le compteur et le cache sont déjà mis à jour par supprimerEntreeInterne_.
  // Le calcul de la prochaine sortie (plus coûteux) est différé à la fin du scan.
  return { ok: true, cleEntree: _cleIdentiteEntreeDoublon_(cible) };
}

function finaliserDetecteurDoublons() {
  _exigerContexteTableur();
  mettreEnValeurProchaineSortie();
  return { ok: true };
}

function detecterDoublonsCalendrier() {
  const html = `<!DOCTYPE html>
  <html lang="fr">
  <head>
    <meta charset="UTF-8">
    <style>
      body { font-family: 'Segoe UI', sans-serif; background: #161822; color: #f1f5f9; padding: 16px; margin: 0; font-size: 13px; }
      h2 { margin: 0 0 4px; font-size: 16px; color: #f5b82e; }
      .sub { font-size: 11px; color: #94a3b8; margin-bottom: 14px; }
      .score { display: inline-block; background: rgba(245,184,46,0.18); color: #f5b82e; font-weight: 800; font-size: 11px; padding: 3px 9px; border-radius: 999px; margin-bottom: 12px; }
      .pair { display: flex; gap: 10px; margin-bottom: 14px; }
      .card { flex: 1; background: #1e293b; border: 1.5px solid #334155; border-radius: 10px; padding: 12px; }
      .card h3 { margin: 0 0 6px; font-size: 13px; color: #fff; line-height: 1.3; }
      .card .meta { font-size: 11.5px; color: #94a3b8; line-height: 1.6; }
      .actions { display: flex; flex-direction: column; gap: 8px; margin-top: 16px; }
      button { padding: 10px; border: none; border-radius: 8px; font-weight: 800; font-size: 12.5px; cursor: pointer; }
      .btn-keep-a, .btn-keep-b { background: #2563eb; color: #fff; }
      .btn-keep-both { background: #334155; color: #e2e8f0; }
      .btn-close { background: #f5b82e; color: #0f172a; }
      button:disabled { opacity: .55; cursor: wait; }
      #loading, #fin { text-align: center; padding: 30px 10px; color: #94a3b8; }
      #content { display: none; }
      .progress { height: 5px; background: #334155; border-radius: 999px; overflow: hidden; margin: 8px 0 14px; }
      .progress > div { height: 100%; background: #f5b82e; width: 0; transition: width .15s ease; }
      .hint { margin-top: 10px; color: #94a3b8; font-size: 11px; text-align: center; }
    </style>
  </head>
  <body>
    <h2>🧬 Détecteur de doublons</h2>
    <div class="sub">Priorité à l’ID TMDB (reconnaît les titres français / anglais). Sans ID, comparaison textuelle stricte ; suites, remakes et saisons différents sont protégés.</div>
    <div id="loading">🔎 Analyse du calendrier en cours…</div>
    <div id="fin" style="display:none;">✅ Analyse terminée.<br><br><span id="resumeFin"></span><br><br><button class="btn-close" id="btnFinish" onclick="terminerEtFermer()" disabled>Terminer</button></div>
    <div id="content">
      <div class="score" id="score"></div>
      <div class="progress"><div id="progressBar"></div></div>
      <div class="pair">
        <div class="card">
          <h3 id="titreA"></h3>
          <div class="meta" id="metaA"></div>
        </div>
        <div class="card">
          <h3 id="titreB"></h3>
          <div class="meta" id="metaB"></div>
        </div>
      </div>
      <div class="actions">
        <button class="btn-keep-a" id="btnKeepA">✅ Garder la fiche A · supprimer B</button>
        <button class="btn-keep-b" id="btnKeepB">✅ Garder la fiche B · supprimer A</button>
        <button class="btn-keep-both" id="btnKeepBoth">↔️ Garder les deux · pas un doublon</button>
      </div>
      <div class="hint">La liste est analysée une seule fois. « Garder les deux » passe immédiatement à la paire suivante.</div>
    </div>
    <script>
      let candidats = [];
      let indexCandidat = 0;
      let courant = null;
      let fichesSupprimees = new Set();
      let nbSupprimees = 0;
      let actionEnCours = false;

      const $ = id => document.getElementById(id);
      const boutons = ['btnKeepA', 'btnKeepB', 'btnKeepBoth'];

      function verrouillerActions(verrou) {
        actionEnCours = verrou;
        boutons.forEach(id => { $(id).disabled = verrou; });
      }

      function afficherCandidat(data) {
        courant = data;
        $('loading').style.display = 'none';
        $('fin').style.display = 'none';
        $('content').style.display = 'block';
        const numero = indexCandidat + 1;
        $('score').textContent = 'Paire ' + numero + ' / ' + candidats.length + '  •  ' +
          (data.raison === 'TMDB' ? 'Identité TMDB confirmée' : 'Similarité textuelle') + ' : ' + data.score + '%';
        $('progressBar').style.width = (candidats.length ? (numero / candidats.length * 100) : 0) + '%';
        $('titreA').textContent = data.a.titre;
        $('metaA').innerHTML = '📅 ' + data.a.dateAff + '<br>' + data.a.cat + (data.a.plateforme !== '—' ? ' • ' + data.a.plateforme : '') + '<br>Statut : ' + (data.a.statut || '—');
        $('titreB').textContent = data.b.titre;
        $('metaB').innerHTML = '📅 ' + data.b.dateAff + '<br>' + data.b.cat + (data.b.plateforme !== '—' ? ' • ' + data.b.plateforme : '') + '<br>Statut : ' + (data.b.statut || '—');
        verrouillerActions(false);
      }

      function chargerSuivant() {
        courant = null;
        while (indexCandidat < candidats.length) {
          const data = candidats[indexCandidat++];
          if (fichesSupprimees.has(data.a.cleEntree) || fichesSupprimees.has(data.b.cleEntree)) continue;
          afficherCandidat(data);
          return;
        }
        $('content').style.display = 'none';
        $('loading').style.display = 'none';
        $('fin').style.display = 'block';
        $('resumeFin').textContent = nbSupprimees + ' fiche(s) supprimée(s). ' +
          (candidats.length ? 'Toutes les paires détectées ont été examinées.' : 'Aucun doublon détecté.');
        if (nbSupprimees > 0) finaliserApresScan();
      }

      function finaliserApresScan() {
        const totalSupprimees = nbSupprimees;
        nbSupprimees = 0; // Une seule finalisation par session.
        $('resumeFin').textContent = 'Actualisation de la prochaine sortie…';
        google.script.run
          .withSuccessHandler(() => {
            $('resumeFin').textContent = totalSupprimees + ' fiche(s) supprimée(s). Analyse terminée.';
            $('btnFinish').disabled = false;
          })
          .withFailureHandler(err => {
            $('resumeFin').textContent = totalSupprimees + ' fiche(s) supprimée(s). Actualisation finale impossible : ' + (err.message || err);
            $('btnFinish').disabled = false;
          })
          .finaliserDetecteurDoublons();
      }

      function traiterSuppression(entreeASupprimer) {
        if (!courant || actionEnCours) return;
        verrouillerActions(true);
        google.script.run
          .withSuccessHandler(res => {
            if (!res || !res.ok) {
              verrouillerActions(false);
              alert('La suppression n’a pas été confirmée.');
              return;
            }
            fichesSupprimees.add(res.cleEntree || entreeASupprimer.cleEntree);
            nbSupprimees++;
            chargerSuivant();
          })
          .withFailureHandler(err => {
            verrouillerActions(false);
            alert('Erreur : ' + (err.message || err));
          })
          .supprimerEntreeChoisieDoublon(entreeASupprimer);
      }

      $('btnKeepA').onclick = () => { if (courant) traiterSuppression(courant.b); };
      $('btnKeepB').onclick = () => { if (courant) traiterSuppression(courant.a); };
      $('btnKeepBoth').onclick = () => {
        if (!courant || actionEnCours) return;
        // Aucun aller-retour serveur : la paire est simplement ignorée localement.
        verrouillerActions(true);
        chargerSuivant();
      };

      function terminerEtFermer() {
        if (nbSupprimees > 0) {
          verrouillerActions(true);
          google.script.run.withSuccessHandler(() => google.script.host.close())
            .withFailureHandler(err => { alert('Actualisation finale : ' + (err.message || err)); google.script.host.close(); })
            .finaliserDetecteurDoublons();
          nbSupprimees = 0;
        } else {
          google.script.host.close();
        }
      }

      $('loading').textContent = '🔎 Analyse unique du calendrier…';
      google.script.run
        .withSuccessHandler(res => {
          candidats = (res && res.candidats) || [];
          $('loading').style.display = 'none';
          if (!candidats.length) {
            $('fin').style.display = 'block';
            $('resumeFin').textContent = 'Aucun doublon détecté.';
            return;
          }
          chargerSuivant();
        })
        .withFailureHandler(err => {
          $('loading').textContent = 'Erreur pendant l’analyse : ' + (err.message || err);
        })
        .obtenirCandidatsDoublonsSession();
    </script>
  </body>
  </html>`;
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(560).setHeight(430), "🔍 Détecteur de doublons");
}

// ============================================================
//   API JSON PUBLIQUE & ENDPOINTS POUR NETLIFY  (?format=json)
//
//   Changelog v44.0 (vs 43.3) :
//   • Sécurité : ?refresh=true (qui contourne le cache de 30 min) est
//     désormais plafonné à un recalcul forcé toutes les 120s max, tous
//     appelants confondus. Avant ça, n'importe qui pouvait ajouter
//     &refresh=true à chaque requête publique et forcer une relecture
//     complète de la feuille sur CHAQUE appel — un vecteur de surcharge /
//     déni de service gratuit, inutile en plus : le cache est déjà
//     invalidé automatiquement à chaque vraie modification des données.
//   • Robustesse : le flux ICS (?format=ics) est maintenant protégé par un
//     try/catch, comme le flux JSON — fini les erreurs brutes GAS en cas
//     de pépin serveur.
//   • Nouveau : le flux ICS accepte maintenant les mêmes filtres que le
//     JSON (annee, mois, plateforme, vu, temps, urgence, rythme, q,
//     from/to…), pas seulement "categorie". Permet de s'abonner à un
//     agenda personnalisé, ex: uniquement les sorties non vues sur
//     Netflix (?format=ics&plateforme=netflix&vu=false).
//   • Nouveau : ?action=meta renvoie les catégories / plateformes / années /
//     saisons connues du calendrier, pour qu'un front puisse construire ses
//     filtres dynamiquement sans dupliquer ces listes à la main.
//   • &limit= est désormais plafonné (2000 max) pour éviter une valeur
//     aberrante ; le comportement par défaut (aucun &limit= fourni = tout
//     renvoyé) est strictement inchangé.
// ============================================================

const API_VERSION = "47.0";
const API_LIMIT_MAX = 2000;
const API_REFRESH_COOLDOWN_SECONDS = 120;
const CACHE_KEY_REFRESH_LOCK = "api_refresh_lock";

function configurerTokenAPI() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getScriptProperties();
  const actuel = props.getProperty(PROP_KEY_API_TOKEN);
  const rep = ui.prompt(
    "🔐 Token de l'API JSON",
    `Token actuel : ${actuel ? "défini (" + actuel.slice(0, 3) + "…)" : "aucun (API ouverte à tous)"}\n\nSaisis un mot de passe (ex : une longue suite de caractères) ou laisse vide pour rendre l'API publique :`,
    ui.ButtonSet.OK_CANCEL
  );
  if (rep.getSelectedButton() !== ui.Button.OK) return;
  const t = rep.getResponseText().trim();
  if (t) props.setProperty(PROP_KEY_API_TOKEN, t);
  else props.deleteProperty(PROP_KEY_API_TOKEN);
  ui.alert(t ? "✅ Token enregistré. Ajoute &token=TON_TOKEN à tes appels." : "✅ Token supprimé : l'API est publique.");
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.key && !p.format) return doGetBase_(e); // API de la base de données
  if (p.format === "ics" || p.format === "ical") return _apiICS(p);
  if (p.format === "json" || p.action) return _apiJSON(p);
  if (p.vue === "ajouter") return _pageAjoutPublic(p);
  if (!_consultationAutorisee_(p)) return _pageCodeRequis_(p.code ? "Code incorrect." : "");
  return _pageConsultationPublic();
}

function doPost(e) {
  const p = (e && e.parameter) || {};
  let body = {};

  if (e && e.postData && e.postData.contents) {
    try {
      body = JSON.parse(e.postData.contents);
    } catch (err) {
      return _sortieJSON({ ok: false, error: { code: "BAD_JSON", message: "Corps JSON invalide." } }, p.callback);
    }
  }

  const data = Object.assign({}, p, body);
  const action = (data.action || "proposer").toString().toLowerCase();

  if (action === "proposer") {
    const msg = ajouterSortiePublique(data);
    const ok = typeof msg === "string" && msg.startsWith("✅");
    return _sortieJSON({
      ok: ok,
      message: msg,
      error: ok ? null : { code: "PROPOSITION_REFUSEE", message: msg }
    }, data.callback);
  }

  return _sortieJSON({
    ok: false,
    error: { code: "UNKNOWN_ACTION", message: `Action POST inconnue : ${action}` }
  }, data.callback);
}

function _slugifyAPI_(str) {
  const base = _normSimple(str).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return (base || "sortie").slice(0, 60);
}

function _timingSafeEqual_(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  let diff = a.length ^ b.length;
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i++) {
    diff |= (a.charCodeAt(i % a.length) || 0) ^ (b.charCodeAt(i % b.length) || 0);
  }
  return diff === 0;
}

function _autoriserRefreshForce_() {
  // ?refresh=true force un recalcul complet (lecture intégrale de la feuille,
  // enrichissements, etc.) en court-circuitant le cache de 30 min. Comme ce
  // paramètre est visible et utilisable par n'importe quel appelant public,
  // on limite les recalculs forcés à un seul toutes les
  // API_REFRESH_COOLDOWN_SECONDS secondes, tous appelants confondus : au-delà
  // de la première requête, ?refresh=true est silencieusement ignoré (l'appel
  // sert quand même, juste depuis le cache). Les vraies mises à jour de
  // données invalident déjà le cache côté serveur (_invaliderCacheJSON),
  // donc ce paramètre n'est utile qu'en debug manuel, jamais en usage normal.
  const cache = CacheService.getScriptCache();
  if (cache.get(CACHE_KEY_REFRESH_LOCK)) return false;
  try { cache.put(CACHE_KEY_REFRESH_LOCK, "1", API_REFRESH_COOLDOWN_SECONDS); } catch (e) {}
  return true;
}

function _splitParamListe_(val) {
  if (!val) return [];
  return val.toString().split(",").map(s => _normSimple(s)).filter(Boolean);
}

function _parseBoolParam_(val) {
  if (val === undefined || val === null || val === "") return null;
  const v = _normSimple(val);
  if (["true", "1", "oui", "yes"].includes(v)) return true;
  if (["false", "0", "non", "no"].includes(v)) return false;
  return null;
}

function _calculerSortDate_(annee, mois, jour, indetermine, periode) {
  if (!indetermine && jour !== null && !isNaN(jour)) {
    return `${annee}-${_pad2(mois)}-${_pad2(jour)}`;
  }
  if (!indetermine && mois) {
    return `${annee}-${_pad2(mois)}-32`;
  }
  const pNorm = _normSimple(periode);
  for (const saison of SAISONS) {
    if (pNorm.startsWith(_normSimple(saison))) {
      return `${annee}-13-0${SAISON_ORDRE[saison] + 1}`;
    }
  }
  return `${annee}-13-99`;
}

function _construirePayloadAPI(forcerRefresh) {
  if (!forcerRefresh) {
    const cacheStr = _lireCacheDecoupe(CACHE_KEY_JSON);
    if (cacheStr) {
      try {
        const parsed = JSON.parse(cacheStr);
        if (parsed && Array.isArray(parsed.items)) {
          return { items: parsed.items, generatedAt: parsed.generatedAt || new Date().toISOString(), cached: true };
        }
        if (Array.isArray(parsed)) {
          return { items: parsed, generatedAt: new Date().toISOString(), cached: true };
        }
      } catch (e) {}
    }
  }

  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
  const auj = new Date();
  auj.setHours(0, 0, 0, 0);
  const DAY = 86400000;
  const affiches = _lireAffiches_();
  const idsUtilises = {};

  const items = _parcourirEntrees(sheet, () => true).map(e => {
    const jour = (!e.indetermine && e.jourNum !== null) ? e.jourNum : null;
    const mois = e.indetermine ? null : e.mois + 1;
    const hasJour = jour !== null && !isNaN(jour);
    const isoDate = hasJour ? `${e.annee}-${_pad2(mois)}-${_pad2(jour)}` : null;

    let statutTemps = "indetermine";
    let urgence = "tba";
    let joursRestants = null;
    let jourSemaine = null;

    if (hasJour) {
      const dSortie = new Date(e.annee, e.mois, jour);
      dSortie.setHours(0, 0, 0, 0);
      jourSemaine = JOURS_FR_LONG[dSortie.getDay()];
      joursRestants = Math.round((dSortie.getTime() - auj.getTime()) / DAY);

      if (joursRestants === 0) {
        statutTemps = "today";
        urgence = "today";
      } else if (joursRestants > 0) {
        statutTemps = "future";
        if (joursRestants === 1) urgence = "tomorrow";
        else if (joursRestants <= 7) urgence = "week";
        else if (joursRestants <= 30) urgence = "month";
        else urgence = "upcoming";
      } else {
        statutTemps = "past";
        urgence = "past";
      }
    } else if (!e.indetermine && mois) {
      const finMois = new Date(e.annee, e.mois + 1, 0);
      finMois.setHours(0, 0, 0, 0);
      const estPasse = finMois.getTime() < auj.getTime();
      statutTemps = estPasse ? "past" : "future";
      urgence = estPasse ? "past" : "upcoming";
    }

    let dateFormatee = "";
    let saison = null;
    if (e.indetermine) {
      const pRaw = (e.periodeActuelle || String(e.annee)).trim();
      dateFormatee = pRaw.includes(String(e.annee)) ? pRaw : `${pRaw} ${e.annee}`;
      const trouvSaison = SAISONS.find(s => _normSimple(pRaw).startsWith(_normSimple(s)));
      if (trouvSaison) saison = trouvSaison;
    } else if (hasJour) {
      dateFormatee = `${_pad2(jour)}/${_pad2(mois)}/${e.annee}`;
    } else {
      dateFormatee = `${MOIS_NOMS[e.mois]} ${e.annee}`;
    }

    let rythme = "unique";
      let nbEpisodes = null;
      const mHebdo = e.titre.match(/\[hebdo(?:\s*[x×]?\s*(\d+))?\]/i);
      if (mHebdo) {
        rythme = "hebdo";
        if (mHebdo[1]) nbEpisodes = parseInt(mHebdo[1], 10);
      } else if (/\[quotidien(?:\s*[x×]?\s*(\d+))?\]/i.test(e.titre)) {
        const mQuot = e.titre.match(/\[quotidien(?:\s*[x×]?\s*(\d+))?\]/i);
        rythme = "quotidien";
        if (mQuot && mQuot[1]) nbEpisodes = parseInt(mQuot[1], 10);
      }

      const titrePropre = e.titre.replace(/\s*\[(hebdo.*?|quotidien.*?)\]\s*/gi, " ").replace(/\s+/g, " ").trim();
    const aff = affiches[_cleAffiche_(titrePropre)] || affiches[_cleAffiche_(e.titre)] || null;

    const prefixId = isoDate || (mois ? `${e.annee}-${_pad2(mois)}` : `${e.annee}`);
    const baseId = `${prefixId}-${_slugifyAPI_(titrePropre)}`;
    idsUtilises[baseId] = (idsUtilises[baseId] || 0) + 1;
    const id = idsUtilises[baseId] > 1 ? `${baseId}-${idsUtilises[baseId]}` : baseId;

    return {
      id: id,
      titre: e.titre,
      titrePropre: titrePropre,
      annee: e.annee,
      mois: mois,
      moisNom: mois ? MOIS_NOMS[e.mois] : null,
      jour: hasJour ? jour : null,
      jourSemaine: jourSemaine,
      indetermine: e.indetermine,
      saison: saison,
      periode: e.indetermine ? (e.periodeActuelle || String(e.annee)) : null,
      isoDate: isoDate,
      sortDate: _calculerSortDate_(e.annee, mois, jour, e.indetermine, e.periodeActuelle),
      dateFormatee: dateFormatee,
      statutTemps: statutTemps,
      urgence: urgence,
      joursRestants: joursRestants,
      rythme: rythme,
      nbEpisodes: nbEpisodes,
      categorie: e.cat,
      categorieSlug: _slugifyAPI_(e.cat),
      plateforme: e.plateforme,
      vu: _statutEstVu_(e.statut),
      lien: _urlSure(e.lien),
      sourceUrl: _urlSure(e.lien),
      sourceLabel: e.lien ? _labelLienPropre(e.lien) : "",
      sourceStatus: e.lien ? "lien_associe_non_verifie" : "source_absente",
      precisionDate: hasJour ? "jour" : (e.indetermine ? (saison ? "saison" : "annee") : "mois"),
      affiche: aff ? aff.affiche : "",
      note: aff ? aff.note : null,
      resume: aff ? aff.resume : "",
      trailer: aff ? aff.trailer : ""
    };
  });

  const generatedAt = new Date().toISOString();
  _sauvegarderCacheDecoupe(JSON.stringify({ generatedAt, items }), CACHE_KEY_JSON);
  return { items, generatedAt, cached: false };
}

function _construireItemsAPI() {
  return _construirePayloadAPI().items;
}

function _calculerStatsEtFacettes_(allItems) {
  const parCategorie = {};
  const mapCatFacet = {};
  const mapPlat = {};
  const mapAnnee = {};

  let vus = 0;
  let aVenir = 0;
  let aujourdHui = 0;
  let cetteSemaine = 0;
  let prochaineSortie = null;

  allItems.forEach(i => {
    if (i.vu) vus++;
    if (i.statutTemps === "future" || i.statutTemps === "today") aVenir++;
    if (i.statutTemps === "today") aujourdHui++;
    if (!i.vu && i.joursRestants !== null && i.joursRestants >= 0 && i.joursRestants <= 7) cetteSemaine++;

    if (!i.vu && i.joursRestants !== null && i.joursRestants >= 0) {
      if (!prochaineSortie || i.joursRestants < prochaineSortie.joursRestants) {
        prochaineSortie = {
          id: i.id,
          titre: i.titrePropre,
          dateFormatee: i.dateFormatee,
          isoDate: i.isoDate,
          joursRestants: i.joursRestants,
          categorie: i.categorie,
          plateforme: i.plateforme,
          affiche: i.affiche
        };
      }
    }

    parCategorie[i.categorie] = (parCategorie[i.categorie] || 0) + 1;
    if (!mapCatFacet[i.categorie]) {
      mapCatFacet[i.categorie] = { nom: i.categorie, slug: i.categorieSlug, count: 0 };
    }
    mapCatFacet[i.categorie].count++;

    mapAnnee[i.annee] = (mapAnnee[i.annee] || 0) + 1;

    if (i.plateforme) {
      mapPlat[i.plateforme] = (mapPlat[i.plateforme] || 0) + 1;
    }
  });

  const total = allItems.length;
  return {
    stats: {
      total: total,
      vus: vus,
      aVoir: total - vus,
      tauxVu: total > 0 ? Math.round((vus / total) * 100) : 0,
      aVenir: aVenir,
      cetteSemaine: cetteSemaine,
      aujourdHui: aujourdHui,
      parCategorie: parCategorie
    },
    facets: {
      annees: Object.keys(mapAnnee).map(Number).sort((a, b) => a - b).map(a => ({ annee: a, count: mapAnnee[a] })),
      categories: Object.values(mapCatFacet).sort((a, b) => b.count - a.count),
      plateformes: Object.entries(mapPlat).sort((a, b) => b[1] - a[1]).map(([nom, count]) => ({ nom, count }))
    },
    prochaineSortie: prochaineSortie
  };
}

function _projeterItemAPI_(item, compact, fieldsList) {
  if (fieldsList && fieldsList.length > 0) {
    const out = {};
    fieldsList.forEach(f => {
      if (Object.prototype.hasOwnProperty.call(item, f)) out[f] = item[f];
    });
    return out;
  }
  if (compact) {
    const copy = Object.assign({}, item);
    delete copy.resume;
    delete copy.sortDate;
    return copy;
  }
  return item;
}

function _sortieJSON(obj, callback) {
  const txt = JSON.stringify(obj);
  if (callback && /^[a-zA-Z0-9_]+$/.test(callback)) {
    return ContentService.createTextOutput(`${callback}(${txt});`).setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(txt).setMimeType(ContentService.MimeType.JSON);
}

function _filtrerItemsAPI_(items, p) {
  const annees = _splitParamListe_(p.annee).map(v => parseInt(v, 10)).filter(n => !isNaN(n));
  if (annees.length > 0) items = items.filter(i => annees.includes(i.annee));

  const moisList = _splitParamListe_(p.mois).map(v => parseInt(v, 10)).filter(n => !isNaN(n));
  if (moisList.length > 0) items = items.filter(i => i.mois !== null && moisList.includes(i.mois));

  const cats = _splitParamListe_(p.categorie);
  if (cats.length > 0) {
    items = items.filter(i => cats.some(c =>
      _normSimple(i.categorie).includes(c) || i.categorieSlug.includes(c)
    ));
  }

  const plats = _splitParamListe_(p.plateforme);
  if (plats.length > 0) {
    items = items.filter(i => plats.some(pl => _normSimple(i.plateforme).includes(pl)));
  }

  if (p.q) {
    const qNorm = _normSimple(p.q);
    items = items.filter(i =>
      _normSimple(i.titre).includes(qNorm) ||
      _normSimple(i.titrePropre).includes(qNorm) ||
      _normSimple(i.plateforme).includes(qNorm) ||
      _normSimple(i.categorie).includes(qNorm) ||
      _normSimple(i.periode).includes(qNorm)
    );
  }

  const vuBool = _parseBoolParam_(p.vu);
  if (vuBool !== null) items = items.filter(i => i.vu === vuBool);

  const tempsList = _splitParamListe_(p.temps);
  if (tempsList.length > 0) {
    const etendu = tempsList.flatMap(t => t === "upcoming" ? ["today", "future"] : [t]);
    items = items.filter(i => etendu.includes(i.statutTemps));
  }

  const urgences = _splitParamListe_(p.urgence);
  if (urgences.length > 0) items = items.filter(i => urgences.includes(i.urgence));

  const rythmes = _splitParamListe_(p.rythme);
  if (rythmes.length > 0) items = items.filter(i => rythmes.includes(i.rythme));

  const hasAffiche = _parseBoolParam_(p.hasAffiche);
  if (hasAffiche !== null) items = items.filter(i => Boolean(i.affiche) === hasAffiche);

  const hasTrailer = _parseBoolParam_(p.hasTrailer);
  if (hasTrailer !== null) items = items.filter(i => Boolean(i.trailer) === hasTrailer);

  if (p.from) items = items.filter(i => i.isoDate && i.isoDate >= p.from);
  if (p.to)   items = items.filter(i => i.isoDate && i.isoDate <= p.to);

  return items;
}

function _apiJSON(p) {
  const tokenAttendu = PropertiesService.getScriptProperties().getProperty(PROP_KEY_API_TOKEN);
  const tokenRecu = (p.token || p.key || "").toString();
  if (tokenAttendu && !_timingSafeEqual_(tokenRecu, tokenAttendu)) {
    return _sortieJSON({
      ok: false,
      error: { code: "UNAUTHORIZED", message: "Token manquant ou invalide." }
    }, p.callback);
  }

  const actionRapide = (p.action || "").toString().toLowerCase();
  if (actionRapide === "meta") {
    // Ne lit jamais la feuille ni le cache : juste les constantes du
    // calendrier, pour qu'un front puisse construire ses filtres sans
    // dupliquer ces listes à la main.
    return _sortieJSON({
      ok: true,
      version: API_VERSION,
      categories: CATEGORIES,
      plateformes: PLATEFORMES,
      annees: YEARS,
      saisons: SAISONS
    }, p.callback);
  }

  if (actionRapide === "activity") {
    try { return _sortieJSON(_apiActiviteVeille_(), p.callback); }
    catch (err) { return _sortieJSON({ ok: false, error: { code: "ACTIVITY_ERROR", message: err.message } }, p.callback); }
  }

  let payload;
  try {
    let forcerRefresh = _parseBoolParam_(p.refresh) === true;
    if (forcerRefresh) forcerRefresh = _autoriserRefreshForce_();
    payload = _construirePayloadAPI(forcerRefresh);
    if (p.since && payload.generatedAt) {
      const tClient = Date.parse(p.since);
      const tServeur = Date.parse(payload.generatedAt);
      if (!isNaN(tClient) && !isNaN(tServeur) && tServeur <= tClient) {
        return _sortieJSON({
          ok: true,
          unchanged: true,
          version: API_VERSION,
          updated: payload.generatedAt,
          cached: payload.cached
        }, p.callback);
      }
    }
  } catch (err) {
    return _sortieJSON({
      ok: false,
      error: { code: "SERVER_ERROR", message: "Erreur serveur : " + err.message }
    }, p.callback);
  }

  const allItems = payload.items;
  const action = (p.action || "list").toString().toLowerCase();

  if (action === "health") {
    return _sortieJSON({
      ok: true,
      version: API_VERSION,
      cached: payload.cached,
      updated: payload.generatedAt,
      total: allItems.length
    }, p.callback);
  }

  if (action === "item" || p.id) {
    const cibleId = (p.id || "").toString().trim();
    const found = allItems.find(i => i.id === cibleId);
    if (!found) {
      return _sortieJSON({
        ok: false,
        error: { code: "NOT_FOUND", message: `Aucune sortie trouvée pour l'id "${cibleId}".` }
      }, p.callback);
    }
    return _sortieJSON({
      ok: true,
      version: API_VERSION,
      updated: payload.generatedAt,
      cached: payload.cached,
      item: found
    }, p.callback);
  }

  const synthese = _calculerStatsEtFacettes_(allItems);

  if (action === "stats") {
    return _sortieJSON({
      ok: true,
      version: API_VERSION,
      updated: payload.generatedAt,
      cached: payload.cached,
      stats: synthese.stats,
      facets: synthese.facets,
      prochaineSortie: synthese.prochaineSortie
    }, p.callback);
  }

  let items = allItems.slice();

  if (action === "week") {
    items = items.filter(i => !i.vu && i.joursRestants !== null && i.joursRestants >= 0 && i.joursRestants <= 7);
  }

  items = _filtrerItemsAPI_(items, p);

  // Tri dynamique
  const sortField = (p.sort || "date").toString().toLowerCase();
  const dir = (p.order || "asc").toString().toLowerCase() === "desc" ? -1 : 1;

  items.sort((a, b) => {
    if (sortField === "titre") {
      return a.titrePropre.localeCompare(b.titrePropre, "fr") * dir;
    }
    if (sortField === "note") {
      const na = a.note !== null ? a.note : -1;
      const nb = b.note !== null ? b.note : -1;
      return (na - nb) * dir;
    }
    if (sortField === "joursrestants") {
      const ja = a.joursRestants !== null ? a.joursRestants : 999999;
      const jb = b.joursRestants !== null ? b.joursRestants : 999999;
      return (ja - jb) * dir;
    }
    return a.sortDate.localeCompare(b.sortDate) * dir;
  });

  const total = items.length;
  const offset = Math.max(0, parseInt(p.offset, 10) || 0);
  if (offset > 0) items = items.slice(offset);

  if (p.limit !== undefined && p.limit !== "") {
    // Comportement par défaut inchangé : pas de &limit= => tout est renvoyé.
    // Une valeur explicite reste plafonnée à API_LIMIT_MAX pour éviter une
    // valeur aberrante (ex: &limit=999999999).
    const lim = Math.min(API_LIMIT_MAX, Math.max(0, parseInt(p.limit, 10) || 0));
    items = items.slice(0, lim);
  }

  const compact = _parseBoolParam_(p.compact) === true;
  const fieldsList = p.fields ? p.fields.toString().split(",").map(s => s.trim()).filter(Boolean) : null;
  const projected = items.map(it => _projeterItemAPI_(it, compact, fieldsList));

  return _sortieJSON({
    ok: true,
    version: API_VERSION,
    count: projected.length,
    total: total,
    offset: offset,
    hasMore: offset + projected.length < total,
    updated: payload.generatedAt,
    cached: payload.cached,
    prochaineSortie: synthese.prochaineSortie,
    stats: synthese.stats,
    facets: synthese.facets,
    items: projected
  }, p.callback);
}

function _escapeICS_(str) {
  return (str || "").toString()
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function _apiICS(p) {
  const tokenAttendu = PropertiesService.getScriptProperties().getProperty(PROP_KEY_API_TOKEN);
  const tokenRecu = (p.token || p.key || "").toString();
  if (tokenAttendu && !_timingSafeEqual_(tokenRecu, tokenAttendu)) {
    return ContentService.createTextOutput("Unauthorized").setMimeType(ContentService.MimeType.TEXT);
  }

  try {
    const payload = _construirePayloadAPI(false);
    // Mêmes filtres que le JSON (annee, mois, plateforme, vu, temps, urgence,
    // rythme, q, from/to…), pas seulement "categorie" comme avant : on peut
    // maintenant s'abonner à un agenda ciblé, ex:
    // ?format=ics&plateforme=netflix&vu=false
    const items = _filtrerItemsAPI_(payload.items.filter(i => i.isoDate), p);

    const dtStamp = Utilities.formatDate(new Date(), "UTC", "yyyyMMdd'T'HHmmss'Z'");
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//L'Oeil Critique//Calendrier Sorties//FR",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "X-WR-CALNAME:Sorties — L'Œil Critique",
      "X-WR-TIMEZONE:Europe/Paris"
    ];

    items.forEach(i => {
      const [y, m, d] = i.isoDate.split("-").map(Number);
      const dtStart = `${y}${_pad2(m)}${_pad2(d)}`;
      const dEnd = new Date(y, m - 1, d + 1);
      const dtEnd = `${dEnd.getFullYear()}${_pad2(dEnd.getMonth() + 1)}${_pad2(dEnd.getDate())}`;

      const descParts = [
        i.categorie,
        i.plateforme ? `Où voir : ${i.plateforme}` : "",
        i.note ? `Note : ${i.note}/10` : "",
        i.resume || "",
        i.lien ? `Lien : ${i.lien}` : ""
      ].filter(Boolean);

      lines.push(
        "BEGIN:VEVENT",
        `UID:${i.id}@loeilcritique`,
        `DTSTAMP:${dtStamp}`,
        `DTSTART;VALUE=DATE:${dtStart}`,
        `DTEND;VALUE=DATE:${dtEnd}`,
        `SUMMARY:${_escapeICS_((i.vu ? "✔️ " : "") + i.titrePropre)}`,
        `DESCRIPTION:${_escapeICS_(descParts.join("\n"))}`,
        `CATEGORIES:${_escapeICS_(i.categorie.replace(/^[^\w\dÀ-ÿ]+\s*/, ""))}`,
        i.lien ? `URL:${i.lien}` : "",
        "TRANSP:TRANSPARENT",
        "END:VEVENT"
      );
    });

    lines.push("END:VCALENDAR");
    return ContentService.createTextOutput(lines.filter(Boolean).join("\r\n"))
      .setMimeType(ContentService.MimeType.ICAL);
  } catch (err) {
    return ContentService.createTextOutput("Erreur serveur : " + err.message)
      .setMimeType(ContentService.MimeType.TEXT);
  }
}


function _pageAjoutPublic() {
  const codeRequis = !!PropertiesService.getScriptProperties().getProperty(PROP_KEY_CODE_AMIS);
  const categoriesSafe = JSON.stringify(CATEGORIES).replace(/<\/script>/gi, "<\\/script>");

  const html = `<!DOCTYPE html>
  <html lang="fr">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Proposer une sortie — L'Œil Critique</title>
    <link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    <style>
      :root {
        --bg-gradient: radial-gradient(130% 120% at 50% 0%, #1e1e34 0%, #0c0c14 70%);
        --gold: #F5B82E;
        --gold-dark: #C68E13;
        --ticket-bg: #FAF7F2;
        --ink: #141523;
        --ink-soft: #5C5F79;
        --line: #E2DDD0;
        --ok: #2D6A4F;
        --err: #E63946;
      }
      * { box-sizing: border-box; }
      body {
        margin: 0; padding: 24px 16px 50px;
        background: var(--bg-gradient);
        font-family: 'Inter', -apple-system, sans-serif;
        color: #fff; min-height: 100vh; max-width: 540px; margin: auto;
      }
      .header { text-align: center; margin-bottom: 20px; }
      .header .kicker { font-size: 10px; letter-spacing: 3px; color: var(--gold); font-weight: 800; text-transform: uppercase; }
      .header h1 { font-family: 'Bebas Neue', sans-serif; font-size: 36px; color: #FFFFFF; margin: 4px 0 0; line-height: 1; letter-spacing: 1px; }
      .form-ticket {
        background: var(--ticket-bg); color: var(--ink);
        border-radius: 18px; padding: 24px;
        box-shadow: 0 16px 40px rgba(0,0,0,0.6);
        border: 1px solid rgba(245, 184, 46, 0.2);
      }
      .form-header {
        font-family: 'Bebas Neue', sans-serif; font-size: 22px; color: var(--ink);
        letter-spacing: 1px; margin-bottom: 16px; display: flex; align-items: center;
        justify-content: space-between; border-bottom: 2px dashed rgba(20, 21, 35, 0.15); padding-bottom: 10px;
      }
      .field { margin-bottom: 14px; }
      label { font-size: 10.5px; font-weight: 800; text-transform: uppercase; letter-spacing: .6px; color: var(--ink-soft); display: block; margin-bottom: 5px; }
      input, select {
        width: 100%; padding: 11px 13px; border-radius: 10px; border: 1.5px solid var(--line);
        font-size: 14px; font-family: inherit; background: #fff; color: var(--ink); font-weight: 600;
      }
      input:focus, select:focus { outline: none; border-color: var(--gold-dark); box-shadow: 0 0 0 3px rgba(245,184,46,0.25); }
      button.btn-submit {
        width: 100%; padding: 14px; background: linear-gradient(180deg, var(--gold) 0%, var(--gold-dark) 100%);
        border: none; border-radius: 999px; font-weight: 800; font-size: 14px; color: var(--ink);
        cursor: pointer; margin-top: 12px; box-shadow: 0 6px 20px rgba(245, 184, 46, 0.35);
      }
      button.btn-submit:disabled { opacity: 0.6; cursor: not-allowed; }
      .msg { margin-top: 14px; padding: 12px; border-radius: 10px; font-size: 13px; display: none; line-height: 1.45; text-align: center; }
      .msg.ok { background: #DFF1E7; color: var(--ok); border: 1px solid #bce2cb; display: block; }
      .msg.err { background: #FDECEC; color: var(--err); border: 1px solid #F6C4C4; display: block; }
    </style>
  </head>
  <body>
    <div class="header">
      <div class="kicker">L'Œil Critique</div>
      <h1>Proposer une sortie</h1>
    </div>
    <div class="form-ticket">
      <div class="form-header">
        <span>➕ Nouvelle proposition</span>
        <span style="font-size:12px; font-family:sans-serif; color:var(--ink-soft); font-weight:normal;">File d'attente</span>
      </div>
      ${codeRequis ? `<div class="field"><label>Code d'accès</label><input type="text" id="p-code" placeholder="Code secret"></div>` : ""}
      <div class="field"><label>Ton prénom / pseudo</label><input type="text" id="p-auteur" placeholder="Ex: Alex" maxlength="40"></div>
      <div class="field"><label>Nom de l'œuvre</label><input type="text" id="p-nom" placeholder="Ex: Dune 3, GTA VI..." maxlength="120"></div>
      <div class="field">
        <label>Rythme de diffusion</label>
        <select id="p-rythme">
          <option value="">Unique (Film, Saison complète...)</option>
          <option value="[Hebdo]">Hebdomadaire</option>
          <option value="[Quotidien]">Quotidien</option>
        </select>
      </div>
      <div class="field"><label>Date de sortie</label><input type="text" id="p-date" placeholder="Ex: 15/10/2026, Automne 2026..." maxlength="40"></div>
      <div class="field"><label>Catégorie</label><select id="p-cat">${CATEGORIES.map(c => `<option value="${c}">${_escapeHtml(c)}</option>`).join("")}</select></div>
      <div class="field"><label>Où voir / Plateforme</label><input type="text" id="p-plat" placeholder="Ex: 📺 Netflix, 🎥 Cinéma..." maxlength="60"></div>
      <button class="btn-submit" id="btnSubmit" onclick="envoyer()">Envoyer la proposition</button>
      <div id="msg" class="msg" role="status" aria-live="polite"></div>
    </div>
    <script>
      const CAT_OPTIONS = ${categoriesSafe};

      function formaterDateForm(raw) {
        if (!raw) return "";
        const m = String(raw).trim().match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
        return m ? (m[3] + "/" + m[2] + "/" + m[1]) : String(raw).trim();
      }

      function matcherCategorie(rawCat) {
        if (!rawCat) return "";
        const s = String(rawCat).toLowerCase();
        const exact = CAT_OPTIONS.find(c => c.toLowerCase() === s);
        if (exact) return exact;
        if (s.includes("série") || s.includes("serie")) return "📺 Séries";
        if (s.includes("anim")) return "🍿 Animés";
        if (s.includes("jeu")) return "🎮 Jeux";
        if (s.includes("évènement") || s.includes("evenement")) return "🎪 Événements";
        if (s.includes("music")) return "🎵 Music";
        if (s.includes("autre")) return "📦 Autre";
        if (s.includes("film")) return "🎬 Films";
        return "";
      }

      function appliquerPrefill(params) {
        if (!params || typeof params !== "object") return;
        const titre = params.titre || params.nom || "";
        if (titre) document.getElementById("p-nom").value = titre;

        if (params.date) {
          document.getElementById("p-date").value = formaterDateForm(params.date);
        }

        const catMatch = matcherCategorie(params.categorie || params.cat || "");
        if (catMatch) document.getElementById("p-cat").value = catMatch;

        const plat = params.plateforme || params.plat || "";
        if (plat) document.getElementById("p-plat").value = plat;
      }

      function chargerPrefill() {
        try {
          const sp = new URLSearchParams(window.location.search || "");
          const obj = {};
          sp.forEach((v, k) => { obj[k] = v; });
          appliquerPrefill(obj);
        } catch (_) {}

        if (typeof google !== "undefined" && google.script && google.script.url && typeof google.script.url.getLocation === "function") {
          google.script.url.getLocation(function(loc) {
            if (loc && loc.parameter) appliquerPrefill(loc.parameter);
          });
        }
      }

      chargerPrefill();

      function envoyer() {
        const msg = document.getElementById("msg");
        const btn = document.getElementById("btnSubmit");
        let nom = document.getElementById("p-nom").value.trim();
        const date = document.getElementById("p-date").value.trim();
        const rythme = document.getElementById("p-rythme").value;

        if (!nom || !date) {
          msg.className = "msg err";
          msg.textContent = "❌ Le nom et la date sont obligatoires.";
          msg.style.display = "block";
          return;
        }

        if (rythme) nom = nom + " " + rythme;

        btn.disabled = true;
        btn.textContent = "Transmission…";
        msg.style.display = "none";

        const data = {
          code: document.getElementById("p-code") ? document.getElementById("p-code").value : "",
          auteur: document.getElementById("p-auteur").value,
          nom: nom,
          date: date,
          categorie: document.getElementById("p-cat").value,
          plateforme: document.getElementById("p-plat").value
        };

        google.script.run
          .withSuccessHandler(r => {
            btn.disabled = false;
            btn.textContent = "Envoyer la proposition";
            const isOk = r && r.startsWith("✅");
            msg.className = "msg " + (isOk ? "ok" : "err");
            msg.textContent = r;
            msg.style.display = "block";
            if (isOk) {
              document.getElementById("p-nom").value = "";
              document.getElementById("p-date").value = "";
              document.getElementById("p-plat").value = "";
            }
          })
          .withFailureHandler(err => {
            btn.disabled = false;
            btn.textContent = "Envoyer la proposition";
            msg.className = "msg err";
            msg.textContent = "❌ " + err.message;
            msg.style.display = "block";
          })
          .ajouterSortiePublique(data);
      }
    </script>
  </body>
  </html>`;
  return HtmlService.createHtmlOutput(html)
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function _pageConsultationPublic() {
  const jsonCache = _lireCacheDecoupe(CACHE_KEY_PAGE);
  let itemsData = [];

  if (jsonCache) {
    try { itemsData = JSON.parse(jsonCache); } catch (e) {}
  }

  if (!itemsData || itemsData.length === 0) {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
    itemsData = _parcourirEntrees(sheet, () => true).map(e => {
      let dateStr = "";
      let isoDate = null;
      let ts = 9999999999999;
      if (e.indetermine) {
        dateStr = `${e.periodeActuelle} ${e.annee}`;
      } else {
        const jStr = (e.jourNum !== null) ? _pad2(e.jourNum) : null;
        const mStr = _pad2((e.mois || 0) + 1);
        dateStr = `${jStr ? jStr + "/" : ""}${mStr}/${e.annee}`;
        if (jStr) {
          isoDate = `${e.annee}-${mStr}-${jStr}`;
          ts = new Date(e.annee, e.mois, e.jourNum).getTime();
        }
      }
      return {
        titre: e.titre,
        dateAff: dateStr,
        isoDate: isoDate,
        cat: e.cat,
        plateforme: e.plateforme,
        vu: e.statut || "❌",
        ts: ts,
        lien: _urlSure(e.lien)
      };
    });
    _sauvegarderCacheDecoupe(JSON.stringify(itemsData), CACHE_KEY_PAGE);
  }

  const payloadSafe = JSON.stringify(itemsData).replace(/<\/script>/gi, "<\\/script>").replace(/<!--/g, "<\\!--");

  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>L'Œil Critique</title><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet"><style>
    :root { --bg: #0f0f18; --surface: #1e1e34; --gold: #F5B82E; --text: #fff; --text-muted: #8b8b9e; }
    * { box-sizing: border-box; }
    body { font-family: 'Inter', sans-serif; background: var(--bg); color: var(--text); margin: 0; padding: 20px 14px; }
    .container { max-width: 600px; margin: auto; }
    h1 { text-align: center; font-size: 24px; margin-bottom: 20px; font-weight: 800; }
    .search-box { width: 100%; padding: 14px 18px; border-radius: 12px; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); color: #fff; font-size: 15px; margin-bottom: 20px; outline: none; }
    .tabs { display: flex; background: rgba(255,255,255,0.05); border-radius: 10px; padding: 4px; margin-bottom: 16px; gap: 4px; }
    .tab { flex: 1; text-align: center; padding: 10px 6px; font-size: 13px; font-weight: 700; cursor: pointer; border-radius: 7px; color: var(--text-muted); transition: all 0.2s; }
    .tab.active { background: var(--surface); color: var(--gold); }
    .chips { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 8px; margin-bottom: 16px; scrollbar-width: none; }
    .chip { background: rgba(255,255,255,0.06); color: var(--text-muted); padding: 6px 14px; border-radius: 999px; font-size: 12px; font-weight: 600; white-space: nowrap; cursor: pointer; border: 1px solid transparent; }
    .chip.active { background: rgba(245, 184, 46, 0.15); color: var(--gold); border-color: rgba(245, 184, 46, 0.3); }
    .card { background: var(--surface); border-radius: 14px; padding: 14px 16px; margin-bottom: 12px; border: 1px solid rgba(255,255,255,0.06); transition: opacity 0.2s; }
    .card.is-vu { opacity: 0.45; }
    .card-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
    .card-title { font-size: 15px; font-weight: 700; color: #fff; line-height: 1.35; }
    .card-date { font-size: 11px; font-weight: 800; background: rgba(245,184,46,0.18); color: var(--gold); padding: 4px 10px; border-radius: 6px; white-space: nowrap; }
    .card-date.today { background: #2E7D32; color: #fff; }
    .card-meta { font-size: 12px; color: var(--text-muted); margin-top: 8px; display: flex; justify-content: space-between; align-items: center; }
    .card-link { color: var(--gold); text-decoration: none; font-weight: 700; font-size: 11px; background: rgba(255,255,255,0.06); padding: 4px 8px; border-radius: 6px; }
  </style></head><body>
    <div class="container">
      <h1>🎬 L'ŒIL CRITIQUE</h1>
      <input type="text" id="searchInput" class="search-box" placeholder="Rechercher un film, une série, un jeu..." oninput="filtrer()">
      <div class="tabs">
        <div class="tab active" id="tab-all" onclick="setTab('all')">Toutes (<span id="c-all">0</span>)</div>
        <div class="tab" id="tab-week" onclick="setTab('week')">Cette semaine (<span id="c-week">0</span>)</div>
        <div class="tab" id="tab-past" onclick="setTab('past')">Passées (<span id="c-past">0</span>)</div>
      </div>
      <div class="chips" id="catChips"></div>
      <div id="listContainer"></div>
    </div>
    <script>
      const DATA = ${payloadSafe};
      let currentTab = 'all';
      let currentCat = 'ALL';
      const esc = s => String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

      function init() {
        const cats = ['ALL', ...new Set(DATA.map(i => i.cat).filter(Boolean))];
        document.getElementById('catChips').innerHTML = cats.map(c =>
          \`<div class="chip \${c === 'ALL' ? 'active' : ''}" data-cat="\${esc(c)}" onclick="setCat(this)">\${c === 'ALL' ? 'Tout' : esc(c)}</div>\`
        ).join('');
        filtrer();
      }

      function setTab(t) {
        currentTab = t;
        document.querySelectorAll('.tab').forEach(el => el.classList.remove('active'));
        document.getElementById('tab-' + t).classList.add('active');
        filtrer();
      }

      function setCat(el) {
        currentCat = el.getAttribute('data-cat');
        document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
        el.classList.add('active');
        filtrer();
      }

      function filtrer() {
        const q = document.getElementById('searchInput').value.toLowerCase();
        const now = new Date(); now.setHours(0,0,0,0);
        const nowTs = now.getTime();
        const weekTs = nowTs + 7 * 86400000;

        let allCount = 0, weekCount = 0, pastCount = 0;

        const filtered = DATA.filter(item => {
          const matchQ = item.titre.toLowerCase().includes(q) || (item.plateforme && item.plateforme.toLowerCase().includes(q));
          const matchC = currentCat === 'ALL' || item.cat === currentCat;
          if (!matchQ || !matchC) return false;

          const isPast = item.ts !== 9999999999999 && item.ts < nowTs;
          const isWeek = item.ts >= nowTs && item.ts <= weekTs;

          allCount++;
          if (isWeek) weekCount++;
          if (isPast) pastCount++;

          if (currentTab === 'week') return isWeek;
          if (currentTab === 'past') return isPast;
          return true;
        });

        document.getElementById('c-all').textContent = allCount;
        document.getElementById('c-week').textContent = weekCount;
        document.getElementById('c-past').textContent = pastCount;

        filtered.sort((a, b) => currentTab === 'past' ? b.ts - a.ts : a.ts - b.ts);

        const cont = document.getElementById('listContainer');
        if (filtered.length === 0) {
          cont.innerHTML = '<div style="text-align:center;color:var(--text-muted);padding:30px;">Aucune sortie trouvée.</div>';
          return;
        }

        cont.innerHTML = filtered.map(item => {
          const isVu = ['✔️', '✔', '✓', '✅', '☑️', '☑'].includes(item.vu);
          const isToday = item.ts === nowTs;
          const lienHtml = item.lien ? \`<a class="card-link" href="\${esc(item.lien)}" target="_blank" rel="noopener">🔗 Lien</a>\` : '';
          return \`
            <div class="card \${isVu ? 'is-vu' : ''}">
              <div class="card-top">
                <div class="card-title">\${esc(item.titre)}</div>
                <div class="card-date \${isToday ? 'today' : ''}">\${isToday ? "Aujourd'hui !" : esc(item.dateAff)}</div>
              </div>
              <div class="card-meta">
                <span>\${esc(item.cat)} \${item.plateforme ? '• ' + esc(item.plateforme) : ''}</span>
                \${lienHtml}
              </div>
            </div>
          \`;
        }).join('');
      }
      init();
    </script></body></html>`;
  return HtmlService.createHtmlOutput(html);
}

// ============================================================
//   MISE EN FORME CONDITIONNELLE (GRISAGE DES SORTIES VUES ✔️)
// ============================================================

function appliquerMiseEnFormeConditionnelle(silencieux) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
  if (!sheet) return;

  const fullData = sheet.getDataRange().getValues();
  const index = _indexerGrille(fullData);
  const ranges = [];

  YEARS.forEach(annee => {
    for (let m = 0; m < 12; m++) {
      const info = index.mois[`${annee}_${m}`];
      if (info && info.ligneData !== -1) {
        ranges.push(sheet.getRange(info.ligneData, info.colDebut, info.nbLignesData, COLS_PAR_MOIS));
      }
    }
    const infoI = index.indet[annee];
    if (infoI && infoI.ligneData !== -1) {
      ranges.push(sheet.getRange(infoI.ligneData, 1, infoI.nbLignesData, COLS_PAR_MOIS));
    }
  });

  const reglesExistantes = sheet.getConditionalFormatRules().filter(r => {
    const cond = r.getBooleanCondition();
    if (!cond || cond.getCriteriaType() !== SpreadsheetApp.BooleanCondition.CUSTOM_FORMULA) return true;
    const f = (cond.getCriteriaValues()[0] || "").toString();
    return !(f.includes("✔️") && f.includes("REGEXMATCH"));
  });

  const nouvellesRegles = ranges.map(rng => {
    const colStatutLettre = _colIndexVersLettre(rng.getColumn() + OFF_STATUT);
    const ligneDebut = rng.getRow();
    const formule = `=REGEXMATCH(TRIM(TO_TEXT($${colStatutLettre}${ligneDebut})); "^(✔️|✔|✓|✅|☑️|☑)$")`;
    return SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied(formule)
      .setBackground("#ECEFF1")
      .setFontColor("#9AA5B1")
      .setStrikethrough(true)
      .setRanges([rng])
      .build();
  });

  sheet.setConditionalFormatRules([...reglesExistantes, ...nouvellesRegles]);
  if (!silencieux) _alerte("✅ Mise en forme conditionnelle appliquée : toutes les lignes cochées ✔️ se grisent et se barrent automatiquement !");
}

function _colIndexVersLettre(colIndex) {
  let lettre = "";
  while (colIndex > 0) {
    const mod = (colIndex - 1) % 26;
    lettre = String.fromCharCode(65 + mod) + lettre;
    colIndex = Math.floor((colIndex - mod) / 26);
  }
  return lettre;
}

// ============================================================
//   DÉCALAGE EN MASSE D'UNE SÉRIE (RETARD / AVANCE)
// ============================================================

function decalerEpisodesSerie() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(NOM_FEUILLE);
  if (!sheet) return;
  const ui = SpreadsheetApp.getUi();

  const repNom = ui.prompt("⏩ Décaler une série", "Nom (ou début du nom) de la série à décaler :", ui.ButtonSet.OK_CANCEL);
  if (repNom.getSelectedButton() !== ui.Button.OK) return;
  const q = _normSimple(repNom.getResponseText());
  if (!q) return;

  const correspondances = _parcourirEntrees(sheet, e =>
    !e.indetermine && e.jourNum !== null && _normSimple(e.titre).includes(q)
  );
  if (correspondances.length === 0) return ui.alert(`❌ Aucune sortie datée trouvée pour "${repNom.getResponseText().trim()}".`);

  const repPivot = ui.prompt(
    "📅 À partir de quelle date ?",
    `${correspondances.length} sortie(s) trouvée(s).\nDécaler uniquement à partir du (JJ/MM/AAAA) — ou laisse vide pour TOUTES les décaler :`,
    ui.ButtonSet.OK_CANCEL
  );
  if (repPivot.getSelectedButton() !== ui.Button.OK) return;
  const pivotStr = repPivot.getResponseText().trim();
  let datePivot = null;
  if (pivotStr) {
    const p = _parseDateEntree(pivotStr);
    if (p.type !== "mois" || p.jour === "?") return ui.alert("❌ Date pivot invalide (format JJ/MM/AAAA attendu).");
    datePivot = new Date(p.annee, p.mois - 1, parseInt(p.jour, 10));
    datePivot.setHours(0, 0, 0, 0);
  }

  const aDecaler = correspondances.filter(e => {
    if (!datePivot) return true;
    const d = new Date(e.annee, e.mois, e.jourNum);
    d.setHours(0, 0, 0, 0);
    return d >= datePivot;
  });
  if (aDecaler.length === 0) return ui.alert("ℹ️ Aucun épisode à partir de cette date.");

  const repJours = ui.prompt(
    "⏱️ Nombre de jours de décalage",
    `Indique le décalage en jours (ex: +7 pour repousser d'une semaine, -7 pour avancer d'une semaine) :\n\n• ${aDecaler.length} entrée(s) seront décalées.`,
    ui.ButtonSet.OK_CANCEL
  );
  if (repJours.getSelectedButton() !== ui.Button.OK) return;
  const delta = parseInt(repJours.getResponseText().trim(), 10);
  if (isNaN(delta) || delta === 0) return ui.alert("❌ Nombre de jours invalide (ex: 7 ou -7).");

  const plan = [];
  for (const e of aDecaler) {
    const nvDate = new Date(e.annee, e.mois, e.jourNum + delta);
    const nvAnnee = nvDate.getFullYear();
    if (!YEARS.includes(nvAnnee)) {
      return ui.alert(`❌ Le décalage enverrait "${e.titre}" en ${nvAnnee} (hors calendrier ${YEARS.join(", ")}). Opération annulée.`);
    }
    plan.push({
      item: e,
      nvDateStr: `${_pad2(nvDate.getDate())}/${_pad2(nvDate.getMonth() + 1)}/${nvAnnee}`
    });
  }

  plan.sort((a, b) => b.item.ligneAbs - a.item.ligneAbs);
  plan.forEach(p => supprimerEntreeInterne_(ss, p.item, false));

  let reussis = 0;
  const erreurs = [];
  plan.reverse().forEach(p => {
    const msg = insererEntree_(p.item.titre, p.nvDateStr, p.item.cat, p.item.plateforme, p.item.lien, p.item.statut);
    if (msg.startsWith("✅")) reussis++;
    else erreurs.push(`${p.item.titre} → ${p.nvDateStr} (${msg})`);
  });

  mettreEnValeurProchaineSortie();
  _invaliderCacheJSON();
  SpreadsheetApp.flush();

  let bilan = `✅ ${reussis}/${plan.length} entrée(s) décalée(s) de ${delta > 0 ? "+" + delta : delta} jour(s) !`;
  if (erreurs.length > 0) bilan += `\n\n⚠️ Erreurs :\n` + erreurs.join("\n");
  ui.alert(bilan);
}

// ============================================================
//   GÉNÉRATEUR D'ÉPISODES AVANCÉ (MULTI-ÉPISODES / DOUBLE EP / FINALE)
// ============================================================

function ouvrirGenerateurEpisodes() {
  const html = `<!DOCTYPE html>
  <html lang="fr">
  <head>
    <meta charset="UTF-8">
    <style>
      body { font-family: 'Segoe UI', sans-serif; background: #161822; color: #f1f5f9; padding: 16px; margin: 0; font-size: 13px; }
      h2 { margin: 0 0 12px; font-size: 16px; color: #f5b82e; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      .field { margin-bottom: 10px; }
      label { display: block; font-size: 11px; font-weight: 700; color: #94a3b8; margin-bottom: 4px; text-transform: uppercase; }
      input, select { width: 100%; padding: 8px 10px; border-radius: 7px; border: 1px solid #334155; background: #0f172a; color: #fff; box-sizing: border-box; font-size: 13px; }
      input:focus, select:focus { outline: none; border-color: #f5b82e; }
      .check-row { display: flex; align-items: center; gap: 8px; margin: 8px 0; font-size: 12px; }
      .check-row input { width: auto; }
      .preview { background: #0f172a; border: 1px solid #334155; border-radius: 8px; padding: 10px; max-height: 150px; overflow-y: auto; font-size: 12px; margin: 10px 0; }
      .preview div { padding: 3px 0; border-bottom: 1px solid rgba(255,255,255,0.05); }
      button { width: 100%; padding: 11px; border: none; border-radius: 8px; background: #f5b82e; color: #0f172a; font-weight: 800; font-size: 13px; cursor: pointer; }
      button:disabled { opacity: 0.5; cursor: not-allowed; }
      .status { margin-top: 10px; font-size: 12px; text-align: center; }
    </style>
  </head>
  <body>
    <h2>⚡ Générateur d'épisodes avancé</h2>
    <div class="field"><label>Nom de la série / animé</label><input id="titre" placeholder="Ex: Solo Leveling S2" oninput="majApercu()"></div>
    <div class="grid">
      <div class="field"><label>Épisode début</label><input type="number" id="epStart" value="1" min="1" oninput="majApercu()"></div>
      <div class="field"><label>Épisode fin</label><input type="number" id="epEnd" value="12" min="1" oninput="majApercu()"></div>
    </div>
    <div class="grid">
      <div class="field"><label>Date 1ère diffusion</label><input type="date" id="dateStart" oninput="majApercu()"></div>
      <div class="field"><label>Intervalle (jours)</label><input type="number" id="intervalle" value="7" min="1" oninput="majApercu()"></div>
    </div>
    <div class="grid">
      <div class="field"><label>Format numérotation</label>
        <select id="format" onchange="majApercu()">
          <option value="ep">Titre - Ep. X</option>
          <option value="s_ep">Titre S01E0X</option>
          <option value="hash">Titre #X</option>
        </select>
      </div>
      <div class="field"><label>Saison (si S01E0X)</label><input type="number" id="saison" value="1" min="1" oninput="majApercu()"></div>
    </div>
    <div class="grid">
      <div class="field"><label>Catégorie</label><select id="cat">${CATEGORIES.map(c => `<option value="${c}">${_escapeHtml(c)}</option>`).join("")}</select></div>
      <div class="field"><label>Où voir</label><input id="plat" placeholder="Ex: 🍥 Crunchyroll"></div>
    </div>
    <div class="field"><label>Lien (optionnel)</label><input id="lien" placeholder="https://..."></div>
    <div class="check-row"><input type="checkbox" id="doublePremiere" onchange="majApercu()"><label for="doublePremiere" style="margin:0;text-transform:none;color:#cbd5e1;">Double épisode le 1er jour (Ep. 1 & 2)</label></div>
    <div class="check-row"><input type="checkbox" id="tagFinale" checked onchange="majApercu()"><label for="tagFinale" style="margin:0;text-transform:none;color:#cbd5e1;">Ajouter [Season Finale] sur le dernier épisode</label></div>

    <label>Aperçu (<span id="countPreview">0</span> entrées)</label>
    <div class="preview" id="preview">Renseigne un titre et une date de début…</div>

    <button id="btnGo" onclick="lancer()">🚀 Générer et insérer</button>
    <div class="status" id="status"></div>

    <script>
      document.getElementById('dateStart').valueAsDate = new Date();

      function construireListe() {
        const titre = document.getElementById('titre').value.trim();
        const epStart = parseInt(document.getElementById('epStart').value, 10);
        const epEnd = parseInt(document.getElementById('epEnd').value, 10);
        const dateVal = document.getElementById('dateStart').value;
        const inter = parseInt(document.getElementById('intervalle').value, 10) || 7;
        const fmt = document.getElementById('format').value;
        const saison = parseInt(document.getElementById('saison').value, 10) || 1;
        const doubleP = document.getElementById('doublePremiere').checked;
        const tagF = document.getElementById('tagFinale').checked;

        if (!titre || !dateVal || isNaN(epStart) || isNaN(epEnd) || epEnd < epStart) return [];

        const [y, m, d] = dateVal.split('-').map(Number);
        const baseDate = new Date(y, m - 1, d);
        const liste = [];
        let stepDate = 0;

        for (let ep = epStart; ep <= epEnd; ep++) {
          const cur = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + stepDate * inter);
          const dd = String(cur.getDate()).padStart(2, '0');
          const mm = String(cur.getMonth() + 1).padStart(2, '0');
          const yyyy = cur.getFullYear();

          let nomEp = titre;
          if (fmt === 'ep') nomEp = titre + ' - Ep. ' + ep;
          else if (fmt === 's_ep') nomEp = titre + ' S' + String(saison).padStart(2,'0') + 'E' + String(ep).padStart(2,'0');
          else nomEp = titre + ' #' + ep;

          if (tagF && ep === epEnd && epEnd > epStart) nomEp += ' [Season Finale]';

          liste.push({ titre: nomEp, date: dd + '/' + mm + '/' + yyyy });

          if (!(doubleP && ep === epStart)) stepDate++;
        }
        return liste;
      }

      function majApercu() {
        const liste = construireListe();
        document.getElementById('countPreview').textContent = liste.length;
        const box = document.getElementById('preview');
        if (liste.length === 0) { box.textContent = 'Renseigne un titre et une date valide…'; return; }
        box.innerHTML = liste.map(x => '<div><b>' + x.date + '</b> — ' + x.titre.replace(/</g,'&lt;') + '</div>').join('');
      }

      function lancer() {
        const liste = construireListe();
        if (liste.length === 0) return;
        const btn = document.getElementById('btnGo');
        const st = document.getElementById('status');
        btn.disabled = true;
        st.textContent = 'Insertion en cours…';

        const payload = {
          entrees: liste,
          categorie: document.getElementById('cat').value,
          plateforme: document.getElementById('plat').value.trim(),
          lien: document.getElementById('lien').value.trim()
        };

        google.script.run
          .withSuccessHandler(res => {
            btn.disabled = false;
            st.textContent = res;
          })
          .withFailureHandler(err => {
            btn.disabled = false;
            st.textContent = '❌ ' + err.message;
          })
          .executerGenerationEpisodes(payload);
      }
    </script>
  </body>
  </html>`;
  SpreadsheetApp.getUi().showSidebar(HtmlService.createHtmlOutput(html).setTitle("Générateur d'épisodes").setWidth(380));
}

// ============================================================
//   VUE AGENDA CHRONOLOGIQUE (FEUILLE DEDIEE)
// ============================================================

function _getOrCreateAgenda(ss) {
  let f = ss.getSheetByName(NOM_FEUILLE_AGENDA);
  if (!f) {
    f = ss.insertSheet(NOM_FEUILLE_AGENDA);
    f.setTabColor("#0ea5e9");
  }
  return f;
}

function genererVueAgenda(silencieux) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(NOM_FEUILLE);
  if (!sheet) return;

  const f = _getOrCreateAgenda(ss);
  f.getRange(1, 1, f.getMaxRows(), f.getMaxColumns()).breakApart();
  f.clear();
  f.setHiddenGridlines(true);

  const auj = new Date(); auj.setHours(0, 0, 0, 0);
  const DAY = 86400000;
  const parJour = {};

  _parcourirEntrees(sheet, e => !e.indetermine && e.jourNum !== null).forEach(e => {
    const d = new Date(e.annee, e.mois, e.jourNum);
    d.setHours(0, 0, 0, 0);
    const diff = Math.round((d - auj) / DAY);
    if (diff < -7 || diff > 90) return;
    const cle = _cleJour(d);
    if (!parJour[cle]) parJour[cle] = [];
    parJour[cle].push(e);
  });

  const debut = _lundiDe(new Date(auj.getFullYear(), auj.getMonth(), auj.getDate() - 7));
  const fin = new Date(auj.getFullYear(), auj.getMonth(), auj.getDate() + 90);

  f.setColumnWidth(1, 36);
  for (let c = 0; c < 7; c++) f.setColumnWidth(2 + c, 210);

  f.setRowHeight(1, 46);
  f.getRange(1, 1, 1, 8).merge()
    .setValue("🗓️  VUE AGENDA  —  SEMAINE PAR SEMAINE (J-7 → J+90)")
    .setBackground("#182433").setFontColor("#FFFFFF").setFontSize(17).setFontWeight("bold")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");

  f.setRowHeight(2, 24);
  f.getRange(2, 1, 1, 8).merge()
    .setValue(`Actualisé le ${Utilities.formatDate(new Date(), FUSEAU_FR, "dd/MM/yyyy à HH:mm")}   •   🟩 Aujourd'hui   •   🟨 À venir   •   ✔️ Déjà vu`)
    .setBackground("#F1F3F5").setFontColor("#68727D").setFontSize(10).setFontStyle("italic")
    .setHorizontalAlignment("center").setVerticalAlignment("middle");

  f.setRowHeight(3, 12);

  f.setRowHeight(4, 28);
  f.getRange(4, 1).setValue("SEM.").setBackground("#313b4c").setFontColor("#FFFFFF").setFontWeight("bold").setFontSize(9).setHorizontalAlignment("center").setVerticalAlignment("middle");
  const joursSem = ["LUNDI", "MARDI", "MERCREDI", "JEUDI", "VENDREDI", "SAMEDI", "DIMANCHE"];
  f.getRange(4, 2, 1, 7).setValues([joursSem])
    .setBackground("#313b4c").setFontColor("#FFFFFF").setFontWeight("bold").setFontSize(10)
    .setHorizontalAlignment("center").setVerticalAlignment("middle");

  let rCurseur = 5;
  let lundiCourant = new Date(debut);
  let numSem = 0;

  while (lundiCourant <= fin) {
    numSem++;
    const dimCourant = new Date(lundiCourant.getFullYear(), lundiCourant.getMonth(), lundiCourant.getDate() + 6);
    const estSemaineActuelle = auj >= lundiCourant && auj <= dimCourant;

    f.setRowHeight(rCurseur, 26);
    f.setRowHeight(rCurseur + 1, 88);

    const titreSem = estSemaineActuelle ? "🔥\nACT." : `S${numSem}`;
    f.getRange(rCurseur, 1, 2, 1).merge().setValue(titreSem)
      .setBackground(estSemaineActuelle ? "#2E7D32" : "#26354A")
      .setFontColor("#FFFFFF").setFontWeight("bold").setFontSize(9)
      .setHorizontalAlignment("center").setVerticalAlignment("middle");

    const hdrVals = [], hdrBgs = [], hdrFcs = [];
    const bodyVals = [], bodyBgs = [], bodyFcs = [];

    for (let j = 0; j < 7; j++) {
      const d = new Date(lundiCourant.getFullYear(), lundiCourant.getMonth(), lundiCourant.getDate() + j);
      const cle = _cleJour(d);
      const items = parJour[cle] || [];
      const estAuj = d.getTime() === auj.getTime();
      const estPasse = d < auj;

      hdrVals.push(estAuj ? `🔥 AUJOURD'HUI (${_fmtCourt(d)})` : _fmtCourt(d));
      hdrBgs.push(estAuj ? "#2E7D32" : estPasse ? "#CBD5E1" : (j >= 5 ? "#334155" : "#475569"));
      hdrFcs.push(estPasse && !estAuj ? "#334155" : "#FFFFFF");

      if (items.length === 0) {
        bodyVals.push("");
        bodyBgs.push(estAuj ? "#E8F5E9" : estPasse ? "#F8FAFC" : "#FFFFFF");
        bodyFcs.push("#94A3B8");
      } else {
        const lignes = items.map(e => {
          const vu = _statutEstVu_(e.statut) ? "✔️ " : "";
          const plat = e.plateforme ? ` (${e.plateforme.replace(/^[^\w\dÀ-ÿ]+\s*/, "")})` : "";
          return `${vu}${e.titre}${plat}`;
        });
        bodyVals.push(lignes.join("\n"));
        const tousVus = items.every(e => _statutEstVu_(e.statut));
        bodyBgs.push(estAuj ? "#D1E7DD" : tousVus ? "#ECEFF1" : "#FFFBEB");
        bodyFcs.push(tousVus ? "#64748B" : "#1E293B");
      }
    }

    f.getRange(rCurseur, 2, 1, 7).setValues([hdrVals]).setBackgrounds([hdrBgs]).setFontColors([hdrFcs])
      .setFontWeight("bold").setFontSize(9).setHorizontalAlignment("center").setVerticalAlignment("middle");

    f.getRange(rCurseur + 1, 2, 1, 7).setValues([bodyVals]).setBackgrounds([bodyBgs]).setFontColors([bodyFcs])
      .setFontSize(9.5).setWrap(true).setVerticalAlignment("top");

    f.getRange(rCurseur, 1, 2, 8).setBorder(true, true, true, true, true, true, "#CBD5E1", SpreadsheetApp.BorderStyle.SOLID);
    if (estSemaineActuelle) {
      f.getRange(rCurseur, 1, 2, 8).setBorder(true, true, true, true, null, null, "#2E7D32", SpreadsheetApp.BorderStyle.SOLID_MEDIUM);
    }

    rCurseur += 2;
    lundiCourant = new Date(lundiCourant.getFullYear(), lundiCourant.getMonth(), lundiCourant.getDate() + 7);
  }

  f.setFrozenRows(4);
  if (!silencieux) {
    ss.setActiveSheet(f);
    _alerte("✅ Vue Agenda générée !");
  }
}

// ============================================================
//   EXPLORATEUR INTERACTIF DANS GOOGLE SHEETS
// ============================================================

function ouvrirExplorateur() {
  const html = `<!DOCTYPE html>
  <html lang="fr">
  <head>
    <meta charset="UTF-8">
    <style>
      body { font-family: 'Segoe UI', sans-serif; background: #161822; color: #f1f5f9; padding: 14px; margin: 0; font-size: 13px; }
      h2 { margin: 0 0 10px; font-size: 16px; color: #f5b82e; }
      input, select { width: 100%; padding: 8px 10px; border-radius: 7px; border: 1px solid #334155; background: #0f172a; color: #fff; box-sizing: border-box; font-size: 13px; margin-bottom: 8px; }
      .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
      .stats { font-size: 11px; color: #94a3b8; margin-bottom: 8px; }
      .item { background: #1e293b; border-radius: 8px; padding: 9px 10px; margin-bottom: 8px; border-left: 3px solid #f5b82e; }
      .item.vu { opacity: 0.55; border-left-color: #22c55e; }
      .item-top { display: flex; justify-content: space-between; align-items: center; gap: 6px; font-weight: 700; }
      .item-meta { font-size: 11px; color: #94a3b8; margin-top: 4px; }
      .actions { display: flex; gap: 6px; margin-top: 7px; }
      .actions button { flex: 1; padding: 5px 6px; font-size: 11px; border: none; border-radius: 5px; cursor: pointer; font-weight: 700; }
      .btn-vu { background: #16a34a; color: #fff; }
      .btn-go { background: #334155; color: #f1f5f9; }
      .btn-del { background: #dc2626; color: #fff; flex: 0 0 32px; }
    </style>
  </head>
  <body>
    <h2>🧭 Explorateur de sorties</h2>
    <input id="q" placeholder="🔎 Filtrer par titre, plateforme..." oninput="render()">
    <div class="row2">
      <select id="cat" onchange="render()">
        <option value="">Toutes catégories</option>
        ${CATEGORIES.map(c => `<option value="${c}">${_escapeHtml(c)}</option>`).join("")}
      </select>
      <select id="statut" onchange="render()">
        <option value="ALL">Tous statuts</option>
        <option value="TODO">❌ À voir uniquement</option>
        <option value="VU">✔️ Déjà vus</option>
      </select>
    </div>
    <div class="stats" id="stats">Chargement…</div>
    <div id="liste"></div>

    <script>
      let ITEMS = [];

      function charger() {
        google.script.run.withSuccessHandler(data => {
          ITEMS = data || [];
          render();
        }).obtenirDonneesExplorateur();
      }

      function render() {
        const q = document.getElementById('q').value.toLowerCase();
        const cat = document.getElementById('cat').value;
        const st = document.getElementById('statut').value;

        const filtres = ITEMS.filter(x => {
          if (q && !x.titre.toLowerCase().includes(q) && !(x.plateforme || '').toLowerCase().includes(q)) return false;
          if (cat && x.cat !== cat) return false;
          if (st === 'TODO' && x.vu) return false;
          if (st === 'VU' && !x.vu) return false;
          return true;
        });

        document.getElementById('stats').textContent = filtres.length + ' sortie(s) affichée(s) sur ' + ITEMS.length;

        const box = document.getElementById('liste'); 
        if (filtres.length === 0) { box.innerHTML = '<div style="color:#64748b;text-align:center;padding:20px;">Aucun résultat.</div>'; return; }

        box.innerHTML = filtres.slice(0, 120).map(x => \`
          <div class="item \${x.vu ? 'vu' : ''}">
            <div class="item-top">
              <span>\${x.titre.replace(/</g,'&lt;')}</span>
              <span style="color:#f5b82e;font-size:11px;white-space:nowrap;">\${x.dateAff}</span>
            </div>
            <div class="item-meta">\${x.cat} \${x.plateforme ? '• ' + x.plateforme : ''}</div>
            <div class="actions">
              <button class="btn-vu" onclick="basculerVu(\${x.ligneAbs}, \${x.colDebut}, \${!x.vu})">\${x.vu ? '↩️ Pas vu' : '✔️ Marquer vu'}</button>
              <button class="btn-go" onclick="allerA(\${x.ligneAbs}, \${x.colDebut})">📍 Aller</button>
              <button class="btn-del" title="Supprimer" onclick="supprimer(\${x.ligneAbs}, \${x.colDebut})">🗑️</button>
            </div>
          </div>
        \`).join('');
      }

      function basculerVu(ligne, col, nvVu) {
        google.script.run.withSuccessHandler(() => charger()).actionExplorateur({ type: 'vu', ligne, col, vu: nvVu });
      }
      function allerA(ligne, col) {
        google.script.run.actionExplorateur({ type: 'goto', ligne, col });
      }
      function supprimer(ligne, col) {
        google.script.run.withSuccessHandler(() => charger()).actionExplorateur({ type: 'delete', ligne, col });
      }

      charger();
    </script>
  </body>
  </html>`;
  SpreadsheetApp.getUi().showSidebar(HtmlService.createHtmlOutput(html).setTitle("Explorateur").setWidth(380));
}

function obtenirDonneesExplorateur() {
  _exigerContexteTableur();
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
  if (!sheet) return [];
  return _parcourirEntrees(sheet, () => true).map(e => {
    const dateAff = e.indetermine
      ? `${e.periodeActuelle || e.annee} ${e.annee}`
      : `${e.jourNum !== null ? _pad2(e.jourNum) + "/" : ""}${_pad2((e.mois || 0) + 1)}/${e.annee}`;
    return {
      titre: e.titre,
      dateAff: dateAff,
      cat: e.cat,
      plateforme: e.plateforme,
      vu: _statutEstVu_(e.statut),
      ligneAbs: e.ligneAbs,
      colDebut: e.colDebut
    };
  });
}

function actionExplorateur(cmd) {
  _exigerContexteTableur();
  if (!cmd) return;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(NOM_FEUILLE);
  if (!sheet) return;

  if (cmd.type === "goto") {
    ss.setActiveSheet(sheet);
    sheet.setActiveRange(sheet.getRange(cmd.ligne, cmd.col));
  } else if (cmd.type === "vu") {
    sheet.getRange(cmd.ligne, cmd.col + OFF_STATUT).setValue(cmd.vu ? "✔️" : "❌");
    mettreEnValeurProchaineSortie();
    _rafraichirCompteursRapide(sheet);
    _invaliderCacheJSON();
  } else if (cmd.type === "delete") {
    const cible = _parcourirEntrees(sheet, e => e.ligneAbs === cmd.ligne && e.colDebut === cmd.col)[0];
    if (cible) {
      supprimerEntreeInterne_(ss, cible, true);
      mettreEnValeurProchaineSortie();
    }
  }
}

// ============================================================
//   MAJ QUOTIDIENNE COMPLÈTE & EXPORT CSV
// ============================================================

function _majQuotidienneComplete() {
  try { mettreEnValeurProchaineSortie(); } catch (e) { Logger.log("Surbrillance quotidienne : " + e.message); }
  try { genererVueAgenda(true); } catch (e) { Logger.log("Vue agenda quotidienne : " + e.message); }
  try { _invaliderCacheJSON(); } catch (e) { Logger.log("Invalidation cache quotidienne : " + e.message); }
  try {
    const cal = CalendarApp.getCalendarsByName(NOM_CALENDRIER_GOOGLE)[0];
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
    if (cal && sheet) {
      _parcourirEntrees(sheet, e => !e.indetermine && e.jourNum !== null).forEach(e => {
        const d = new Date(e.annee, e.mois, e.jourNum);
        if (!cal.getEventsForDay(d).some(ev => ev.getTitle() === e.titre)) {
          cal.createAllDayEvent(e.titre, d, { description: e.plateforme });
        }
      });
    }
  } catch (err) {
    Logger.log("Erreur sync Google Calendar auto : " + err.message);
  }
}

function activerMajQuotidienneComplete() {
  _supprimerTriggersParFonction_("_majQuotidienne");
  _supprimerTriggersParFonction_("_majQuotidienneComplete");
  ScriptApp.newTrigger("_majQuotidienneComplete").timeBased().everyDays(1).atHour(6).create();
  SpreadsheetApp.getUi().alert("✅ MAJ quotidienne complète activée (6h : prochaine sortie + vue agenda + Google Calendar).");
}

function exporterCalendrierVersCSV() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOM_FEUILLE);
  if (!sheet) return _alerte(`❌ Onglet "${NOM_FEUILLE}" introuvable.`);

  const entries = _parcourirEntrees(sheet, () => true);
  const escCsv = v => `"${String(v || "").replace(/"/g, '""')}"`;

  const lignes = [["Année", "Date", "Titre", "Catégorie", "Où voir", "Lien", "Statut"].map(escCsv).join(";")];
  entries.forEach(e => {
    const dateAff = e.indetermine
      ? `${e.periodeActuelle || e.annee}`
      : `${e.jourNum !== null ? _pad2(e.jourNum) + "/" : ""}${_pad2((e.mois || 0) + 1)}/${e.annee}`;
    lignes.push([e.annee, dateAff, e.titre, e.cat, e.plateforme, e.lien, e.statut].map(escCsv).join(";"));
  });

  const stamp = Utilities.formatDate(new Date(), FUSEAU_FR, "yyyy-MM-dd_HH'h'mm");
  const nomFichier = `Calendrier_Sorties_${stamp}.csv`;
  const fichier = DriveApp.createFile(nomFichier, "\uFEFF" + lignes.join("\r\n"), MimeType.CSV);

  _alerte(`✅ Export CSV créé sur Google Drive !\n\n• Fichier : ${nomFichier}\n• Entrées : ${entries.length}\n• Lien : ${fichier.getUrl()}`);
}