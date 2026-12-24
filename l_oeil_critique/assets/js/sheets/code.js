/****************************************************************************************
- MÉDIATHÈQUE L'ŒIL CRITIQUE — SCRIPT PRINCIPAL v14 (45 colonnes : A ➔ AS)
- Fonctionne conjointement avec "Extensions_v14.gs", "Fun_Et_API_v14.gs" et "Critiques_v14.gs".
 *
- NOUVEAUTÉS v14 + STEELBOOKS
-  • 🗂️ Dates de visionnage automatiques & Journal des modifications (onglet JOURNAL MODIFS).
-  • 🎯 Objectifs annuels, 📅 Rétrospective d'une année & 🐌 suivi des « En cours » qui traînent.
-  • 📋 Import / ajout multiple (liste collée ou CSV) avec détection des quasi-doublons.
-  • ☁️ Sauvegarde & restauration JSON externes sur Google Drive (+ backup auto quotidien).
-  • ✨ Imports AniList (animés) & 🎮 Steam (jeux).
-  • 🧬 Enrichissement TMDB (genres, durée, plateformes FR, comparaison avec tes notes).
-  • 🎲 Pioche avancée avec filtres (plateforme, durée max, genre, statut) et mémoire.
-  • ✉️ Résumé hebdomadaire automatique par e-mail (lundi 8 h).
-  • 🛡️ Protection (avertissement) des colonnes de formules des Jeux.
-  • 📊 Tableau de bord enrichi (objectifs, suivi mensuel, genres, décennies, camembert).
-  • ⏪ Annulation de la dernière opération de masse (restaure le backup créé juste avant).
-  • 🎮 Module Fun & Défis (Higher or Lower, Tournoi 1v1, Roulette Soirée, Badges, API JSON).
-  • 💿 Catégorie Steelbooks (AP:AS) : extraction auto du Groupe / Réal après Priorité lors du passage en Possédés.
 ****************************************************************************************/

const SCRIPT_VERSION       = "v14";
const LISTES_SHEET_NAME    = "LISTES";
const CALENDAR_SHEET_NAME  = "📅 CALENDRIER 2026-2029";
const DASHBOARD_SHEET_NAME = "📊 TABLEAU DE BORD";
const ALIAS_SHEET_NAME     = "🔗 ALIAS";
const CALENDAR_SHEET_FALLBACKS = ["📅 CALENDRIER 2026-2027-2028-2029", "📅 CALENDRIER 2026-2028"];
const DATA_START_ROW       = 3;
const NB_COLS              = 45;
const HAUTEUR_LIGNE_1      = 34;
const HAUTEUR_LIGNE_2      = 26;
const HAUTEUR_LIGNE        = 22;
const RSS_SYNC_EVERY_HOURS = 1;
const LETTERBOXD_USER      = "oni_le_chan";
const AUTO_SORT_AFTER_MOVE = false;
const BACKUPS_LISTES_A_GARDER = 10;
const BACKUPS_FAMILLE_A_GARDER = 5;
const BACKUP_AUTO_HEURE    = 3;
const CACHE_ALIAS_KEY      = "ALIAS_" + SCRIPT_VERSION.toUpperCase();
const DESIGN_FLAG_KEY      = "DESIGN_" + SCRIPT_VERSION.toUpperCase();
const UNDO_STACK_KEY       = "LAST_MOVES";
const UNDO_STACK_MAX       = 5;
const FUSEAU               = "Europe/Paris";
const PREFIXE_BACKUP_LISTES = "🗄️ BACKUP_LISTES_";

const CHECK_MARK      = "✔️";
const SHORTHAND_REGEX = /^(true|vrai|v|oui)$/i;
const CLEAN_REGEX     = /[❌✔️✅✓✗✘✔\u2713\u2714\u2705\u2611\ufe0f⏳]/g;
const VU_SYMBOL_REGEX = /[✔✅✓☑]/;

const JOURNAL_COL_TITLE  = 5;
const JOURNAL_COL_NOTE   = 6;
const JOURNAL_COL_REVIEW = 7;

const CONFIGS = [
  { nom: "Films",      srcCheck: 8,  srcNote: 9,    dstFilm: 3,  dstNote: 4,  hasMatrix: false, nbColsVus: 2, pairKey: "films" },
  { nom: "Séries",     srcCheck: 15, srcNote: 16,   dstFilm: 13, dstNote: 14, hasMatrix: false, nbColsVus: 2, pairKey: "series" },
  { nom: "Animés",     srcCheck: 22, srcNote: 23,   dstFilm: 20, dstNote: 21, hasMatrix: false, nbColsVus: 2, pairKey: "animes" },
  { nom: "Jeux",       srcCheck: 31, srcNote: null, dstFilm: 27, dstNote: 28, hasMatrix: true, matrixStart: 29, matrixEnd: 30, matrixSourceRow: 3, nbColsVus: 4, pairKey: "jeux" },
  { nom: "Comics",     srcCheck: 37, srcNote: 38,   dstFilm: 35, dstNote: 36, hasMatrix: false, nbColsVus: 2, pairKey: "comics" },
  { nom: "Steelbooks", srcCheck: 44, srcNote: 45,   dstFilm: 42, dstNote: 43, hasMatrix: false, nbColsVus: 2, pairKey: "steelbooks", isTextMeta: true }
];

/** Libellés d'affichage par catégorie (clé = pairKey de CONFIGS). */
const NOMS_CATEGORIES = {
  films: "🎬 Films", series: "📺 Séries", animes: "✨ Animés", jeux: "🎮 Jeux", comics: "📚 Comics", steelbooks: "💿 Steelbooks"
};

const ALL_TITLE_COLS = [
  { col: 3,  defaultSuffix: " " + CHECK_MARK, size: 10, cat: "🎬 Films Vus" },
  { col: 5,  defaultSuffix: " " + CHECK_MARK, size: 10, cat: "📝 Journal Letterboxd" },
  { col: 8,  defaultSuffix: " ❌",            size: 10, cat: "🎬 Films À Voir" },
  { col: 13, defaultSuffix: " " + CHECK_MARK, size: 10, cat: "📺 Séries Vues" },
  { col: 15, defaultSuffix: " ❌",            size: 10, cat: "📺 Séries À Voir" },
  { col: 20, defaultSuffix: " " + CHECK_MARK, size: 10, cat: "✨ Animés Vus" },
  { col: 22, defaultSuffix: " ❌",            size: 10, cat: "✨ Animés À Voir" },
  { col: 27, defaultSuffix: " " + CHECK_MARK, size: 10, cat: "🎮 Jeux Terminés" },
  { col: 31, defaultSuffix: " ❌",            size: 10, cat: "🎮 Jeux À Faire" },
  { col: 35, defaultSuffix: " " + CHECK_MARK, size: 10, cat: "📚 Comics Lus" },
  { col: 37, defaultSuffix: " ❌",            size: 10, cat: "📚 Comics À Lire" },
  { col: 42, defaultSuffix: " " + CHECK_MARK, size: 10, cat: "💿 Steelbooks Possédés" },
  { col: 44, defaultSuffix: " ❌",            size: 10, cat: "💿 Steelbooks À Acheter" }
];

/** Colonnes de notes numériques (exclut les colonnes texte comme Groupe/Réal et Priorité/Prix des Steelbooks). */
function construireNoteColsDepuisConfigs_() {
  const cols = [JOURNAL_COL_NOTE];
  CONFIGS.forEach(cfg => {
    if (cfg.isTextMeta) return;
    cols.push(cfg.dstNote);
    if (cfg.hasMatrix) {
      for (let c = cfg.matrixStart; c <= cfg.matrixEnd; c++) cols.push(c);
    }
    if (cfg.srcNote) cols.push(cfg.srcNote);
  });
  return cols.sort((a, b) => a - b);
}
const ALL_NOTE_COLS = construireNoteColsDepuisConfigs_();

/** Extrait le nom de groupe / réalisateur après "Prioritaire •" ou "Secondaire •" (avant un éventuel "• prix/lien"). */
function extraireGroupeSteelbook_(rawMeta) {
  const s = (rawMeta === null || rawMeta === undefined ? "" : String(rawMeta)).trim();
  if (!s || s.toLowerCase() === "x") return "";
  const parts = s.split(/\s*[•|]\s*/).map(p => p.trim()).filter(Boolean);
  if (parts.length === 0) return "";
  if (/^(prioritaire|secondaire)$/i.test(parts[0])) {
    return parts[1] || "";
  }
  return parts[0];
}

/** Les deux blocs (Vus / À voir) de chaque catégorie, dérivés de CONFIGS. */
function blocsDepuisConfigs_() {
  const out = [];
  CONFIGS.forEach(cfg => {
    out.push({ cfg: cfg, liste: "vus", col: cfg.dstFilm, nb: cfg.nbColsVus, suffix: " " + CHECK_MARK, size: 10, formules: !!cfg.hasMatrix });
    out.push({ cfg: cfg, liste: "avoir", col: cfg.srcCheck, nb: cfg.srcNote ? 2 : 1, suffix: " ❌", size: 10, formules: false });
  });
  return out;
}

const STATUS_STYLES = {
  VU:       { bg: "#D1FAE5", titleFg: "#064E3B", symFg: "#16A34A", symbole: "✔" },
  EN_COURS: { bg: "#FEF3C7", titleFg: "#78350F", symFg: "#D97706", symbole: "⏳" },
  A_VOIR:   { bg: "#FEE2E2", titleFg: "#7F1D1D", symFg: "#DC2626", symbole: "❌" }
};

const RATING_COLORS = {
  10: { bg: "#1B5E20", fg: "#FFFFFF" }, 9: { bg: "#2E7D32", fg: "#FFFFFF" },
  8:  { bg: "#43A047", fg: "#FFFFFF" }, 7: { bg: "#A5D6A7", fg: "#1B4332" },
  6:  { bg: "#DCEDC8", fg: "#2D3A1E" }, 5: { bg: "#FFF9C4", fg: "#4A3F00" },
  4:  { bg: "#FFE0B2", fg: "#5C2D00" }, 3: { bg: "#FFAB91", fg: "#5C1900" },
  2:  { bg: "#E53935", fg: "#FFFFFF" }, 1: { bg: "#8E0000", fg: "#FFFFFF" }
};

const BILINGUAL_ALIASES_DEFAUT = {
  "les evades": "the shawshank redemption", "un jour sans fin": "groundhog day",
  "la demoiselle et le dragon": "damsel", "la plateforme": "the platform",
  "le comte de monte cristo": "the count of monte cristo", "malefique": "maleficent",
  "4 fantastiques 2025": "the fantastic 4 first steps", "superman james gunn": "superman 2025",
  "supergirl ancien": "supergirl 1984", "a la recherche du bonheur": "the pursuit of happyness",
  "evasion": "escape plan", "dragon rouge": "red dragon", "l age de glace": "ice age",
  "la cite de dieu": "city of god", "la liste de schindler": "schindler s list",
  "le bon la brute et le truand": "the good the bad and the ugly", "time out": "in time",
  "le pianiste": "the pianist", "les affranchis": "goodfellas", "les affranchi": "goodfellas",
  "rencontre avec joe black": "meet joe black", "volte face": "face off",
  "le voyage de chihiro": "spirited away", "le tombeau des lucioles": "grave of the fireflies",
  "le labyrinthe de pan": "pan s labyrinth", "la forme de l eau": "the shape of water",
  "les trois mousquetaires": "the three musketeers d artagnan",
  "pirates des caraibes": "pirates of the caribbean the curse of the black pearl",
  "la planete des singes": "rise of the planet of the apes", "vice versa": "inside out",
  "zootopie": "zootopia", "zootopie 2": "zootopia 2", "vaiana": "moana",
  "28 jours plus tard": "28 days later", "28 semaines plus tard": "28 weeks later",
  "a contre sens": "my fault", "annebelle": "annabelle", "django 66": "django",
  "equalizers": "the equalizer", "hansel gretel": "hansel gretel witch hunters",
  "incassable": "unbreakable", "insaisissable": "now you see me",
  "l apprenti sorcier": "the sorcerer s apprentice",
  "la tour montparnasse infernale": "don t die too hard", "les profs": "serial teachers",
  "matrix": "the matrix", "mayday": "plane", "night call": "nightcrawler", "old boy": "oldboy",
  "prisonners": "prisoners", "robot sauvage": "the wild robot",
  "spider man miles": "spider man into the spider verse", "spider man tom": "spider man homecoming",
  "spider man tobey": "spider man", "tenet pas fini": "tenet", "x men dark phoenix": "dark phoenix",
  "x men 2": "x2", "moana live action": "moana 2026",
  "allegiant": "the divergent series allegiant", "insurgent": "the divergent series insurgent"
};

let BILINGUAL_ALIASES = {};
let ALIASES_INVERSES  = {};
let _aliasesCharges   = false;
const _memoNorm = new Map();
const _memoCles = new Map();

function construireIndexInverse(dico) {
  return Object.entries(dico).reduce((acc, [fr, en]) => { (acc[en] = acc[en] || []).push(fr); return acc; }, {});
}

function chargerAliasesFeuille() {
  if (_aliasesCharges) return;
  _aliasesCharges = true;

  const base = {};
  Object.entries(BILINGUAL_ALIASES_DEFAUT).forEach(([fr, en]) => {
    const a = normaliserTexte(fr), b = normaliserTexte(en);
    if (a && b) base[a] = b;
  });

  let extra = {};
  try {
    const cache = CacheService.getDocumentCache();
    const enCache = cache ? cache.get(CACHE_ALIAS_KEY) : null;
    if (enCache) {
      extra = JSON.parse(enCache);
    } else {
      const f = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ALIAS_SHEET_NAME);
      if (f && f.getLastRow() >= 2) {
        f.getRange(2, 1, f.getLastRow() - 1, 2).getValues().forEach(([fr, en]) => {
          const a = normaliserTexte(fr), b = normaliserTexte(en);
          if (a && b) extra[a] = b;
        });
      }
      if (cache) cache.put(CACHE_ALIAS_KEY, JSON.stringify(extra), 21600);
    }
  } catch (e) {
    console.warn("Alias : dictionnaire par défaut utilisé (" + e.message + ")");
    extra = {};
  }
  BILINGUAL_ALIASES = Object.assign({}, base, extra);
  ALIASES_INVERSES = construireIndexInverse(BILINGUAL_ALIASES);
  _memoCles.clear();
}

/****************************************************************************************
- 1. MENU & TRIGGERS
 ****************************************************************************************/
function onOpen() {
  const ui = SpreadsheetApp.getUi();

  try { construireMenuMediatheque_(ui); }
  catch (e) { console.error("Menu Médiathèque : " + e.stack); }


  try { if (typeof construireMenuFun_ === "function") construireMenuFun_(ui); }
  catch (e) { console.error("Menu Fun : " + e.stack); }

  try { if (typeof construireMenuCritiques_ === "function") construireMenuCritiques_(ui); }
  catch (e) { console.error("Menu Critiques : " + e.stack); }

  try { if (typeof creerMenuCalendrier === "function") creerMenuCalendrier(ui); }
  catch (e) { console.error("Menu Calendrier : " + e.stack); }

  try {
    const designOk = PropertiesService.getDocumentProperties().getProperty(DESIGN_FLAG_KEY) === "true";
    if (!designOk) {
      SpreadsheetApp.getActiveSpreadsheet().toast(
        "Lance 🧰 Maintenance ➔ 🎨 Appliquer le design & couleurs pour activer le vert/rouge et les tailles uniformes.",
        "Mise à jour " + SCRIPT_VERSION, 8
      );
    }
  } catch (e) {}

  try { if (typeof mettreEnValeurProchaineSortie === "function") mettreEnValeurProchaineSortie(); }
  catch (e) { console.warn("Prochaine sortie : " + e.message); }
}

function construireMenuMediatheque_(ui) {
  let autoSync = false, autoBackup = false;
  try {
    const props = PropertiesService.getDocumentProperties();
    autoSync = props.getProperty("AUTO_SYNC_RSS") === "true";
    autoBackup = props.getProperty("AUTO_BACKUP") === "true";

  } catch (e) {}

  const imports = ui.createMenu("🌐 Imports & enrichissement")
    .addItem("📺 Importer des séries (Serializd CSV / JSON)", "ouvrirImportSeries")
    .addItem("✨ Importer des animés (AniList)", "importerAniList")
    .addItem("🎮 Importer des jeux (Steam)", "importerSteam")
    .addSeparator()
    .addItem("🧬 Enrichir via TMDB (genres, durée, plateformes)", "enrichirTMDB")
    .addItem("🔑 Configurer la clé TMDB", "configurerTMDB")
    .addSeparator()
    .addItem("📤 Exporter mes listes (JSON / CSV)", "ouvrirExport");

  const letterboxd = ui.createMenu("🍿 Letterboxd")
    .addItem("📥 Centre Sync (CSV & Simulation)", "ouvrirSyncLetterboxdPro")
    .addItem("🔄 Sync RSS maintenant", "importLetterboxd")
    .addSeparator()
    .addItem("📰 Mettre à jour les notes via mon activité", "ouvrirImportActiviteLetterboxd")
    .addItem("🔗 Rattraper Journal & Avis ➔ Films Vus", "synchroniserJournalVersFilmsVus")
    .addSeparator()
    .addItem(autoSync ? `⏸️ Désactiver Sync Auto (${RSS_SYNC_EVERY_HOURS} h)` : `⏱️ Activer Sync Auto (${RSS_SYNC_EVERY_HOURS} h)`, "basculerTriggerRSSAuto");

  const analyses = ui.createMenu("📊 Analyses & rapports")
    .addItem("📊 Tableau de bord (graphiques)", "genererTableauDeBord")
    .addItem("📅 Rétrospective d'une année", "afficherRetrospective")
    .addItem("🎯 Définir les objectifs annuels", "definirObjectifs")
    .addItem("📈 Audit texte rapide", "afficherAuditComplet")
    .addItem("🗂️ Journal des modifications", "ouvrirHistorique")
    .addSeparator()
    .addItem("🐌 Titres 'En cours' qui traînent", "rapportEnCoursTrainants")
    .addItem("⚖️ Mes notes vs note publique TMDB", "rapportDivergencesTMDB")
    .addItem("⚠️ Rapport des doublons", "detecterDoublons")
    .addItem("🎯 Rapport des titres 'À voir' déjà vus", "detecterConflitsVusEtAvoir")
    .addItem("🔎 Rapport des titres vus sans note", "rapportSansNote")
    .addItem("🔀 Rapport des titres dans plusieurs catégories", "rapportInterCategories")
    .addItem("📝 Rapport Journal non rattaché", "rapportJournalNonRattache")
;

  const maintenance = ui.createMenu("🧰 Maintenance")
    .addItem("✨ Remise en ordre (tri A ➔ Z + tailles)", "remettreEnOrdre")
    .addItem("📐 Réparer les tailles (lignes & colonnes)", "reparerHauteurs")
    .addItem("🔤 Trier toutes les listes (A ➔ Z)", "trierToutesLesListesAlphabetiquement")
    .addItem("🎨 Appliquer le design & couleurs (Vert/Rouge)", "appliquerMiseEnForme")
    .addItem("🛡️ Protéger / Déprotéger la matrice des Jeux", "protegerMatriceJeux")
    .addSeparator()
    .addItem("🧹 Supprimer TOUS les doublons & conflits", "SUPPRIMER_TOUS_LES_DOUBLONS_AUTOMATIQUEMENT")
    .addItem("🧼 Nettoyer les notes vides ('x' et 0)", "nettoyerNotesVides")
    .addSeparator()
    .addItem("🔗 Feuille ALIAS (titres FR ⇄ Letterboxd)", "ouvrirFeuilleAlias")
    .addItem("🩺 Diagnostic", "diagnostic");

  const backups = ui.createMenu("💾 Backups")
    .addItem("💾 Créer un backup de LISTES", "creerBackupListes")
    .addItem("♻️ Restaurer un backup (onglet)", "restaurerBackup")
    .addItem("☁️ Sauvegarder en JSON sur Google Drive", "sauvegarderSurDrive")
    .addItem("📥 Restaurer depuis Google Drive", "restaurerDepuisDrive")
    .addItem(autoBackup ? "⏸️ Désactiver le backup auto quotidien" : "⏱️ Activer le backup auto quotidien", "basculerBackupAuto")
    .addSeparator()
    .addItem(`🗑️ Purger les vieux backups (garder ${BACKUPS_FAMILLE_A_GARDER}/famille)`, "nettoyerVieuxBackups");

  ui.createMenu("🎬 Gestion Médiathèque")
    .addItem("➕ Ajout rapide", "ajoutRapide")
    .addItem("📋 Import / ajout multiple (liste & CSV)", "ouvrirImportLot")
    .addItem("🎲 Piocher une œuvre (filtres & mémoire)", "piocherAvance")
    .addItem("🔍 Explorateur & Sagas", "ouvrirRechercheSaga")
    .addItem("⏳ Basculer la sélection en 'En cours'", "marquerSelectionEnCours")
    .addItem("↩️ Annuler le dernier déplacement", "annulerDernierDeplacement")
    .addItem("⏪ Annuler la dernière opération de masse", "annulerDerniereOperationDeMasse")
    .addSeparator()
    .addSubMenu(imports)
    .addSubMenu(letterboxd)
    .addSubMenu(analyses)
    .addSeparator()
    .addSubMenu(maintenance)
    .addSubMenu(backups)
    .addToUi();
}

function basculerTriggerRSSAuto() {
  const props = PropertiesService.getDocumentProperties();
  const triggers = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "importLetterboxd");
  if (triggers.length > 0) {
    triggers.forEach(t => ScriptApp.deleteTrigger(t));
    props.setProperty("AUTO_SYNC_RSS", "false");
    SpreadsheetApp.getActiveSpreadsheet().toast("Synchronisation automatique désactivée.", "Trigger arrêté ⏸️", 5);
  } else {
    activerSyncRSSAuto();
  }
  onOpen();
}

function activerSyncRSSAuto() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "importLetterboxd").forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("importLetterboxd").timeBased().everyHours(RSS_SYNC_EVERY_HOURS).create();
  PropertiesService.getDocumentProperties().setProperty("AUTO_SYNC_RSS", "true");
  try {
    SpreadsheetApp.getActiveSpreadsheet().toast(`Nouveaux logs Letterboxd synchronisés toutes les ${RSS_SYNC_EVERY_HOURS} h.`, "Sync Auto activée ⏱️", 6);
  } catch (e) {}
}

function isAutoSyncRssActive() {
  return ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === "importLetterboxd");
}

function basculerBackupAuto() {
  const props = PropertiesService.getDocumentProperties();
  const triggers = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "backupAutomatique");
  if (triggers.length > 0) {
    triggers.forEach(t => ScriptApp.deleteTrigger(t));
    props.setProperty("AUTO_BACKUP", "false");
    SpreadsheetApp.getActiveSpreadsheet().toast("Backup automatique désactivé.", "Backup auto ⏸️", 5);
  } else {
    ScriptApp.newTrigger("backupAutomatique").timeBased().everyDays(1).atHour(BACKUP_AUTO_HEURE).create();
    props.setProperty("AUTO_BACKUP", "true");
    SpreadsheetApp.getActiveSpreadsheet().toast(`Un backup de LISTES (onglet + Drive) sera créé chaque nuit (vers ${BACKUP_AUTO_HEURE} h).`, "Backup auto ⏱️", 6);
  }
  onOpen();
}

function backupAutomatique() {
  try {
    avecVerrou(() => {
      creerBackupListes(true);
      if (typeof sauvegarderSurDrive === "function") {
        try { sauvegarderSurDrive(true); } catch (eDrive) { console.warn("Backup Drive auto : " + eDrive.message); }
      }
    });
  } catch (e) {
    console.warn("Backup auto : " + e.message);
  }
}

function isAutoBackupActive() {
  return ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === "backupAutomatique");
}

/****************************************************************************************
- 2. onEdit TEMPS RÉEL
 ****************************************************************************************/
function onEdit(e) {
  if (!e || !e.range) return;
  try {
    const sheet = e.range.getSheet();
    if (!sheet) return;
    const nom = sheet.getName().trim();

    if (nom.toUpperCase() === LISTES_SHEET_NAME.toUpperCase()) {
      gererEditionListes(e, sheet);
    } else if (nom === ALIAS_SHEET_NAME) {
      CacheService.getDocumentCache().remove(CACHE_ALIAS_KEY);
    } else if (typeof NOM_FEUILLE_AFFICHES !== "undefined" && nom === NOM_FEUILLE_AFFICHES) {
      if (typeof _invaliderCacheJSON_ === "function") _invaliderCacheJSON_();
    } else if ((typeof NOM_FEUILLE_EN_ATTENTE !== "undefined" && nom === NOM_FEUILLE_EN_ATTENTE) || nom === "⏳ À VALIDER") {
      if (typeof gererEditionValidation === "function") gererEditionValidation(e, sheet);
    } else if (typeof NOM_FEUILLE !== "undefined" && nom === NOM_FEUILLE) {
      if (typeof _invaliderCacheJSON_ === "function") _invaliderCacheJSON_();
      if (sheet.getParent().getSheetByName(NOM_FEUILLE_EN_ATTENTE)) analyserDoublonsEnAttente(true);
      if (typeof BLOC_WIDTH !== "undefined") {
        const off = (e.range.getColumn() - 1) % BLOC_WIDTH;
        if (off === OFF_STATUT || off === OFF_JOUR || off === OFF_TITRE || off === OFF_LIEN) {
          if (typeof mettreEnValeurProchaineSortie === "function") mettreEnValeurProchaineSortie();
          if (typeof _rafraichirCompteursRapide_ === "function") _rafraichirCompteursRapide_(sheet);
        }
      }
    }
  } catch (err) {
    console.error("onEdit : " + err.stack);
    try { SpreadsheetApp.getActiveSpreadsheet().toast(err.message, "Erreur onEdit ⚠️", 6); } catch (_) {}
  }
}

function gererEditionListes(e, sheet) {
  const range = e.range;
  const startCol = range.getColumn();
  const numCols  = range.getNumColumns();
  const firstRow = Math.max(range.getRow(), DATA_START_ROW);
  const numRows  = range.getRow() + range.getNumRows() - firstRow;
  if (numRows <= 0) return;

  // Conversion automatique /5 -> /10 lors d'une saisie unitaire dans une colonne de note numérique
  if (numRows === 1 && numCols === 1 && ALL_NOTE_COLS.includes(startCol)) {
    const cell = sheet.getRange(firstRow, startCol);
    const saisieNote = (e.value !== undefined ? String(e.value) : cell.getDisplayValue()).trim();
    const m5 = saisieNote.match(/^(\d+(?:[.,]\d+)?)\s*\/\s*5$/);
    if (m5) {
      const n5 = parseFloat(m5[1].replace(",", "."));
      if (!isNaN(n5) && n5 > 0 && n5 <= 5) {
        cell.setNumberFormat("0.##").setValue(Math.round(n5 * 2 * 10) / 10);
      }
    }
  }

  const sources = CONFIGS.filter(c =>
    (c.srcCheck >= startCol && c.srcCheck < startCol + numCols) ||
    (!c.isTextMeta && c.srcNote && c.srcNote >= startCol && c.srcNote < startCol + numCols)
  );
  const ciblesAVoir = CONFIGS.filter(c =>
    c.dstFilm >= startCol && c.dstFilm < startCol + numCols
  );

  if (numRows === 1 && numCols === 1 && typeof e.oldValue === "string") {
    const estColSrc = CONFIGS.some(c => c.srcCheck === startCol);
    const estColDst = CONFIGS.some(c => c.dstFilm === startCol);
    if (estColSrc || estColDst) {
      const cell = sheet.getRange(firstRow, startCol);
      const saisie = cell.getDisplayValue().toString().trim();
      const ancien = sanitizeName(e.oldValue);
      const raccourci = estColSrc && SHORTHAND_REGEX.test(saisie);
      if (saisie && ancien && (raccourci || sanitizeName(saisie) === "")) {
        const def = estColSrc ? " ❌" : " " + CHECK_MARK;
        cell.setValue(ancien + detecterStatutTitre(raccourci ? CHECK_MARK : saisie, def).suffix);
      }
    }
  }

  if (numRows === 1 && numCols === 1 && typeof journaliser_ === "function") {
    const jLock = LockService.getDocumentLock();
    if (jLock.tryLock(5000)) {
      try { journaliserEditionUnitaire_(e, sheet, firstRow, startCol, sources.length > 0); }
      finally { jLock.releaseLock(); }
    }
  }

  if (numRows <= 2000) {
    for (let c = startCol; c < startCol + numCols; c++) {
      const t = ALL_TITLE_COLS.find(x => x.col === c);
      if (t) {
        normaliserTitres(sheet, c, firstRow, numRows, t.defaultSuffix);
        if (numRows <= 30) {
          styliserPlageTitres(sheet, c, firstRow, numRows, t.defaultSuffix, t.size);
        }
      }
    }
  }
  if (sources.length === 0 && ciblesAVoir.length === 0) return;

  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(10000)) {
    SpreadsheetApp.getActiveSpreadsheet().toast("Une synchronisation est en cours : revalide la cellule dans un instant.", "Déplacement reporté ⚠️", 6);
    return;
  }
  try {
    sources.forEach(cfg => deplacerLignesVues(sheet, cfg, firstRow, numRows));
    ciblesAVoir.forEach(cfg => deplacerLignesAVoir(sheet, cfg, firstRow, numRows));
    if (AUTO_SORT_AFTER_MOVE) trierToutesLesListesAlphabetiquement();
  } finally {
    try { uniformiserTaillesGrille(sheet, true); } catch (e2) {}
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

function journaliserEditionUnitaire_(e, sheet, row, col, estSrcCheck) {
  try {
    const val = sheet.getRange(row, col).getDisplayValue().toString().trim();
    const oldVal = (e.oldValue === undefined || e.oldValue === null) ? "" : String(e.oldValue).trim();

    const titleCfg = ALL_TITLE_COLS.find(t => t.col === col);
    if (titleCfg && col !== JOURNAL_COL_TITLE) {
      const titre = sanitizeName(val);
      if (!titre) return;
      const st = detecterStatutTitre(val, titleCfg.defaultSuffix);
      const cat = typeof categorieDeColonne_ === "function" ? categorieDeColonne_(col) : titleCfg.cat;
      if (st.type === "EN_COURS" && !/⏳/.test(oldVal)) {
        journaliser_([{ type: "EN_COURS", categorie: cat, titre: titre, detail: "marqué en cours", source: "Édition" }]);
      } else if (!oldVal && !estSrcCheck && st.type === "VU") {
        journaliser_([{ type: "VU", categorie: cat, titre: titre, detail: "ajouté directement en Vus", source: "Édition" }]);
      } else if (!oldVal && estSrcCheck && st.type === "A_VOIR") {
        journaliser_([{ type: "AJOUT", categorie: cat, titre: titre, detail: "ajouté en À voir", source: "Édition" }]);
      }
      return;
    }

    if (ALL_NOTE_COLS.includes(col) && col !== JOURNAL_COL_NOTE) {
      const formule = sheet.getRange(row, col).getFormula();
      if (formule) return;
      const cfg = CONFIGS.find(c => c.dstNote === col || c.srcNote === col);
      if (!cfg) return;
      const titreCol = cfg.dstNote === col ? cfg.dstFilm : cfg.srcCheck;
      const titre = sanitizeName(sheet.getRange(row, titreCol).getDisplayValue());
      if (!titre || val === oldVal) return;
      const noteNum = parseFloat(val.replace(",", "."));
      journaliser_([{
        type: "NOTE",
        categorie: NOMS_CATEGORIES[cfg.pairKey] || cfg.nom,
        titre: titre,
        note: !isNaN(noteNum) && noteNum > 0 ? noteNum : "",
        detail: `${oldVal || "vide"} ➔ ${val || "vide"}`,
        source: "Édition"
      }]);
    }
  } catch (err) {
    console.warn("Journal édition : " + err.message);
  }
}

function detecterStatutTitre(rawText, defaultSuffix) {
  const symboles = (rawText || "").toString().match(/[⏳❌✗✘✔✅✓☑]/g);
  const dernier = symboles ? symboles[symboles.length - 1] : "";
  let type;
  if (dernier === "⏳") type = "EN_COURS";
  else if (/[❌✗✘]/.test(dernier)) type = "A_VOIR";
  else if (dernier) type = "VU";
  else type = defaultSuffix.includes("❌") ? "A_VOIR" : "VU";
  const suffix = type === "EN_COURS" ? " ⏳" : type === "A_VOIR" ? " ❌" : " " + CHECK_MARK;
  return { type: type, suffix: suffix };
}

function normaliserTitres(sheet, col, row, n, defaultSuffix) {
  const r = sheet.getRange(row, col, n, 1);
  const vals = r.getValues();
  const disp = r.getDisplayValues();
  let change = false;
  const out = vals.map((v, i) => {
    const raw = disp[i][0].toString().trim();
    if (typeof v[0] === "boolean" || !raw || /^(true|false|vrai|faux)$/i.test(raw) || SHORTHAND_REGEX.test(raw)) return [v[0]];
    const titre = sanitizeName(raw);
    if (!titre) return [v[0]];
    const nouveau = titre + detecterStatutTitre(raw, defaultSuffix).suffix;
    if (nouveau !== raw) change = true;
    return [nouveau];
  });
  if (change) r.setValues(out);
}

function styliserPlageTitres(sheet, col, startRow, numRows, defaultSuffix, fontSize) {
  if (numRows <= 0) return;
  const range = sheet.getRange(startRow, col, numRows, 1);
  const vals = range.getValues();
  const disp = range.getDisplayValues();
  const size = fontSize || 10;

  const styles = {};
  ["VU", "EN_COURS", "A_VOIR"].forEach(k => {
    const st = STATUS_STYLES[k];
    styles[k] = {
      title: SpreadsheetApp.newTextStyle().setFontFamily("Montserrat").setFontSize(size).setBold(true).setForegroundColor(st.titleFg).build(),
      sym:   SpreadsheetApp.newTextStyle().setFontFamily("Montserrat").setFontSize(size).setBold(true).setForegroundColor(st.symFg).build()
    };
  });

  const richValues = [];
  for (let i = 0; i < numRows; i++) {
    const rawVal = vals[i][0];
    const rawText = (disp[i][0] || "").toString().trim();
    if (typeof rawVal === "boolean" || !rawText || /^(true|false|vrai|faux)$/i.test(rawText)) {
      richValues.push([SpreadsheetApp.newRichTextValue().setText(rawText).build()]);
      continue;
    }
    const clean = sanitizeName(rawText);
    if (!clean) {
      richValues.push([SpreadsheetApp.newRichTextValue().setText(rawText).build()]);
      continue;
    }
    const statut = detecterStatutTitre(rawText, defaultSuffix);
    const fullText = clean + statut.suffix;
    const symToken = statut.suffix.trim();
    const symStart = fullText.lastIndexOf(symToken);

    const builder = SpreadsheetApp.newRichTextValue().setText(fullText);
    if (symStart > 0) builder.setTextStyle(0, symStart, styles[statut.type].title);
    if (symStart >= 0) builder.setTextStyle(symStart, fullText.length, styles[statut.type].sym);
    richValues.push([builder.build()]);
  }

  range.setRichTextValues(richValues)
       .setHorizontalAlignment("left")
       .setVerticalAlignment("middle")
       .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
}

function empilerDeplacement_(entry) {
  try {
    const props = PropertiesService.getDocumentProperties();
    const pile = JSON.parse(props.getProperty(UNDO_STACK_KEY) || "[]");
    pile.push(entry);
    while (pile.length > UNDO_STACK_MAX) pile.shift();
    props.setProperty(UNDO_STACK_KEY, JSON.stringify(pile));
  } catch (e) { console.warn("Pile annulation : " + e.message); }
}

function depilerDeplacement_() {
  const props = PropertiesService.getDocumentProperties();
  const pile = JSON.parse(props.getProperty(UNDO_STACK_KEY) || "[]");
  if (pile.length === 0) return null;
  const dernier = pile.pop();
  props.setProperty(UNDO_STACK_KEY, JSON.stringify(pile));
  return { entry: dernier, restantes: pile.length };
}

function deplacerLignesVues(sheet, cfg, firstRow, numRows) {
  const largeurSrc = cfg.srcNote ? 2 : 1;
  const src  = sheet.getRange(firstRow, cfg.srcCheck, numRows, largeurSrc).getValues();
  const disp = sheet.getRange(firstRow, cfg.srcCheck, numRows, 1).getDisplayValues();

  const aDeplacer = [];
  src.forEach((r, i) => {
    const brut = disp[i][0].toString().trim();
    if (!brut) return;
    if (SHORTHAND_REGEX.test(sanitizeName(brut)) && !VU_SYMBOL_REGEX.test(brut)) {
      SpreadsheetApp.getActiveSpreadsheet().toast(`Ligne ${firstRow + i} : ajoute "${CHECK_MARK}" après le titre (ex. "Dune 2 ${CHECK_MARK}").`, "Action ignorée ⚠️", 6);
      return;
    }
    const metaVal = cfg.isTextMeta
      ? extraireGroupeSteelbook_(r[1])
      : ((cfg.srcNote && typeof r[1] === "number" && r[1] > 0) ? r[1] : "");
    const marqueVu = VU_SYMBOL_REGEX.test(brut) && detecterStatutTitre(brut, " ❌").type === "VU";
    if (!marqueVu && (cfg.isTextMeta || metaVal === "")) return;
    const titre = sanitizeName(brut);
    if (!titre) return;
    aDeplacer.push({ idx: firstRow + i - DATA_START_ROW, titre: titre, note: metaVal, rawMeta: cfg.isTextMeta ? (r[1] || "").toString().trim() : "" });
  });
  if (aDeplacer.length === 0) return;

  const vus  = lireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, true);
  const cles = vus.map(r => genererClesRecherche(r[0], ""));
  const nouvelles = [];
  const logs = [];
  const catNom = NOMS_CATEGORIES[cfg.pairKey] || cfg.nom;

  const conflits = [];
  aDeplacer.forEach(it => {
    const i = indexParCles(cles, it.titre, "");
    if (i !== -1) {
      vus[i][0] = sanitizeName(vus[i][0]) + " " + CHECK_MARK;
      if (cfg.isTextMeta) {
        if (it.note && estVide(vus[i][1])) vus[i][1] = it.note;
      } else if (typeof it.note === "number") {
        if (typeof vus[i][1] === "number" && vus[i][1] !== it.note) {
          conflits.push(`"${sanitizeName(vus[i][0])}" (${vus[i][1]} conservée, ${it.note} ignorée)`);
        } else {
          if (vus[i][1] !== it.note) {
            logs.push({ type: "NOTE", categorie: catNom, titre: it.titre, note: it.note, detail: `${vus[i][1] || "vide"} ➔ ${it.note}`, source: "Fusion Vu" });
          }
          vus[i][1] = it.note;
        }
      }
      it.fusion = true;
      return;
    }
    const ligne = new Array(cfg.nbColsVus).fill("");
    ligne[0] = it.titre + " " + CHECK_MARK;
    ligne[1] = it.note;
    let pos = vus.findIndex(r => estVide(r[0]));
    if (pos === -1) { pos = vus.length; vus.push(ligne); cles.push(genererClesRecherche(it.titre, "")); }
    else { vus[pos] = ligne; cles[pos] = genererClesRecherche(it.titre, ""); }
    it.ligneCible = DATA_START_ROW + pos;
    nouvelles.push(it);
    logs.push({
      type: "VU", categorie: catNom, titre: it.titre,
      note: cfg.isTextMeta ? "" : it.note,
      detail: cfg.isTextMeta && it.note ? `déplacé vers Possédés (${it.note})` : "déplacé vers Vus",
      source: "Édition"
    });
  });

  ecrireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, vus, vus.length);
  if (cfg.hasMatrix) nouvelles.forEach(it => copyMatrix(sheet, it.ligneCible, cfg));

  const srcBloc = lireBloc(sheet, cfg.srcCheck, largeurSrc);
  const retirer = new Set(aDeplacer.map(x => x.idx));
  ecrireBloc(sheet, cfg.srcCheck, largeurSrc, srcBloc.filter((r, i) => !retirer.has(i)), srcBloc.length);

  if (vus.length > 0) styliserPlageTitres(sheet, cfg.dstFilm, DATA_START_ROW, vus.length, " " + CHECK_MARK, 10);
  const restantsSrc = srcBloc.filter((r, i) => !retirer.has(i));
  if (restantsSrc.length > 0) styliserPlageTitres(sheet, cfg.srcCheck, DATA_START_ROW, restantsSrc.length, " ❌", 10);

  if (typeof journaliser_ === "function" && logs.length > 0) journaliser_(logs);

  empilerDeplacement_({
    dir: "VERS_VUS",
    pairKey: cfg.pairKey,
    items: aDeplacer.slice(0, 60).map(x => ({ titre: x.titre, note: cfg.isTextMeta ? x.rawMeta : x.note, cree: !x.fusion }))
  });

  const fusions = aDeplacer.length - nouvelles.length;
  SpreadsheetApp.getActiveSpreadsheet().toast(
    (aDeplacer.length === 1
      ? `"${aDeplacer[0].titre}" ${fusions ? "fusionné avec les vus" : "déplacé"} (${cfg.nom})`
      : `${aDeplacer.length} titres déplacés (${cfg.nom})${fusions ? `, dont ${fusions} fusionné(s)` : ""}`)
      + (conflits.length ? ` — ⚠️ ${conflits.length} conflit(s) de note conservée(s)` : ""),
    "Succès ✔️", 4);
  if (conflits.length > 0) {
    try {
      SpreadsheetApp.getActiveSpreadsheet().toast(conflits.slice(0, 5).join(" | "), "Conflits de notes ⚠️", 8);
    } catch (e) {}
  }

  try { mettreAJourCalendrier(aDeplacer.map(x => x.titre)); } catch (err) { console.warn("Calendrier :", err.message); }
}

/** Rebasculer vers "À voir" tout titre déjà en "Vus" sur lequel on met l'emoji ❌. */
function deplacerLignesAVoir(sheet, cfg, firstRow, numRows) {
  const vals = sheet.getRange(firstRow, cfg.dstFilm, numRows, cfg.nbColsVus).getValues();
  const disp = sheet.getRange(firstRow, cfg.dstFilm, numRows, 1).getDisplayValues();

  const aDeplacer = [];
  vals.forEach((r, i) => {
    const brut = disp[i][0].toString().trim();
    if (!brut) return;
    if (!/[❌✗✘]/.test(brut) || detecterStatutTitre(brut, " " + CHECK_MARK).type !== "A_VOIR") return;
    const titre = sanitizeName(brut);
    if (!titre) return;
    const note = cfg.isTextMeta
      ? (r[1] || "").toString().trim()
      : ((cfg.srcNote && typeof r[1] === "number" && r[1] > 0) ? r[1] : "");
    aDeplacer.push({ idx: firstRow + i - DATA_START_ROW, titre: titre, note: note });
  });
  if (aDeplacer.length === 0) return;

  const largeurSrc = cfg.srcNote ? 2 : 1;
  const avoir = lireBloc(sheet, cfg.srcCheck, largeurSrc);
  const ancienAvoir = avoir.length;
  const cles = avoir.map(r => genererClesRecherche(r[0], ""));
  const nouveaux = [];
  const logs = [];
  const catNom = NOMS_CATEGORIES[cfg.pairKey] || cfg.nom;

  aDeplacer.forEach(it => {
    const i = indexParCles(cles, it.titre, "");
    if (i !== -1) {
      avoir[i][0] = sanitizeName(avoir[i][0]) + " ❌";
      if (largeurSrc === 2 && it.note !== "" && !avoir[i][1]) avoir[i][1] = it.note;
      it.fusion = true;
      return;
    }
    const ligne = largeurSrc === 2 ? [it.titre + " ❌", it.note] : [it.titre + " ❌"];
    const k = genererClesRecherche(it.titre, "");
    const pos = avoir.findIndex(r => estVide(r[0]));
    if (pos === -1) { avoir.push(ligne); cles.push(k); }
    else { avoir[pos] = ligne; cles[pos] = k; }
    nouveaux.push(it);
    logs.push({ type: "A_VOIR", categorie: catNom, titre: it.titre, note: cfg.isTextMeta ? "" : it.note, detail: "rebasculé vers À voir", source: "Édition" });
  });

  ecrireBloc(sheet, cfg.srcCheck, largeurSrc, avoir, ancienAvoir);

  const vusBloc = lireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, true);
  const retirer = new Set(aDeplacer.map(x => x.idx));
  const vusRestants = vusBloc.filter((r, i) => !retirer.has(i));
  ecrireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, vusRestants, vusBloc.length);

  if (avoir.length > 0) styliserPlageTitres(sheet, cfg.srcCheck, DATA_START_ROW, avoir.length, " ❌", 10);
  if (vusRestants.length > 0) styliserPlageTitres(sheet, cfg.dstFilm, DATA_START_ROW, vusRestants.length, " " + CHECK_MARK, 10);

  if (typeof journaliser_ === "function" && logs.length > 0) journaliser_(logs);

  empilerDeplacement_({
    dir: "VERS_A_VOIR",
    pairKey: cfg.pairKey,
    items: aDeplacer.slice(0, 60).map(x => ({ titre: x.titre, note: x.note, cree: !x.fusion }))
  });

  const fusions = aDeplacer.length - nouveaux.length;
  SpreadsheetApp.getActiveSpreadsheet().toast(
    aDeplacer.length === 1
      ? `"${aDeplacer[0].titre}" ${fusions ? "fusionné avec À voir" : "rebasculé vers À voir"} (${cfg.nom})`
      : `${aDeplacer.length} titres rebasculés vers À voir (${cfg.nom})${fusions ? `, dont ${fusions} fusionné(s)` : ""}`,
    "Déplacé ❌", 4
  );
}

function annulerDernierDeplacement() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) { ss.toast("Aucun déplacement à annuler.", "Annuler ↩️", 4); return; }
  const pop = depilerDeplacement_();
  if (!pop) { ss.toast("Aucun déplacement à annuler.", "Annuler ↩️", 4); return; }
  const m = pop.entry;
  const cfg = CONFIGS.find(c => c.pairKey === m.pairKey);
  if (!cfg) return;
  const catNom = NOMS_CATEGORIES[cfg.pairKey] || cfg.nom;

  avecVerrou(() => {
    if (m.dir === "VERS_A_VOIR") {
      const largeur = cfg.srcNote ? 2 : 1;
      const avoir = lireBloc(sheet, cfg.srcCheck, largeur);
      const aRetirer = new Set();
      m.items.filter(i => i.cree).forEach(it => {
        const ks = new Set(genererClesRecherche(it.titre, ""));
        avoir.forEach((r, i) => { if (genererClesRecherche(r[0], "").some(k => ks.has(k))) aRetirer.add(i); });
      });
      const avoirRestants = avoir.filter((r, i) => !aRetirer.has(i));
      ecrireBloc(sheet, cfg.srcCheck, largeur, avoirRestants, avoir.length);
      if (avoirRestants.length > 0) styliserPlageTitres(sheet, cfg.srcCheck, DATA_START_ROW, avoirRestants.length, " ❌", 10);

      const vus = lireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, true);
      const n = vus.length;
      m.items.forEach(it => {
        const ligne = new Array(cfg.nbColsVus).fill("");
        ligne[0] = it.titre + " " + CHECK_MARK;
        if (cfg.nbColsVus >= 2 && it.note !== "") ligne[1] = cfg.isTextMeta ? extraireGroupeSteelbook_(it.note) : it.note;
        vus.push(ligne);
        if (cfg.hasMatrix) copyMatrix(sheet, DATA_START_ROW + vus.length - 1, cfg);
      });
      ecrireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, vus, n);
      if (vus.length > 0) styliserPlageTitres(sheet, cfg.dstFilm, DATA_START_ROW, vus.length, " " + CHECK_MARK, 10);
      return;
    }

    const vus = lireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, true);
    const aRetirer = new Set();
    m.items.filter(i => i.cree).forEach(it => {
      const ks = new Set(genererClesRecherche(it.titre, ""));
      vus.forEach((r, i) => { if (genererClesRecherche(r[0], "").some(k => ks.has(k))) aRetirer.add(i); });
      if (typeof retirerDernierVuLog_ === "function") retirerDernierVuLog_(catNom, it.titre);
    });
    const vusRestants = vus.filter((r, i) => !aRetirer.has(i));
    ecrireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, vusRestants, vus.length);
    if (vusRestants.length > 0) styliserPlageTitres(sheet, cfg.dstFilm, DATA_START_ROW, vusRestants.length, " " + CHECK_MARK, 10);

    const largeur = cfg.srcNote ? 2 : 1;
    const avoir = lireBloc(sheet, cfg.srcCheck, largeur);
    const n = avoir.length;
    m.items.forEach(it => avoir.push(largeur === 2 ? [it.titre + " ❌", it.note] : [it.titre + " ❌"]));
    ecrireBloc(sheet, cfg.srcCheck, largeur, avoir, n);
    if (avoir.length > 0) styliserPlageTitres(sheet, cfg.srcCheck, DATA_START_ROW, avoir.length, " ❌", 10);
  });

  const destLabel = m.dir === "VERS_A_VOIR" ? "Vus" : "À voir";
  ss.toast(
    `${m.items.length} titre(s) remis dans "${destLabel}" (${cfg.nom}).`
      + (pop.restantes > 0 ? ` ${pop.restantes} annulation(s) encore possible(s).` : ""),
    "Annulé ↩️", 5
  );
}

/****************************************************************************************
- 3. CENTRE SYNC LETTERBOXD (CSV)
 ****************************************************************************************/
const DIALOG_CSS = `
  *{box-sizing:border-box} body{font-family:'Montserrat',Arial,sans-serif;padding:16px;color:#0F172A;background:#F1F5F9;margin:0}
  .card{background:#fff;border:1px solid #CBD5E1;border-radius:12px;padding:14px;margin-bottom:12px;box-shadow:0 1px 3px rgba(0,0,0,.06)}
  h3{margin:0 0 8px;color:#1B3B48;font-size:16px} p{font-size:12.5px;line-height:1.5;margin:0 0 10px;color:#334155}
  label.opt{display:flex;align-items:center;gap:8px;font-size:12.5px;margin:6px 0;cursor:pointer}
  .btns{display:flex;gap:8px;margin-top:10px} button{flex:1;border:none;padding:10px 12px;border-radius:8px;font-weight:bold;font-size:12.5px;cursor:pointer}
  .sim{background:#E2E8F0;color:#1E293B} .sim:hover{background:#CBD5E1} .run{background:#1B5E20;color:#fff} .run:hover{background:#144718}
  button:disabled{opacity:.5;cursor:wait}
  pre{background:#0F172A;color:#E2E8F0;padding:12px;border-radius:10px;font-size:11.5px;max-height:240px;overflow:auto;white-space:pre-wrap;line-height:1.4;margin:0}
  textarea{width:100%;height:110px}`;

function ouvrirSyncLetterboxdPro() {
  const html = HtmlService.createHtmlOutput(`
    <style>${DIALOG_CSS}</style>
    <div class="card">
      <h3>🍿 Synchronisation complète Letterboxd</h3>
      <p>1. Exporte tes données sur <a href="https://letterboxd.com/settings/data/" target="_blank"><b>letterboxd.com/settings/data</b></a>.<br>
2. Sélectionne ensemble <b>ratings.csv</b> + <b>watched.csv</b> (et <code>watchlist.csv</code> si voulu) :</p>
      <input type="file" id="csvFiles" accept=".csv" multiple style="width:100%;font-size:12px">
    </div>
    <div class="card">
      <label class="opt"><input type="checkbox" id="optUpdateRatings" checked> <b>Mettre à jour les notes modifiées</b></label>
      <label class="opt"><input type="checkbox" id="optAddMissing" checked> <b>Ajouter les films vus absents</b></label>
      <label class="opt"><input type="checkbox" id="optCleanWatchlist" checked> <b>Retirer de "À VOIR"</b> les films déjà vus</label>
      <label class="opt"><input type="checkbox" id="optImportWatchlist"> <b>Importer watchlist.csv</b> dans "À VOIR"</label>
      <label class="opt"><input type="checkbox" id="optBackupFirst" checked> <b>Backup automatique</b> avant écriture</label>
      <div class="btns">
        <button class="sim" id="b1" onclick="go(true)">🔍 Simuler</button>
        <button class="run" id="b2" onclick="go(false)">🚀 Appliquer</button>
      </div>
    </div>
    <pre id="box">Prêt. Sélectionne ratings.csv + watched.csv ci-dessus.</pre>
    <script>
      async function go(dry) {
        const input = document.getElementById('csvFiles'), box = document.getElementById('box');
        if (!input.files.length) { box.textContent = "⚠️ Sélectionne au moins ratings.csv et/ou watched.csv."; return; }
        document.getElementById('b1').disabled = document.getElementById('b2').disabled = true;
        box.textContent = dry ? "⏳ Simulation..." : "⏳ Synchronisation...";
        const files = [];
        for (const f of input.files) files.push({ name: f.name.toLowerCase(), content: await f.text() });
        const g = id => document.getElementById(id).checked;
        const options = { dryRun: dry, updateRatings: g('optUpdateRatings'), addMissing: g('optAddMissing'),
          cleanWatchlist: g('optCleanWatchlist'), importWatchlist: g('optImportWatchlist'), backupFirst: g('optBackupFirst') };
        const fin = () => { document.getElementById('b1').disabled = document.getElementById('b2').disabled = false; };
        google.script.run
          .withSuccessHandler(r => { box.textContent = r; fin(); })
          .withFailureHandler(e => { box.textContent = "❌ Erreur : " + e.message; fin(); })
          .traiterFichiersCSVLetterboxd(files, options);
      }
    </script>`).setWidth(580).setHeight(640);
  SpreadsheetApp.getUi().showModalDialog(html, "Centre Sync Letterboxd Pro");
}

function traiterFichiersCSVLetterboxd(filesPayload, options) {
  if (options.dryRun) return synchroniserCSV(filesPayload, options);
  return avecVerrou(() => synchroniserCSV(filesPayload, options));
}

function synchroniserCSV(filesPayload, options) {
  const films = new Map();
  const watchlistArr = [];
  const ignores = [];
  const fichiers = filesPayload.slice().sort((a, b) => Number(a.name.includes("ratings")) - Number(b.name.includes("ratings")));

  fichiers.forEach(file => {
    if (!/ratings|watched|watchlist|diary|reviews/.test(file.name)) { ignores.push(file.name); return; }
    const rows = Utilities.parseCsv(file.content.replace(/^\uFEFF/, ""));
    if (!rows || rows.length < 2) return;
    const headers = rows[0].map(h => h.toString().trim().toLowerCase());
    const idxName = headers.indexOf("name"), idxYear = headers.indexOf("year"), idxRate = headers.indexOf("rating");
    if (idxName === -1) { ignores.push(file.name); return; }

    for (let i = 1; i < rows.length; i++) {
      const rawName = (rows[i][idxName] || "").toString().trim();
      const rawYear = idxYear !== -1 ? (rows[i][idxYear] || "").toString().trim() : "";
      if (!rawName) continue;
      const keys = genererClesRecherche(rawName, rawYear);
      if (file.name.includes("watchlist")) { watchlistArr.push({ title: rawName, year: rawYear, keys: keys }); continue; }
      const id = normaliserTexte(rawName) + "|" + rawYear;
      if (!films.has(id)) films.set(id, { title: rawName, year: rawYear, note10: null, keys: keys });
      const stars = idxRate !== -1 ? parseFloat((rows[i][idxRate] || "").toString().replace(",", ".")) : NaN;
      if (!isNaN(stars) && stars > 0) films.get(id).note10 = Math.round(stars * 2);
    }
  });

  if (films.size === 0 && watchlistArr.length === 0) return "⚠️ Aucune donnée valide trouvée dans les fichiers sélectionnés.";

  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return `⚠️ Onglet "${LISTES_SHEET_NAME}" introuvable.`;
  if (!options.dryRun && options.backupFirst) creerBackupListes(true, false, "sync CSV Letterboxd");

  const index = new Map();
  const homonymes = new Map();
  films.forEach(f => {
    f.keys.forEach(k => { if (!index.has(k)) index.set(k, new Set()); index.get(k).add(f); });
    const t = normaliserTexte(f.title);
    homonymes.set(t, (homonymes.get(t) || 0) + 1);
  });

  const vusData = lireBloc(sheet, 3, 2);
  const updatedList = [], ambigus = [], onlyInSheet = [];
  const couverts = new Set();

  const gardees = vusData.filter(r => (r[0] || "").toString().trim()).map(r => {
    const brut = r[0].toString().trim();
    return {
      titre: sanitizeName(brut), suffix: detecterStatutTitre(brut, " " + CHECK_MARK).suffix, note: r[1],
      keys: genererClesRecherche(brut, ""), avecAnnee: /\((19|20)\d\d\)/.test(brut)
    };
  });

  gardees.slice().sort((a, b) => Number(b.avecAnnee) - Number(a.avecAnnee)).forEach(l => {
    const tous = new Set();
    l.keys.forEach(k => (index.get(k) || []).forEach(f => tous.add(f)));
    if (tous.size === 0) { onlyInSheet.push(l.titre); return; }
    const libres = Array.from(tous).filter(f => !couverts.has(f));
    libres.forEach(f => couverts.add(f));
    if (libres.length > 1) {
      ambigus.push(`${l.titre} → ` + libres.map(f => `${f.year || "?"} = ${f.note10 || "sans note"}`).join(" | "));
      return;
    }
    const f = libres[0];
    if (f && f.note10 && options.updateRatings && l.note !== f.note10) {
      updatedList.push({ title: l.titre, oldNote: l.note, newNote: f.note10 });
      l.note = f.note10;
    }
  });

  const keptRows = gardees.map(l => [l.titre + l.suffix, l.note]);
  const addedList = [];
  if (options.addMissing) {
    films.forEach(f => {
      if (couverts.has(f)) return;
      const doublon = homonymes.get(normaliserTexte(f.title)) > 1 && f.year;
      const titre = doublon ? `${f.title} (${f.year})` : f.title;
      const note = f.note10 || "";
      addedList.push({ title: titre, note: note });
      keptRows.push([titre + " " + CHECK_MARK, note]);
    });
  }
  if (!options.dryRun) {
    ecrireBloc(sheet, 3, 2, keptRows, vusData.length);
    if (keptRows.length > 0) styliserPlageTitres(sheet, 3, DATA_START_ROW, keptRows.length, " " + CHECK_MARK, 10);
  }

  const vusKeys = new Set();
  keptRows.forEach(r => genererClesRecherche(r[0], "").forEach(k => vusKeys.add(k)));
  const encoreVoulus = new Set();
  watchlistArr.forEach(w => w.keys.forEach(k => encoreVoulus.add(k)));

  const avoirData = lireBloc(sheet, 8, 2);
  const removedFromAvoir = [];
  const keptAvoir = avoirData.filter(row => {
    const t = (row[0] || "").toString().trim();
    if (!t) return false;
    if (!options.cleanWatchlist) return true;
    const keys = genererClesRecherche(t, "");
    const vu = keys.some(k => vusKeys.has(k)) && !keys.some(k => encoreVoulus.has(k));
    if (vu) removedFromAvoir.push(sanitizeName(t));
    return !vu;
  });

  const addedToWatchlist = [];
  if (options.importWatchlist) {
    const connus = new Set(vusKeys);
    keptAvoir.forEach(r => genererClesRecherche(r[0], "").forEach(k => connus.add(k)));
    watchlistArr.forEach(w => {
      if (w.keys.some(k => connus.has(k))) return;
      addedToWatchlist.push(w.title);
      keptAvoir.push([w.title + " ❌", ""]);
      w.keys.forEach(k => connus.add(k));
    });
  }
  if (!options.dryRun && (removedFromAvoir.length > 0 || addedToWatchlist.length > 0)) {
    ecrireBloc(sheet, 8, 2, keptAvoir, avoirData.length);
    if (keptAvoir.length > 0) styliserPlageTitres(sheet, 8, DATA_START_ROW, keptAvoir.length, " ❌", 10);
  }

  if (!options.dryRun) {
    if (typeof journaliser_ === "function") {
      const logs = [];
      updatedList.forEach(u => logs.push({ type: "NOTE", categorie: NOMS_CATEGORIES.films, titre: u.title, note: u.newNote, detail: `${u.oldNote || "vide"} ➔ ${u.newNote}`, source: "CSV Letterboxd" }));
      addedList.forEach(a => logs.push({ type: "AJOUT", categorie: NOMS_CATEGORIES.films, titre: a.title, note: a.note, detail: "importé en Vus", source: "CSV Letterboxd" }));
      addedToWatchlist.forEach(t => logs.push({ type: "AJOUT", categorie: NOMS_CATEGORIES.films, titre: t, detail: "watchlist CSV", source: "CSV Letterboxd" }));
      journaliser_(logs);
    }
    const titresCal = addedList.map(a => a.title).concat(updatedList.map(u => u.title));
    if (titresCal.length > 0) {
      try { mettreAJourCalendrier(titresCal); } catch (e) {}
    }
  }

  const report = [
    options.dryRun ? "🔍 [SIMULATION — AUCUNE MODIFICATION ÉCRITE]" : "✅ [SYNCHRONISATION APPLIQUÉE]",
    `📊 Total ${options.dryRun ? "prévu " : ""}dans FILMS — VUS : ${keptRows.length} films`
  ];
  const section = (titre, items, max) => {
    if (items.length === 0) return;
    report.push(`\n${titre} (${items.length}) :`);
    items.slice(0, max || items.length).forEach(x => report.push("   • " + x));
    if (max && items.length > max) report.push(`   ... et ${items.length - max} autres.`);
  };
  section("🔄 Notes mises à jour", updatedList.map(u => `${u.title} : ${u.oldNote} ➔ ${u.newNote}/10`));
  section("➕ Films ajoutés depuis Letterboxd", addedList.map(a => `${a.title} (${a.note ? a.note + "/10" : "sans note"})`), 45);
  section("⚠️ Homonymes non modifiés (ajoute \"(année)\" au titre puis relance)", ambigus);
  section("🎯 Retirés de \"À VOIR\" car déjà vus", removedFromAvoir);
  section("📥 Ajoutés dans \"À VOIR\"", addedToWatchlist, 45);
  section("ℹ️ Titres uniquement dans ton Sheet", onlyInSheet, 25);
  section("⏭️ Fichiers ignorés", ignores);
  return report.join("\n");
}

/****************************************************************************************
- 4. SYNC RSS (EN LOT) + ACTIVITÉ + RATTRAPAGE JOURNAL
 ****************************************************************************************/
function importLetterboxd() {
  let resp;
  try {
    resp = UrlFetchApp.fetch(`https://letterboxd.com/${LETTERBOXD_USER}/rss/`, { muteHttpExceptions: true });
  } catch (e) {
    console.warn("Flux RSS injoignable : " + e.message);
    return;
  }
  if (resp.getResponseCode() !== 200) {
    console.warn("Flux RSS indisponible (HTTP " + resp.getResponseCode() + ")");
    try { SpreadsheetApp.getActiveSpreadsheet().toast("Flux indisponible (HTTP " + resp.getResponseCode() + ")", "Sync Letterboxd ⚠️", 6); } catch (e) {}
    return;
  }
  let nb;
  try {
    nb = avecVerrou(() => traiterFluxRSS(resp.getContentText()));
  } catch (e) {
    console.error("Sync RSS : " + e.message);
    try { SpreadsheetApp.getActiveSpreadsheet().toast(e.message, "Sync Letterboxd ⚠️", 6); } catch (_) {}
    return;
  }
  try {
    SpreadsheetApp.getActiveSpreadsheet().toast(nb > 0 ? `${nb} nouveau(x) log(s) importé(s) !` : "Aucun nouveau log.", "Sync Letterboxd ✔️", 5);
  } catch (e) {}
}

function traiterFluxRSS(xml) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return 0;
  const props = PropertiesService.getDocumentProperties();
  const ns = XmlService.getNamespace("https://letterboxd.com");

  const channel = XmlService.parse(xml).getRootElement().getChild("channel");
  const items = channel ? channel.getChildren("item") : [];
  const guidDe = item => item.getChild("guid") ? item.getChild("guid").getText() : "";
  const logs = items.filter(item => /^letterboxd-(review|watch)-/.test(guidDe(item)));

  let processed = JSON.parse(props.getProperty("LB_PROCESSED_GUIDS") || "[]");
  if (!props.getProperty("LB_FENETRE_ETENDUE")) {
    if (processed.length > 0) {
      logs.slice(15).map(guidDe).forEach(g => { if (!processed.includes(g)) processed.unshift(g); });
      props.setProperty("LB_PROCESSED_GUIDS", JSON.stringify(processed.slice(-200)));
    }
    props.setProperty("LB_FENETRE_ETENDUE", "true");
  }

  const deja = new Set(processed);
  const nouveaux = logs.filter(item => !deja.has(guidDe(item))).reverse();

  if (nouveaux.length > 0) {
    const entrees = nouveaux.map(item => {
      const rawTitle = item.getChild("title") ? item.getChild("title").getText() : "";
      const rawDesc  = item.getChild("description") ? item.getChild("description").getText() : "";
      const balise = nom => item.getChild(nom, ns) ? item.getChild(nom, ns).getText().trim() : "";
      let note = Math.round(parseFloat(balise("memberRating")) * 2) || 0;
      if (!note) {
        const etoiles = rawTitle.match(/ - ([★½]+)/);
        if (etoiles) note = Array.from(etoiles[1]).reduce((s, c) => s + (c === "★" ? 2 : 1), 0);
      }
      return {
        guid: guidDe(item),
        titre: (balise("filmTitle") || rawTitle.split(",")[0]).trim(),
        annee: balise("filmYear"),
        watchedDate: balise("watchedDate"),
        noteVal: note > 0 ? note : "",
        review: extraireCritiqueRSS(rawDesc, /spoiler/i.test(rawTitle))
      };
    });

    appliquerEntreesRSS(sheet, entrees);
    entrees.forEach(en => processed.push(en.guid));
    props.setProperty("LB_PROCESSED_GUIDS", JSON.stringify(processed.slice(-200)));
  }
  props.setProperty("LAST_RSS_SYNC", Utilities.formatDate(new Date(), FUSEAU, "dd/MM/yyyy HH:mm"));
  return nouveaux.length;
}

function appliquerEntreesRSS(sheet, entrees) {
  const vus = lireBloc(sheet, 3, 2);
  const avoir = lireBloc(sheet, 8, 2);
  const tailleVus = vus.length, tailleAvoir = avoir.length;
  const cles = vus.map(r => genererClesRecherche(r[0], ""));
  const aRetirer = new Set();
  const logs = [];

  entrees.forEach(en => {
    const dateLog = (typeof dateDepuisIso_ === "function" && en.watchedDate) ? dateDepuisIso_(en.watchedDate) : new Date();
    const idx = indexParCles(cles, en.titre, en.annee);
    if (idx !== -1) {
      if (typeof en.noteVal === "number" && vus[idx][1] !== en.noteVal) vus[idx][1] = en.noteVal;
      logs.push({ date: dateLog, type: "VU", categorie: NOMS_CATEGORIES.films, titre: sanitizeName(vus[idx][0]), note: en.noteVal, detail: "log RSS Letterboxd", source: "RSS Letterboxd" });
    } else {
      const homonyme = en.annee && vus.some(r => /\((19|20)\d\d\)/.test(r[0]) &&
        normaliserTexte(String(r[0]).replace(/\((19|20)\d\d\)/, " ")) === normaliserTexte(en.titre));
      const titre = homonyme ? `${en.titre} (${en.annee})` : en.titre;
      const ligne = [titre + " " + CHECK_MARK, en.noteVal];
      const k = genererClesRecherche(en.titre, en.annee);
      const pos = vus.findIndex(r => estVide(r[0]));
      if (pos === -1) { vus.push(ligne); cles.push(k); } else { vus[pos] = ligne; cles[pos] = k; }
      logs.push({ date: dateLog, type: "VU", categorie: NOMS_CATEGORIES.films, titre: titre, note: en.noteVal, detail: "ajouté via RSS Letterboxd", source: "RSS Letterboxd" });
    }
    genererClesRecherche(en.titre, en.annee).forEach(k => aRetirer.add(k));
  });

  const avoirGarde = avoir.filter(r => !estVide(r[0]) && !genererClesRecherche(r[0], "").some(k => aRetirer.has(k)));
  ecrireBloc(sheet, 3, 2, vus, tailleVus);
  if (vus.length > 0) styliserPlageTitres(sheet, 3, DATA_START_ROW, vus.length, " " + CHECK_MARK, 10);

  if (avoirGarde.length !== tailleAvoir) {
    ecrireBloc(sheet, 8, 2, avoirGarde, tailleAvoir);
    if (avoirGarde.length > 0) styliserPlageTitres(sheet, 8, DATA_START_ROW, avoirGarde.length, " ❌", 10);
  }

  const journal = lireBloc(sheet, JOURNAL_COL_TITLE, 3);
  const nouvelles = entrees.slice().reverse().map(en => [en.titre + " " + CHECK_MARK, en.noteVal, en.review]);
  const totalJournal = nouvelles.concat(journal);
  ecrireBloc(sheet, JOURNAL_COL_TITLE, 3, totalJournal, journal.length);
  if (totalJournal.length > 0) styliserPlageTitres(sheet, JOURNAL_COL_TITLE, DATA_START_ROW, totalJournal.length, " " + CHECK_MARK, 10);

  if (typeof journaliser_ === "function" && logs.length > 0) journaliser_(logs);
  if (entrees.length > 0) {
    try { mettreAJourCalendrier(entrees.map(en => en.titre)); } catch (e) {}
  }
}

function extraireCritiqueRSS(description, spoiler) {
  const parasite = /this review may contain spoilers|^watched on /i;
  let paragraphes;
  try {
    paragraphes = XmlService.parse("<root>" + description + "</root>").getRootElement().getChildren("p").map(p => p.getValue());
  } catch (e) {
    paragraphes = (description.match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) || [description]).map(p => decodeHtmlEntities(p.replace(/<[^>]+>/g, " ")));
  }
  const texte = paragraphes.map(p => p.replace(/\s+/g, " ").trim()).filter(p => p && !parasite.test(p)).join(" ");
  return texte && spoiler ? "[SPOILER] " + texte : texte;
}

function ouvrirImportActiviteLetterboxd() {
  const html = HtmlService.createHtmlOutput(`
    <style>${DIALOG_CSS}</style>
    <div class="card">
      <h3>📰 Import de l'activité Letterboxd</h3>
      <p>Les notes de ton activité remplacent celles du Sheet.<br>Sur <a href="https://letterboxd.com/activity/you/" target="_blank">letterboxd.com/activity/you</a> : F12, clic droit sur <b>&lt;main&gt;</b>, Copy ➔ Copy outerHTML, puis colle ici.</p>
      <textarea id="t" placeholder="<main id=&quot;content&quot; ..."></textarea>
      <div class="btns"><button class="sim" onclick="go(true)">🔍 Simuler</button><button class="run" onclick="go(false)">🚀 Appliquer</button></div>
    </div>
    <pre id="out">En attente.</pre>
    <script>
      function show(t){document.getElementById('out').textContent=t}
      function go(dry){
        const h=document.getElementById('t').value; if(!h.trim()) return show('Rien à traiter.');
        show('Traitement...');
        google.script.run.withSuccessHandler(show).withFailureHandler(e=>show('Erreur : '+e.message)).importerActiviteLetterboxd(h,dry);
      }
    </script>`).setWidth(640).setHeight(540);
  SpreadsheetApp.getUi().showModalDialog(html, "Import de l'activité Letterboxd");
}

function importerActiviteLetterboxd(html, dryRun) {
  const activite = extraireActiviteLetterboxd(html);
  const bilan = avecVerrou(() => appliquerNotesActivite(activite.notes, dryRun));
  const ajouts = ajouterWatchlist(activite.watchlist, activite.notes, dryRun);
  const liste = arr => arr.length === 0 ? ["   Aucun."] : arr.map(x => "   • " + x);
  return [
    dryRun ? "🔍 SIMULATION : rien n'est modifié" : "✅ Activité appliquée",
    `📰 ${activite.notes.length} note(s) lue(s) dans l'activité.`, "",
    `⭐ Notes ${dryRun ? "à modifier" : "modifiées"} (${bilan.changements.length}) :`
  ].concat(
    liste(bilan.changements.map(c => `[${c.bloc}] ${c.titre} : ${c.ancienne} ➔ ${c.nouvelle}`)),
    ["", `⚠️ À vérifier, non modifiés (${bilan.ambigus.length}) :`], liste(bilan.ambigus),
    ["", `❓ Notés dans l'activité mais non trouvés dans le Sheet (${bilan.absents.length}) :`], liste(bilan.absents),
    ["", `🎯 Watchlist : ${ajouts.length} film(s) ${dryRun ? "à ajouter" : "ajouté(s)"} dans FILMS — À VOIR`],
    ajouts.map(t => "   • " + t),
    activite.ignoreStructure > 0
      ? ["", `⚠️ ${activite.ignoreStructure} bloc(s) d'activité non reconnu(s) (structure Letterboxd inattendue) — peut signaler que la page a changé.`]
      : [],
    activite.ignoreAuteur > 0
      ? ["", `ℹ️ ${activite.ignoreAuteur} bloc(s) ignoré(s) car écrits par un autre compte que ${LETTERBOXD_USER} (activité d'amis).`]
      : []
  ).join("\n");
}

function appliquerNotesActivite(notes, dryRun) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) throw new Error(`Onglet "${LISTES_SHEET_NAME}" introuvable.`);

  const index = indexerFilmsLetterboxd(notes);
  const changements = [], ambigus = new Set(), reconnus = new Set();

  [{ nom: "Films Vus", colTitre: 3, colNote: 4 }, { nom: "Journal", colTitre: JOURNAL_COL_TITLE, colNote: JOURNAL_COL_NOTE }]
    .forEach(bloc => {
      lireBloc(sheet, bloc.colTitre, 2).forEach((row, i) => {
        const titre = sanitizeName(row[0]);
        if (!titre) return;
        const res = trouverNoteLetterboxd(titre, index);
        if (res.statut === "introuvable") return;
        res.candidats.forEach(f => reconnus.add(f));
        if (res.statut === "ambigu") { ambigus.add(`${titre} → ${res.details}`); return; }
        const ancienne = row[1];
        if (ancienne !== "" && Number(ancienne) === res.note) return;
        changements.push({ bloc: bloc.nom, titre: titre, idx: i, col: bloc.colNote, ancienne: ancienne === "" ? "vide" : ancienne, nouvelle: res.note });
      });
    });

  if (!dryRun && changements.length > 0) {
    creerBackupListes(true, false, "import activité Letterboxd");
    const parCol = {};
    changements.forEach(c => (parCol[c.col] = parCol[c.col] || []).push(c));
    Object.keys(parCol).forEach(col => {
      const n = findLastRow(sheet, Number(col) - 1) - DATA_START_ROW + 1;
      if (n <= 0) return;
      const range = sheet.getRange(DATA_START_ROW, Number(col), n, 1);
      const formules = range.getFormulas();
      const vals = range.getValues().map((r, i) => [formules[i][0] || r[0]]);
      parCol[col].forEach(c => { if (c.idx < n) vals[c.idx][0] = c.nouvelle; });
      range.setValues(vals);
    });
    if (typeof journaliser_ === "function") {
      journaliser_(changements.filter(c => c.col === 4).map(c => ({
        type: "NOTE", categorie: NOMS_CATEGORIES.films, titre: c.titre, note: c.nouvelle,
        detail: `${c.ancienne} ➔ ${c.nouvelle}`, source: "Activité Letterboxd"
      })));
    }
  }
  return {
    changements: changements, ambigus: Array.from(ambigus),
    absents: notes.filter(f => !reconnus.has(f)).map(f => `${f.title}${f.year ? ` (${f.year})` : ""} : ${f.note}`)
  };
}

function extraireActiviteLetterboxd(html) {
  const personne = html.match(/data-person="([^"]+)"/i);
  if (personne && personne[1].toLowerCase() !== LETTERBOXD_USER.toLowerCase()) {
    throw new Error("Cette page n'appartient pas au compte " + LETTERBOXD_USER + ".");
  }
  const lignes = [];
  const regex = /<section\b[^>]*\bdata-activity-id="\d+"[^>]*>([\s\S]*?)<\/section>/gi;
  let m;
  while ((m = regex.exec(html)) !== null) {
    const date = m[1].match(/<time[^>]*datetime="([^"]+)"/i);
    lignes.push({ bloc: m[1], date: date ? date[1] : "" });
  }
  if (lignes.length === 0) throw new Error("Aucune activité trouvée : colle le HTML de la balise <main>.");
  lignes.sort((a, b) => b.date.localeCompare(a.date));

  const notes = new Map(), watchlist = new Map();
  let ignoreAuteur = 0, ignoreStructure = 0;
  const ajouterNote = (slug, title, year, note) => {
    if (note >= 1 && note <= 10 && !notes.has(slug)) notes.set(slug, filmActivite(slug, title, year, note));
  };

  lignes.forEach(({ bloc }) => {
    const owner = bloc.match(/<article\b[^>]*data-owner="([^"]+)"/i);
    if (owner) {
      if (owner[1].toLowerCase() !== LETTERBOXD_USER.toLowerCase()) { ignoreAuteur++; return; }
      const slug = bloc.match(/data-item-slug="([^"]+)"/i);
      const nom = bloc.match(/data-item-name="([^"]+)"/i);
      const etoiles = bloc.match(/inline-rating[\s\S]*?aria-label="([★½]+)"/i);
      if (!slug || !nom || !etoiles) { ignoreStructure++; return; }
      const complet = decodeHtmlEntities(nom[1]);
      const annee = complet.match(/\s*\((\d{4})\)$/);
      const note = Array.from(etoiles[1]).reduce((s, c) => s + (c === "★" ? 2 : 1), 0);
      ajouterNote(slug[1], annee ? complet.slice(0, annee.index) : complet, annee ? annee[1] : "", note);
      return;
    }
    const action = bloc.match(/class="activity-summary">\s*You\s+([^<]*)<a href="\/film\/([^\/"]+)\/"[^>]*>([^<]+)<\/a>([\s\S]*?)<\/p>/i);
    if (!action) { ignoreStructure++; return; }
    const [, verbe, slug, titreBrut, suite] = action;
    const title = decodeHtmlEntities(titreBrut).trim();
    if (/\brated\b/i.test(verbe)) {
      const rated = suite.match(/\brated-(\d{1,2})\b/i);
      if (rated) ajouterNote(slug, title, "", Number(rated[1]));
    } else if (/\badded\b/i.test(verbe) && /\/watchlist\//i.test(suite)) {
      if (!watchlist.has(slug)) watchlist.set(slug, filmActivite(slug, title, "", null));
    }
  });
  return {
    notes: Array.from(notes.values()), watchlist: Array.from(watchlist.values()),
    ignoreAuteur: ignoreAuteur, ignoreStructure: ignoreStructure
  };
}

function filmActivite(slug, title, year, note) {
  const suffixe = slug.match(/-((?:19|20)\d\d)$/);
  if (!year && suffixe && !title.includes(suffixe[1])) year = suffixe[1];
  return { title: title, year: year, note: note, url: `https://letterboxd.com/film/${slug}/` };
}

function variantesTitre(title) {
  chargerAliasesFeuille();
  const directes = new Set([normaliserTexte(title), normaliserTexte(title.replace(/['’]/g, ""))].filter(Boolean));
  const alias = new Set();
  directes.forEach(k => {
    if (BILINGUAL_ALIASES[k]) alias.add(BILINGUAL_ALIASES[k]);
    (ALIASES_INVERSES[k] || []).forEach(fr => alias.add(fr));
  });
  return { directes: Array.from(directes), alias: Array.from(alias) };
}

function indexerFilmsLetterboxd(films) {
  const index = new Map();
  films.forEach(f => {
    const base = [normaliserTexte(f.title), normaliserTexte(f.title.replace(/['’]/g, ""))];
    base.concat(f.year ? base.map(k => k + " " + f.year) : []).forEach(k => {
      if (!k) return;
      if (!index.has(k)) index.set(k, new Set());
      index.get(k).add(f);
    });
  });
  return index;
}

function trouverNoteLetterboxd(titreSheet, index) {
  const anneeMatch = titreSheet.match(/\s*\(((?:19|20)\d\d)\)\s*$/);
  const annee = anneeMatch ? anneeMatch[1] : "";
  const base = anneeMatch ? titreSheet.slice(0, anneeMatch.index) : titreSheet;
  const variantes = variantesTitre(base);

  const chercher = keys => {
    const found = new Set();
    keys.forEach(k => (index.get(k) || []).forEach(f => { if (!annee || f.year === annee) found.add(f); }));
    return Array.from(found);
  };

  let candidats = chercher(variantes.directes);
  if (candidats.length === 0) candidats = chercher(variantes.alias);
  const aliasComplet = BILINGUAL_ALIASES[normaliserTexte(titreSheet)];
  if (candidats.length === 0 && aliasComplet) candidats = chercher([aliasComplet]);
  if (candidats.length === 0 && annee) {
    const sansAnnee = variantes.directes.concat(variantes.alias)
      .reduce((acc, k) => acc.concat(Array.from(index.get(k) || [])), []).filter(f => !f.year);
    if (sansAnnee.length) return { statut: "ambigu", candidats: sansAnnee, details: `année absente de l'activité, note lue = ${sansAnnee[0].note}` };
  }
  if (candidats.length === 0) return { statut: "introuvable" };
  if (new Set(candidats.map(f => f.note)).size > 1) {
    return { statut: "ambigu", candidats: candidats,
      details: candidats.map(f => `${f.title} (${f.year}) = ${f.note === null ? "sans note" : f.note}`).join(" | ") };
  }
  return { statut: "ok", note: candidats[0].note, candidats: candidats };
}

function decodeHtmlEntities(str) {
  return (str || "")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

function ajouterWatchlist(watchlist, films, dryRun) {
  return avecVerrou(() => {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
    const connus = new Set();
    const memoriser = (title, year) => genererClesRecherche(title, year).forEach(k => connus.add(k));
    const avoir = lireBloc(sheet, 8, 2);
    [lireBloc(sheet, 3, 1), avoir].forEach(bloc => bloc.forEach(r => memoriser(sanitizeName(r[0]), "")));

    const vus = new Set(films.map(f => normaliserTexte(f.title) + "|" + f.year));
    const ajouts = [];
    watchlist.forEach(w => {
      if (vus.has(normaliserTexte(w.title) + "|" + w.year)) return;
      if (genererClesRecherche(w.title, w.year).some(k => connus.has(k))) return;
      memoriser(w.title, w.year);
      ajouts.push(w.title);
    });
    if (!dryRun && ajouts.length) {
      const n = avoir.length;
      ajouts.forEach(t => avoir.push([t + " ❌", ""]));
      ecrireBloc(sheet, 8, 2, avoir, n);
      styliserPlageTitres(sheet, 8, DATA_START_ROW, avoir.length, " ❌", 10);
      if (typeof journaliser_ === "function") {
        journaliser_(ajouts.map(t => ({ type: "AJOUT", categorie: NOMS_CATEGORIES.films, titre: t, detail: "watchlist activité", source: "Activité Letterboxd" })));
      }
    }
    return ajouts;
  });
}

function synchroniserJournalVersFilmsVus() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  if (findLastRow(sheet, JOURNAL_COL_TITLE) < DATA_START_ROW) {
    ss.toast("Le Journal est vide : rien à rattraper.", "Rattrapage Journal 📝", 5);
    return;
  }
  const ui = SpreadsheetApp.getUi();
  const choix = ui.alert("Rattrapage Journal ➔ Films Vus",
    "Écraser les notes de FILMS — VUS qui diffèrent du Journal ?\n\nOUI : le Journal fait foi\nNON : remplir seulement les notes manquantes",
    ui.ButtonSet.YES_NO_CANCEL);
  if (choix !== ui.Button.YES && choix !== ui.Button.NO) return;
  const bilan = avecVerrou(() => rattraperJournal(sheet, choix === ui.Button.YES));
  ui.alert(`✅ Rattrapage terminé !\n\n• ${bilan.updated} note(s) mise(s) à jour\n• ${bilan.added} film(s) ajouté(s)\n• ${bilan.removed} film(s) retiré(s) de FILMS — À VOIR`);
}

function rattraperJournal(sheet, ecraser) {
  creerBackupListes(true, false, "rattrapage Journal");
  const journalData = lireBloc(sheet, JOURNAL_COL_TITLE, 2);
  const vusData = lireBloc(sheet, 3, 2);
  const avoirData = lireBloc(sheet, 8, 2);
  const tailleVus = vusData.length;

  const vusIndexByKey = new Map();
  const initialNotes = vusData.map((row, idx) => {
    genererClesRecherche(row[0], "").forEach(k => { if (!vusIndexByKey.has(k)) vusIndexByKey.set(k, idx); });
    return row[1];
  });
  const sansAnnee = t => normaliserTexte(String(t).replace(/\((19|20)\d\d\)/, " "));
  const titresDates = new Set(vusData.filter(r => /\((19|20)\d\d\)/.test(r[0])).map(r => sansAnnee(r[0])));

  const watchedKeys = new Set();
  for (let i = journalData.length - 1; i >= 0; i--) {
    const rawTitle = (journalData[i][0] || "").toString().trim();
    if (!rawTitle) continue;
    const cleanTitle = sanitizeName(rawTitle);
    const note = journalData[i][1];
    const validNote = (typeof note === "number" && note > 0) ? note : "";
    const targetKeys = genererClesRecherche(cleanTitle, "");
    targetKeys.forEach(k => watchedKeys.add(k));

    const cle = targetKeys.find(k => vusIndexByKey.has(k));
    if (cle !== undefined) {
      const idx = vusIndexByKey.get(cle);
      const protegee = !ecraser && idx < tailleVus && typeof initialNotes[idx] === "number";
      if (typeof validNote === "number" && !protegee) vusData[idx][1] = validNote;
    } else if (!titresDates.has(normaliserTexte(cleanTitle))) {
      const newIdx = vusData.length;
      vusData.push([cleanTitle + " " + CHECK_MARK, validNote]);
      targetKeys.forEach(k => vusIndexByKey.set(k, newIdx));
    }
  }

  const updated = vusData.slice(0, tailleVus).filter((r, i) => r[1] !== initialNotes[i]).length;
  ecrireBloc(sheet, 3, 2, vusData, tailleVus);
  if (vusData.length > 0) styliserPlageTitres(sheet, 3, DATA_START_ROW, vusData.length, " " + CHECK_MARK, 10);

  let removed = 0;
  const keptAvoir = avoirData.filter(row => {
    if (estVide(row[0])) return false;
    const vu = genererClesRecherche(row[0], "").some(k => watchedKeys.has(k));
    if (vu) removed++;
    return !vu;
  });
  ecrireBloc(sheet, 8, 2, keptAvoir, avoirData.length);
  if (keptAvoir.length > 0) styliserPlageTitres(sheet, 8, DATA_START_ROW, keptAvoir.length, " ❌", 10);
  if (typeof journaliser_ === "function" && (updated > 0 || vusData.length > tailleVus)) {
    journaliser_([{ type: "IMPORT", categorie: NOMS_CATEGORIES.films, detail: `rattrapage Journal : ${vusData.length - tailleVus} ajouté(s), ${updated} note(s) màj`, source: "Journal" }]);
  }
  return { updated: updated, added: vusData.length - tailleVus, removed: removed };
}

/****************************************************************************************
- 5. DESIGN (VERT/ROUGE), TAILLES UNIFORMES & TRI A ➔ Z
 ****************************************************************************************/
function appliquerCouleurNote(cell) {}
function appliquerStyleStatutCellule(cell, defaultSuffix, fontSize) {}
function recolorerToutesLesNotes() { appliquerMiseEnForme(); }

function uniformiserTaillesGrille(sheet, partiel) {
  sheet = sheet || SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;

  const maxCols = Math.min(NB_COLS, sheet.getMaxColumns());
  const maxRows = sheet.getMaxRows();

  if (!partiel && maxRows >= 2) {
    if (typeof sheet.setRowHeightsForced === "function") {
      sheet.setRowHeightsForced(1, 1, HAUTEUR_LIGNE_1);
      sheet.setRowHeightsForced(2, 1, HAUTEUR_LIGNE_2);
    } else {
      sheet.setRowHeight(1, HAUTEUR_LIGNE_1);
      sheet.setRowHeight(2, HAUTEUR_LIGNE_2);
    }
    sheet.getRange(1, 1, 1, maxCols)
      .setFontFamily("Montserrat").setFontSize(11.5).setFontWeight("bold").setVerticalAlignment("middle");
    sheet.getRange(2, 1, 1, maxCols)
      .setFontFamily("Montserrat").setFontSize(10.5).setFontWeight("bold").setVerticalAlignment("middle");
  }

  if (!partiel) {
    const sepCols   = [2, 12, 19, 26, 34, 41];
    const titleCols = [3, 5, 8, 13, 15, 20, 22, 27, 31, 35, 37, 42, 44];
    const noteCols  = [4, 6, 9, 14, 16, 21, 23, 28, 29, 30, 36, 38];
    const statCols  = [10, 11, 17, 18, 24, 25, 32, 33, 39, 40];

    if (maxCols >= 1) sheet.setColumnWidth(1, 240);
    if (maxCols >= JOURNAL_COL_REVIEW) sheet.setColumnWidth(JOURNAL_COL_REVIEW, 240);
    if (maxCols >= 43) sheet.setColumnWidth(43, 130);
    if (maxCols >= 45) sheet.setColumnWidth(45, 160);

    sepCols.forEach(c => { if (c <= maxCols) sheet.setColumnWidth(c, 22); });
    titleCols.forEach(c => { if (c <= maxCols) sheet.setColumnWidth(c, 220); });
    noteCols.forEach(c => { if (c <= maxCols) sheet.setColumnWidth(c, 50); });
    statCols.forEach(c => { if (c <= maxCols) sheet.setColumnWidth(c, 72); });
  }

  const fin = partiel ? Math.min(maxRows, sheet.getLastRow() + 60) : maxRows;
  const n = fin - DATA_START_ROW + 1;
  if (n <= 0) return;

  sheet.getRange(DATA_START_ROW, 1, n, maxCols)
    .setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP)
    .setVerticalAlignment("middle");

  if (typeof sheet.setRowHeightsForced === "function") {
    sheet.setRowHeightsForced(DATA_START_ROW, n, HAUTEUR_LIGNE);
  } else {
    sheet.setRowHeights(DATA_START_ROW, n, HAUTEUR_LIGNE);
  }
}

function uniformiserHauteurs(sheet, partiel) {
  uniformiserTaillesGrille(sheet, partiel);
}

function reparerHauteurs() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  uniformiserTaillesGrille(sheet, false);
  ss.toast(`En-têtes (34/26 px), lignes de données (${HAUTEUR_LIGNE} px) et colonnes uniformisés !`, "Tailles réparées 📐", 5);
}

function remettreEnOrdre() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  avecVerrou(() => {
    trierToutesLesListesAlphabetiquement();
    uniformiserTaillesGrille(sheet, false);
  });
  ss.toast("Toutes les listes sont triées de A à Z et toutes les cases ont la même taille.", "Remise en ordre ✨", 5);
}

function trierToutesLesListesAlphabetiquement() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;

  blocsDepuisConfigs_().forEach(b => {
    const brut = lireBloc(sheet, b.col, b.nb, b.formules);
    if (brut.length === 0) return;

    const nonVides = brut.filter(r => !estVide(r[0]) && typeof r[0] !== "boolean");
    nonVides.sort((a, bRow) => {
      const ta = sanitizeName(a[0]);
      const tb = sanitizeName(bRow[0]);
      return ta.localeCompare(tb, "fr", { sensitivity: "base", numeric: true });
    });

    ecrireBloc(sheet, b.col, b.nb, nonVides, brut.length);
    if (nonVides.length > 0) {
      styliserPlageTitres(sheet, b.col, DATA_START_ROW, nonVides.length, b.suffix, b.size);
    }
  });

  uniformiserTaillesGrille(sheet, false);
  ss.toast("Toutes les listes ont été triées de A à Z proprement.", "Tri terminé 🔤", 4);
}

function appliquerMiseEnForme() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  ss.toast("Application des couleurs (Vert/Rouge) et uniformisation des tailles…", "🎨 Design " + SCRIPT_VERSION, 6);

  const maxRows = sheet.getMaxRows();
  const nRows = Math.max(1, Math.min(maxRows, Math.max(sheet.getLastRow() + 150, 350)) - DATA_START_ROW + 1);
  const bordure = (r) => r.setBorder(true, true, true, true, true, true, "#D8DEE9", SpreadsheetApp.BorderStyle.SOLID);

  ALL_TITLE_COLS.forEach(cfg => {
    const rng = sheet.getRange(DATA_START_ROW, cfg.col, nRows, 1);
    bordure(rng
      .setBackground(null)
      .setFontFamily("Montserrat").setFontSize(cfg.size).setFontWeight("bold")
      .setFontStyle("normal").setFontColor("#0F172A")
      .setHorizontalAlignment("left").setVerticalAlignment("middle"));

    const lastColRow = findLastRow(sheet, cfg.col);
    if (lastColRow >= DATA_START_ROW) {
      const count = lastColRow - DATA_START_ROW + 1;
      normaliserTitres(sheet, cfg.col, DATA_START_ROW, count, cfg.defaultSuffix);
      styliserPlageTitres(sheet, cfg.col, DATA_START_ROW, count, cfg.defaultSuffix, cfg.size);
    }
  });

  ALL_NOTE_COLS.forEach(col => {
    const isSrcNote = CONFIGS.some(c => c.srcNote === col);
    bordure(sheet.getRange(DATA_START_ROW, col, nRows, 1)
      .setNumberFormat(isSrcNote ? "@" : "0.##")
      .setBackground(null).setFontFamily("Montserrat").setFontSize(10).setFontWeight("bold")
      .setFontStyle("normal").setFontColor("#64748B")
      .setHorizontalAlignment("center").setVerticalAlignment("middle"));
  });

  // Mise en forme texte des colonnes Steelbooks (Groupe/Réal & Priorité/Prix)
  if (sheet.getMaxColumns() >= 45) {
    [43, 45].forEach(col => {
      bordure(sheet.getRange(DATA_START_ROW, col, nRows, 1)
        .setNumberFormat("@")
        .setBackground(null).setFontFamily("Montserrat").setFontSize(10).setFontWeight("normal")
        .setFontStyle("normal").setFontColor("#334155")
        .setHorizontalAlignment("left").setVerticalAlignment("middle"));
    });
  }

  bordure(sheet.getRange(DATA_START_ROW, JOURNAL_COL_REVIEW, nRows, 1)
    .setFontFamily("Montserrat").setFontSize(10).setFontStyle("italic")
    .setHorizontalAlignment("left").setVerticalAlignment("middle"));

  reconstruireReglesConditionnelles(sheet);
  uniformiserTaillesGrille(sheet, false);

  PropertiesService.getDocumentProperties().setProperty(DESIGN_FLAG_KEY, "true");
  ss.toast("Couleurs Vert/Rouge appliquées et grille 100 % uniformisée !", "Design " + SCRIPT_VERSION + " ✔️", 6);
}

const MARGE_LIGNES_REGLES = 400;

function reconstruireReglesConditionnelles(sheet) {
  const finPlage = sheet.getMaxRows();
  const nRows = finPlage - DATA_START_ROW + 1;
  const colRange = c => sheet.getRange(DATA_START_ROW, c, nRows, 1);
  const gerees = new Set(ALL_TITLE_COLS.map(t => t.col).concat(ALL_NOTE_COLS, [43, 45]));

  const regles = sheet.getConditionalFormatRules()
    .filter(r => !r.getRanges().some(rg => {
      const c1 = rg.getColumn();
      const c2 = c1 + rg.getNumColumns() - 1;
      for (let c = c1; c <= c2; c++) {
        if (gerees.has(c)) return true;
      }
      return false;
    }));

  ALL_TITLE_COLS.forEach(t => {
    const ref = sheet.getRange(DATA_START_ROW, t.col).getA1Notation();
    ["EN_COURS", "A_VOIR", "VU"].forEach(type => {
      const st = STATUS_STYLES[type];
      regles.push(SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied(`=ISNUMBER(SEARCH("${st.symbole}",${ref}))`)
        .setBackground(st.bg)
        .setFontColor(st.titleFg)
        .setBold(true)
        .setRanges([colRange(t.col)])
        .build());
    });
  });

  const notesRanges = ALL_NOTE_COLS.map(colRange);
  for (let v = 10; v >= 1; v--) {
    const c = RATING_COLORS[v];
    regles.push(SpreadsheetApp.newConditionalFormatRule()
      .whenNumberBetween(v - 0.5, v === 10 ? 10.5 : v + 0.4999)
      .setBackground(c.bg)
      .setFontColor(c.fg)
      .setBold(true)
      .setRanges(notesRanges)
      .build());
  }

  sheet.setConditionalFormatRules(regles);
}

function marquerSelectionEnCours() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getActiveSheet();
  if (!sheet || sheet.getName().trim().toUpperCase() !== LISTES_SHEET_NAME.toUpperCase()) {
    ss.toast(`Va sur l'onglet ${LISTES_SHEET_NAME}.`, "Sélection invalide ⚠️", 4);
    return;
  }
  const sel = sheet.getActiveRange();
  const row0 = Math.max(sel.getRow(), DATA_START_ROW);
  const n = sel.getRow() + sel.getNumRows() - row0;
  let nb = 0;
  const logs = [];
  if (n > 0) {
    for (let c = sel.getColumn(); c < sel.getColumn() + sel.getNumColumns(); c++) {
      const titleCfg = ALL_TITLE_COLS.find(t => t.col === c);
      if (!titleCfg) continue;
      const catNom = typeof categorieDeColonne_ === "function" ? categorieDeColonne_(c) : titleCfg.cat;
      const r = sheet.getRange(row0, c, n, 1);
      const out = r.getDisplayValues().map(([v]) => {
        const clean = sanitizeName(v);
        if (!clean) return [v];
        nb++;
        if (c !== JOURNAL_COL_TITLE) {
          logs.push({ type: "EN_COURS", categorie: catNom, titre: clean, detail: "marqué en cours", source: "Menu" });
        }
        return [clean + " ⏳"];
      });
      r.setValues(out);
      styliserPlageTitres(sheet, c, row0, n, " ⏳", titleCfg.size);
    }
  }
  if (typeof journaliser_ === "function" && logs.length > 0) journaliser_(logs);
  ss.toast(nb ? `${nb} titre(s) marqué(s) En cours ⏳` : "Aucun titre dans la sélection.", "Statut", 3);
}

function categorieDepuisMot(mot) {
  const table = { f: "films", film: "films", films: "films", s: "series", serie: "series", series: "series",
    a: "animes", anime: "animes", animes: "animes", j: "jeux", jeu: "jeux", jeux: "jeux",
    c: "comics", comic: "comics", comics: "comics", sb: "steelbooks", steelbook: "steelbooks", steelbooks: "steelbooks" };
  const key = table[normaliserTexte(mot)];
  return key ? CONFIGS.find(c => c.pairKey === key) : null;
}

function choisirOeuvreAleatoire() {
  if (typeof piocherAvance === "function") { piocherAvance(); return; }
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  const ui = SpreadsheetApp.getUi();
  const rep = ui.prompt("🎲 Piocher une œuvre", "Catégorie (film, série, animé, jeu, comic, steelbook) — laisse vide pour tout :", ui.ButtonSet.OK_CANCEL);
  if (rep.getSelectedButton() !== ui.Button.OK) return;
  const txt = rep.getResponseText().trim();
  const filtre = txt ? categorieDepuisMot(txt) : null;
  if (txt && !filtre) { ui.alert("Catégorie inconnue : essaie film, série, animé, jeu, comic ou steelbook."); return; }

  const snap = lireSnapshot(sheet);
  const candidats = [];
  ALL_TITLE_COLS.forEach(cfg => {
    if (cfg.col === JOURNAL_COL_TITLE) return;
    if (filtre && ![filtre.srcCheck, filtre.dstFilm].includes(cfg.col)) return;
    snap.forEach((r, i) => {
      const v = r[cfg.col - 1];
      if (typeof v === "boolean" || estVide(v)) return;
      const raw = v.toString().trim();
      if (!raw) return;
      const st = detecterStatutTitre(raw, cfg.defaultSuffix);
      if (st.type === "A_VOIR" || st.type === "EN_COURS") {
        candidats.push({ titre: sanitizeName(raw) + st.suffix, categorie: cfg.cat, enCours: st.type === "EN_COURS", ligne: i + DATA_START_ROW, col: cfg.col });
      }
    });
  });
  if (candidats.length === 0) { ui.alert("🎉 Aucune œuvre en attente ou en cours trouvée !"); return; }

  const pick = candidats[Math.floor(Math.random() * candidats.length)];
  ss.setActiveSheet(sheet);
  sheet.setActiveRange(sheet.getRange(pick.ligne, pick.col));
  ui.alert(`🎲 SUGGESTION DU MOMENT\n\n• Titre : ${pick.titre}\n• Liste : ${pick.categorie} (ligne ${pick.ligne})\n• Statut : ${pick.enCours ? "⏳ En cours" : "❌ À découvrir"}\n\n(Parmi ${candidats.length} œuvres)`);
}

function ajoutRapide() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  const ui = SpreadsheetApp.getUi();
  const rep = ui.prompt("➕ Ajout rapide", "Catégorie + titre.\nEx : film Dune 3  |  série Severance  |  animé Frieren  |  jeu Hades  |  comic Saga  |  steelbook Dune", ui.ButtonSet.OK_CANCEL);
  if (rep.getSelectedButton() !== ui.Button.OK) return;
  const txt = rep.getResponseText().trim();
  const sp = txt.indexOf(" ");
  const cfg = sp > 0 ? categorieDepuisMot(txt.slice(0, sp)) : null;
  const titre = cfg ? sanitizeName(txt.slice(sp + 1)) : "";
  if (!titre) { ui.alert("Format attendu : « film Dune 3 », « steelbook Dune »…"); return; }

  const vusExistants = lireBloc(sheet, cfg.dstFilm, 1).map(r => sanitizeName(r[0])).filter(Boolean);
  const avoirExistants = lireBloc(sheet, cfg.srcCheck, 1).map(r => sanitizeName(r[0])).filter(Boolean);
  const tous = vusExistants.concat(avoirExistants);
  const normNouveau = normaliserTexte(titre);
  const proches = tous.filter(t => scorerTitre(normaliserTexte(t), normNouveau) >= 0.85);
  if (proches.length > 0) {
    const ok = ui.alert(
      "Titre très proche déjà présent",
      `« ${titre} » ressemble fortement à :\n• ${proches.slice(0, 5).join("\n• ")}\n\nAjouter quand même dans ${cfg.nom} — À voir ?`,
      ui.ButtonSet.YES_NO
    );
    if (ok !== ui.Button.YES) return;
  }

  const ajoute = avecVerrou(() => {
    const largeur = cfg.srcNote ? 2 : 1;
    const avoir = lireBloc(sheet, cfg.srcCheck, largeur);
    const connus = new Set();
    lireBloc(sheet, cfg.dstFilm, 1).concat(avoir).forEach(r => genererClesRecherche(r[0], "").forEach(k => connus.add(k)));
    if (genererClesRecherche(titre, "").some(k => connus.has(k))) return false;
    const n = avoir.length;
    avoir.push(largeur === 2 ? [titre + " ❌", ""] : [titre + " ❌"]);
    ecrireBloc(sheet, cfg.srcCheck, largeur, avoir, n);
    styliserPlageTitres(sheet, cfg.srcCheck, DATA_START_ROW, avoir.length, " ❌", 10);
    if (typeof journaliser_ === "function") {
      journaliser_([{ type: "AJOUT", categorie: NOMS_CATEGORIES[cfg.pairKey] || cfg.nom, titre: titre, detail: "ajout rapide en À voir", source: "Ajout rapide" }]);
    }
    return true;
  });
  ss.toast(ajoute ? `"${titre}" ajouté dans ${cfg.nom} — À voir.` : `"${titre}" existe déjà (${cfg.nom}).`, ajoute ? "Ajouté ✔️" : "Déjà présent ⚠️", 4);
}

/****************************************************************************************
- 6. STATISTIQUES, TABLEAU DE BORD, AUDIT, BACKUPS, DIAGNOSTIC
 ****************************************************************************************/
function calculerStats(snap) {
  const defs = CONFIGS.filter(cfg => !cfg.isTextMeta).map(cfg => ({
    cfg: cfg,
    nom: NOMS_CATEGORIES[cfg.pairKey] || cfg.nom,
    colVus: cfg.dstFilm, colAvoir: cfg.srcCheck, colN: cfg.dstNote,
    nbN: cfg.hasMatrix ? cfg.matrixEnd - cfg.dstNote + 1 : 1
  }));
  const titres = c => snap.map(r => r[c - 1]).filter(v => !estVide(v) && typeof v !== "boolean").map(String);
  return defs.map(d => {
    const vus = titres(d.colVus), avoir = titres(d.colAvoir);
    const enCours = vus.concat(avoir).filter(t => /⏳/.test(t)).length;
    const nbVus = vus.filter(t => !/⏳/.test(t)).length;
    const nbAvoir = avoir.filter(t => !/⏳/.test(t)).length;
    const total = nbVus + nbAvoir + enCours;
    const notes = [];
    for (let k = 0; k < d.nbN; k++) snap.forEach(r => { const v = r[d.colN - 1 + k]; if (typeof v === "number" && v > 0) notes.push(v); });
    const dist = new Array(10).fill(0);
    notes.forEach(n => { const i = Math.min(10, Math.max(1, Math.round(n))) - 1; dist[i]++; });
    return {
      cfg: d.cfg, nom: d.nom, nbVus: nbVus, enCours: enCours, nbAvoir: nbAvoir, total: total,
      pct: total > 0 ? Math.round(nbVus / total * 100) : 0,
      moy: notes.length ? Math.round(notes.reduce((a, b) => a + b, 0) / notes.length * 100) / 100 : null,
      nbNotes: notes.length, dix: dist[9], dist: dist
    };
  });
}

function afficherAuditComplet() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  const lastSync = PropertiesService.getDocumentProperties().getProperty("LAST_RSS_SYNC") || "Jamais";
  const snap = lireSnapshot(sheet);
  const lignes = [
    "📊 BILAN GLOBAL DE TA MÉDIATHÈQUE",
    `⏱️ Sync Auto : ${isAutoSyncRssActive() ? `Active (toutes les ${RSS_SYNC_EVERY_HOURS} h)` : "Inactive"} | Dernière : ${lastSync}\n`
  ];
  calculerStats(snap).forEach(s => {
    lignes.push(`${s.nom} : ${s.nbVus} ✔️ | ${s.enCours} ⏳ | ${s.nbAvoir} ❌ (${s.pct}% complété)\n   ↳ Moyenne : ${s.moy === null ? "-" : s.moy}/10 (${s.nbNotes} notes, ${s.dix} chef(s)-d'œuvre 10/10)`);
  });
  const sbPos = snap.filter(r => !estVide(r[41])).length;
  const sbAch = snap.filter(r => !estVide(r[43])).length;
  if (sbPos + sbAch > 0) {
    lignes.push(`💿 Steelbooks : ${sbPos} ✔️ possédé(s) | ${sbAch} ❌ à acheter`);
  }
  SpreadsheetApp.getUi().alert(lignes.join("\n\n"));
}

function genererTableauDeBord() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const src = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!src) return;
  const snap = lireSnapshot(src);
  const stats = calculerStats(snap);

  const sh = ss.getSheetByName(DASHBOARD_SHEET_NAME) || ss.insertSheet(DASHBOARD_SHEET_NAME);
  sh.getCharts().forEach(c => sh.removeChart(c));
  sh.clear();
  sh.setHiddenGridlines(true);
  sh.setColumnWidths(1, 9, 120);
  sh.setColumnWidths(2, 5, 180);

  sh.getRange("A1").setValue("📊 TABLEAU DE BORD — MÉDIATHÈQUE").setFontSize(18).setFontWeight("bold").setFontColor("#1B3B48");
  sh.getRange("A2").setValue("Mis à jour le " + Utilities.formatDate(new Date(), FUSEAU, "dd/MM/yyyy HH:mm")).setFontColor("#64748B").setFontStyle("italic");

  const bord = r => r.setBorder(true, true, true, true, true, true, "#D8DEE9", SpreadsheetApp.BorderStyle.SOLID);
  const entete = (row, col, vals) => sh.getRange(row, col, 1, vals.length).setValues([vals])
    .setBackground("#1B3B48").setFontColor("#FFFFFF").setFontWeight("bold").setHorizontalAlignment("center");

  entete(4, 1, ["Catégorie", "Vus ✔️", "En cours ⏳", "À voir ❌", "% complété", "Moyenne /10", "Notes", "10/10"]);
  sh.getRange(5, 1, stats.length, 8).setValues(stats.map(s => [s.nom, s.nbVus, s.enCours, s.nbAvoir, s.pct / 100, s.moy === null ? "" : s.moy, s.nbNotes, s.dix]))
    .setHorizontalAlignment("center");
  sh.getRange(5, 1, stats.length, 1).setHorizontalAlignment("left").setFontWeight("bold");
  sh.getRange(5, 5, stats.length, 1).setNumberFormat("0%");
  sh.getRange(5, 6, stats.length, 1).setNumberFormat("0.00");

  const somme = k => stats.reduce((a, s) => a + s[k], 0);
  const totVus = somme("nbVus"), totEnCours = somme("enCours"), totAvoir = somme("nbAvoir");
  const totAll = totVus + totEnCours + totAvoir;
  const toutesNotes = stats.reduce((a, s) => a + (s.moy || 0) * s.nbNotes, 0);
  const nbNotesTot = somme("nbNotes");
  const ligneTotal = 5 + stats.length;
  sh.getRange(ligneTotal, 1, 1, 8).setValues([[
    "📦 TOTAL", totVus, totEnCours, totAvoir, totAll > 0 ? totVus / totAll : 0,
    nbNotesTot > 0 ? Math.round(toutesNotes / nbNotesTot * 100) / 100 : "", nbNotesTot, somme("dix")
  ]]).setHorizontalAlignment("center").setFontWeight("bold").setBackground("#E2E8F0");
  sh.getRange(ligneTotal, 1).setHorizontalAlignment("left");
  sh.getRange(ligneTotal, 5).setNumberFormat("0%");
  sh.getRange(ligneTotal, 6).setNumberFormat("0.00");
  bord(sh.getRange(4, 1, stats.length + 2, 8));

  entete(12, 1, ["Note"].concat(stats.map(s => s.nom)));
  const dist = [];
  for (let n = 1; n <= 10; n++) dist.push(["Note " + n].concat(stats.map(s => s.dist[n - 1])));
  bord(sh.getRange(13, 1, 10, 6).setValues(dist).setHorizontalAlignment("center"));

  entete(12, 8, ["🏆 Top films", "Note"]);
  const top = snap.map(r => [sanitizeName(r[2]), r[3]]).filter(r => r[0] && typeof r[1] === "number" && r[1] > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10);
  if (top.length) {
    bord(sh.getRange(13, 8, top.length, 2).setValues(top));
    sh.getRange(13, 9, top.length, 1).setHorizontalAlignment("center").setFontWeight("bold");
  }
  sh.setColumnWidth(8, 240);

  const tops = stats.map(s => snap
    .map(r => [sanitizeName(r[s.cfg.dstFilm - 1]), r[s.cfg.dstNote - 1]])
    .filter(r => r[0] && typeof r[1] === "number" && r[1] > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr", { sensitivity: "base" }))
    .slice(0, 5));
  entete(44, 1, ["🏅 Top 5"].concat(stats.map(s => s.nom)));
  const lignesTop = [];
  for (let k = 0; k < 5; k++) {
    lignesTop.push(["#" + (k + 1)].concat(tops.map(t => t[k] ? `${t[k][0]} (${t[k][1]})` : "")));
  }
  bord(sh.getRange(45, 1, 5, stats.length + 1).setValues(lignesTop).setHorizontalAlignment("center"));

  sh.insertChart(sh.newChart().setChartType(Charts.ChartType.BAR)
    .addRange(sh.getRange(4, 1, stats.length + 1, 4)).setNumHeaders(1)
    .setOption("title", "Avancement par catégorie").setOption("isStacked", true)
    .setOption("colors", ["#16A34A", "#F59E0B", "#DC2626"]).setOption("width", 520).setOption("height", 320)
    .setPosition(25, 1, 0, 0).build());
  sh.insertChart(sh.newChart().setChartType(Charts.ChartType.COLUMN)
    .addRange(sh.getRange(12, 1, 11, 6)).setNumHeaders(1)
    .setOption("title", "Distribution des notes").setOption("width", 600).setOption("height", 320)
    .setPosition(25, 5, 40, 0).build());

  if (typeof ajouterSectionsDashboardV14_ === "function") {
    ajouterSectionsDashboardV14_(sh, snap, stats);
  }

  ss.setActiveSheet(sh);
  ss.toast("Tableau de bord généré.", "📊", 4);
}

function creerBackupListes(silent, sansPurge, raison) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  const stamp = Utilities.formatDate(new Date(), FUSEAU, "yyyy-MM-dd_HH'h'mm'm'ss");
  const base = `${PREFIXE_BACKUP_LISTES}${stamp}`;
  let nomLibre = base;
  for (let n = 2; ss.getSheetByName(nomLibre); n++) nomLibre = `${base}_${n}`;

  const copy = sheet.copyTo(ss);
  copy.setName(nomLibre);
  copy.setConditionalFormatRules([]);
  const utile = sheet.getLastRow() + 1;
  if (copy.getMaxRows() > utile) copy.deleteRows(utile + 1, copy.getMaxRows() - utile);
  ss.setActiveSheet(sheet);

  if (raison) {
    try {
      PropertiesService.getDocumentProperties().setProperty("DERNIER_BACKUP", JSON.stringify({
        nom: nomLibre,
        date: Utilities.formatDate(new Date(), FUSEAU, "dd/MM/yyyy HH:mm"),
        raison: raison
      }));
    } catch (e) {}
  }

  if (!sansPurge) purgerBackupsListesAuto();
  if (!silent) ss.toast(`Sauvegarde créée : ${nomLibre}`, "Backup OK 💾", 5);
}

function purgerBackupsListesAuto() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const date = s => (s.getName().match(/\d{4}-\d{2}-\d{2}.*$/) || [""])[0];
  const backups = ss.getSheets().filter(s => s.getName().startsWith(PREFIXE_BACKUP_LISTES)).sort((a, b) => date(a).localeCompare(date(b)));
  backups.slice(0, Math.max(0, backups.length - BACKUPS_LISTES_A_GARDER)).forEach(s => ss.deleteSheet(s));
}

function nettoyerVieuxBackups() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ui = SpreadsheetApp.getUi();
  const backups = ss.getSheets().filter(s => s.getName().startsWith("🗄️ BACKUP_"));
  const date = s => (s.getName().match(/\d{4}-\d{2}-\d{2}.*$/) || [""])[0];
  const toDelete = [true, false].reduce((acc, listes) => {
    const famille = backups.filter(s => s.getName().startsWith(PREFIXE_BACKUP_LISTES) === listes).sort((a, b) => date(a).localeCompare(date(b)));
    return acc.concat(famille.slice(0, Math.max(0, famille.length - BACKUPS_FAMILLE_A_GARDER)));
  }, []);
  if (toDelete.length === 0) { ui.alert(`✅ ${backups.length} backup(s) : rien à supprimer (${BACKUPS_FAMILLE_A_GARDER} max par famille).`); return; }
  const choix = ui.alert(`Supprimer ${toDelete.length} ancien(s) backup(s) ?`, toDelete.map(s => s.getName()).slice(0, 40).join("\n"), ui.ButtonSet.OK_CANCEL);
  if (choix !== ui.Button.OK) return;
  toDelete.forEach(s => ss.deleteSheet(s));
  ui.alert(`🗑️ ${toDelete.length} backup(s) supprimé(s).`);
}

function restaurerDepuisFeuilleBackup_(choisi, raison) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!sheet || !choisi) return;

  creerBackupListes(true, true, raison || "restauration");
  const nbCols = Math.min(NB_COLS, choisi.getMaxColumns(), sheet.getMaxColumns());
  const lastBackup = choisi.getLastRow();
  const nbLignesSheet = Math.max(1, sheet.getMaxRows() - DATA_START_ROW + 1);
  sheet.getRange(DATA_START_ROW, 1, nbLignesSheet, nbCols).clearContent();
  if (lastBackup >= DATA_START_ROW) {
    assurerLignes(sheet, lastBackup);
    choisi.getRange(DATA_START_ROW, 1, lastBackup - DATA_START_ROW + 1, nbCols)
      .copyTo(sheet.getRange(DATA_START_ROW, 1), SpreadsheetApp.CopyPasteType.PASTE_NORMAL, false);
  }
  ALL_TITLE_COLS.forEach(t => {
    const last = findLastRow(sheet, t.col);
    if (last >= DATA_START_ROW) styliserPlageTitres(sheet, t.col, DATA_START_ROW, last - DATA_START_ROW + 1, t.defaultSuffix, t.size);
  });
  purgerBackupsListesAuto();
  if (typeof journaliser_ === "function") {
    journaliser_([{ type: "RESTAURATION", detail: "depuis " + choisi.getName(), source: raison || "Backup" }]);
  }
}

function restaurerBackup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  const ui = SpreadsheetApp.getUi();
  const date = s => (s.getName().match(/\d{4}-\d{2}-\d{2}.*$/) || [""])[0];
  const backups = ss.getSheets().filter(s => s.getName().startsWith(PREFIXE_BACKUP_LISTES))
    .sort((a, b) => date(b).localeCompare(date(a)))
    .slice(0, 15);
  if (backups.length === 0) { ui.alert("Aucun backup de LISTES disponible."); return; }

  const liste = backups.map((s, i) => `${i + 1}. ${date(s)}`).join("\n");
  const rep = ui.prompt("♻️ Restaurer un backup", "Numéro du backup à restaurer :\n\n" + liste, ui.ButtonSet.OK_CANCEL);
  if (rep.getSelectedButton() !== ui.Button.OK) return;
  const n = parseInt(rep.getResponseText().trim(), 10);
  if (isNaN(n) || n < 1 || n > backups.length) { ui.alert("Numéro invalide."); return; }
  const choisi = backups[n - 1];

  const conf = ui.alert("Confirmer la restauration ?",
    `Le contenu de ${LISTES_SHEET_NAME} (lignes ${DATA_START_ROW} et suivantes) sera remplacé par celui de :\n${choisi.getName()}\n\nUn backup de l'état actuel est créé avant.`,
    ui.ButtonSet.OK_CANCEL);
  if (conf !== ui.Button.OK) return;

  avecVerrou(() => restaurerDepuisFeuilleBackup_(choisi, "restauration manuelle"));
  ss.setActiveSheet(sheet);
  ss.toast(`LISTES restaurée depuis ${date(choisi)}.`, "Restauration ♻️", 6);
}

function diagnostic() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  const out = ["🩺 DIAGNOSTIC " + SCRIPT_VERSION + "\n"];
  const ok = (c, msg) => out.push((c ? "✅ " : "⚠️ ") + msg);

  ok(!!sheet, `Onglet ${LISTES_SHEET_NAME}`);
  if (sheet) {
    ok(sheet.getMaxColumns() >= NB_COLS, `${sheet.getMaxColumns()} colonnes (attendu ≥ ${NB_COLS})`);
    let t0 = Date.now();
    const snap = lireSnapshot(sheet);
    out.push(`⏱️ Lecture complète : ${Date.now() - t0} ms (${snap.length} lignes)`);
    const regles = sheet.getConditionalFormatRules().length;
    ok(regles >= 30, `${regles} règle(s) conditionnelle(s)` + (regles < 30 ? " → lance 🎨 Appliquer le design & couleurs" : ""));
    const h = [DATA_START_ROW, DATA_START_ROW + 5, DATA_START_ROW + 10].map(r => sheet.getRowHeight(r));
    ok(h.every(x => x === HAUTEUR_LIGNE), `Hauteurs de lignes (${h.join(", ")} px)` + (h.every(x => x === HAUTEUR_LIGNE) ? "" : " → lance 📐 Réparer les tailles"));
    const prots = sheet.getProtections(SpreadsheetApp.ProtectionType.RANGE).filter(p => p.getDescription().includes("Matrice Jeux"));
    ok(prots.length > 0, `Protection matrice Jeux : ${prots.length > 0 ? "active" : "inactive (🧰 Maintenance ➔ 🛡️ Protéger)"}`);
  }
  ok(!!ss.getSheetByName(ALIAS_SHEET_NAME), `Feuille ${ALIAS_SHEET_NAME}`);
  ok(typeof journaliser_ === "function", "Module Extensions_v14 chargé");
  ok(typeof construireMenuFun_ === "function", "Module Fun_Et_API_v14 chargé");

  const colsAttendues = new Set();
  CONFIGS.forEach(cfg => { colsAttendues.add(cfg.dstFilm); colsAttendues.add(cfg.srcCheck); });
  colsAttendues.add(JOURNAL_COL_TITLE);
  const colsDeclarees = new Set(ALL_TITLE_COLS.map(t => t.col));
  const manquantes = Array.from(colsAttendues).filter(c => !colsDeclarees.has(c));
  const enTrop = Array.from(colsDeclarees).filter(c => !colsAttendues.has(c));
  ok(manquantes.length === 0 && enTrop.length === 0,
    "Cohérence ALL_TITLE_COLS / CONFIGS"
      + (manquantes.length ? ` → colonnes manquantes dans ALL_TITLE_COLS : ${manquantes.join(", ")}` : "")
      + (enTrop.length ? ` → colonnes en trop dans ALL_TITLE_COLS : ${enTrop.join(", ")}` : ""));

  const maxCol = Math.max.apply(null, ALL_TITLE_COLS.map(t => t.col).concat(ALL_NOTE_COLS));
  ok(maxCol <= NB_COLS, `Colonnes gérées ≤ NB_COLS (max ${maxCol} / ${NB_COLS})`);

  const triggers = ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction());
  const nbBackups = ss.getSheets().filter(s => s.getName().startsWith(PREFIXE_BACKUP_LISTES)).length;
  out.push(`ℹ️ Sync RSS auto : ${isAutoSyncRssActive() ? "active" : "inactive"} | Backup auto : ${isAutoBackupActive() ? "actif" : "inactif"} | Backups LISTES : ${nbBackups}`);
  out.push(`ℹ️ Triggers installés : ${triggers.length ? triggers.join(", ") : "aucun"}`);
  SpreadsheetApp.getUi().alert(out.join("\n"));
}

/****************************************************************************************
- 7. DOUBLONS & CONFLITS
 ****************************************************************************************/
function analyserDoublons(sheet) {
  chargerAliasesFeuille();
  const blocs = [], supprimes = [], suspects = [];

  CONFIGS.forEach(cfg => {
    const vusData = lireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, cfg.hasMatrix);
    const lignes = vusData.map((row, i) => ({ row: row, ligne: i + DATA_START_ROW, titre: (row[0] || "").toString().trim() })).filter(x => x.titre);
    const alias = x => BILINGUAL_ALIASES[normaliserTexte(x.titre)] ? 1 : 0;
    const nbNotes = x => x.row.slice(1).filter(v => !estVide(v)).length;
    lignes.sort((a, b) => (nbNotes(b) - nbNotes(a)) || (alias(a) - alias(b)));

    const vus = new Map();
    const gardes = [];
    lignes.forEach(x => {
      const keys = genererClesRecherche(x.titre, "");
      const k = keys.find(key => vus.has(key));
      if (k !== undefined) {
        const garde = vus.get(k);
        if (!cfg.isTextMeta && typeof x.row[1] === "number" && typeof garde.row[1] === "number" && x.row[1] !== garde.row[1]) {
          suspects.push(`• [${cfg.nom}] "${x.titre}" (L${x.ligne}) = ${x.row[1]} et "${garde.titre}" (L${garde.ligne}) = ${garde.row[1]}`);
          gardes.push(x);
          return;
        }
        supprimes.push({ type: "DOUBLON", liste: cfg.nom + " (vus)", titre: x.titre, ligne: x.ligne, garde: garde });
        return;
      }
      keys.forEach(key => vus.set(key, x));
      gardes.push(x);
    });
    gardes.sort((a, b) => a.ligne - b.ligne);
    blocs.push({ col: cfg.dstFilm, largeur: cfg.nbColsVus, lignes: gardes.map(x => x.row), ancien: vusData.length, modifie: gardes.length !== lignes.length });

    const largeur = cfg.srcNote ? 2 : 1;
    const avoirData = lireBloc(sheet, cfg.srcCheck, largeur);
    const dejaAVoir = new Map();
    const restants = [];
    avoirData.forEach((row, i) => {
      const x = { row: row, ligne: i + DATA_START_ROW, titre: (row[0] || "").toString().trim() };
      if (!x.titre) return;
      const keys = genererClesRecherche(x.titre, "");
      const kVu = keys.find(key => vus.has(key));
      const kDup = keys.find(key => dejaAVoir.has(key));
      if (kVu !== undefined || kDup !== undefined) {
        supprimes.push({ type: kVu !== undefined ? "DEJA_VU" : "DOUBLON", liste: cfg.nom + " (à voir)", titre: x.titre, ligne: x.ligne,
          garde: kVu !== undefined ? vus.get(kVu) : dejaAVoir.get(kDup) });
        return;
      }
      keys.forEach(key => dejaAVoir.set(key, x));
      restants.push(row);
    });
    blocs.push({ col: cfg.srcCheck, largeur: largeur, lignes: restants, ancien: avoirData.length,
      modifie: restants.length !== avoirData.filter(r => (r[0] || "").toString().trim()).length });
  });
  return { blocs: blocs, supprimes: supprimes, suspects: suspects };
}

function decrireSuspects(liste) {
  if (liste.length === 0) return "";
  return `\n\n🔎 À vérifier à la main, NON supprimés (${liste.length}) :\n` + liste.slice(0, 15).join("\n");
}

function decrireSuppressions(liste, max) {
  const lignes = liste.slice(0, max).map(s =>
    `• [${s.liste}] "${s.titre}" (L${s.ligne}) ➔ ${s.type === "DEJA_VU" ? "déjà vu" : "doublon de"} "${s.garde.titre}" (L${s.garde.ligne})`);
  if (liste.length > max) lignes.push(`... et ${liste.length - max} autres.`);
  return lignes.join("\n");
}

function SUPPRIMER_TOUS_LES_DOUBLONS_AUTOMATIQUEMENT() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  const ui = SpreadsheetApp.getUi();
  const analyse = analyserDoublons(sheet);
  if (analyse.supprimes.length === 0) { ui.alert("✅ Aucune ligne à supprimer." + decrireSuspects(analyse.suspects)); return; }
  const choix = ui.alert(`Supprimer ${analyse.supprimes.length} ligne(s) ?`,
    decrireSuppressions(analyse.supprimes, 30) + decrireSuspects(analyse.suspects) + "\n\nUn backup sera créé avant.", ui.ButtonSet.OK_CANCEL);
  if (choix !== ui.Button.OK) return;

  const total = avecVerrou(() => {
    creerBackupListes(true, false, "suppression doublons");
    const plan = analyserDoublons(sheet);
    plan.blocs.filter(b => b.modifie).forEach(b => ecrireBloc(sheet, b.col, b.largeur, b.lignes, b.ancien));
    trierToutesLesListesAlphabetiquement();
    if (typeof journaliser_ === "function" && plan.supprimes.length > 0) {
      journaliser_([{ type: "NETTOYAGE", detail: `${plan.supprimes.length} doublon(s)/conflit(s) supprimé(s)`, source: "Maintenance" }]);
    }
    return plan.supprimes.length;
  });
  ss.toast(`${total} doublon(s) et conflit(s) supprimé(s).`, "Nettoyage terminé 🧹", 6);
}

function detecterDoublons() { rapporterSuppressions("DOUBLON", "⚠️ DOUBLONS", "✅ Aucun doublon !"); }
function detecterConflitsVusEtAvoir() { rapporterSuppressions("DEJA_VU", "⚠️ DÉJÀ VUS DANS \"À VOIR\"", "✅ Aucun conflit !"); }

function rapporterSuppressions(type, titre, vide) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  const analyse = analyserDoublons(sheet);
  const liste = analyse.supprimes.filter(s => s.type === type);
  const corps = liste.length ? `${titre} (${liste.length}) :\n\n` + decrireSuppressions(liste, 40) : vide;
  SpreadsheetApp.getUi().alert(corps + (type === "DOUBLON" ? decrireSuspects(analyse.suspects) : ""));
}

function collecterListes_(sheet, snapOpt) {
  const snap = snapOpt || lireSnapshot(sheet);
  const res = [];
  blocsDepuisConfigs_().forEach(b => {
    snap.forEach((r, i) => {
      const val = r[b.col - 1];
      const brut = (val === null || val === undefined ? "" : val).toString().trim();
      if (!brut || typeof val === "boolean") return;
      const titre = sanitizeName(brut);
      if (!titre) return;
      const st = detecterStatutTitre(brut, b.suffix);
      const noteRaw = b.nb > 1 ? r[b.col] : "";
      res.push({
        categorie: NOMS_CATEGORIES[b.cfg.pairKey] || b.cfg.nom, pairKey: b.cfg.pairKey, liste: b.liste,
        titre: titre, statut: st.type,
        note: b.cfg.isTextMeta ? "" : ((typeof noteRaw === "number" && noteRaw > 0) ? noteRaw : ""),
        meta: b.cfg.isTextMeta ? String(noteRaw || "").trim() : "",
        ligne: i + DATA_START_ROW, col: b.col
      });
    });
  });
  return res;
}

function rapportSansNote() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  const sansNote = collecterListes_(sheet).filter(x => x.pairKey !== "steelbooks" && x.liste === "vus" && x.statut === "VU" && x.note === "");
  if (sansNote.length === 0) { SpreadsheetApp.getUi().alert("✅ Tous les titres vus ont une note !"); return; }

  const parCat = {};
  sansNote.forEach(x => (parCat[x.categorie] = parCat[x.categorie] || []).push(x.titre));
  const MAX = 15;
  const corps = Object.keys(parCat).map(cat => {
    const l = parCat[cat];
    return `${cat} (${l.length}) :\n` + l.slice(0, MAX).map(t => "   • " + t).join("\n")
      + (l.length > MAX ? `\n   ... et ${l.length - MAX} autres.` : "");
  }).join("\n\n");
  SpreadsheetApp.getUi().alert(`🔎 ${sansNote.length} titre(s) vu(s) sans note :\n\n` + corps);
}

function rapportInterCategories() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  const index = new Map();
  collecterListes_(sheet).filter(x => x.pairKey !== "steelbooks").forEach(x => {
    const k = normaliserTexte(x.titre);
    if (!k) return;
    if (!index.has(k)) index.set(k, { titre: x.titre, cats: new Map() });
    const e = index.get(k);
    if (!e.cats.has(x.pairKey)) e.cats.set(x.pairKey, x.categorie);
  });
  const conflits = Array.from(index.values()).filter(e => e.cats.size > 1);
  if (conflits.length === 0) { SpreadsheetApp.getUi().alert("✅ Aucun titre présent dans plusieurs catégories."); return; }
  const MAX = 40;
  const lignes = conflits.slice(0, MAX).map(e => `• ${e.titre} ➔ ${Array.from(e.cats.values()).join(" + ")}`);
  SpreadsheetApp.getUi().alert(
    `🔀 ${conflits.length} titre(s) dans plusieurs catégories :\n\n` + lignes.join("\n")
    + (conflits.length > MAX ? `\n... et ${conflits.length - MAX} autres.` : "")
    + "\n\n(Normal pour une œuvre qui existe en film ET en série, par exemple. À toi de juger.)");
}

/****************************************************************************************
- 8. NORMALISATION BILINGUE & UTILITAIRES BAS NIVEAU
 ****************************************************************************************/
function genererClesRecherche(rawTitle, year) {
  chargerAliasesFeuille();
  const memoKey = (rawTitle === null || rawTitle === undefined ? "" : rawTitle.toString()) + "|" + (year || "");
  const enMemoire = _memoCles.get(memoKey);
  if (enMemoire) return enMemoire;

  const keys = new Set();
  const base = normaliserTexte(rawTitle);
  if (!base) return [];
  const an = year ? " " + year.toString().trim() : "";

  keys.add(base);
  if (an) keys.add(base + an);
  if (BILINGUAL_ALIASES[base]) {
    keys.add(BILINGUAL_ALIASES[base]);
    if (an) keys.add(BILINGUAL_ALIASES[base] + an);
  }
  (ALIASES_INVERSES[base] || []).forEach(fr => keys.add(fr));

  const sansParentheses = normaliserTexte(rawTitle.toString().replace(/\([^)]*\)/g, " "));
  if (sansParentheses && !/\b(19\d\d|20\d\d|66|ancien|live action)\b/i.test(rawTitle)) {
    keys.add(sansParentheses);
    if (BILINGUAL_ALIASES[sansParentheses]) keys.add(BILINGUAL_ALIASES[sansParentheses]);
  }
  const res = Array.from(keys);
  if (_memoCles.size > 20000) _memoCles.clear();
  _memoCles.set(memoKey, res);
  return res;
}

function sanitizeName(value) {
  return (value || "").toString().replace(CLEAN_REGEX, "").replace(/\s+/g, " ").trim();
}

function normaliserTexte(texte) {
  if (!texte) return "";
  const brut = texte.toString();
  let r = _memoNorm.get(brut);
  if (r !== undefined) return r;
  r = brut.toLowerCase()
    .replace(/œ/g, "oe").replace(/æ/g, "ae").replace(/ß/g, "ss")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC")
    .replace(/([a-z])\$([a-z])/g, "$1s$2")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ").trim();
  if (_memoNorm.size > 20000) _memoNorm.clear();
  _memoNorm.set(brut, r);
  return r;
}

const estVide = v => v === "" || v === null || v === undefined;

function copyMatrix(sheet, targetRow, cfg) {
  if (!cfg || targetRow === cfg.matrixSourceRow) return;
  const width = cfg.matrixEnd - cfg.matrixStart + 1;
  const modele = sheet.getRange(cfg.matrixSourceRow, cfg.matrixStart, 1, width);
  const cible = sheet.getRange(targetRow, cfg.matrixStart, 1, width);
  modele.copyTo(cible, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
  const formules = modele.getFormulasR1C1()[0];
  formules.forEach((formule, i) => {
    const cell = sheet.getRange(targetRow, cfg.matrixStart + i);
    if (formule) cell.setFormulaR1C1(formule); else cell.clearContent();
  });
}

function lireSnapshot(sheet) {
  const last = sheet.getLastRow();
  if (last < DATA_START_ROW) return [];
  return sheet.getRange(DATA_START_ROW, 1, last - DATA_START_ROW + 1, Math.min(NB_COLS, sheet.getMaxColumns())).getValues();
}

function lireBloc(sheet, col, largeur, avecFormules) {
  const last = sheet.getLastRow();
  if (last < DATA_START_ROW) return [];
  const range = sheet.getRange(DATA_START_ROW, col, last - DATA_START_ROW + 1, largeur);
  const vals = range.getValues();
  let n = vals.length;
  while (n > 0 && estVide(vals[n - 1][0])) n--;
  if (n === 0) return [];
  if (!avecFormules) return vals.slice(0, n);
  const f = range.getFormulasR1C1();
  return vals.slice(0, n).map((r, i) => r.map((v, j) => (j > 0 && f[i][j]) ? { f: f[i][j] } : v));
}

function ecrireBloc(sheet, col, largeur, lignes, ancienNb) {
  if (lignes.length > 0) {
    assurerLignes(sheet, DATA_START_ROW + lignes.length - 1);
    const formules = [];
    const vals = lignes.map((r, i) => {
      const out = new Array(largeur).fill("");
      for (let j = 0; j < largeur; j++) {
        const v = r[j];
        if (v !== null && typeof v === "object" && typeof v.f === "string") formules.push({ i: i, j: j, f: v.f });
        else if (v !== undefined) out[j] = v;
      }
      return out;
    });
    sheet.getRange(DATA_START_ROW, col, lignes.length, largeur).setValues(vals);

    formules.sort((a, b) => a.j - b.j || a.i - b.i);
    let k = 0;
    while (k < formules.length) {
      let e = k;
      while (e + 1 < formules.length && formules[e + 1].j === formules[k].j &&
             formules[e + 1].i === formules[e].i + 1 && formules[e + 1].f === formules[k].f) e++;
      sheet.getRange(DATA_START_ROW + formules[k].i, col + formules[k].j, e - k + 1, 1).setFormulaR1C1(formules[k].f);
      k = e + 1;
    }
  }
  if (ancienNb > lignes.length) {
    sheet.getRange(DATA_START_ROW + lignes.length, col, ancienNb - lignes.length, largeur).clearContent();
  }
}

function findLastRow(sheet, col) {
  return DATA_START_ROW - 1 + lireBloc(sheet, col, 1).length;
}

function findFirstEmptyRow(sheet, col) {
  const bloc = lireBloc(sheet, col, 1);
  const i = bloc.findIndex(r => estVide(r[0]));
  return DATA_START_ROW + (i === -1 ? bloc.length : i);
}

function assurerLignes(sheet, derniereLigne) {
  const max = sheet.getMaxRows();
  if (derniereLigne > max) sheet.insertRowsAfter(max, derniereLigne - max);
}

function avecVerrou(action) {
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) throw new Error("Une autre synchronisation est déjà en cours.");
  try {
    return action();
  } finally {
    try { uniformiserTaillesGrille(null, true); } catch (e) { console.warn("Tailles : " + e.message); }
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

function indexParCles(clesLignes, titre, year) {
  const cibles = new Set(genererClesRecherche(titre, year));
  const exacte = year ? normaliserTexte(titre) + " " + year : "";
  let i = exacte ? clesLignes.findIndex(k => k.includes(exacte)) : -1;
  if (i === -1) i = clesLignes.findIndex(k => k.some(x => cibles.has(x)));
  return i;
}

function trouverLigneTitre(sheet, col, titre, year) {
  const cles = lireBloc(sheet, col, 1).map(r => genererClesRecherche(r[0], ""));
  const i = indexParCles(cles, titre, year);
  return i === -1 ? 0 : i + DATA_START_ROW;
}

function mettreAJourCalendrier(noms) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const calSheet = [CALENDAR_SHEET_NAME].concat(CALENDAR_SHEET_FALLBACKS).map(n => ss.getSheetByName(n)).find(Boolean);
  if (!calSheet || typeof _indexerGrille_ !== "function") return;

  const cibles = new Set((Array.isArray(noms) ? noms : [noms]).map(normaliserTexte).filter(Boolean));
  if (cibles.size === 0) return;

  const fullData = calSheet.getDataRange().getValues();
  const index = _indexerGrille_(fullData);
  let modifie = false;

  anneeLoop:
  for (const annee of YEARS) {
    for (let m = 0; m < 12; m++) {
      const info = index.mois[`${annee}_${m}`];
      if (!info || info.ligneData === -1) continue;
      const rStart = info.ligneData - 1, cStart = info.colDebut - 1;
      for (let r = 0; r < info.nbLignesData; r++) {
        if (!fullData[rStart + r]) continue;
        const titre = normaliserTexte(fullData[rStart + r][cStart + OFF_TITRE]);
        if (cibles.has(titre)) {
          calSheet.getRange(info.ligneData + r, info.colDebut + OFF_STATUT).setValue("✔️");
          cibles.delete(titre);
          modifie = true;
          if (cibles.size === 0) break anneeLoop;
        }
      }
    }
  }

  if (modifie) {
    try { _rafraichirCompteursRapide_(calSheet); } catch (e) {}
    try { mettreEnValeurProchaineSortie(); } catch (e) {}
    try { _invaliderCacheJSON_(); } catch (e) {}
  }
}

/****************************************************************************************
- 9. EXPLORATEUR (Index.html), EXPORT, NOTES VIDES, RAPPORT JOURNAL, ALIAS
 ****************************************************************************************/
function ouvrirRechercheSaga() {
  try {
    const html = HtmlService.createHtmlOutputFromFile("Index").setTitle("🎬 Explorateur Médiathèque").setWidth(360)
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
    SpreadsheetApp.getUi().showSidebar(html);
  } catch (e) {
    SpreadsheetApp.getUi().alert("Fichier 'Index.html' introuvable dans Apps Script.");
  }
}

function chercherDonneesSaga(query, categorieFiltre, toutes) {
  if (!query) return [];
  const rechercheNorm = normaliserTexte(query);
  if (!rechercheNorm) return [];
  const feuille = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  if (!feuille) return [];
  const snap = lireSnapshot(feuille);
  if (snap.length === 0) return [];

  const sections = [
    { key: "films_vus",           nom: "🎬 Films Vus",           col: 3,  nbCols: 2, type: "VU" },
    { key: "films_avoir",         nom: "🎬 Films À Voir",        col: 8,  nbCols: 2, type: "A_VOIR" },
    { key: "series_vues",         nom: "📺 Séries Vues",         col: 13, nbCols: 2, type: "VU" },
    { key: "series_avoir",        nom: "📺 Séries À Voir",       col: 15, nbCols: 2, type: "A_VOIR" },
    { key: "animes_vus",          nom: "✨ Animés Vus",          col: 20, nbCols: 2, type: "VU" },
    { key: "animes_avoir",        nom: "✨ Animés À Voir",       col: 22, nbCols: 2, type: "A_VOIR" },
    { key: "jeux_finis",          nom: "🎮 Jeux Terminés",       col: 27, nbCols: 4, type: "VU" },
    { key: "jeux_afaire",         nom: "🎮 Jeux À Faire",        col: 31, nbCols: 1, type: "A_VOIR" },
    { key: "comics_lus",          nom: "📚 Comics Lus",          col: 35, nbCols: 2, type: "VU" },
    { key: "comics_alire",        nom: "📚 Comics À Lire",       col: 37, nbCols: 2, type: "A_VOIR" },
    { key: "steelbooks_possedes", nom: "💿 Steelbooks Possédés", col: 42, nbCols: 2, type: "VU" },
    { key: "steelbooks_acheter",  nom: "💿 Steelbooks À Acheter",col: 44, nbCols: 2, type: "A_VOIR" }
  ];
  const resultats = [];
  (categorieFiltre ? sections.filter(s => s.key === categorieFiltre) : sections).forEach(cat => {
    snap.forEach((ligne, i) => {
      const titreRaw = (ligne[cat.col - 1] || "").toString().trim();
      const titreNorm = normaliserTexte(titreRaw);
      if (!titreNorm) return;
      const score = scorerTitre(titreNorm, rechercheNorm);
      if (score < 0.45) return;

      const autres = ligne.slice(cat.col, cat.col - 1 + cat.nbCols);
      const notes = autres.map(v => (v !== null && v !== undefined) ? v.toString().trim() : "").filter(v => v !== "" && v.toLowerCase() !== "x" && v !== "-");
      resultats.push({
        titre: titreRaw, titrePropre: sanitizeName(titreRaw), ligne: i + DATA_START_ROW, colonne: cat.col,
        cle:cat.key, categorieNom: cat.nom, statut: /⏳/.test(titreRaw) ? "EN_COURS" : cat.type,
        notePrincipale: (autres[0] !== undefined && autres[0] !== "") ? autres[0].toString().trim() : "x",
        notesSaga: notes, score: score
      });
    });
  });
  return resultats.sort((a, b) => b.score - a.score).slice(0, toutes?resultats.length:25);
}

function scorerTitre(titreNorm, rechercheNorm) {
  if (titreNorm === rechercheNorm) return 1.0;
  if (titreNorm.startsWith(rechercheNorm)) return 0.95;
  if (titreNorm.includes(rechercheNorm)) return 0.85;
  const motsRecherche = rechercheNorm.split(/\s+/), motsTitre = titreNorm.split(/\s+/);
  let corresp = 0;
  for (const mr of motsRecherche) {
    if (motsTitre.some(mt => (mr.length >= 3 ? mt.includes(mr) : mt === mr) || (mr.length >= 4 && levenshtein(mr, mt) <= 1))) corresp++;
  }
  if (corresp === motsRecherche.length) return 0.75;
  const maxLen = Math.max(titreNorm.length, rechercheNorm.length);
  const sim = (maxLen - levenshtein(titreNorm, rechercheNorm)) / maxLen;
  return sim >= 0.65 ? 0.5 + sim * 0.3 : 0;
}

function selectionnerLigne(ligne, col) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const feuille = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!feuille) return false;
  ss.setActiveSheet(feuille);
  feuille.setActiveRange(feuille.getRange(ligne, col || 3));
  return true;
}

function levenshtein(s1, s2) {
  if (s1.length < s2.length) { const t = s1; s1 = s2; s2 = t; }
  const len2 = s2.length;
  let prev = Array.from({ length: len2 + 1 }, (_, i) => i);
  let curr = new Array(len2 + 1);
  for (let i = 0; i < s1.length; i++) {
    curr[0] = i + 1;
    for (let j = 0; j < len2; j++) {
      const cost = s1[i] === s2[j] ? 0 : 1;
      curr[j + 1] = Math.min(curr[j] + 1, prev[j + 1] + 1, prev[j] + cost);
    }
    const tmp = prev; prev = curr; curr = tmp;
  }
  return prev[len2];
}

function ouvrirExport() {
  const html = HtmlService.createHtmlOutput(`
    <style>${DIALOG_CSS} select{padding:6px 10px;border-radius:6px;border:1px solid #CBD5E1;font-family:inherit;font-size:12.5px}</style>
    <div class="card">
      <h3>📤 Exporter mes listes</h3>
      <p>Génère une copie de toutes tes listes (Films, Séries, Animés, Jeux, Comics, Steelbooks) avec statut et note/info.</p>
      <select id="fmt">
        <option value="json" selected>JSON</option>
        <option value="csv">CSV (séparateur ;)</option>
      </select>
      <div class="btns">
        <button class="sim" id="b1" onclick="gen()">⚙️ Générer</button>
        <button class="run" id="b2" onclick="telecharger()" disabled>⬇️ Télécharger</button>
      </div>
    </div>
    <pre id="box">Prêt. Choisis un format puis clique sur Générer.</pre>
    <script>
      let _txt = "", _fmt = "json";
      function gen() {
        _fmt = document.getElementById('fmt').value;
        const box = document.getElementById('box');
        document.getElementById('b1').disabled = true;
        document.getElementById('b2').disabled = true;
        box.textContent = "⏳ Génération...";
        google.script.run
          .withSuccessHandler(function (t) {
            _txt = t;
            box.textContent = "✅ " + t.length + " caractères générés. Aperçu :\\n\\n" + t.slice(0, 2500) + (t.length > 2500 ? "\\n..." : "");
            document.getElementById('b1').disabled = false;
            document.getElementById('b2').disabled = false;
          })
          .withFailureHandler(function (e) {
            box.textContent = "❌ Erreur : " + e.message;
            document.getElementById('b1').disabled = false;
          })
          .genererExport(_fmt);
      }
      function telecharger() {
        const blob = new Blob([_txt], { type: 'text/plain;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'mediatheque-export.' + _fmt;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    </script>`).setWidth(560).setHeight(520);
  SpreadsheetApp.getUi().showModalDialog(html, "Export des listes");
}

function genererExport(format) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) throw new Error(`Onglet "${LISTES_SHEET_NAME}" introuvable.`);
  const lignes = collecterListes_(sheet);
  const stamp = Utilities.formatDate(new Date(), FUSEAU, "yyyy-MM-dd HH:mm");

  if (format === "csv") {
    const esc = v => {
      const s = (v === null || v === undefined ? "" : v).toString();
      return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const libelle = { VU: "vu", EN_COURS: "en cours", A_VOIR: "à voir" };
    return ["categorie;liste;statut;titre;note"].concat(
      lignes.map(x => [x.categorie, x.liste, libelle[x.statut], x.titre, x.note !== "" ? x.note : x.meta].map(esc).join(";"))
    ).join("\n");
  }
  return JSON.stringify({
    exporteLe: stamp, version: SCRIPT_VERSION, total: lignes.length,
    listes: lignes.map(x => ({ categorie: x.categorie, liste: x.liste, statut: x.statut, titre: x.titre, note: x.note === "" ? (x.meta || null) : x.note }))
  }, null, 2);
}

function nettoyerNotesVides() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  const ui = SpreadsheetApp.getUi();
  const choix = ui.alert("Nettoyer les notes vides ?",
    "Les \"x\" et les notes à 0 deviennent des cellules vides (formules intactes).\n\nUn backup est créé avant.", ui.ButtonSet.OK_CANCEL);
  if (choix !== ui.Button.OK) return;

  const total = avecVerrou(() => {
    creerBackupListes(true, false, "nettoyage notes vides");
    const last = sheet.getLastRow();
    if (last < DATA_START_ROW) return 0;
    const n = last - DATA_START_ROW + 1;
    let modifies = 0;
    ALL_NOTE_COLS.forEach(col => {
      const range = sheet.getRange(DATA_START_ROW, col, n, 1);
      const valeurs = range.getValues(), formules = range.getFormulas();
      let change = false;
      const sortie = valeurs.map((r, i) => {
        if (formules[i][0]) return [formules[i][0]];
        const v = r[0];
        if ((typeof v === "string" && v.trim().toLowerCase() === "x") || (typeof v === "number" && v <= 0)) { change = true; modifies++; return [""]; }
        return [v];
      });
      if (change) range.setValues(sortie);
    });
    return modifies;
  });
  ss.toast(`${total} cellule(s) de note vidée(s).`, "Nettoyage terminé 🧼", 6);
}

function rapportJournalNonRattache() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  const vusKeys = new Set();
  lireBloc(sheet, 3, 1).forEach(r => genererClesRecherche(r[0], "").forEach(k => vusKeys.add(k)));
  const manquants = new Set();
  lireBloc(sheet, JOURNAL_COL_TITLE, 1).forEach(r => {
    const titre = sanitizeName(r[0]);
    if (titre && !genererClesRecherche(titre, "").some(k => vusKeys.has(k))) manquants.add(titre);
  });
  const liste = Array.from(manquants);
  SpreadsheetApp.getUi().alert(liste.length === 0
    ? "✅ Tous les titres du Journal sont rattachés à FILMS — VUS."
    : `📝 ${liste.length} titre(s) du Journal sans correspondance dans FILMS — VUS :\n\n` + liste.slice(0, 40).map(t => "• " + t).join("\n") +
      `\n\nSolution : ajoute une ligne dans la feuille "${ALIAS_SHEET_NAME}", ou écris "Titre (année)" dans FILMS — VUS.`);
}

function ouvrirFeuilleAlias() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let feuille = ss.getSheetByName(ALIAS_SHEET_NAME);
  if (!feuille) {
    feuille = ss.insertSheet(ALIAS_SHEET_NAME);
    feuille.getRange(1, 1, 1, 2).setValues([["Titre dans ton Sheet (FR)", "Titre sur Letterboxd (EN)"]])
      .setFontWeight("bold").setBackground("#1B3B48").setFontColor("#FFFFFF");
    const lignes = Object.entries(BILINGUAL_ALIASES_DEFAUT).map(([fr, en]) => [fr, en]);
    feuille.getRange(2, 1, lignes.length, 2).setValues(lignes);
    feuille.setFrozenRows(1);
    feuille.setColumnWidths(1, 2, 320);
    ss.toast("Feuille ALIAS créée avec le dictionnaire par défaut. Ajoute tes lignes en dessous.", "Alias 🔗", 6);
  }
  ss.setActiveSheet(feuille);
}

/****************************************************************************************
- 10. IMPORT DE SÉRIES DEPUIS SERIALIZD CSV OU JSON (AVEC NOTES & SIMULATION)
 ****************************************************************************************/
function ouvrirImportSeriesJSON() { ouvrirImportSeries(); }

function ouvrirImportSeries() {
  const html = HtmlService.createHtmlOutput(`
    <style>
      ${DIALOG_CSS}
      select { padding: 4px 8px; border-radius: 6px; border: 1px solid #CBD5E1; font-size: 12px; font-family: inherit; max-width: 240px; }
      .row-opt { display: flex; justify-content: space-between; align-items: center; margin: 7px 0; font-size: 12.5px; gap: 8px; }
      textarea { height: 78px; }
    </style>
    <div class="card">
      <h3>📺 Importer des séries (Serializd CSV / JSON)</h3>
      <p>Sélectionne ton fichier <b>serializd-export.csv</b> (ou un fichier <b>.json</b>) :</p>
      <input type="file" id="seriesFile" accept=".csv,.json,text/csv,application/json" style="width:100%;font-size:12px;margin-bottom:8px" onchange="chargerFichier(this)">
      <textarea id="rawText" placeholder="Ou colle directement le contenu CSV / JSON ici..."></textarea>
    </div>
    <div class="card">
      <label class="opt"><input type="checkbox" id="optUpdateRatings" checked> <b>Mettre à jour les notes</b> des titres déjà présents</label>
      <label class="opt"><input type="checkbox" id="optAddMissing" checked> <b>Ajouter les nouvelles séries</b> absentes du Sheet</label>
      <label class="opt"><input type="checkbox" id="optCleanAvoir" checked> <b>Retirer de « SÉRIES — À VOIR »</b> celles marquées vues</label>
      <label class="opt"><input type="checkbox" id="optSyncAnimes" checked> <b>Mettre à jour dans « ANIMÉS »</b> si déjà classé en animé</label>
      <label class="opt"><input type="checkbox" id="optIncludeWatchlist" checked> <b>Importer la watchlist</b> dans « SÉRIES — À VOIR »</label>
      <label class="opt"><input type="checkbox" id="optBackupFirst" checked> <b>Backup automatique</b> avant écriture</label>
      <div class="row-opt">
        <span><b>Notes par saison (si pas de note série) :</b></span>
        <select id="optSeasonFallback">
          <option value="avg" selected>Moyenne arrondie des saisons</option>
          <option value="latest">Dernière saison notée</option>
          <option value="none">Ignorer les notes de saisons</option>
        </select>
      </div>
      <div class="row-opt">
        <span><b>Épisodes vus sans note :</b></span>
        <select id="optWatchOnly">
          <option value="vu" selected>Séries Vues (✔️)</option>
          <option value="encours">En cours (⏳)</option>
        </select>
      </div>
      <div class="row-opt">
        <span><b>Échelle des notes :</b></span>
        <select id="optScale">
          <option value="10" selected>Sur 10 (défaut Serializd)</option>
          <option value="5">Sur 5 (converti ×2 ➔ /10)</option>
        </select>
      </div>
      <div class="btns">
        <button class="sim" id="b1" onclick="go(true)">🔍 Simuler</button>
        <button class="run" id="b2" onclick="go(false)">🚀 Appliquer</button>
      </div>
    </div>
    <pre id="box">Prêt. Sélectionne serializd-export.csv ci-dessus.</pre>
    <script>
      let _loadedFileName = "";
      async function chargerFichier(input) {
        if (!input.files || !input.files.length) return;
        const f = input.files[0];
        _loadedFileName = f.name;
        document.getElementById('rawText').value = await f.text();
        document.getElementById('box').textContent = "📄 Fichier chargé : " + f.name + ". Clique sur Simuler ou Appliquer.";
      }
      function go(dry) {
        const txt = document.getElementById('rawText').value.trim();
        const box = document.getElementById('box');
        if (!txt) { box.textContent = "⚠️ Sélectionne serializd-export.csv ou colle du texte."; return; }
        document.getElementById('b1').disabled = document.getElementById('b2').disabled = true;
        box.textContent = dry ? "⏳ Simulation en cours..." : "⏳ Importation en cours...";
        const g = id => document.getElementById(id).checked;
        const options = {
          dryRun: dry,
          fileName: _loadedFileName,
          updateRatings: g('optUpdateRatings'),
          addMissing: g('optAddMissing'),
          cleanAvoir: g('optCleanAvoir'),
          syncAnimes: g('optSyncAnimes'),
          includeWatchlist: g('optIncludeWatchlist'),
          backupFirst: g('optBackupFirst'),
          seasonFallback: document.getElementById('optSeasonFallback').value,
          watchOnlyStatus: document.getElementById('optWatchOnly').value,
          scale: document.getElementById('optScale').value,
          defaultDest: "auto"
        };
        const fin = () => { document.getElementById('b1').disabled = document.getElementById('b2').disabled = false; };
        google.script.run
          .withSuccessHandler(r => { box.textContent = r; fin(); })
          .withFailureHandler(e => { box.textContent = "❌ Erreur : " + e.message; fin(); })
          .traiterImportSeries(txt, options);
      }
    </script>`).setWidth(620).setHeight(720);
  SpreadsheetApp.getUi().showModalDialog(html, "Import Séries (Serializd CSV / JSON)");
}

function traiterImportSeries(rawText, options) {
  if (options && options.dryRun) return synchroniserSeriesImport(rawText, options);
  return avecVerrou(() => synchroniserSeriesImport(rawText, options || {}));
}

function synchroniserSeriesImport(rawText, options) {
  const trim = (rawText || "").replace(/^\uFEFF/, "").trim();
  const estJSON = trim.startsWith("{") || trim.startsWith("[");
  const entrees = estJSON
    ? parserEntreesSeriesJSON(trim, options)
    : parserEntreesSeriesCSV(trim, options);

  if (entrees.length === 0) {
    return "⚠️ Aucune série exploitable trouvée dans ce fichier.";
  }

  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return `⚠️ Onglet "${LISTES_SHEET_NAME}" introuvable.`;

  const cfgSeries = CONFIGS.find(c => c.pairKey === "series");
  const cfgAnimes = CONFIGS.find(c => c.pairKey === "animes");
  if (!options.dryRun && options.backupFirst) creerBackupListes(true, false, "import séries");

  const chargerListe = (col, defaultSuf) => lireBloc(sheet, col, 2).filter(r => !estVide(r[0])).map(r => {
    const brut = r[0].toString().trim();
    return {
      titre: sanitizeName(brut),
      suffix: detecterStatutTitre(brut, defaultSuf).suffix,
      note: r[1],
      keys: genererClesRecherche(brut, "")
    };
  });

  const vusSeries   = chargerListe(cfgSeries.dstFilm, " " + CHECK_MARK);
  const avoirSeries = chargerListe(cfgSeries.srcCheck, " ❌");
  const vusAnimes   = chargerListe(cfgAnimes.dstFilm, " " + CHECK_MARK);
  const avoirAnimes = chargerListe(cfgAnimes.srcCheck, " ❌");

  const ancienNbSeriesVus   = lireBloc(sheet, cfgSeries.dstFilm, 2).length;
  const ancienNbSeriesAvoir = lireBloc(sheet, cfgSeries.srcCheck, 2).length;
  const ancienNbAnimesVus   = lireBloc(sheet, cfgAnimes.dstFilm, 2).length;
  const ancienNbAnimesAvoir = lireBloc(sheet, cfgAnimes.srcCheck, 2).length;

  const clesEntree = (titre, year) => {
    const kSet = new Set(genererClesRecherche(titre, year));
    const sansMarvel = titre.replace(/^marvel'?s\s+/i, "").trim();
    if (sansMarvel && sansMarvel !== titre) {
      genererClesRecherche(sansMarvel, year).forEach(k => kSet.add(k));
    }
    return Array.from(kSet);
  };

  const notesMaj = [];
  const ajoutsVus = [];
  const ajoutsAvoir = [];
  const deplacesVersVus = [];
  const animesMaj = [];
  const ignores = [];
  const logs = [];
  const titresCalendrier = [];
  let animesModifies = false;

  entrees.forEach(item => {
    const itemKeys = clesEntree(item.titre, item.year);
    const titrePropre = item.titre;

    if (options.syncAnimes) {
      const idxAnimeVu = vusAnimes.findIndex(v => v.keys.some(k => itemKeys.includes(k)));
      const idxAnimeAv = avoirAnimes.findIndex(a => a.keys.some(k => itemKeys.includes(k)));
      if (idxAnimeVu !== -1 || idxAnimeAv !== -1) {
        const cible = idxAnimeVu !== -1 ? vusAnimes[idxAnimeVu] : avoirAnimes[idxAnimeAv];
        if (options.updateRatings && noteAutorisee_(item, cible)) {
          animesMaj.push(`${cible.titre} (Animés) : ${cible.note === "" ? "vide" : cible.note} ➔ ${item.note}/10`);
          logs.push({ type: "NOTE", categorie: NOMS_CATEGORIES.animes, titre: cible.titre, note: item.note, detail: `${cible.note === "" ? "vide" : cible.note} ➔ ${item.note}`, source: "Import Séries" });
          cible.note = item.note;
          animesModifies = true;
        } else {
          ignores.push(`${cible.titre} (déjà dans Animés)`);
        }
        return;
      }
    }

    const idxVu = vusSeries.findIndex(v => v.keys.some(k => itemKeys.includes(k)));
    const idxAv = avoirSeries.findIndex(a => a.keys.some(k => itemKeys.includes(k)));

    if (idxVu !== -1) {
      const cible = vusSeries[idxVu];
      if (item.statut === "EN_COURS" && cible.suffix !== " ⏳") cible.suffix = " ⏳";
      if (options.updateRatings && noteAutorisee_(item, cible)) {
        notesMaj.push(`${cible.titre} (Vues) : ${cible.note === "" ? "vide" : cible.note} ➔ ${item.note}/10`);
        logs.push({ type: "NOTE", categorie: NOMS_CATEGORIES.series, titre: cible.titre, note: item.note, detail: `${cible.note === "" ? "vide" : cible.note} ➔ ${item.note}`, source: "Import Séries" });
        cible.note = item.note;
      } else {
        ignores.push(cible.titre);
      }
      return;
    }

    if (idxAv !== -1) {
      const cible = avoirSeries[idxAv];
      if (item.statut === "VU") {
        const noteFinale = (item.note !== "" && noteAutorisee_(item, cible)) ? item.note : cible.note;
        vusSeries.push({
          titre: cible.titre,
          suffix: " " + CHECK_MARK,
          note: noteFinale,
          keys: cible.keys
        });
        deplacesVersVus.push(`${cible.titre}${noteFinale !== "" ? ` (${noteFinale}/10)` : ""}`);
        titresCalendrier.push(cible.titre);
        logs.push({ type: "AJOUT", categorie: NOMS_CATEGORIES.series, titre: cible.titre, note: noteFinale, detail: "déplacé de À voir vers Vues (import)", source: "Import Séries" });
        if (options.cleanAvoir) avoirSeries.splice(idxAv, 1);
      } else {
        if (item.statut === "EN_COURS" && cible.suffix !== " ⏳") cible.suffix = " ⏳";
        if (options.updateRatings && noteAutorisee_(item, cible)) {
          notesMaj.push(`${cible.titre} (À voir) : ${cible.note === "" ? "vide" : cible.note} ➔ ${item.note}/10`);
          logs.push({ type: "NOTE", categorie: NOMS_CATEGORIES.series, titre: cible.titre, note: item.note, detail: `${cible.note === "" ? "vide" : cible.note} ➔ ${item.note}`, source: "Import Séries" });
          cible.note = item.note;
        } else {
          ignores.push(cible.titre);
        }
      }
      return;
    }

    if (!options.addMissing) {
      ignores.push(titrePropre);
      return;
    }
    if (item.statut === "A_VOIR" && options.includeWatchlist === false) {
      ignores.push(`${titrePropre} (watchlist ignorée)`);
      return;
    }

    if (item.statut === "VU") {
      vusSeries.push({
        titre: titrePropre,
        suffix: " " + CHECK_MARK,
        note: item.note,
        keys: clesEntree(titrePropre, item.year)
      });
      ajoutsVus.push(`${titrePropre}${item.note !== "" ? ` (${item.note}/10)` : ""}`);
      titresCalendrier.push(titrePropre);
      logs.push({ type: "AJOUT", categorie: NOMS_CATEGORIES.series, titre: titrePropre, note: item.note, detail: "ajouté en Vues (import)", source: "Import Séries" });
    } else {
      const suffix = item.statut === "EN_COURS" ? " ⏳" : " ❌";
      avoirSeries.push({
        titre: titrePropre,
        suffix: suffix,
        note: item.note,
        keys: clesEntree(titrePropre, item.year)
      });
      ajoutsAvoir.push(`${titrePropre}${suffix}${item.note !== "" ? ` (${item.note}/10)` : ""}`);
      logs.push({ type: "AJOUT", categorie: NOMS_CATEGORIES.series, titre: titrePropre, note: item.note, detail: "ajouté en À voir (import)", source: "Import Séries" });
    }
  });

  if (!options.dryRun) {
    const outVus = vusSeries.map(r => [r.titre + r.suffix, r.note]);
    ecrireBloc(sheet, cfgSeries.dstFilm, 2, outVus, ancienNbSeriesVus);
    if (outVus.length > 0) styliserPlageTitres(sheet, cfgSeries.dstFilm, DATA_START_ROW, outVus.length, " " + CHECK_MARK, 10);

    const outAvoir = avoirSeries.map(r => [r.titre + r.suffix, r.note]);
    ecrireBloc(sheet, cfgSeries.srcCheck, 2, outAvoir, ancienNbSeriesAvoir);
    if (outAvoir.length > 0) styliserPlageTitres(sheet, cfgSeries.srcCheck, DATA_START_ROW, outAvoir.length, " ❌", 10);

    if (animesModifies) {
      const outAnimesVus = vusAnimes.map(r => [r.titre + r.suffix, r.note]);
      ecrireBloc(sheet, cfgAnimes.dstFilm, 2, outAnimesVus, ancienNbAnimesVus);
      if (outAnimesVus.length > 0) styliserPlageTitres(sheet, cfgAnimes.dstFilm, DATA_START_ROW, outAnimesVus.length, " " + CHECK_MARK, 10);

      const outAnimesAv = avoirAnimes.map(r => [r.titre + r.suffix, r.note]);
      ecrireBloc(sheet, cfgAnimes.srcCheck, 2, outAnimesAv, ancienNbAnimesAvoir);
      if (outAnimesAv.length > 0) styliserPlageTitres(sheet, cfgAnimes.srcCheck, DATA_START_ROW, outAnimesAv.length, " ❌", 10);
    }

    if (typeof journaliser_ === "function" && logs.length > 0) journaliser_(logs);
    if (titresCalendrier.length > 0) {
      try { mettreAJourCalendrier(titresCalendrier); } catch (e) {}
    }
  }

  const rapport = [
    options.dryRun ? "🔍 [SIMULATION — AUCUNE MODIFICATION ÉCRITE]" : "✅ [IMPORT SÉRIES APPLIQUÉ]",
    `📦 ${entrees.length} œuvre(s) distincte(s) lue(s) (${estJSON ? "JSON" : "CSV Serializd"})`,
    `📊 Total ${options.dryRun ? "prévu " : ""}— Séries Vues : ${vusSeries.length} | Séries À Voir : ${avoirSeries.length}`
  ];
  const section = (titre, liste, max) => {
    if (liste.length === 0) return;
    rapport.push(`\n${titre} (${liste.length}) :`);
    liste.slice(0, max || liste.length).forEach(x => rapport.push("   • " + x));
    if (max && liste.length > max) rapport.push(`   ... et ${liste.length - max} autres.`);
  };

  section("🔄 Notes mises à jour (Séries)", notesMaj);
  section("✨ Notes mises à jour (Animés)", animesMaj);
  section("➕ Ajoutées dans SÉRIES — VUES", ajoutsVus, 60);
  section("🎯 Déplacées de À VOIR ➔ SÉRIES — VUES", deplacesVersVus, 60);
  section("📥 Ajoutées dans SÉRIES — À VOIR / EN COURS", ajoutsAvoir, 60);
  section("⏭️ Déjà à jour / ignorées", ignores, 30);
  return rapport.join("\n");
}

function noteAutorisee_(item, cible) {
  if (item.note === "" || cible.note === item.note) return false;
  if (item.noteSource === "saison" && typeof cible.note === "number" && cible.note > 0) return false;
  return true;
}

function parserEntreesSeriesCSV(csvText, options) {
  const rows = Utilities.parseCsv(csvText);
  if (!rows || rows.length < 2) throw new Error("Fichier CSV vide ou illisible.");

  const headers = rows[0].map(h => h.toString().trim().toLowerCase());
  const col = name => headers.indexOf(name);

  const idxType      = col("type");
  const idxMediaType = col("media_type");
  const idxTmdb      = col("tmdb_id");
  const idxTitle     = col("title") !== -1 ? col("title") : col("name");
  const idxYear      = col("year");
  const idxSeason    = col("season");
  const idxWatchedAt = col("watched_at");
  const idxRating    = col("rating");

  if (idxTitle === -1) throw new Error("Colonne 'title' introuvable dans le CSV.");

  const groupes = new Map();
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const title = sanitizeName(r[idxTitle] || "");
    if (!title) continue;

    const tmdb = idxTmdb !== -1 ? (r[idxTmdb] || "").toString().trim() : "";
    const yearRaw = idxYear !== -1 ? (r[idxYear] || "").toString().trim() : "";
    const year = yearRaw.match(/\b(19|20)\d\d\b/)?.[0] || "";
    const cle = tmdb ? "tmdb:" + tmdb : normaliserTexte(title) + "|" + year;

    if (!groupes.has(cle)) {
      groupes.set(cle, {
        titre: title,
        year: year,
        showRatings: [],
        seasonRatings: new Map(),
        hasWatch: false,
        hasWatchlist: false
      });
    }
    const g = groupes.get(cle);
    if (!g.year && year) g.year = year;

    const type      = idxType !== -1 ? (r[idxType] || "").toString().trim().toLowerCase() : "";
    const mediaType = idxMediaType !== -1 ? (r[idxMediaType] || "").toString().trim().toLowerCase() : "";
    const watchedAt = idxWatchedAt !== -1 ? (r[idxWatchedAt] || "").toString().trim() : "";
    const season    = idxSeason !== -1 ? (r[idxSeason] || "").toString().trim() : "";
    const note      = idxRating !== -1 ? extraireNoteSeriesImport(r[idxRating], options.scale || "10") : "";

    if (type === "watchlist") {
      g.hasWatchlist = true;
    } else if (type === "watch") {
      g.hasWatch = true;
    } else if (type === "rating" && note !== "") {
      if (mediaType === "show" || !mediaType) {
        g.showRatings.push({ note: note, date: watchedAt });
      } else if (mediaType === "season") {
        const sKey = season || String(g.seasonRatings.size + 1);
        const prev = g.seasonRatings.get(sKey);
        if (!prev || watchedAt >= prev.date) {
          g.seasonRatings.set(sKey, { note: note, date: watchedAt, seasonNum: parseFloat(season) || 0 });
        }
      }
    }
  }

  const seasonMode = options.seasonFallback || "avg";
  const watchOnlyStatus = options.watchOnlyStatus === "encours" ? "EN_COURS" : "VU";
  const resultat = [];

  groupes.forEach(g => {
    let note = "";
    let noteSource = "";
    if (g.showRatings.length > 0) {
      g.showRatings.sort((a, b) => a.date.localeCompare(b.date));
      note = g.showRatings[g.showRatings.length - 1].note;
      noteSource = "show";
    } else if (seasonMode !== "none" && g.seasonRatings.size > 0) {
      const saisons = Array.from(g.seasonRatings.values());
      if (seasonMode === "latest") {
        saisons.sort((a, b) => (a.seasonNum - b.seasonNum) || a.date.localeCompare(b.date));
        note = saisons[saisons.length - 1].note;
      } else {
        const somme = saisons.reduce((acc, s) => acc + s.note, 0);
        note = Math.round(somme / saisons.length);
      }
      noteSource = "saison";
    }

    let statut;
    if (note !== "") {
      statut = "VU";
    } else if (g.hasWatch) {
      statut = watchOnlyStatus;
    } else if (g.hasWatchlist) {
      statut = "A_VOIR";
    } else {
      statut = "VU";
    }

    resultat.push({ titre: g.titre, year: g.year, note: note, noteSource: noteSource, statut: statut });
  });

  return resultat;
}

function parserEntreesSeriesJSON(jsonText, options) {
  let data;
  try {
    data = JSON.parse(jsonText);
  } catch (e) {
    throw new Error("JSON invalide : " + e.message);
  }

  if (data && !Array.isArray(data) && typeof data === "object") {
    const cleListe = ["series", "shows", "items", "data", "results", "watched", "ratings", "list", "liste"]
      .find(k => Array.isArray(data[k]));
    if (cleListe) {
      data = data[cleListe];
    } else {
      data = Object.entries(data).map(([k, v]) => {
        if (v !== null && typeof v === "object") return Object.assign({ titre: k }, v);
        return { titre: k, note: v };
      });
    }
  }

  if (!Array.isArray(data)) {
    throw new Error("Structure JSON non reconnue.");
  }

  const dedup = new Map();
  data.forEach(raw => {
    if (!raw) return;
    if (typeof raw === "string") {
      const t = sanitizeName(raw);
      if (!t) return;
      dedup.set(normaliserTexte(t), { titre: t, year: "", note: "", statut: determinerStatutSeriesImport(raw, "", options.defaultDest) });
      return;
    }
    if (typeof raw !== "object") return;

    const sousObjet = (raw.show && typeof raw.show === "object") ? raw.show
                    : (raw.series && typeof raw.series === "object") ? raw.series
                    : (raw.media && typeof raw.media === "object") ? raw.media : null;

    const rawTitre = raw.titre ?? raw.title ?? raw.name ?? raw.nom ?? raw.serie ?? raw.series_name
                  ?? (sousObjet ? (sousObjet.title ?? sousObjet.name ?? sousObjet.titre) : "");
    const titre = sanitizeName(rawTitre);
    if (!titre) return;

    const rawYear = raw.year ?? raw.annee ?? (sousObjet ? (sousObjet.year ?? sousObjet.annee) : "");
    const year = rawYear ? String(rawYear).match(/\b(19|20)\d\d\b/)?.[0] || "" : "";

    const rawNote = raw.note ?? raw.rating ?? raw.score ?? raw.rate ?? raw.mark ?? raw.user_rating ?? raw.my_rating ?? "";
    const note = extraireNoteSeriesImport(rawNote, options.scale || "10");

    const rawStatut = raw.statut ?? raw.status ?? raw.state ?? raw.watched ?? raw.vu ?? raw.categorie ?? rawTitre ?? "";
    const statut = determinerStatutSeriesImport(rawStatut, note, options.defaultDest || "auto");

    const cle = normaliserTexte(titre) + "|" + year;
    const existant = dedup.get(cle);
    if (!existant || (note !== "" && existant.note === "") || statut === "VU") {
      dedup.set(cle, { titre: titre, year: year, note: note, statut: statut });
    }
  });

  return Array.from(dedup.values());
}

function extraireNoteSeriesImport(rawNote, echelle) {
  if (rawNote === null || rawNote === undefined || rawNote === "" || typeof rawNote === "boolean") return "";
  let val = NaN;
  let mult = echelle === "5" ? 2 : 1;

  if (typeof rawNote === "number") {
    val = rawNote;
  } else {
    const str = String(rawNote).trim().replace(",", ".");
    const slash = str.match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
    if (slash) {
      val = parseFloat(slash[1]);
      const base = parseFloat(slash[2]);
      if (base > 0) mult = 10 / base;
    } else {
      val = parseFloat(str);
    }
  }

  if (isNaN(val) || val <= 0) return "";
  const note10 = Math.round(val * mult * 10) / 10;
  return Math.min(10, Math.max(1, note10));
}

function determinerStatutSeriesImport(rawStatut, note, defaultDest) {
  if (rawStatut === true) return "VU";
  const s = normaliserTexte(String(rawStatut || ""));
  if (/\b(en cours|watching|current|in progress|pause|paused)\b/.test(s) || /⏳/.test(String(rawStatut))) {
    return "EN_COURS";
  }
  if (/\b(a voir|watchlist|plan to watch|to watch|planned|wishlist|non vu)\b/.test(s) || /❌/.test(String(rawStatut))) {
    return "A_VOIR";
  }
  if (/\b(vu|vus|vue|vues|watched|completed|termine|terminee|fini|finie|seen)\b/.test(s) || VU_SYMBOL_REGEX.test(String(rawStatut))) {
    return "VU";
  }
  if (defaultDest === "vus") return "VU";
  if (defaultDest === "avoir") return "A_VOIR";
  return note !== "" ? "VU" : "A_VOIR";
}

function chercherDonneesExplorateur(query,cat) {
  _exigerContexteTableur();
  const [famille,etat]=String(cat||"").split("_");
  const prefix={Films:"films",Series:"series",Animes:"animes",Jeux:"jeux"}[famille];
  const liste=chercherDonneesSaga(query,"",true);
  return liste.filter(e=>(!prefix||e.cle.startsWith(prefix+"_"))&&
    (!etat || (etat==="Vus")===(e.statut==="VU"))).slice(0,60).map(e=>({
    titre:e.titre,categorie:e.categorieNom,statut:e.statut==="VU"?"✔️":e.statut==="EN_COURS"?"⏳":"❌",
    annee:"LISTES",ligne:e.ligne,colonne:e.colonne,dateAff:e.notePrincipale==="x"?"":"Note "+e.notePrincipale,plateforme:e.statut==="EN_COURS"?"En cours":""
  }));
}


// ─── Outils de la médiathèque ───
/****************************************************************************************
 * EXTENSIONS v14 — À COLLER DANS UN SECOND FICHIER APPS SCRIPT (ex. "Extensions_v14.gs")
 * Dépend du script principal mediatheque_v14.gs (même projet, même portée globale).
 *
 *  1. 🗂️ Journal des modifications + dates de visionnage (feuille HISTORIQUE)
 *  2. 🎯 Objectifs annuels + 📅 Rétrospective d'une année
 *  3. 📋 Import / ajout multiple (liste, CSV) avec détection des quasi-doublons
 *  4. ☁️ Sauvegarde JSON sur Google Drive (+ restauration)
 *  6. ✨ AniList (animés) · 🎮 Steam (jeux) · import générique pour tout le reste
 *  7. 🧬 Enrichissement TMDB (genre, durée, plateformes FR, note publique)
 *  8. ⚖️ Mes notes vs note publique TMDB (Letterboxd n'a pas d'API publique)
 *  9. 🎲 Pioche avec filtres et mémoire
 * 10. ✉️ Résumé hebdomadaire par mail
 * 11. 🛡️ Protection (avertissement) de la matrice de formules des Jeux
 * 12. 📊 Tableau de bord enrichi (objectifs, mois, camembert, genres, décennies)
 * 13. ↩️ Revenir au dernier backup (avant la dernière opération de masse)
 ****************************************************************************************/

const HISTORIQUE_SHEET_NAME  = "🗂️ HISTORIQUE";
const INFOS_SHEET_NAME       = "🧬 INFOS";
const HISTORIQUE_COLS        = ["Date", "Type", "Catégorie", "Titre", "Note", "Détail", "Source"];
const HISTORIQUE_MAX_LIGNES  = 20000;
const HISTORIQUE_LOT_MAX     = 300;
const INFOS_COLS             = ["Clé", "Catégorie", "Titre", "TMDB id", "Type", "Année", "Genres", "Durée (min)", "Plateformes FR", "Note TMDB /10", "Votes", "Mis à jour"];
const DRIVE_DOSSIER_NOM      = "Médiathèque — Backups";
const DRIVE_BACKUPS_A_GARDER = 30;
const EN_COURS_SEUIL_JOURS   = 60;
const TMDB_LOT_MAX           = 120;
const PIOCHE_MEMOIRE_MAX     = 40;
const IMPORT_LOT_MAX_LIGNES  = 400;

/****************************************************************************************
 * A. OUTILS COMMUNS
 ****************************************************************************************/
function proteger_(s) {
  const t = (s === null || s === undefined) ? "" : String(s);
  return /^[=+\-@]/.test(t) ? "· " + t : t;
}

function dateDepuisIso_(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return new Date();
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
}

function anneeDe_(d) { return Number(Utilities.formatDate(d, FUSEAU, "yyyy")); }
function moisDe_(d)  { return Utilities.formatDate(d, FUSEAU, "yyyy-MM"); }

function categorieDeColonne_(col) {
  const cfg = CONFIGS.find(c => c.dstFilm === col || c.srcCheck === col);
  if (cfg) return NOMS_CATEGORIES[cfg.pairKey] || cfg.nom;
  return col === JOURNAL_COL_TITLE ? "📝 Journal" : "";
}

function obtenirOuCreerFeuille_(nom, entetes, largeurs) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let f = ss.getSheetByName(nom);
  if (f) return f;
  const actif = ss.getActiveSheet();
  f = ss.insertSheet(nom);
  f.getRange(1, 1, 1, entetes.length).setValues([entetes])
    .setFontWeight("bold").setBackground("#1B3B48").setFontColor("#FFFFFF");
  f.setFrozenRows(1);
  (largeurs || []).forEach((w, i) => f.setColumnWidth(i + 1, w));
  try { if (actif) ss.setActiveSheet(actif); } catch (e) {}
  return f;
}

function afficherRapport_(titre, texte) {
  const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const html = HtmlService.createHtmlOutput(
    `<style>${DIALOG_CSS} pre{max-height:430px}</style><div class="card"><h3>${esc(titre)}</h3></div><pre>${esc(texte)}</pre>`
  ).setWidth(620).setHeight(560);
  SpreadsheetApp.getUi().showModalDialog(html, titre);
}

function ajouterSection_(out, titre, liste, max) {
  if (!liste || liste.length === 0) return;
  out.push(`\n${titre} (${liste.length}) :`);
  liste.slice(0, max || liste.length).forEach(x => out.push("   • " + x));
  if (max && liste.length > max) out.push(`   ... et ${liste.length - max} autres.`);
}

/****************************************************************************************
 * 1. JOURNAL DES MODIFICATIONS & DATES DE VISIONNAGE
 ****************************************************************************************/
/** entrees : [{ date?, type, categorie?, titre?, note?, detail?, source? }]
 *  Types : VU (visionnage daté), AJOUT, NOTE, EN_COURS, IMPORT, RESTAURATION, ... */
function journaliser_(entrees) {
  if (!entrees || entrees.length === 0) return;
  try {
    const f = obtenirOuCreerFeuille_(HISTORIQUE_SHEET_NAME, HISTORIQUE_COLS, [140, 110, 130, 280, 60, 320, 160]);
    let lot = entrees.slice(0, HISTORIQUE_LOT_MAX);
    if (entrees.length > HISTORIQUE_LOT_MAX) {
      lot = lot.concat([{ type: "IMPORT", detail: `${entrees.length - HISTORIQUE_LOT_MAX} entrée(s) supplémentaire(s) non détaillée(s)`, source: entrees[0].source }]);
    }
    const lignes = lot.map(e => [
      e.date || new Date(), e.type || "", proteger_(e.categorie), proteger_(e.titre),
      (e.note === undefined || e.note === null) ? "" : e.note, proteger_(e.detail), proteger_(e.source)
    ]);
    const debut = Math.max(f.getLastRow(), 1) + 1;
    assurerLignes(f, debut + lignes.length - 1);
    f.getRange(debut, 1, lignes.length, HISTORIQUE_COLS.length).setValues(lignes);
    f.getRange(debut, 1, lignes.length, 1).setNumberFormat("yyyy-mm-dd hh:mm");
    if (f.getLastRow() > HISTORIQUE_MAX_LIGNES) f.deleteRows(2, f.getLastRow() - HISTORIQUE_MAX_LIGNES);
  } catch (e) {
    console.warn("Journal : " + e.message);
  }
}

function lireHistorique_() {
  const f = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HISTORIQUE_SHEET_NAME);
  if (!f || f.getLastRow() < 2) return [];
  return f.getRange(2, 1, f.getLastRow() - 1, HISTORIQUE_COLS.length).getValues().map(r => ({
    date: r[0] instanceof Date ? r[0] : (r[0] ? new Date(r[0]) : null),
    type: r[1], categorie: r[2], titre: r[3], note: r[4], detail: r[5], source: r[6]
  }));
}

/** Retire la dernière ligne "VU" d'un titre (utilisé quand un déplacement est annulé). */
function retirerDernierVuLog_(categorie, titre) {
  try {
    const f = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HISTORIQUE_SHEET_NAME);
    if (!f || f.getLastRow() < 2) return;
    const vals = f.getRange(2, 1, f.getLastRow() - 1, 4).getValues();
    const cible = normaliserTexte(titre);
    for (let i = vals.length - 1; i >= 0; i--) {
      if (vals[i][1] === "VU" && vals[i][2] === categorie && normaliserTexte(vals[i][3]) === cible) {
        f.deleteRow(i + 2);
        return;
      }
    }
  } catch (e) { console.warn("Journal (retrait) : " + e.message); }
}

function ouvrirHistorique() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const f = ss.getSheetByName(HISTORIQUE_SHEET_NAME);
  if (!f) { ss.toast("Le journal est encore vide : il se remplit dès qu'un titre passe en « Vu », qu'une note change ou qu'un import est appliqué.", "Journal 🗂️", 7); return; }
  ss.setActiveSheet(f);
}

/****************************************************************************************
 * 2. OBJECTIFS ANNUELS & RÉTROSPECTIVE
 ****************************************************************************************/
function lireObjectifs_() {
  try { return JSON.parse(PropertiesService.getDocumentProperties().getProperty("OBJECTIFS") || "{}"); }
  catch (e) { return {}; }
}

function definirObjectifs() {
  const ui = SpreadsheetApp.getUi();
  const actuels = lireObjectifs_();
  const resume = CONFIGS.map(c => `${c.pairKey}=${actuels[c.pairKey] || 0}`).join(", ");
  const rep = ui.prompt("🎯 Objectifs annuels",
    "Nombre d'œuvres à terminer par an, par catégorie (0 = pas d'objectif).\nFormat : films=100, series=20, animes=10, jeux=12, comics=12\n\nActuel : " + resume,
    ui.ButtonSet.OK_CANCEL);
  if (rep.getSelectedButton() !== ui.Button.OK) return;
  const obj = Object.assign({}, actuels);
  rep.getResponseText().split(/[,;\n]+/).forEach(part => {
    const m = part.split("=");
    if (m.length !== 2) return;
    const cfg = categorieDepuisMot(m[0].trim());
    const v = parseInt(m[1].trim(), 10);
    if (cfg && !isNaN(v) && v >= 0) obj[cfg.pairKey] = v;
  });
  PropertiesService.getDocumentProperties().setProperty("OBJECTIFS", JSON.stringify(obj));
  SpreadsheetApp.getActiveSpreadsheet().toast("Objectifs enregistrés. Régénère le tableau de bord pour les voir.", "Objectifs 🎯", 5);
}

function afficherRetrospective() {
  const ui = SpreadsheetApp.getUi();
  const rep = ui.prompt("📅 Rétrospective", "Année (ex. 2026) — vide = année en cours :", ui.ButtonSet.OK_CANCEL);
  if (rep.getSelectedButton() !== ui.Button.OK) return;
  const annee = parseInt(rep.getResponseText().trim(), 10) || anneeDe_(new Date());
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;

  const histo = lireHistorique_().filter(h => h.type === "VU" && h.date && anneeDe_(h.date) === annee);
  if (histo.length === 0) {
    ui.alert(`Aucun visionnage daté en ${annee}.\n\nL'historique démarre avec la v14 : il se remplit quand un titre passe en « Vu » ou via la synchro RSS Letterboxd.`);
    return;
  }
  const notesCourantes = new Map();
  collecterListes_(sheet).forEach(x => { if (x.note !== "") notesCourantes.set(x.categorie + "|" + normaliserTexte(x.titre), x.note); });

  const parCat = {}, parMois = {};
  histo.forEach(h => {
    parCat[h.categorie] = (parCat[h.categorie] || 0) + 1;
    const m = moisDe_(h.date);
    parMois[m] = (parMois[m] || 0) + 1;
  });
  const meilleurMois = Object.keys(parMois).sort((a, b) => parMois[b] - parMois[a])[0];
  const notes = histo.map(h => ({
    titre: h.titre, cat: h.categorie,
    note: typeof h.note === "number" ? h.note : notesCourantes.get(h.categorie + "|" + normaliserTexte(h.titre))
  })).filter(x => typeof x.note === "number").sort((a, b) => b.note - a.note);
  const moy = notes.length ? Math.round(notes.reduce((s, x) => s + x.note, 0) / notes.length * 100) / 100 : null;

  const lignes = [`📅 RÉTROSPECTIVE ${annee}`, "", `Total : ${histo.length} œuvre(s) terminée(s)`, ""];
  Object.keys(parCat).forEach(c => lignes.push(`${c} : ${parCat[c]}`));
  lignes.push("", `Mois le plus actif : ${meilleurMois} (${parMois[meilleurMois]})`);
  lignes.push(`Note moyenne : ${moy === null ? "-" : moy + "/10"} (${notes.length} noté(s))`);
  if (notes.length) {
    lignes.push("", "🏆 Mieux notés :");
    notes.slice(0, 5).forEach(x => lignes.push(`   • ${x.titre} (${x.cat}) — ${x.note}/10`));
    lignes.push("", "👎 Moins bien notés :");
    notes.slice(-3).reverse().forEach(x => lignes.push(`   • ${x.titre} (${x.cat}) — ${x.note}/10`));
  }
  afficherRapport_("Rétrospective " + annee, lignes.join("\n"));
}

/** Titres « en cours » depuis plus de EN_COURS_SEUIL_JOURS jours. Les titres dont la date
 *  est inconnue sont datés d'aujourd'hui pour être suivis à partir de maintenant. */
function rapportEnCoursTrainants() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  const dernier = new Map();
  lireHistorique_().filter(h => h.type === "EN_COURS" && h.date).forEach(h => {
    const k = h.categorie + "|" + normaliserTexte(h.titre);
    if (!dernier.has(k) || dernier.get(k) < h.date) dernier.set(k, h.date);
  });
  const maintenant = Date.now();
  const trainants = [], inconnus = [], encours = [];
  collecterListes_(sheet).filter(x => x.statut === "EN_COURS").forEach(x => {
    encours.push(x);
    const d = dernier.get(x.categorie + "|" + normaliserTexte(x.titre));
    if (!d) { inconnus.push(x); return; }
    const jours = Math.floor((maintenant - d.getTime()) / 86400000);
    if (jours >= EN_COURS_SEUIL_JOURS) trainants.push({ x: x, jours: jours });
  });
  if (inconnus.length) {
    journaliser_(inconnus.map(x => ({ type: "EN_COURS", categorie: x.categorie, titre: x.titre, detail: "date inconnue : suivi démarré", source: "Rapport" })));
  }
  const out = [`⏳ ${encours.length} titre(s) en cours au total.`];
  trainants.sort((a, b) => b.jours - a.jours);
  ajouterSection_(out, `🐌 En cours depuis plus de ${EN_COURS_SEUIL_JOURS} jours`, trainants.map(t => `${t.x.titre} (${t.x.categorie}) — ${t.jours} j`), 40);
  if (inconnus.length) out.push(`\nℹ️ ${inconnus.length} titre(s) sans date connue : ils sont suivis à partir d'aujourd'hui.`);
  if (trainants.length === 0) out.push("\n✅ Rien ne traîne.");
  afficherRapport_("Titres en cours", out.join("\n"));
}

/****************************************************************************************
 * 3. IMPORT / AJOUT MULTIPLE (liste collée, CSV) — moteur partagé avec AniList & Steam
 ****************************************************************************************/
function ouvrirImportLot() {
  const options = CONFIGS.map(c => `<option value="${c.pairKey}">${NOMS_CATEGORIES[c.pairKey] || c.nom}</option>`).join("");
  const html = HtmlService.createHtmlOutput(`
    <style>${DIALOG_CSS}
      select { padding: 4px 8px; border-radius: 6px; border: 1px solid #CBD5E1; font-size: 12px; font-family: inherit; }
      .row-opt { display: flex; align-items: center; gap: 8px; margin: 7px 0; font-size: 12.5px; }
      textarea { height: 150px; }
    </style>
    <div class="card">
      <h3>📋 Import / ajout multiple</h3>
      <p>Une œuvre par ligne : <code>Titre ; note ; statut</code> (note et statut facultatifs : vu, en cours, à voir).
      Préfixe possible : <code>jeu: Hades ; 9</code>. Un CSV avec en-tête (title, rating, status, year) est aussi accepté.</p>
      <div class="row-opt"><b>Catégorie par défaut :</b> <select id="cat">${options}</select></div>
      <input type="file" id="f" accept=".csv,.txt" style="width:100%;font-size:12px;margin-bottom:8px" onchange="charger(this)">
      <textarea id="t" placeholder="Dune 3&#10;Severance ; 9 ; vu&#10;jeu: Hades ; 10"></textarea>
    </div>
    <div class="card">
      <label class="opt"><input type="checkbox" id="optUpdate" checked> <b>Mettre à jour les notes</b> des titres déjà présents</label>
      <label class="opt"><input type="checkbox" id="optAdd" checked> <b>Ajouter</b> les titres absents</label>
      <label class="opt"><input type="checkbox" id="optForce"> <b>Forcer</b> l'ajout des quasi-doublons (sinon ils sont signalés et ignorés)</label>
      <label class="opt"><input type="checkbox" id="optBackup" checked> <b>Backup automatique</b> avant écriture</label>
      <div class="btns">
        <button class="sim" id="b1" onclick="go(true)">🔍 Simuler</button>
        <button class="run" id="b2" onclick="go(false)">🚀 Appliquer</button>
      </div>
    </div>
    <pre id="box">Prêt.</pre>
    <script>
      async function charger(input) {
        if (!input.files || !input.files.length) return;
        document.getElementById('t').value = await input.files[0].text();
        document.getElementById('box').textContent = "📄 Fichier chargé : " + input.files[0].name;
      }
      function go(dry) {
        const txt = document.getElementById('t').value.trim();
        const box = document.getElementById('box');
        if (!txt) { box.textContent = "⚠️ Colle une liste ou choisis un fichier."; return; }
        document.getElementById('b1').disabled = document.getElementById('b2').disabled = true;
        box.textContent = dry ? "⏳ Simulation..." : "⏳ Import...";
        const g = id => document.getElementById(id).checked;
        const options = { dryRun: dry, pairKey: document.getElementById('cat').value, updateRatings: g('optUpdate'),
          addMissing: g('optAdd'), forcer: g('optForce'), backupFirst: g('optBackup') };
        const fin = () => { document.getElementById('b1').disabled = document.getElementById('b2').disabled = false; };
        google.script.run
          .withSuccessHandler(r => { box.textContent = r; fin(); })
          .withFailureHandler(e => { box.textContent = "❌ Erreur : " + e.message; fin(); })
          .traiterImportLot(txt, options);
      }
    </script>`).setWidth(620).setHeight(700);
  SpreadsheetApp.getUi().showModalDialog(html, "Import / ajout multiple");
}

function traiterImportLot(texte, options) {
  const defaut = CONFIGS.find(c => c.pairKey === options.pairKey);
  if (!defaut) return "⚠️ Catégorie inconnue.";
  const entrees = parserLignesLot_(texte, defaut);
  if (entrees.length === 0) return "⚠️ Aucune ligne exploitable.";
  if (entrees.length > IMPORT_LOT_MAX_LIGNES) return `⚠️ ${entrees.length} lignes : maximum ${IMPORT_LOT_MAX_LIGNES} par import. Découpe ton fichier.`;
  if (options.dryRun) return executerImportEntrees_(entrees, options, "Import en lot");
  return avecVerrou(() => executerImportEntrees_(entrees, options, "Import en lot"));
}

function parserLignesLot_(texte, defaut) {
  const brut = (texte || "").replace(/^\uFEFF/, "").trim();
  if (!brut) return [];
  const lignes = brut.split(/\r?\n/);
  const premier = lignes[0].toLowerCase();
  const entrees = [];

  const csvAvecEntete = premier.indexOf(",") !== -1 && premier.indexOf(";") === -1 && /\b(title|name|titre)\b/.test(premier);
  if (csvAvecEntete) {
    const rows = Utilities.parseCsv(brut);
    const h = rows[0].map(x => x.toString().trim().toLowerCase());
    const col = noms => { for (const n of noms) { const i = h.indexOf(n); if (i !== -1) return i; } return -1; };
    const iT = col(["title", "name", "titre"]), iN = col(["rating", "note", "score", "my rating"]);
    const iS = col(["status", "statut", "state"]), iY = col(["year", "annee", "année"]);
    rows.slice(1).forEach(r => {
      const titre = sanitizeName(r[iT] || "");
      if (!titre) return;
      const note = iN !== -1 ? extraireNoteSeriesImport(r[iN], "10") : "";
      const statut = determinerStatutSeriesImport(iS !== -1 ? (r[iS] || "") : "", note, "auto");
      const yearRaw = iY !== -1 ? String(r[iY] || "") : "";
      entrees.push({ titre: titre, year: (yearRaw.match(/\b(19|20)\d\d\b/) || [""])[0], note: note, statut: statut, cfg: defaut, alt: [] });
    });
    return entrees;
  }

  lignes.forEach((ligne, idx) => {
    let l = ligne.trim();
    if (!l) return;
    if (idx === 0 && /^(titre|title|name)\s*[;\t]/i.test(l)) return;
    let cfg = defaut;
    const m = l.match(/^([^:;\t]{3,8}):\s*(.+)$/);
    if (m) {
      const c = categorieDepuisMot(m[1].trim());
      if (c) { cfg = c; l = m[2]; }
    }
    const parts = l.split(/[;\t]/).map(s => s.trim());
    const titre = sanitizeName(parts[0]);
    if (!titre) return;
    const note = parts[1] !== undefined ? extraireNoteSeriesImport(parts[1], "10") : "";
    const statut = determinerStatutSeriesImport(parts[2] || "", note, "auto");
    entrees.push({ titre: titre, year: "", note: note, statut: statut, cfg: cfg, alt: [] });
  });
  return entrees;
}

/**
 * Normalisation dédiée à la détection des doublons.
 * Elle ne remplace pas normaliserTexte() du script principal : elle ajoute
 * une comparaison plus tolérante aux accents, ponctuations et sous-titres.
 */
function normaliserTitreDoublon_(valeur) {
  let s = String(valeur == null ? "" : valeur);
  try { if (typeof sanitizeName === "function") s = sanitizeName(s); } catch (e) {}
  return s
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’'`]/g, "")
    .replace(/&/g, " et ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ").trim();
}

function extraireAnneeTitreDoublon_(s) {
  const m = String(s || "").match(/(?:^|\D)((?:19|20)\d{2})(?:\D|$)/);
  return m ? Number(m[1]) : null;
}

function motsTitreDoublon_(s) {
  const exclus = new Set(["the", "a", "an", "le", "la", "les", "un", "une", "des", "du", "de", "da", "di", "et", "and", "of", "to", "in", "dans"]);
  return normaliserTitreDoublon_(s).split(" ").filter(x => x.length > 1 && !exclus.has(x));
}

function similariteJaccardDoublon_(a, b) {
  const A = new Set(a), B = new Set(b);
  if (!A.size || !B.size) return 0;
  let communs = 0;
  A.forEach(x => { if (B.has(x)) communs++; });
  return communs / (A.size + B.size - communs);
}

/**
 * Détection conservatrice des quasi-doublons.
 * Retourne le titre existant si la correspondance est forte, sinon null.
 * Les chiffres et années incompatibles protègent les suites et remakes
 * (ex. Dune / Dune 2, Jumanji 1995 / Jumanji 2017).
 */
function quasiDoublon_(norm, liste) {
  const cible = normaliserTitreDoublon_(norm);
  if (!cible || cible.length < 4) return null;

  const motsCible = motsTitreDoublon_(cible);
  const chiffres = s => (normaliserTitreDoublon_(s).match(/\d+/g) || []).join("-");
  const chiffresCible = chiffres(cible);
  const anneeCible = extraireAnneeTitreDoublon_(cible);

  for (const brut of liste) {
    const existant = normaliserTitreDoublon_(brut);
    if (!existant || existant.length < 4) continue;

    const anneeExistante = extraireAnneeTitreDoublon_(existant);
    if (anneeCible && anneeExistante && anneeCible !== anneeExistante) continue;
    if (chiffres(existant) !== chiffresCible) continue;

    // Égalité après normalisation : doublon certain.
    if (existant === cible) return brut;

    const motsExistants = motsTitreDoublon_(existant);
    if (!motsCible.length || !motsExistants.length) continue;

    const intersection = motsCible.filter(x => motsExistants.includes(x));
    const jaccard = similariteJaccardDoublon_(motsCible, motsExistants);
    const couvertureMin = intersection.length / Math.min(motsCible.length, motsExistants.length);
    const distance = levenshtein(cible, existant);
    const similariteTexte = 1 - distance / Math.max(cible.length, existant.length);

    // Titres quasi identiques avec ponctuation ou petites variantes.
    if (similariteTexte >= 0.82 && Math.abs(cible.length - existant.length) <= 12) return brut;

    // Un titre complet peut être inclus dans un autre (sous-titre ajouté),
    // mais on exige au moins deux mots significatifs pour éviter de confondre
    // toute une franchise à partir d'un seul mot comme « Jumanji ».
    const inclusion = motsCible.length >= 2 && motsExistants.length >= 2 &&
      (couvertureMin >= 0.90) && intersection.length >= 2;
    if (inclusion) return brut;

    // Traductions ou variations de sous-titres : correspondance de plusieurs
    // mots distinctifs, sans bloquer sur un simple nom de franchise commun.
    if (intersection.length >= 2 && jaccard >= 0.60 && couvertureMin >= 0.75) return brut;
  }
  return null;
}

/** Applique des entrées { titre, alt[], year, note, statut: VU|EN_COURS|A_VOIR, cfg } à UNE catégorie. */
function appliquerLotCfg_(sheet, cfg, entrees, options) {
  const aw = cfg.srcNote ? 2 : 1;
  const vus = lireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, true);
  const avoir = lireBloc(sheet, cfg.srcCheck, aw);
  const nVusInit = vus.length, nAvoirInit = avoir.length;
  const clesVus = vus.map(r => genererClesRecherche(r[0], ""));
  const clesAvoir = avoir.map(r => genererClesRecherche(r[0], ""));
  const normalises = vus.concat(avoir).map(r => normaliserTitreDoublon_(r[0])).filter(Boolean);
  const retirerAvoir = new Set();
  const nouvellesVus = [];
  const cat = NOMS_CATEGORIES[cfg.pairKey] || cfg.nom;
  const rep = { ajoutsVus: [], ajoutsAvoir: [], deplaces: [], notes: [], suspects: [], ignores: [], logs: [] };

  const chercher = (cles, e) => {
    let i = indexParCles(cles, e.titre, e.year);
    (e.alt || []).forEach(a => { if (i === -1) i = indexParCles(cles, a, e.year); });
    return i;
  };
  const nouvelleLigneVue = (titre, note) => {
    const ligne = new Array(cfg.nbColsVus).fill("");
    ligne[0] = titre + " " + CHECK_MARK;
    ligne[1] = note;
    vus.push(ligne);
    clesVus.push(genererClesRecherche(titre, ""));
    nouvellesVus.push(vus.length - 1);
  };

  entrees.forEach(e => {
    const iV = chercher(clesVus, e);
    let iA = chercher(clesAvoir, e);
    if (iA !== -1 && retirerAvoir.has(iA)) iA = -1;

    if (iV !== -1) {
      const cible = vus[iV];
      const titreProp = sanitizeName(cible[0]);
      const noteFormule = cible[1] !== null && typeof cible[1] === "object";
      if (options.updateRatings && e.note !== "" && !noteFormule && cible[1] !== e.note) {
        rep.notes.push(`${titreProp} : ${cible[1] === "" ? "vide" : cible[1]} ➔ ${e.note}/10`);
        rep.logs.push({ type: "NOTE", categorie: cat, titre: titreProp, note: e.note, detail: `${cible[1] === "" ? "vide" : cible[1]} ➔ ${e.note}` });
        cible[1] = e.note;
      } else {
        rep.ignores.push(titreProp);
      }
      return;
    }

    if (iA !== -1) {
      const cible = avoir[iA];
      const titreProp = sanitizeName(cible[0]);
      if (e.statut === "VU") {
        const noteFinale = e.note !== "" ? e.note : (aw === 2 && typeof cible[1] === "number" ? cible[1] : "");
        nouvelleLigneVue(titreProp, noteFinale);
        retirerAvoir.add(iA);
        rep.deplaces.push(`${titreProp}${noteFinale !== "" ? ` (${noteFinale}/10)` : ""}`);
        rep.logs.push({ type: "AJOUT", categorie: cat, titre: titreProp, note: noteFinale, detail: "déplacé de À voir vers Vus (import)" });
      } else {
        if (e.statut === "EN_COURS") cible[0] = titreProp + " ⏳";
        if (options.updateRatings && aw === 2 && e.note !== "" && cible[1] !== e.note) {
          rep.notes.push(`${titreProp} (À voir) : ${cible[1] === "" ? "vide" : cible[1]} ➔ ${e.note}/10`);
          cible[1] = e.note;
        } else {
          rep.ignores.push(titreProp);
        }
      }
      return;
    }

    if (!options.addMissing) { rep.ignores.push(e.titre + " (absent, ajout désactivé)"); return; }
    const norm = normaliserTitreDoublon_(e.titre);
    if (!options.forcer) {
      const proche = quasiDoublon_(norm, normalises);
      if (proche) { rep.suspects.push(`${e.titre} ≈ ${proche}`); return; }
    }
    normalises.push(norm);
    if (e.statut === "VU") {
      nouvelleLigneVue(e.titre, e.note);
      rep.ajoutsVus.push(`${e.titre}${e.note !== "" ? ` (${e.note}/10)` : ""}`);
      rep.logs.push({ type: "AJOUT", categorie: cat, titre: e.titre, note: e.note, detail: "ajouté en Vus (import)" });
    } else {
      const suffixe = e.statut === "EN_COURS" ? " ⏳" : " ❌";
      avoir.push(aw === 2 ? [e.titre + suffixe, e.note] : [e.titre + suffixe]);
      clesAvoir.push(genererClesRecherche(e.titre, ""));
      rep.ajoutsAvoir.push(e.titre + suffixe);
      rep.logs.push({ type: "AJOUT", categorie: cat, titre: e.titre, note: e.note, detail: "ajouté en À voir (import)" });
    }
  });

  if (!options.dryRun) {
    ecrireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, vus, nVusInit);
    if (cfg.hasMatrix) nouvellesVus.forEach(i => copyMatrix(sheet, DATA_START_ROW + i, cfg));
    const avoirOut = avoir.filter((r, i) => !retirerAvoir.has(i));
    ecrireBloc(sheet, cfg.srcCheck, aw, avoirOut, nAvoirInit);
    if (vus.length > 0) styliserPlageTitres(sheet, cfg.dstFilm, DATA_START_ROW, vus.length, " " + CHECK_MARK, 10);
    if (avoirOut.length > 0) styliserPlageTitres(sheet, cfg.srcCheck, DATA_START_ROW, avoirOut.length, " ❌", 10);
  }
  return rep;
}

function executerImportEntrees_(entrees, options, source) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return `⚠️ Onglet "${LISTES_SHEET_NAME}" introuvable.`;
  if (!options.dryRun && options.backupFirst) creerBackupListes(true, false, "import " + source);

  const groupes = new Map();
  entrees.forEach(e => {
    if (!groupes.has(e.cfg.pairKey)) groupes.set(e.cfg.pairKey, { cfg: e.cfg, liste: [] });
    groupes.get(e.cfg.pairKey).liste.push(e);
  });

  const out = [
    options.dryRun ? "🔍 [SIMULATION — AUCUNE MODIFICATION ÉCRITE]" : "✅ [IMPORT APPLIQUÉ]",
    `📦 ${entrees.length} entrée(s) lue(s) — source : ${source}`
  ];
  const logs = [];
  groupes.forEach(g => {
    const r = appliquerLotCfg_(sheet, g.cfg, g.liste, options);
    out.push("", `━━ ${NOMS_CATEGORIES[g.cfg.pairKey] || g.cfg.nom} ━━`);
    ajouterSection_(out, "➕ Ajoutés en Vus", r.ajoutsVus, 40);
    ajouterSection_(out, "🎯 Déplacés de À voir vers Vus", r.deplaces, 40);
    ajouterSection_(out, "📥 Ajoutés en À voir / En cours", r.ajoutsAvoir, 40);
    ajouterSection_(out, "🔄 Notes mises à jour", r.notes, 40);
    ajouterSection_(out, "⚠️ Quasi-doublons NON ajoutés (vérifie, ou coche « Forcer »)", r.suspects, 40);
    ajouterSection_(out, "⏭️ Déjà à jour / ignorés", r.ignores, 20);
    r.logs.forEach(l => logs.push(Object.assign({ source: source }, l)));
  });
  if (!options.dryRun) journaliser_(logs);
  return out.join("\n");
}

function lancerImportExterne_(titre, entrees, source) {
  const ui = SpreadsheetApp.getUi();
  if (!entrees.length) { ui.alert("Aucune entrée exploitable."); return; }
  const sim = ui.alert(titre, `${entrees.length} entrée(s) lue(s).\n\nOUI = simuler (rien n'est écrit)\nNON = appliquer maintenant`, ui.ButtonSet.YES_NO_CANCEL);
  if (sim !== ui.Button.YES && sim !== ui.Button.NO) return;
  const options = { dryRun: sim === ui.Button.YES, updateRatings: true, addMissing: true, forcer: false, backupFirst: true };
  const texte = options.dryRun
    ? executerImportEntrees_(entrees, options, source)
    : avecVerrou(() => executerImportEntrees_(entrees, options, source));
  afficherRapport_(titre, texte);
}

/****************************************************************************************
 * 6. IMPORTS EXTERNES : ANILIST (ANIMÉS) & STEAM (JEUX)
 ****************************************************************************************/
function importerAniList() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getDocumentProperties();
  const precedent = props.getProperty("ANILIST_USER") || "";
  const rep = ui.prompt("✨ Import AniList", "Pseudo AniList (liste publique)" + (precedent ? `\nDernier utilisé : ${precedent}` : "") + " :", ui.ButtonSet.OK_CANCEL);
  if (rep.getSelectedButton() !== ui.Button.OK) return;
  const user = rep.getResponseText().trim() || precedent;
  if (!user) return;
  props.setProperty("ANILIST_USER", user);

  let entrees;
  try { entrees = lireAniList_(user); }
  catch (e) { ui.alert("❌ " + e.message); return; }
  lancerImportExterne_("Import AniList — " + user, entrees, "AniList");
}

function lireAniList_(user) {
  const cfg = CONFIGS.find(c => c.pairKey === "animes");
  const q = "query($u:String){MediaListCollection(userName:$u,type:ANIME){lists{entries{status score(format:POINT_10) media{title{romaji english} startDate{year}}}}}}";
  const resp = UrlFetchApp.fetch("https://graphql.anilist.co", {
    method: "post", contentType: "application/json", muteHttpExceptions: true,
    payload: JSON.stringify({ query: q, variables: { u: user } })
  });
  let json;
  try { json = JSON.parse(resp.getContentText()); }
  catch (e) { throw new Error("Réponse AniList illisible (HTTP " + resp.getResponseCode() + ")."); }
  if (json.errors) throw new Error("AniList : " + json.errors.map(x => x.message).join(" | "));
  const listes = json.data && json.data.MediaListCollection ? json.data.MediaListCollection.lists : [];

  const statuts = { COMPLETED: "VU", REPEATING: "VU", CURRENT: "EN_COURS", PAUSED: "EN_COURS", PLANNING: "A_VOIR" };
  const vus = new Set(), out = [];
  listes.forEach(l => (l.entries || []).forEach(en => {
    const statut = statuts[en.status];
    if (!statut) return;
    const t = en.media && en.media.title ? en.media.title : {};
    const principal = sanitizeName(t.english || t.romaji || "");
    if (!principal || vus.has(principal)) return;
    vus.add(principal);
    const alt = [t.romaji, t.english].filter(x => x && sanitizeName(x) !== principal).map(sanitizeName);
    const note = en.score > 0 ? extraireNoteSeriesImport(en.score, "10") : "";
    out.push({ titre: principal, alt: alt, year: "", note: note, statut: statut, cfg: cfg });
  }));
  return out;
}

function importerSteam() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getDocumentProperties();
  const demander = (cle, titre, texte) => {
    let v = props.getProperty(cle);
    if (v) return v;
    const r = ui.prompt(titre, texte, ui.ButtonSet.OK_CANCEL);
    if (r.getSelectedButton() !== ui.Button.OK) return null;
    v = r.getResponseText().trim();
    if (!v) return null;
    props.setProperty(cle, v);
    return v;
  };
  const cle = demander("STEAM_KEY", "🎮 Clé API Steam", "Clé gratuite : steamcommunity.com/dev/apikey");
  if (!cle) return;
  const id = demander("STEAM_ID", "🎮 SteamID64", "Ton SteamID64 (17 chiffres). Le profil et les « détails des jeux » doivent être publics.");
  if (!id) return;
  const rec = ui.alert("Jeux lancés récemment", "Marquer « En cours » les jeux lancés ces 30 derniers jours ?\n\nOUI : oui · NON : ignorer ces jeux (seuls les jeux jamais lancés vont en « À faire »)", ui.ButtonSet.YES_NO_CANCEL);
  if (rec !== ui.Button.YES && rec !== ui.Button.NO) return;

  const url = "https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=" + encodeURIComponent(cle)
    + "&steamid=" + encodeURIComponent(id) + "&include_appinfo=1&format=json";
  let json;
  try {
    const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (resp.getResponseCode() !== 200) throw new Error("HTTP " + resp.getResponseCode() + " (clé ou SteamID invalide ?)");
    json = JSON.parse(resp.getContentText());
  } catch (e) { ui.alert("❌ Steam : " + e.message); return; }
  const jeux = json.response && json.response.games ? json.response.games : [];
  if (!jeux.length) { ui.alert("Aucun jeu renvoyé : vérifie que « Détails des jeux » est public sur ton profil Steam."); return; }

  const cfg = CONFIGS.find(c => c.pairKey === "jeux");
  const limite = Date.now() / 1000 - 30 * 86400;
  const entrees = [];
  jeux.forEach(g => {
    const titre = sanitizeName(g.name || "");
    if (!titre) return;
    if (!g.playtime_forever) entrees.push({ titre: titre, alt: [], year: "", note: "", statut: "A_VOIR", cfg: cfg });
    else if (rec === ui.Button.YES && g.rtime_last_played && g.rtime_last_played > limite) entrees.push({ titre: titre, alt: [], year: "", note: "", statut: "EN_COURS", cfg: cfg });
  });
  lancerImportExterne_("Import Steam", entrees, "Steam");
}

/****************************************************************************************
 * 4. SAUVEGARDE JSON SUR GOOGLE DRIVE
 ****************************************************************************************/
function fusionnerValeursFormules_(range) {
  const vals = range.getValues(), f = range.getFormulas();
  return vals.map((r, i) => r.map((v, j) => f[i][j] || (v instanceof Date ? Utilities.formatDate(v, FUSEAU, "yyyy-MM-dd HH:mm") : v)));
}

function dossierBackupsDrive_() {
  const it = DriveApp.getFoldersByName(DRIVE_DOSSIER_NOM);
  return it.hasNext() ? it.next() : DriveApp.createFolder(DRIVE_DOSSIER_NOM);
}

function sauvegarderSurDrive(silent) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  const nbCols = Math.min(NB_COLS, sheet.getMaxColumns());
  const n = Math.max(0, sheet.getLastRow() - DATA_START_ROW + 1);
  const payload = {
    app: "mediatheque", version: SCRIPT_VERSION, date: Utilities.formatDate(new Date(), FUSEAU, "yyyy-MM-dd HH:mm:ss"),
    nbCols: nbCols, startRow: DATA_START_ROW,
    contenu: n > 0 ? fusionnerValeursFormules_(sheet.getRange(DATA_START_ROW, 1, n, nbCols)) : [],
    listes: collecterListes_(sheet).map(x => ({ categorie: x.categorie, liste: x.liste, statut: x.statut, titre: x.titre, note: x.note === "" ? null : x.note }))
  };
  const dossier = dossierBackupsDrive_();
  const nom = "mediatheque_" + Utilities.formatDate(new Date(), FUSEAU, "yyyy-MM-dd_HHmm") + ".json";
  dossier.createFile(nom, JSON.stringify(payload), MimeType.PLAIN_TEXT);

  const fichiers = [];
  const it = dossier.getFiles();
  while (it.hasNext()) { const f = it.next(); if (/^mediatheque_.*\.json$/.test(f.getName())) fichiers.push(f); }
  fichiers.sort((a, b) => b.getName().localeCompare(a.getName()));
  fichiers.slice(DRIVE_BACKUPS_A_GARDER).forEach(f => f.setTrashed(true));
  if (!silent) ss.toast(`Sauvegarde Drive créée : ${nom} (dossier « ${DRIVE_DOSSIER_NOM} »)`, "Drive ☁️", 6);
}

function restaurerDepuisDrive() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  const ui = SpreadsheetApp.getUi();
  const dossier = dossierBackupsDrive_();
  const fichiers = [];
  const it = dossier.getFiles();
  while (it.hasNext()) { const f = it.next(); if (/^mediatheque_.*\.json$/.test(f.getName())) fichiers.push(f); }
  fichiers.sort((a, b) => b.getName().localeCompare(a.getName()));
  if (fichiers.length === 0) { ui.alert("Aucune sauvegarde Drive trouvée."); return; }
  const dispo = fichiers.slice(0, 15);
  const rep = ui.prompt("☁️ Restaurer depuis Drive", "Numéro de la sauvegarde :\n\n" + dispo.map((f, i) => `${i + 1}. ${f.getName()}`).join("\n"), ui.ButtonSet.OK_CANCEL);
  if (rep.getSelectedButton() !== ui.Button.OK) return;
  const n = parseInt(rep.getResponseText().trim(), 10);
  if (isNaN(n) || n < 1 || n > dispo.length) { ui.alert("Numéro invalide."); return; }
  const fichier = dispo[n - 1];
  let data;
  try { data = JSON.parse(fichier.getBlob().getDataAsString()); }
  catch (e) { ui.alert("Fichier illisible : " + e.message); return; }
  if (data.app !== "mediatheque" || !Array.isArray(data.contenu)) { ui.alert("Ce fichier n'est pas une sauvegarde de la médiathèque."); return; }

  const conf = ui.alert("Confirmer la restauration ?",
    `${LISTES_SHEET_NAME} (lignes ${DATA_START_ROW} et suivantes) sera remplacée par :\n${fichier.getName()}\n\nUn backup de l'état actuel est créé avant. Les couleurs et formats sont recalculés après.`, ui.ButtonSet.OK_CANCEL);
  if (conf !== ui.Button.OK) return;

  avecVerrou(() => {
    creerBackupListes(true, true, "restauration Drive");
    const nbCols = Math.min(data.nbCols || NB_COLS, sheet.getMaxColumns());
    sheet.getRange(DATA_START_ROW, 1, Math.max(1, sheet.getMaxRows() - DATA_START_ROW + 1), nbCols).clearContent();
    if (data.contenu.length > 0) {
      assurerLignes(sheet, DATA_START_ROW + data.contenu.length - 1);
      const lignes = data.contenu.map(r => { const l = r.slice(0, nbCols); while (l.length < nbCols) l.push(""); return l; });
      sheet.getRange(DATA_START_ROW, 1, lignes.length, nbCols).setValues(lignes);
    }
    ALL_TITLE_COLS.forEach(t => {
      const last = findLastRow(sheet, t.col);
      if (last >= DATA_START_ROW) styliserPlageTitres(sheet, t.col, DATA_START_ROW, last - DATA_START_ROW + 1, t.defaultSuffix, t.size);
    });
    purgerBackupsListesAuto();
    journaliser_([{ type: "RESTAURATION", detail: "depuis Drive : " + fichier.getName(), source: "Drive" }]);
  });
  ss.setActiveSheet(sheet);
  ss.toast("LISTES restaurée depuis Drive.", "Restauration ☁️", 6);
}

/****************************************************************************************
 * 13. REVENIR AU DERNIER BACKUP (AVANT LA DERNIÈRE OPÉRATION DE MASSE)
 ****************************************************************************************/
function annulerDerniereOperationDeMasse() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ui = SpreadsheetApp.getUi();
  const brut = PropertiesService.getDocumentProperties().getProperty("DERNIER_BACKUP");
  if (!brut) { ui.alert("Aucune opération de masse récente à annuler."); return; }
  let info;
  try { info = JSON.parse(brut); } catch (e) { ui.alert("Information de backup illisible."); return; }
  const backup = ss.getSheetByName(info.nom);
  if (!backup) { ui.alert(`Le backup « ${info.nom} » n'existe plus (purgé). Utilise 💾 Backups ➔ ♻️ Restaurer un backup.`); return; }
  const conf = ui.alert("Revenir en arrière ?",
    `Retour à l'état du ${info.date}, juste avant : ${info.raison}.\n\nCe qui a été modifié depuis sera perdu (un backup de l'état actuel est créé avant, donc tu pourras re-annuler).`,
    ui.ButtonSet.OK_CANCEL);
  if (conf !== ui.Button.OK) return;
  avecVerrou(() => restaurerDepuisFeuilleBackup_(backup));
  ss.setActiveSheet(ss.getSheetByName(LISTES_SHEET_NAME));
  ss.toast("État précédent restauré.", "Retour arrière ↩️", 6);
}

/****************************************************************************************
 * 7. ENRICHISSEMENT TMDB (+ 8. NOTES VS NOTE PUBLIQUE)
 ****************************************************************************************/
function configurerTMDB() {
  const ui = SpreadsheetApp.getUi();
  const rep = ui.prompt("🔑 Clé TMDB",
    "Colle ta clé API TMDB (v3) ou ton « Read Access Token » (v4).\nGratuite sur themoviedb.org ➔ Paramètres ➔ API.\n\nLaisse vide pour supprimer la clé enregistrée.", ui.ButtonSet.OK_CANCEL);
  if (rep.getSelectedButton() !== ui.Button.OK) return;
  const cle = rep.getResponseText().trim();
  const props = PropertiesService.getDocumentProperties();
  if (cle) props.setProperty("TMDB_KEY", cle); else props.deleteProperty("TMDB_KEY");
  SpreadsheetApp.getActiveSpreadsheet().toast(cle ? "Clé enregistrée." : "Clé supprimée.", "TMDB 🔑", 4);
}

function tmdbRequete_(chemin, params, cle) {
  const q = Object.assign({ language: "fr-FR" }, params);
  const bearer = cle.length > 40;
  if (!bearer) q.api_key = cle;
  const req = {
    url: "https://api.themoviedb.org/3" + chemin + "?" + Object.keys(q).map(k => k + "=" + encodeURIComponent(q[k])).join("&"),
    muteHttpExceptions: true
  };
  if (bearer) req.headers = { Authorization: "Bearer " + cle };
  return req;
}

function fetchParLots_(requetes, taille) {
  const out = [];
  const t = taille || 25;
  for (let i = 0; i < requetes.length; i += t) {
    UrlFetchApp.fetchAll(requetes.slice(i, i + t)).forEach(r => out.push(r));
  }
  return out;
}

function jsonReponse_(r) {
  if (!r || r.getResponseCode() !== 200) return null;
  try { return JSON.parse(r.getContentText()); } catch (e) { return null; }
}

function cleInfo_(pairKey, titre) {
  return pairKey + "|" + normaliserTexte(sanitizeName(titre).replace(/\s*\((?:19|20)\d\d\)\s*$/, ""));
}

function lireInfosMap_() {
  const m = new Map();
  const f = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(INFOS_SHEET_NAME);
  if (!f || f.getLastRow() < 2) return m;
  f.getRange(2, 1, f.getLastRow() - 1, INFOS_COLS.length).getValues().forEach(r => {
    if (!r[0]) return;
    m.set(String(r[0]), {
      pairKey: r[1], titre: r[2], tmdbId: r[3], annee: Number(r[5]) || null,
      genres: r[6] ? String(r[6]).split(/,\s*/) : [],
      duree: Number(r[7]) || null,
      plateformes: r[8] ? String(r[8]).split(/,\s*/) : [],
      noteTmdb: typeof r[9] === "number" ? r[9] : null
    });
  });
  return m;
}

/** Enrichit par lots de TMDB_LOT_MAX titres (limite de temps d'Apps Script) : relance la
 *  commande jusqu'à ce que tout soit fait. Films = movie ; Séries et Animés = tv. */
function enrichirTMDB() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ui = SpreadsheetApp.getUi();
  const cle = PropertiesService.getDocumentProperties().getProperty("TMDB_KEY");
  if (!cle) { ui.alert("Configure d'abord ta clé : 🌐 Imports & enrichissement ➔ 🔑 Configurer la clé TMDB."); return; }
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;

  const infos = lireInfosMap_();
  const deja = new Set();
  const aFaire = [];
  collecterListes_(sheet).filter(x => ["films", "series", "animes"].includes(x.pairKey)).forEach(x => {
    const k = cleInfo_(x.pairKey, x.titre);
    if (infos.has(k) || deja.has(k)) return;
    deja.add(k);
    aFaire.push({ k: k, pairKey: x.pairKey, titre: x.titre });
  });
  if (aFaire.length === 0) { ss.toast("Tous les titres sont déjà enrichis.", "TMDB 🧬", 5); return; }
  const lot = aFaire.slice(0, TMDB_LOT_MAX);
  ss.toast(`Enrichissement de ${lot.length} titre(s) sur ${aFaire.length}…`, "TMDB 🧬", 8);

  const typeDe = x => x.pairKey === "films" ? "movie" : "tv";
  const reqs = lot.map(x => {
    const m = x.titre.match(/\(((?:19|20)\d\d)\)\s*$/);
    const p = { query: sanitizeName(x.titre.replace(/\s*\((?:19|20)\d\d\)\s*$/, "")) };
    if (m) p[typeDe(x) === "movie" ? "year" : "first_air_date_year"] = m[1];
    return tmdbRequete_("/search/" + typeDe(x), p, cle);
  });
  const repsRecherche = fetchParLots_(reqs);
  if (repsRecherche.length && repsRecherche[0].getResponseCode() === 401) {
    ui.alert("❌ TMDB a refusé la clé (401). Vérifie-la avec 🔑 Configurer la clé TMDB.");
    return;
  }
  const ids = repsRecherche.map(r => { const j = jsonReponse_(r); return j && j.results && j.results[0] ? j.results[0].id : null; });

  const idxDet = [], reqDet = [];
  lot.forEach((x, i) => {
    if (!ids[i]) return;
    idxDet.push(i);
    reqDet.push(tmdbRequete_("/" + typeDe(x) + "/" + ids[i], { append_to_response: "watch/providers" }, cle));
  });
  const detailsParIdx = {};
  fetchParLots_(reqDet).forEach((r, j) => { detailsParIdx[idxDet[j]] = jsonReponse_(r); });

  const maintenant = Utilities.formatDate(new Date(), FUSEAU, "yyyy-MM-dd");
  let trouves = 0;
  const lignes = lot.map((x, i) => {
    const d = detailsParIdx[i];
    if (!d) return [x.k, x.pairKey, x.titre, "", "", "", "", "", "", "", "", maintenant];
    trouves++;
    const film = x.pairKey === "films";
    const annee = String((film ? d.release_date : d.first_air_date) || "").slice(0, 4);
    const duree = film ? d.runtime : ((d.episode_run_time && d.episode_run_time[0]) || (d.last_episode_to_air && d.last_episode_to_air.runtime) || "");
    const genres = (d.genres || []).map(g => g.name).join(", ");
    const fr = d["watch/providers"] && d["watch/providers"].results ? d["watch/providers"].results.FR : null;
    const plateformes = fr ? [].concat(fr.flatrate || []).map(p => p.provider_name).join(", ") : "";
    const note = d.vote_average ? Math.round(d.vote_average * 10) / 10 : "";
    return [x.k, x.pairKey, x.titre, ids[i], typeDe(x), annee, genres, duree || "", plateformes, note, d.vote_count || "", maintenant];
  });

  const f = obtenirOuCreerFeuille_(INFOS_SHEET_NAME, INFOS_COLS, [200, 90, 260, 80, 60, 60, 220, 80, 220, 90, 70, 100]);
  const debut = Math.max(f.getLastRow(), 1) + 1;
  assurerLignes(f, debut + lignes.length - 1);
  f.getRange(debut, 1, lignes.length, INFOS_COLS.length).setNumberFormat("@").setValues(lignes);
  f.getRange(debut, 4, lignes.length, 1).setNumberFormat("0");
  f.getRange(debut, 6, lignes.length, 3).setNumberFormat("0");
  f.getRange(debut, 10, lignes.length, 2).setNumberFormat("0.0");
  // setNumberFormat("@") + setValues stocke du texte ; on réécrit les colonnes numériques en nombres.
  f.getRange(debut, 4, lignes.length, 1).setValues(lignes.map(l => [l[3] === "" ? "" : Number(l[3])]));
  f.getRange(debut, 6, lignes.length, 1).setValues(lignes.map(l => [l[5] === "" ? "" : Number(l[5])]));
  f.getRange(debut, 8, lignes.length, 1).setValues(lignes.map(l => [l[7] === "" ? "" : Number(l[7])]));
  f.getRange(debut, 10, lignes.length, 2).setValues(lignes.map(l => [l[9] === "" ? "" : Number(l[9]), l[10] === "" ? "" : Number(l[10])]));

  const reste = aFaire.length - lot.length;
  ss.toast(`${trouves}/${lot.length} trouvés sur TMDB.` + (reste > 0 ? ` Relance la commande pour les ${reste} restants.` : " Terminé !"), "TMDB 🧬", 8);
}

function rapportDivergencesTMDB() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  const infos = lireInfosMap_();
  if (infos.size === 0) { SpreadsheetApp.getUi().alert("Aucune info TMDB : lance d'abord 🧬 Enrichir via TMDB."); return; }
  const ecarts = [];
  collecterListes_(sheet).filter(x => x.liste === "vus" && x.statut === "VU" && x.note !== "").forEach(x => {
    const info = infos.get(cleInfo_(x.pairKey, x.titre));
    if (info && info.noteTmdb !== null) ecarts.push({ titre: x.titre, cat: x.categorie, note: x.note, tmdb: info.noteTmdb, ecart: x.note - info.noteTmdb });
  });
  if (ecarts.length === 0) { SpreadsheetApp.getUi().alert("Aucun titre noté avec une note TMDB disponible."); return; }
  const moy = Math.round(ecarts.reduce((s, e) => s + e.ecart, 0) / ecarts.length * 100) / 100;
  const fmt = e => `${e.titre} (${e.cat}) : toi ${e.note} / TMDB ${e.tmdb} (${e.ecart > 0 ? "+" : ""}${Math.round(e.ecart * 10) / 10})`;
  const out = [`⚖️ ${ecarts.length} titre(s) comparé(s). Écart moyen : ${moy > 0 ? "+" : ""}${moy} point(s)`, "(note TMDB = moyenne des votes TMDB, pas Letterboxd)"];
  ajouterSection_(out, "⬆️ Tu as bien mieux noté que le public", ecarts.filter(e => e.ecart > 0).sort((a, b) => b.ecart - a.ecart).map(fmt), 12);
  ajouterSection_(out, "⬇️ Tu as bien moins noté que le public", ecarts.filter(e => e.ecart < 0).sort((a, b) => a.ecart - b.ecart).map(fmt), 12);
  afficherRapport_("Mes notes vs TMDB", out.join("\n"));
}

/****************************************************************************************
 * 9. PIOCHE AVEC FILTRES ET MÉMOIRE
 ****************************************************************************************/
function piocherAvance() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ui = SpreadsheetApp.getUi();
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return;
  const props = PropertiesService.getDocumentProperties();
  const rep = ui.prompt("🎲 Piocher avec filtres",
    "Tous facultatifs, séparés par des espaces :\n• catégorie : film, serie, anime, jeu, comic\n• statut:avoir ou statut:encours (défaut : les deux)\n• plat:netflix · max:100 (minutes) · genre:horreur  (nécessitent 🧬 TMDB)\n• reset : oublier les titres déjà proposés\n\nEx : film plat:netflix max:100",
    ui.ButtonSet.OK_CANCEL);
  if (rep.getSelectedButton() !== ui.Button.OK) return;

  const f = { cfg: null, statut: "tous", plat: "", max: 0, genre: "", reset: false };
  rep.getResponseText().split(/\s+/).filter(Boolean).forEach(tok => {
    const m = tok.match(/^([^:]+):(.+)$/);
    if (m) {
      const k = normaliserTexte(m[1]), v = normaliserTexte(m[2]);
      if (k === "statut") f.statut = /cours/.test(v) ? "encours" : /voir|avoir|faire|lire/.test(v) ? "avoir" : "tous";
      else if (k.indexOf("plat") === 0) f.plat = v;
      else if (k === "max") f.max = parseInt(v, 10) || 0;
      else if (k === "genre") f.genre = v;
      return;
    }
    if (normaliserTexte(tok) === "reset") { f.reset = true; return; }
    if (tok.length >= 3) { const c = categorieDepuisMot(tok); if (c) f.cfg = c; }
  });
  if (f.reset) props.deleteProperty("PIOCHE_RECENTES");

  const infos = lireInfosMap_();
  const filtreInfo = !!(f.plat || f.max || f.genre);
  const norm = a => a.map(normaliserTexte);
  const cands = collecterListes_(sheet).filter(x => {
    if (x.statut === "VU") return false;
    if (f.cfg && x.pairKey !== f.cfg.pairKey) return false;
    if (f.statut === "encours" && x.statut !== "EN_COURS") return false;
    if (f.statut === "avoir" && x.statut !== "A_VOIR") return false;
    if (!filtreInfo) return true;
    const info = infos.get(cleInfo_(x.pairKey, x.titre));
    if (!info) return false;
    if (f.plat && !norm(info.plateformes).some(p => p.includes(f.plat))) return false;
    if (f.genre && !norm(info.genres).some(g => g.includes(f.genre))) return false;
    if (f.max && (!info.duree || info.duree > f.max)) return false;
    return true;
  });

  let recentes = [];
  try { recentes = JSON.parse(props.getProperty("PIOCHE_RECENTES") || "[]"); } catch (e) {}
  const setRecentes = new Set(recentes);
  const cle = x => x.pairKey + "|" + normaliserTexte(x.titre);
  const dispo = cands.filter(x => !setRecentes.has(cle(x)));
  if (dispo.length === 0) {
    ui.alert(cands.length
      ? "Tout ce qui correspond a déjà été proposé récemment. Relance en tapant « reset »."
      : "Aucune œuvre ne correspond à ces filtres." + (filtreInfo ? "\n(Les filtres plat/max/genre ne portent que sur les titres déjà enrichis via TMDB.)" : ""));
    return;
  }
  const pick = dispo[Math.floor(Math.random() * dispo.length)];
  recentes.push(cle(pick));
  props.setProperty("PIOCHE_RECENTES", JSON.stringify(recentes.slice(-PIOCHE_MEMOIRE_MAX)));

  const info = infos.get(cleInfo_(pick.pairKey, pick.titre));
  const details = info
    ? `\n• Genres : ${info.genres.join(", ") || "?"}\n• Durée : ${info.duree ? info.duree + " min" : "?"}\n• Plateformes FR : ${info.plateformes.join(", ") || "aucune connue"}\n• Note TMDB : ${info.noteTmdb === null ? "?" : info.noteTmdb + "/10"}`
    : "";
  ss.setActiveSheet(sheet);
  sheet.setActiveRange(sheet.getRange(pick.ligne, pick.col));
  ui.alert(`🎲 SUGGESTION\n\n• Titre : ${pick.titre}\n• Liste : ${pick.categorie} (ligne ${pick.ligne})\n• Statut : ${pick.statut === "EN_COURS" ? "⏳ En cours" : "❌ À découvrir"}${details}\n\n(Parmi ${dispo.length} candidat(s))`);
}
/****************************************************************************************
 * 11. PROTECTION (AVERTISSEMENT) DE LA MATRICE DE FORMULES DES JEUX
 ****************************************************************************************/
function protegerMatriceJeux() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
  const cfg = CONFIGS.find(c => c.hasMatrix);
  if (!sheet || !cfg) return;
  const desc = "Matrice Jeux (formules) — v14";
  const existantes = sheet.getProtections(SpreadsheetApp.ProtectionType.RANGE).filter(p => p.getDescription() === desc);
  if (existantes.length > 0) {
    existantes.forEach(p => p.remove());
    ss.toast("Avertissement retiré sur la matrice des Jeux.", "Protection 🛡️", 5);
    return;
  }
  const n = sheet.getMaxRows() - DATA_START_ROW + 1;
  const p = sheet.getRange(DATA_START_ROW, cfg.matrixStart, n, cfg.matrixEnd - cfg.matrixStart + 1).protect().setDescription(desc);
  p.setWarningOnly(true);
  ss.toast("Une confirmation sera demandée avant toute modification manuelle des formules (les scripts ne sont pas bloqués).", "Protection 🛡️", 7);
}

/****************************************************************************************
 * 12. TABLEAU DE BORD ENRICHI (appelé par genererTableauDeBord)
 ****************************************************************************************/
function ajouterSectionsDashboardV14_(sh, snap, stats) {
  const bord = r => r.setBorder(true, true, true, true, true, true, "#D8DEE9", SpreadsheetApp.BorderStyle.SOLID);
  const entete = (row, col, vals) => sh.getRange(row, col, 1, vals.length).setValues([vals])
    .setBackground("#1B3B48").setFontColor("#FFFFFF").setFontWeight("bold").setHorizontalAlignment("center");
  const histo = lireHistorique_().filter(h => h.type === "VU" && h.date);
  const maintenant = new Date();
  const annee = anneeDe_(maintenant);
  const obj = lireObjectifs_();

  // Objectifs de l'année
  entete(52, 1, ["🎯 Objectifs " + annee, "Objectif", "Fait", "% atteint", "Progression"]);
  const lignesObj = stats.map(s => {
    const fait = histo.filter(h => h.categorie === s.nom && anneeDe_(h.date) === annee).length;
    const o = Number(obj[s.cfg.pairKey]) || 0;
    return [s.nom, o > 0 ? o : "—", fait, o > 0 ? fait / o : "", ""];
  });
  sh.getRange(53, 1, lignesObj.length, 5).setValues(lignesObj).setHorizontalAlignment("center");
  sh.getRange(53, 1, lignesObj.length, 1).setHorizontalAlignment("left").setFontWeight("bold");
  sh.getRange(53, 4, lignesObj.length, 1).setNumberFormat("0%");
  lignesObj.forEach((l, i) => {
    if (typeof l[1] === "number") {
      const r = 53 + i;
      sh.getRange(r, 5).setFormula(`=SPARKLINE(C${r},{"charttype","bar";"max",B${r};"color1","#16A34A"})`);
    }
  });
  bord(sh.getRange(52, 1, lignesObj.length + 1, 5));

  // Visionnages par mois (12 derniers mois)
  const mois = [];
  for (let i = 11; i >= 0; i--) mois.push(moisDe_(new Date(maintenant.getFullYear(), maintenant.getMonth() - i, 15)));
  entete(61, 1, ["📅 Mois"].concat(stats.map(s => s.nom)));
  sh.getRange(62, 1, 12, 1).setNumberFormat("@");
  const lignesMois = mois.map(k => [k].concat(stats.map(s => histo.filter(h => h.categorie === s.nom && moisDe_(h.date) === k).length)));
  sh.getRange(62, 1, 12, stats.length + 1).setValues(lignesMois).setHorizontalAlignment("center");
  bord(sh.getRange(61, 1, 13, stats.length + 1));

  // Genres et décennies (nécessitent 🧬 TMDB)
  const infos = lireInfosMap_();
  const src = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  const genres = new Map(), decennies = new Map();
  if (src && infos.size > 0) {
    collecterListes_(src).filter(x => x.liste === "vus" && x.statut === "VU").forEach(x => {
      const info = infos.get(cleInfo_(x.pairKey, x.titre));
      if (!info) return;
      info.genres.forEach(g => genres.set(g, (genres.get(g) || 0) + 1));
      if (info.annee) {
        const d = Math.floor(info.annee / 10) * 10;
        const e = decennies.get(d) || { n: 0, somme: 0, nbNotes: 0 };
        e.n++;
        if (x.note !== "") { e.somme += x.note; e.nbNotes++; }
        decennies.set(d, e);
      }
    });
  }
  entete(61, 8, ["🎭 Genres (vus)", "Titres"]);
  const topGenres = Array.from(genres.entries()).sort((a, b) => b[1] - a[1]).slice(0, 8);
  if (topGenres.length) bord(sh.getRange(62, 8, topGenres.length, 2).setValues(topGenres));
  else sh.getRange(62, 8).setValue("Lance 🧬 Enrichir via TMDB").setFontStyle("italic").setFontColor("#64748B");

  entete(71, 8, ["🕰️ Décennie", "Titres vus", "Note moy."]);
  const lignesDec = Array.from(decennies.entries()).sort((a, b) => a[0] - b[0]).slice(0, 9)
    .map(([d, e]) => [d + "s", e.n, e.nbNotes ? Math.round(e.somme / e.nbNotes * 100) / 100 : ""]);
  if (lignesDec.length) bord(sh.getRange(72, 8, lignesDec.length, 3).setValues(lignesDec).setHorizontalAlignment("center"));

  // Graphiques
  sh.insertChart(sh.newChart().setChartType(Charts.ChartType.COLUMN)
    .addRange(sh.getRange(61, 1, 13, stats.length + 1)).setNumHeaders(1)
    .setOption("title", "Visionnages par mois").setOption("isStacked", true)
    .setOption("width", 560).setOption("height", 300).setPosition(84, 1, 0, 0).build());
  sh.insertChart(sh.newChart().setChartType(Charts.ChartType.PIE)
    .addRange(sh.getRange(4, 1, stats.length + 1, 2)).setNumHeaders(1)
    .setOption("title", "Répartition des titres vus").setOption("width", 420).setOption("height", 300)
    .setPosition(84, 5, 40, 0).build());
}

// ─── Base de données ───
/****************************************************************************************
 * MÉDIATHÈQUE L'ŒIL CRITIQUE — BDD, LETTERBOXD RSS & SAISIE RAPIDE (BaseDeDonnees_v14.gs)
 ****************************************************************************************/

const BDD_META_SHEET_NAME  = "🗄️ BDD_METADATA";
const BDD_NOTES_SHEET_NAME = "📝 NOTES_CRITIQUES";
const API_SECRET_KEY       = "MEDIATHEQUE_API_KEY";
const LB_USER_KEY          = "LETTERBOXD_USERNAME";
const LB_GUIDS_KEY         = "LETTERBOXD_SEEN_GUIDS";

function construireMenuFun_(ui) {
  ui.createMenu("🗄️ Base de Données")
    .addItem("✍️ Rédiger / éditer la fiche (cellule active)", "ouvrirFicheNoteDepuisSelection")
    .addItem("🔍 Explorer & filtrer la base", "ouvrirExplorateurBDD")
    .addSeparator()
    .addItem("🎞️ Synchroniser Letterboxd maintenant (RSS)", "lancerSynchroLetterboxdManuelle")
    .addItem("📥 Import rapide (collage liste / CSV)", "ouvrirImportMasse")
    .addItem("🧬 Enrichir les métadonnées (5 catégories)", "lancerEnrichissementManuel")
    .addSeparator()
    .addItem("⚙️ Activer les automatisations & Letterboxd", "installerAutomatisationsBDD")
    .addItem("🌐 Configurer l'API JSON (site web)", "configurerApiJson")
    .addToUi();
}

/* ======================================================================================
 * 1. TABLES RELATIONNELLES (MÉTADONNÉES & NOTES CRITIQUES)
 * ====================================================================================== */
function obtenirOuCreerTableNotes_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(BDD_NOTES_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(BDD_NOTES_SHEET_NAME);
    sh.getRange(1, 1, 1, 8).setValues([[
      "CleNorm", "Categorie", "Titre", "Statut", "Note_10", "Date_MAJ", "Tags", "Critique_Notes"
    ]]).setFontWeight("bold").setBackground("#1B3B48").setFontColor("#FFFFFF");
    sh.setFrozenRows(1);
    sh.setColumnWidth(3, 230);
    sh.setColumnWidth(7, 150);
    sh.setColumnWidth(8, 500);
  }
  const map = new Map();
  if (sh.getLastRow() >= 2) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 8).getValues().forEach((r, idx) => {
      if (r[0]) {
        map.set(String(r[0]), {
          row: idx + 2,
          cle: String(r[0]),
          categorie: String(r[1] || ""),
          titre: String(r[2] || ""),
          statut: String(r[3] || ""),
          note: r[4] !== "" ? Number(r[4]) : null,
          dateMaj: r[5] || "",
          tags: String(r[6] || ""),
          critique: String(r[7] || "")
        });
      }
    });
  }
  return { sheet: sh, map: map };
}

function obtenirOuCreerTableMeta_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(BDD_META_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(BDD_META_SHEET_NAME);
    sh.getRange(1, 1, 1, 13).setValues([[
      "CleNorm", "Categorie", "TitreOff", "Annee", "Duree_Format", "Auteur_Studio",
      "Genres", "Saga", "NotePublique", "PlateformesFR", "AfficheURL", "SourceID", "DateMAJ"
    ]]).setFontWeight("bold").setBackground("#1B3B48").setFontColor("#FFFFFF");
    sh.setFrozenRows(1);
  }
  const map = new Map();
  if (sh.getLastRow() >= 2) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 13).getValues().forEach((r, idx) => {
      if (r[0]) {
        map.set(String(r[0]), {
          row: idx + 2,
          cle: String(r[0]),
          categorie: String(r[1] || ""),
          titreOff: String(r[2] || ""),
          annee: String(r[3] || ""),
          dureeEp: String(r[4] || ""),
          auteur: String(r[5] || ""),
          genres: String(r[6] || ""),
          saga: String(r[7] || ""),
          notePub: r[8] || "",
          plateformes: String(r[9] || ""),
          affiche: String(r[10] || ""),
          sourceId: String(r[11] || "")
        });
      }
    });
  }
  return { sheet: sh, map: map };
}

/* ======================================================================================
 * 2. SYNCHRONISATION AUTOMATIQUE LETTERBOXD (FLUX RSS)
 * ====================================================================================== */
function obtenirPseudoLetterboxd_() {
  const props = PropertiesService.getDocumentProperties();
  return (props.getProperty(LB_USER_KEY) || "").trim();
}

function lancerSynchroLetterboxdManuelle() {
  const ui = SpreadsheetApp.getUi();
  let pseudo = obtenirPseudoLetterboxd_();
  if (!pseudo) {
    const rep = ui.prompt(
      "🎞️ Pseudo Letterboxd",
      "Indique ton identifiant Letterboxd (ex. celui dans letterboxd.com/pseudo/) :",
      ui.ButtonSet.OK_CANCEL
    );
    if (rep.getSelectedButton() !== ui.Button.OK) return;
    pseudo = rep.getResponseText().trim().replace(/^@/, "");
    if (!pseudo) return;
    PropertiesService.getDocumentProperties().setProperty(LB_USER_KEY, pseudo);
  }
  const res = synchroniserLetterboxdRSS();
  ui.alert(
    `🎞️ Synchro Letterboxd (${pseudo}) :\n` +
    `• ${res.ajouts} nouveau(x) film(s) ajouté(s) dans Vus\n` +
    `• ${res.misesAJour} film(s) déjà présent(s) mis à jour\n` +
    `• ${res.critiques} critique(s) archivée(s)`
  );
}

function synchroniserLetterboxdRSS() {
  const pseudo = obtenirPseudoLetterboxd_();
  if (!pseudo) return { ajouts: 0, misesAJour: 0, critiques: 0 };

  const url = `https://letterboxd.com/${encodeURIComponent(pseudo)}/rss/`;
  const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (resp.getResponseCode() !== 200) {
    throw new Error(`Impossible de lire le flux RSS Letterboxd (HTTP ${resp.getResponseCode()}).`);
  }

  const doc = XmlService.parse(resp.getContentText());
  const root = doc.getRootElement();
  const channel = root.getChild("channel");
  if (!channel) return { ajouts: 0, misesAJour: 0, critiques: 0 };

  const lbNs = XmlService.getNamespace("letterboxd", "https://letterboxd.com");
  const props = PropertiesService.getDocumentProperties();
  let seenGuids = [];
  try { seenGuids = JSON.parse(props.getProperty(LB_GUIDS_KEY) || "[]"); } catch (e) {}
  const seenSet = new Set(seenGuids);

  const items = channel.getChildren("item").reverse(); // du plus ancien au plus récent
  const nouveaux = [];

  items.forEach(item => {
    const guid = (item.getChildText("guid") || "").trim();
    if (!guid || seenSet.has(guid)) return;

    const titreRaw = (item.getChildText("filmTitle", lbNs) || "").trim();
    const titre = sanitizeName(titreRaw);
    if (!titre) return;

    const ratingStr = (item.getChildText("memberRating", lbNs) || "").trim();
    const rat5 = ratingStr ? parseFloat(ratingStr) : NaN;
    const note10 = (!isNaN(rat5) && rat5 > 0) ? Math.round(rat5 * 2 * 10) / 10 : "";
    const rewatch = (item.getChildText("rewatch", lbNs) || "").trim().toLowerCase() === "yes";
    const watchedDate = (item.getChildText("watchedDate", lbNs) || "").trim();

    // Extraction propre du texte de critique depuis <description>
    const descHtml = item.getChildText("description") || "";
    const sansImg = descHtml.replace(/<p>\s*<img[^>]*>\s*<\/p>/gi, "");
    const texteBrut = sansImg
      .replace(/<\/p>\s*<p>/gi, "\n\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&#39;/g, "'")
      .trim();
    const critique = /^Watched on \w+ \d+, \d{4}\.?$/i.test(texteBrut) ? "" : texteBrut;

    nouveaux.push({ guid, titre, note10, rewatch, watchedDate, critique });
  });

  if (nouveaux.length === 0) return { ajouts: 0, misesAJour: 0, critiques: 0 };

  return avecVerrou(() => {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
    if (!sheet) throw new Error("Onglet LISTES introuvable.");

    const cfg = CONFIGS.find(c => c.pairKey === "films");
    const avoir = lireBloc(sheet, cfg.srcCheck, 2);
    const ancienAvoir = avoir.length;
    const vus = lireBloc(sheet, cfg.dstFilm, cfg.nbColsVus);
    const ancienVus = vus.length;
    const journal = lireBloc(sheet, JOURNAL_COL_TITLE, 3);
    const tableNotes = obtenirOuCreerTableNotes_();

    let ajouts = 0, misesAJour = 0, critiquesCount = 0;
    const logs = [];

    nouveaux.forEach(entry => {
      // 1. Retirer de Films — À voir si présent
      const idxAvoir = indexParCles(avoir.map(r => genererClesRecherche(r[0], "")), entry.titre, "");
      if (idxAvoir !== -1) avoir.splice(idxAvoir, 1);

      // 2. Ajouter ou mettre à jour dans Films — Vus (titre + note /10 uniquement)
      const idxVus = indexParCles(vus.map(r => genererClesRecherche(r[0], "")), entry.titre, "");
      if (idxVus !== -1) {
        if (entry.note10 !== "") vus[idxVus][1] = entry.note10;
        misesAJour++;
      } else {
        vus.push([entry.titre, entry.note10]);
        ajouts++;
      }

      // 3. Archiver dans NOTES_CRITIQUES + Journal E:G
      const cleNorm = "films|" + normaliserTexte(entry.titre);
      const existant = tableNotes.map.get(cleNorm);
      const noteFinale = entry.note10 !== "" ? entry.note10 : (existant ? existant.note : "");
      const critFinale = entry.critique || (existant ? existant.critique : "");
      const tagsInit = entry.rewatch ? "Rewatch" : (existant ? existant.tags : "");
      const dateIso = entry.watchedDate || Utilities.formatDate(new Date(), FUSEAU, "yyyy-MM-dd");

      const rowVals = [cleNorm, NOMS_CATEGORIES.films, entry.titre, "VU", noteFinale, dateIso, tagsInit, critFinale];
      if (existant) {
        tableNotes.sheet.getRange(existant.row, 1, 1, 8).setValues([rowVals]);
        existant.note = noteFinale;
        existant.critique = critFinale;
      } else {
        tableNotes.sheet.appendRow(rowVals);
        tableNotes.map.set(cleNorm, { row: tableNotes.sheet.getLastRow(), note: noteFinale, critique: critFinale, tags: tagsInit });
      }

      if (entry.critique) {
        critiquesCount++;
        const jIdx = journal.findIndex(r => normaliserTexte(sanitizeName(r[0])) === normaliserTexte(entry.titre));
        if (jIdx !== -1) {
          if (noteFinale !== "") journal[jIdx][1] = noteFinale;
          journal[jIdx][2] = entry.critique;
        } else {
          journal.unshift([entry.titre, noteFinale, entry.critique]);
        }
      }

      logs.push({
        type: entry.rewatch ? "REVISIONNAGE" : "VU",
        categorie: NOMS_CATEGORIES.films,
        titre: entry.titre,
        note: noteFinale,
        detail: "synchro RSS Letterboxd",
        source: "Letterboxd RSS"
      });

      seenSet.add(entry.guid);
    });

    if (avoir.length !== ancienAvoir) {
      ecrireBloc(sheet, cfg.srcCheck, 2, avoir, ancienAvoir);
      if (avoir.length > 0) styliserPlageTitres(sheet, cfg.srcCheck, DATA_START_ROW, avoir.length, " ❌", 10);
    }
    if (vus.length > 0) {
      ecrireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, vus, ancienVus);
      styliserPlageTitres(sheet, cfg.dstFilm, DATA_START_ROW, vus.length, "", 10);
    }
    if (critiquesCount > 0) {
      ecrireBloc(sheet, JOURNAL_COL_TITLE, 3, journal, journal.length);
    }
    if (typeof journaliser_ === "function" && logs.length > 0) journaliser_(logs);

    props.setProperty(LB_GUIDS_KEY, JSON.stringify(Array.from(seenSet).slice(-250)));
    return { ajouts, misesAJour, critiques: critiquesCount };
  });
}

/* ======================================================================================
 * 3. FICHE CRITIQUE & PRISE DE NOTES DEPUIS LA CELLULE ACTIVE
 * ====================================================================================== */
function ouvrirFicheNoteDepuisSelection() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getActiveSheet();
  let preselection = null;

  if (sheet && sheet.getName() === LISTES_SHEET_NAME) {
    const range = sheet.getActiveRange();
    if (range && range.getRow() >= DATA_START_ROW) {
      const r = range.getRow();
      const c = range.getColumn();
      for (const cfg of CONFIGS) {
        if (c === cfg.srcCheck || (cfg.srcNote && c === cfg.srcCheck + 1)) {
          const t = sanitizeName(sheet.getRange(r, cfg.srcCheck).getDisplayValue());
          if (t) preselection = { pairKey: cfg.pairKey, titre: t };
          break;
        }
        if (c === cfg.dstFilm || (cfg.nbColsVus >= 2 && c === cfg.dstFilm + 1)) {
          const t = sanitizeName(sheet.getRange(r, cfg.dstFilm).getDisplayValue());
          if (t) preselection = { pairKey: cfg.pairKey, titre: t };
          break;
        }
      }
    }
  }
  ouvrirFicheNote(preselection);
}

function ouvrirFicheNote(preselection) {
  const initJson = JSON.stringify(preselection || null).replace(/</g, "\\u003c");
  const html = HtmlService.createHtmlOutput(`
    <style>
      ${DIALOG_CSS}
      label.fld{display:block;font-size:11.5px;font-weight:bold;color:#1E293B;margin:8px 0 3px}
      .row2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
      select,input,textarea{width:100%;padding:7px 9px;border-radius:7px;border:1px solid #CBD5E1;font-family:inherit;font-size:12.5px;box-sizing:border-box}
      textarea{min-height:130px;resize:vertical;line-height:1.4}
      .hint{font-size:11px;color:#64748B;margin-top:3px;display:flex;justify-content:space-between}
      .conv{background:#E2E8F0;border:none;border-radius:5px;padding:2px 7px;font-size:10.5px;font-weight:bold;cursor:pointer;color:#0F172A}
    </style>
    <div class="card">
      <h3>✍️ Fiche Œuvre — Note & Critique</h3>
      <div class="row2">
        <div>
          <label class="fld">Catégorie :</label>
          <select id="cat" onchange="majSuggestions()">
            <option value="films">🎬 Films</option>
            <option value="series">📺 Séries</option>
            <option value="animes">✨ Animés</option>
            <option value="jeux">🎮 Jeux</option>
            <option value="comics">📚 Comics</option>
          </select>
        </div>
        <div>
          <label class="fld">Statut :</label>
          <select id="statut">
            <option value="VU">✔️ Vu / Terminé</option>
            <option value="EN_COURS">⏳ En cours</option>
            <option value="A_VOIR">❌ À voir</option>
          </select>
        </div>
      </div>

      <label class="fld">Titre de l'œuvre :</label>
      <input list="titresDL" id="titre" placeholder="Tape ou sélectionne le titre..." oninput="chargerFicheExistante()">
      <datalist id="titresDL"></datalist>

      <div class="row2">
        <div>
          <label class="fld">Note (/10) : <button type="button" class="conv" onclick="convertirSur5()">×2 (depuis /5)</button></label>
          <input type="number" id="note" min="0.5" max="10" step="0.5" placeholder="Ex : 8.5">
        </div>
        <div>
          <label class="fld">Tags (optionnel) :</label>
          <input type="text" id="tags" placeholder="Ex : VO, Salle, BO, Rewatch">
        </div>
      </div>

      <label class="fld">Notes personnelles / Critique :</label>
      <textarea id="critique" placeholder="Ce que tu as pensé de l'œuvre, rythme, mise en scène..." oninput="majCompteur()"></textarea>
      <div class="hint">
        <span id="etatExiste">Nouvelle entrée ou mise à jour</span>
        <span id="compteur">0 car.</span>
      </div>

      <div class="btns">
        <button class="run" id="btnSave" onclick="enregistrer()">💾 Enregistrer</button>
      </div>
    </div>
    <script>
      const PRESEL = ${initJson};
      let CATALOGUE = {};

      google.script.run.withSuccessHandler(data => {
        CATALOGUE = data || {};
        if (PRESEL) {
          document.getElementById('cat').value = PRESEL.pairKey || 'films';
          majSuggestions();
          document.getElementById('titre').value = PRESEL.titre || '';
          chargerFicheExistante();
        } else {
          majSuggestions();
        }
      }).chargerCataloguePourFiche();

      function majSuggestions() {
        const list = CATALOGUE[document.getElementById('cat').value] || [];
        document.getElementById('titresDL').innerHTML = list.map(x => '<option value="' + x.titre.replace(/"/g, '&quot;') + '">').join('');
      }

      function chargerFicheExistante() {
        const cat = document.getElementById('cat').value;
        const val = document.getElementById('titre').value.trim().toLowerCase();
        const hit = (CATALOGUE[cat] || []).find(x => x.titre.toLowerCase() === val);
        const info = document.getElementById('etatExiste');
        if (hit) {
          info.textContent = "📌 Fiche existante (" + hit.statut + ")";
          document.getElementById('statut').value = hit.statut === 'A_VOIR' ? 'VU' : hit.statut;
          if (hit.note) document.getElementById('note').value = hit.note;
          if (hit.tags) document.getElementById('tags').value = hit.tags;
          if (hit.critique) document.getElementById('critique').value = hit.critique;
          majCompteur();
        } else {
          info.textContent = "🆕 Sera ajouté à la base";
        }
      }

      function convertirSur5() {
        const el = document.getElementById('note');
        const v = parseFloat(el.value);
        if (!isNaN(v) && v > 0 && v <= 5) el.value = Math.round(v * 2 * 10) / 10;
      }

      function majCompteur() {
        document.getElementById('compteur').textContent = document.getElementById('critique').value.length + " car.";
      }

      function enregistrer() {
        const payload = {
          pairKey: document.getElementById('cat').value,
          statut: document.getElementById('statut').value,
          titre: document.getElementById('titre').value.trim(),
          note: document.getElementById('note').value.trim(),
          tags: document.getElementById('tags').value.trim(),
          critique: document.getElementById('critique').value.trim()
        };
        if (!payload.titre) { alert("Indique un titre."); return; }
        const btn = document.getElementById('btnSave');
        btn.disabled = true; btn.textContent = "⏳ Enregistrement...";
        google.script.run.withSuccessHandler(msg => {
          alert(msg);
          google.script.host.close();
        }).withFailureHandler(e => {
          btn.disabled = false; btn.textContent = "💾 Enregistrer";
          alert("Erreur : " + e.message);
        }).sauvegarderFicheNote(payload);
      }
    </script>`).setWidth(560).setHeight(530);
  SpreadsheetApp.getUi().showModalDialog(html, "Fiche Œuvre — Base de Données");
}

function chargerCataloguePourFiche() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  const res = { films: [], series: [], animes: [], jeux: [], comics: [] };
  if (!sheet) return res;

  const notesMap = obtenirOuCreerTableNotes_().map;
  const journalFilms = new Map();
  lireBloc(sheet, JOURNAL_COL_TITLE, 3).forEach(r => {
    const t = sanitizeName(r[0]);
    if (t && r[2]) journalFilms.set(normaliserTexte(t), String(r[2]));
  });

  collecterListes_(sheet).forEach(x => {
    if (!res[x.pairKey]) return;
    const cle = x.pairKey + "|" + normaliserTexte(x.titre);
    const noteEntry = notesMap.get(cle);
    const crit = (noteEntry && noteEntry.critique) || (x.pairKey === "films" ? journalFilms.get(normaliserTexte(x.titre)) : "") || "";
    res[x.pairKey].push({
      titre: x.titre,
      statut: x.statut,
      note: x.note || (noteEntry ? noteEntry.note : null),
      tags: noteEntry ? noteEntry.tags : "",
      critique: crit
    });
  });
  return res;
}

function sauvegarderFicheNote(payload) {
  const cfg = CONFIGS.find(c => c.pairKey === payload.pairKey);
  if (!cfg) throw new Error("Catégorie invalide.");
  const titre = sanitizeName(payload.titre);
  if (!titre) throw new Error("Titre invalide.");

  const parsedNote = payload.note ? parseFloat(String(payload.note).replace(",", ".")) : NaN;
  const note = (!isNaN(parsedNote) && parsedNote >= 0.5 && parsedNote <= 10) ? Math.round(parsedNote * 10) / 10 : "";
  const critique = (payload.critique || "").trim();
  const tags = (payload.tags || "").trim();
  const statut = payload.statut || "VU";

  return avecVerrou(() => {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
    if (!sheet) throw new Error("Onglet LISTES introuvable.");

    const largeurAvoir = cfg.srcNote ? 2 : 1;
    let avoir = lireBloc(sheet, cfg.srcCheck, largeurAvoir);
    const ancienNbAvoir = avoir.length;
    let vus = lireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, cfg.hasMatrix);
    const ancienNbVus = vus.length;

    const idxAvoir = indexParCles(avoir.map(r => genererClesRecherche(r[0], "")), titre, "");
    const idxVus = indexParCles(vus.map(r => genererClesRecherche(r[0], "")), titre, "");

    if (statut === "VU") {
      if (idxAvoir !== -1) avoir.splice(idxAvoir, 1);
      if (idxVus !== -1) {
        if (!cfg.hasMatrix && note !== "") vus[idxVus][1] = note;
      } else {
        const newRow = Array(cfg.nbColsVus).fill("");
        newRow[0] = titre;
        if (cfg.nbColsVus >= 2 && note !== "") newRow[1] = note;
        vus.push(newRow);
      }
    } else {
      const suffixe = statut === "EN_COURS" ? " ⏳" : " ❌";
      if (idxAvoir !== -1) {
        avoir[idxAvoir][0] = titre + suffixe;
        if (largeurAvoir === 2 && note !== "") avoir[idxAvoir][1] = note;
      } else if (idxVus === -1) {
        avoir.push(largeurAvoir === 2 ? [titre + suffixe, note] : [titre + suffixe]);
      }
    }

    ecrireBloc(sheet, cfg.srcCheck, largeurAvoir, avoir, ancienNbAvoir);
    if (avoir.length > 0) styliserPlageTitres(sheet, cfg.srcCheck, DATA_START_ROW, avoir.length, " ❌", 10);

    if (!cfg.hasMatrix) {
      ecrireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, vus, ancienNbVus);
      if (vus.length > 0) styliserPlageTitres(sheet, cfg.dstFilm, DATA_START_ROW, vus.length, "", 10);
    }

    const tableNotes = obtenirOuCreerTableNotes_();
    const cleNorm = payload.pairKey + "|" + normaliserTexte(titre);
    const existant = tableNotes.map.get(cleNorm);
    const dateAff = Utilities.formatDate(new Date(), FUSEAU, "yyyy-MM-dd");
    const rowValues = [
      cleNorm,
      NOMS_CATEGORIES[cfg.pairKey] || cfg.nom,
      titre,
      statut,
      note !== "" ? note : (existant ? existant.note : ""),
      dateAff,
      tags || (existant ? existant.tags : ""),
      critique || (existant ? existant.critique : "")
    ];

    if (existant) {
      tableNotes.sheet.getRange(existant.row, 1, 1, 8).setValues([rowValues]);
    } else {
      tableNotes.sheet.appendRow(rowValues);
    }

    if (payload.pairKey === "films" && statut === "VU" && (critique || note !== "")) {
      const journal = lireBloc(sheet, JOURNAL_COL_TITLE, 3);
      const jIdx = journal.findIndex(r => normaliserTexte(sanitizeName(r[0])) === normaliserTexte(titre));
      if (jIdx !== -1) {
        if (note !== "") journal[jIdx][1] = note;
        if (critique) journal[jIdx][2] = critique;
        ecrireBloc(sheet, JOURNAL_COL_TITLE, 3, journal, journal.length);
      } else if (critique) {
        journal.unshift([titre, note, critique]);
        ecrireBloc(sheet, JOURNAL_COL_TITLE, 3, journal, journal.length - 1);
      }
    }

    if (typeof journaliser_ === "function") {
      journaliser_([{
        type: statut,
        categorie: NOMS_CATEGORIES[cfg.pairKey] || cfg.nom,
        titre: titre,
        note: note,
        detail: critique ? "fiche critique enregistrée" : "mise à jour fiche",
        source: "Fiche BDD"
      }]);
    }

    return `✅ « ${titre} » enregistré (${statut}${note !== "" ? " • " + note + "/10" : ""}).`;
  });
}

/* ======================================================================================
 * 4. IMPORT RAPIDE (LISTE BRUTE OU CSV)
 * ====================================================================================== */
function ouvrirImportMasse() {
  const html = HtmlService.createHtmlOutput(`
    <style>
      ${DIALOG_CSS}
      select,textarea{width:100%;padding:8px;border-radius:7px;border:1px solid #CBD5E1;font-family:inherit;font-size:12px;box-sizing:border-box}
      textarea{min-height:190px;font-family:monospace;font-size:11.5px}
      .row{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px}
      label{font-size:11.5px;font-weight:bold;display:block;margin-bottom:3px}
    </style>
    <div class="card">
      <h3>📥 Import Rapide dans la Base</h3>
      <p>Colle une liste brute (<code>Titre - 8.5</code>, <code>Titre (4.5/5)</code>, <code>Titre</code>) ou un export CSV.</p>
      <div class="row">
        <div>
          <label>Catégorie cible :</label>
          <select id="cat">
            <option value="series">📺 Séries</option>
            <option value="animes">✨ Animés</option>
            <option value="jeux">🎮 Jeux</option>
            <option value="comics">📚 Comics</option>
            <option value="films">🎬 Films</option>
          </select>
        </div>
        <div>
          <label>Destination :</label>
          <select id="cible">
            <option value="AUTO">Auto (noté ➔ Vus, non noté ➔ À voir)</option>
            <option value="VU">Tout dans ✔️ Vus</option>
            <option value="A_VOIR">Tout dans ❌ À voir</option>
          </select>
        </div>
      </div>
      <textarea id="raw" placeholder="Severance - 9&#10;Frieren 4.5/5&#10;Hades II"></textarea>
      <div class="btns">
        <button class="run" id="btnImp" onclick="lancerImport()">📥 Importer</button>
      </div>
    </div>
    <pre id="out" style="display:none"></pre>
    <script>
      function lancerImport() {
        const raw = document.getElementById('raw').value.trim();
        if (!raw) { alert("Colle au moins une ligne."); return; }
        const btn = document.getElementById('btnImp');
        btn.disabled = true; btn.textContent = "⏳ Traitement...";
        google.script.run.withSuccessHandler(res => {
          const out = document.getElementById('out');
          out.style.display = "block"; out.textContent = res; btn.textContent = "✅ Import terminé";
        }).withFailureHandler(e => {
          btn.disabled = false; btn.textContent = "📥 Importer"; alert("Erreur : " + e.message);
        }).executerImportMasse({
          pairKey: document.getElementById('cat').value,
          mode: document.getElementById('cible').value,
          texte: raw
        });
      }
    </script>`).setWidth(560).setHeight(470);
  SpreadsheetApp.getUi().showModalDialog(html, "Import Rapide — Base de Données");
}

function executerImportMasse(params) {
  const cfg = CONFIGS.find(c => c.pairKey === params.pairKey);
  if (!cfg) throw new Error("Catégorie invalide.");
  const lignes = (params.texte || "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!lignes.length) throw new Error("Aucune ligne exploitable.");

  const parsed = [];
  if (/^Date,Name,Year/i.test(lignes[0])) {
    const rows = Utilities.parseCsv(params.texte);
    const hdr = rows[0].map(h => h.trim().toLowerCase());
    const iName = hdr.indexOf("name");
    const iRat = hdr.indexOf("rating");
    for (let i = 1; i < rows.length; i++) {
      const titre = sanitizeName(rows[i][iName] || "");
      if (!titre) continue;
      const rat5 = iRat !== -1 ? parseFloat(rows[i][iRat]) : NaN;
      parsed.push({ titre, note: (!isNaN(rat5) && rat5 > 0) ? Math.round(rat5 * 2 * 10) / 10 : "" });
    }
  } else {
    lignes.forEach(l => {
      let txt = l.replace(/^[-*•\d.)]+\s*/, "").trim();
      let note10 = "";
      const m5 = txt.match(/^(.*?)\s*(?:[-–—:|(]\s*)?(\d+(?:[.,]\d+)?)\s*\/\s*5\)?\s*$/);
      if (m5) {
        txt = m5[1].trim();
        const v = parseFloat(m5[2].replace(",", "."));
        if (!isNaN(v) && v > 0 && v <= 5) note10 = Math.round(v * 2 * 10) / 10;
      } else {
        const m10 = txt.match(/^(.*?)\s*(?:[-–—:|]\s*|\()(\d+(?:[.,]\d+)?)(?:\s*\/\s*10)?\)?\s*$/);
        if (m10) {
          const v = parseFloat(m10[2].replace(",", "."));
          if (!isNaN(v) && v >= 0.5 && v <= 10) { txt = m10[1].trim(); note10 = Math.round(v * 10) / 10; }
        }
      }
      const clean = sanitizeName(txt);
      if (clean) parsed.push({ titre: clean, note: note10 });
    });
  }

  return avecVerrou(() => {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
    if (!sheet) throw new Error("Onglet LISTES introuvable.");
    creerBackupListes(true, false, "import rapide BDD");

    const largeurAvoir = cfg.srcNote ? 2 : 1;
    const avoir = lireBloc(sheet, cfg.srcCheck, largeurAvoir);
    const ancienNbAvoir = avoir.length;
    const vus = lireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, cfg.hasMatrix);
    const ancienNbVus = vus.length;

    const connusVus = new Set();
    const connusAvoir = new Set();
    vus.forEach(r => genererClesRecherche(r[0], "").forEach(k => connusVus.add(k)));
    avoir.forEach(r => genererClesRecherche(r[0], "").forEach(k => connusAvoir.add(k)));

    let nbVusAjoutes = 0, nbAvoirAjoutes = 0, nbDoublons = 0;
    const logs = [];

    parsed.forEach(item => {
      const cles = genererClesRecherche(item.titre, "");
      if (cles.some(k => connusVus.has(k) || connusAvoir.has(k))) { nbDoublons++; return; }
      const versVu = params.mode === "VU" || (params.mode === "AUTO" && item.note !== "");
      if (versVu && !cfg.hasMatrix) {
        const newRow = Array(cfg.nbColsVus).fill("");
        newRow[0] = item.titre;
        if (cfg.nbColsVus >= 2 && item.note !== "") newRow[1] = item.note;
        vus.push(newRow);
        cles.forEach(k => connusVus.add(k));
        nbVusAjoutes++;
        logs.push({ type: "VU", categorie: NOMS_CATEGORIES[cfg.pairKey] || cfg.nom, titre: item.titre, note: item.note, detail: "import rapide", source: "Import BDD" });
      } else {
        avoir.push(largeurAvoir === 2 ? [item.titre + " ❌", item.note] : [item.titre + " ❌"]);
        cles.forEach(k => connusAvoir.add(k));
        nbAvoirAjoutes++;
        logs.push({ type: "AJOUT", categorie: NOMS_CATEGORIES[cfg.pairKey] || cfg.nom, titre: item.titre, detail: "import rapide ➔ À voir", source: "Import BDD" });
      }
    });

    if (nbAvoirAjoutes > 0) {
      ecrireBloc(sheet, cfg.srcCheck, largeurAvoir, avoir, ancienNbAvoir);
      styliserPlageTitres(sheet, cfg.srcCheck, DATA_START_ROW, avoir.length, " ❌", 10);
    }
    if (nbVusAjoutes > 0 && !cfg.hasMatrix) {
      ecrireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, vus, ancienNbVus);
      styliserPlageTitres(sheet, cfg.dstFilm, DATA_START_ROW, vus.length, "", 10);
    }
    if (typeof journaliser_ === "function" && logs.length > 0) journaliser_(logs);

    return `✅ Import terminé : +${nbVusAjoutes} Vus • +${nbAvoirAjoutes} À voir • ${nbDoublons} doublon(s) ignoré(s).`;
  });
}

/* ======================================================================================
 * 5. EXPLORATEUR MULTI-CRITÈRES DE LA BASE DE DONNÉES
 * ====================================================================================== */
function ouvrirExplorateurBDD() {
  const html = HtmlService.createHtmlOutput(`
    <style>
      ${DIALOG_CSS}
      .filters{display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:6px;margin-bottom:8px}
      input,select{padding:6px 8px;border-radius:6px;border:1px solid #CBD5E1;font-size:12px;font-family:inherit;width:100%;box-sizing:border-box}
      .chkrow{font-size:11.5px;color:#334155;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center}
      #res{max-height:390px;overflow:auto;border:1px solid #CBD5E1;border-radius:8px;background:#fff}
      .row-item{padding:8px 10px;border-bottom:1px solid #E2E8F0;display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
      .row-item:last-child{border-bottom:none}
      .meta{font-size:11px;color:#64748B;margin-top:2px}
      .crit{font-size:11.5px;color:#334155;background:#F8FAFC;border-left:3px solid #1B3B48;padding:4px 7px;margin-top:5px;border-radius:0 4px 4px 0}
      .pill{background:#1B3B48;color:#fff;padding:2px 7px;border-radius:99px;font-size:11px;font-weight:bold;white-space:nowrap}
      .tag{background:#E2E8F0;color:#1E293B;padding:1px 6px;border-radius:4px;font-size:10.5px;margin-left:4px}
      .btn-ed{background:#E2E8F0;border:none;border-radius:6px;padding:4px 8px;font-size:11px;font-weight:bold;cursor:pointer}
    </style>
    <div class="card">
      <h3>🔍 Explorateur Base de Données</h3>
      <div class="filters">
        <input id="q" placeholder="Titre, auteur, genre, tag, mot-clé..." oninput="filtrer()">
        <select id="fCat" onchange="filtrer()">
          <option value="ALL">Toutes cat.</option>
          <option value="films">🎬 Films</option>
          <option value="series">📺 Séries</option>
          <option value="animes">✨ Animés</option>
          <option value="jeux">🎮 Jeux</option>
          <option value="comics">📚 Comics</option>
        </select>
        <select id="fStat" onchange="filtrer()">
          <option value="ALL">Tous statuts</option>
          <option value="VU">✔️ Vus</option>
          <option value="EN_COURS">⏳ En cours</option>
          <option value="A_VOIR">❌ À voir</option>
        </select>
        <select id="fNote" onchange="filtrer()">
          <option value="0">Toutes notes</option>
          <option value="9">≥ 9/10</option>
          <option value="8">≥ 8/10</option>
          <option value="7">≥ 7/10</option>
        </select>
      </div>
      <div class="chkrow">
        <label style="cursor:pointer"><input type="checkbox" id="onlyCrit" onchange="filtrer()"> Uniquement avec critique / notes écrites</label>
        <span id="count">⏳ Chargement...</span>
      </div>
      <div id="res"></div>
    </div>
    <script>
      let ALL = [];
      function esc(s){return String(s||'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));}
      google.script.run.withSuccessHandler(data => { ALL = data || []; filtrer(); }).requeterBaseComplete();

      function filtrer() {
        const q = document.getElementById('q').value.trim().toLowerCase();
        const cat = document.getElementById('fCat').value;
        const st = document.getElementById('fStat').value;
        const minN = Number(document.getElementById('fNote').value);
        const onlyC = document.getElementById('onlyCrit').checked;

        const out = ALL.filter(x => {
          if (cat !== 'ALL' && x.pairKey !== cat) return false;
          if (st !== 'ALL' && x.statut !== st) return false;
          if (minN > 0 && (!x.note || x.note < minN)) return false;
          if (onlyC && !x.critique) return false;
          if (q) {
            const hay = (x.titre + ' ' + x.auteur + ' ' + x.genres + ' ' + x.saga + ' ' + x.tags + ' ' + x.critique).toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        document.getElementById('count').textContent = out.length + " résultat(s)";
        document.getElementById('res').innerHTML = out.slice(0, 80).map(x => {
          const infos = [x.categorie, x.annee, x.auteur, x.genres, x.plateformes].filter(Boolean).join(' • ');
          const tagHtml = x.tags ? '<span class="tag">' + esc(x.tags) + '</span>' : '';
          return '<div class="row-item"><div style="flex:1">' +
            '<div><b>' + esc(x.titre) + '</b> ' + (x.note ? '<span class="pill">' + x.note + '/10</span>' : '') + tagHtml + '</div>' +
            '<div class="meta">' + esc(infos) + '</div>' +
            (x.critique ? '<div class="crit">' + esc(x.critique) + '</div>' : '') +
            '</div><button class="btn-ed" onclick="editer(' + JSON.stringify({pairKey:x.pairKey, titre:x.titre}).replace(/"/g,'&quot;') + ')">✏️</button></div>';
        }).join('');
      }
      function editer(item) { google.script.run.ouvrirFicheNote(item); }
    </script>`).setWidth(680).setHeight(560);
  SpreadsheetApp.getUi().showModalDialog(html, "Base de Données — Recherche");
}

function requeterBaseComplete() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return [];

  const metaMap = obtenirOuCreerTableMeta_().map;
  const notesMap = obtenirOuCreerTableNotes_().map;
  const journalFilms = new Map();
  lireBloc(sheet, JOURNAL_COL_TITLE, 3).forEach(r => {
    const t = sanitizeName(r[0]);
    if (t && r[2]) journalFilms.set(normaliserTexte(t), String(r[2]));
  });

  return collecterListes_(sheet).map(x => {
    const cle = x.pairKey + "|" + normaliserTexte(x.titre);
    const meta = metaMap.get(cle) || {};
    const noteObj = notesMap.get(cle);
    const critique = (noteObj && noteObj.critique) || (x.pairKey === "films" ? journalFilms.get(normaliserTexte(x.titre)) : "") || "";
    return {
      pairKey: x.pairKey,
      categorie: x.categorie,
      titre: x.titre,
      statut: x.statut,
      note: x.note || (noteObj ? noteObj.note : null),
      tags: noteObj ? noteObj.tags : "",
      critique: critique,
      annee: meta.annee || "",
      auteur: meta.auteur || "",
      genres: meta.genres || "",
      saga: meta.saga || "",
      plateformes: meta.plateformes || ""
    };
  });
}

/* ======================================================================================
 * 6. ENRICHISSEMENT RELATIONNEL DES 5 CATÉGORIES (TMDB + JIKAN MAL + STEAM)
 * ====================================================================================== */
function obtenirCleTMDB_() {
  const docProps = PropertiesService.getDocumentProperties();
  const scrProps = PropertiesService.getScriptProperties();
  for (const k of ["TMDB_API_KEY", "TMDB_KEY", "API_KEY_TMDB", "tmdb_api_key", "tmdbKey"]) {
    const v = scrProps.getProperty(k) || (docProps && docProps.getProperty(k));
    if (v && v.trim()) return v.trim();
  }
  return "";
}

function lancerEnrichissementManuel() {
  const res = enrichirLotBDD_(35);
  SpreadsheetApp.getUi().alert(
    `🧬 Enrichissement BDD terminé :\n• +${res.ajoutes} fiche(s) indexée(s) dans « ${BDD_META_SHEET_NAME} »\n• ${res.restants} œuvre(s) restante(s) en file d'attente.`
  );
}

function enrichirLotBDD_(maxItems) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  if (!sheet) return { ajoutes: 0, restants: 0 };

  const meta = obtenirOuCreerTableMeta_();
  const apiKey = obtenirCleTMDB_();
  const items = collecterListes_(sheet);

  const queue = [];
  const vus = new Set();
  items.forEach(x => {
    const cle = x.pairKey + "|" + normaliserTexte(x.titre);
    if (vus.has(cle) || meta.map.has(cle)) return;
    if ((x.pairKey === "films" || x.pairKey === "series") && !apiKey) return;
    vus.add(cle);
    queue.push({ cle: cle, pairKey: x.pairKey, categorie: x.categorie, titre: x.titre });
  });

  const limite = Math.min(queue.length, maxItems || 35);
  const nouvellesLignes = [];
  const majIso = Utilities.formatDate(new Date(), FUSEAU, "yyyy-MM-dd");

  for (let i = 0; i < limite; i++) {
    const it = queue[i];
    const anneeMatch = it.titre.match(/\(((?:19|20)\d\d)\)/);
    const annee = anneeMatch ? anneeMatch[1] : "";
    const query = it.titre.replace(/\((?:19|20)\d\d\)/, "").trim();

    try {
      if (it.pairKey === "animes" || it.pairKey === "comics") {
        const endpoint = it.pairKey === "animes" ? "anime" : "manga";
        const url = `https://api.jikan.moe/v4/${endpoint}?q=${encodeURIComponent(query)}&limit=1`;
        const hit = (JSON.parse(UrlFetchApp.fetch(url, { muteHttpExceptions: true }).getContentText()).data || [])[0];
        if (!hit) {
          nouvellesLignes.push([it.cle, it.categorie, it.titre, annee, "", "", "", "", "", "", "", "", majIso]);
        } else {
          const auteurs = it.pairKey === "animes"
            ? (hit.studios || []).map(s => s.name).join(", ")
            : (hit.authors || []).map(a => a.name).join(", ");
          const genres = (hit.genres || []).map(g => g.name).join(", ");
          const format = it.pairKey === "animes"
            ? (hit.episodes ? hit.episodes + " ép." : "")
            : (hit.volumes ? hit.volumes + " tomes" : "");
          const yr = hit.year || (hit.published && hit.published.prop && hit.published.prop.from && hit.published.prop.from.year) || annee;
          const img = (hit.images && hit.images.jpg && hit.images.jpg.image_url) || "";
          nouvellesLignes.push([
            it.cle, it.categorie, hit.title_french || hit.title || it.titre, yr, format,
            auteurs, genres, "", hit.score || "", it.pairKey === "animes" ? "Crunchyroll / ADN" : "",
            img, "MAL:" + hit.mal_id, majIso
          ]);
        }
        Utilities.sleep(400);
      } else if (it.pairKey === "jeux") {
        const sUrl = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(query)}&l=french&cc=FR`;
        const hit = (JSON.parse(UrlFetchApp.fetch(sUrl, { muteHttpExceptions: true }).getContentText()).items || [])[0];
        if (!hit) {
          nouvellesLignes.push([it.cle, it.categorie, it.titre, annee, "", "", "", "", "", "", "", "", majIso]);
        } else {
          const dUrl = `https://store.steampowered.com/api/appdetails?appids=${hit.id}&l=french`;
          const detWrap = JSON.parse(UrlFetchApp.fetch(dUrl, { muteHttpExceptions: true }).getContentText())[String(hit.id)];
          const det = detWrap && detWrap.success ? detWrap.data : null;
          const devs = det && det.developers ? det.developers.join(", ") : "";
          const genres = det && det.genres ? det.genres.map(g => g.description).join(", ") : "";
          const yr = det && det.release_date && det.release_date.date ? (det.release_date.date.match(/\d{4}/) || [annee])[0] : annee;
          nouvellesLignes.push([
            it.cle, it.categorie, hit.name || it.titre, yr, "Jeu vidéo",
            devs, genres, "", det && det.metacritic ? det.metacritic.score : "", "PC / Consoles",
            hit.tiny_image || "", "STEAM:" + hit.id, majIso
          ]);
        }
        Utilities.sleep(250);
      } else {
        const type = it.pairKey === "series" ? "tv" : "movie";
        const sUrl = `https://api.themoviedb.org/3/search/${type}?api_key=${encodeURIComponent(apiKey)}&language=fr-FR&query=${encodeURIComponent(query)}${annee ? "&year=" + annee : ""}`;
        const hit = (JSON.parse(UrlFetchApp.fetch(sUrl, { muteHttpExceptions: true }).getContentText()).results || [])[0];
        if (!hit) {
          nouvellesLignes.push([it.cle, it.categorie, it.titre, annee, "", "", "", "", "", "", "", "", majIso]);
        } else {
          const dUrl = `https://api.themoviedb.org/3/${type}/${hit.id}?api_key=${encodeURIComponent(apiKey)}&language=fr-FR&append_to_response=credits,watch/providers`;
          const det = JSON.parse(UrlFetchApp.fetch(dUrl, { muteHttpExceptions: true }).getContentText());
          const auteur = type === "movie"
            ? ((det.credits && det.credits.crew) || []).filter(c => c.job === "Director").map(c => c.name).join(", ")
            : (det.created_by || []).map(c => c.name).join(", ");
          const genres = (det.genres || []).map(g => g.name).join(", ");
          const saga = (det.belongs_to_collection && det.belongs_to_collection.name) || "";
          const duree = type === "movie"
            ? (det.runtime ? det.runtime + " min" : "")
            : (det.number_of_seasons ? det.number_of_seasons + " saison(s)" : "");
          const frProv = det["watch/providers"] && det["watch/providers"].results && det["watch/providers"].results.FR;
          const plat = ((frProv && frProv.flatrate) || []).map(p => p.provider_name).join(", ");
          const poster = det.poster_path ? "https://image.tmdb.org/t/p/w342" + det.poster_path : "";
          const yr = (det.release_date || det.first_air_date || "").slice(0, 4) || annee;
          const notePub = det.vote_average ? Math.round(det.vote_average * 10) / 10 : "";

          nouvellesLignes.push([
            it.cle, it.categorie, det.title || det.name || it.titre, yr, duree,
            auteur, genres, saga, notePub, plat, poster, "TMDB:" + hit.id, majIso
          ]);
        }
        Utilities.sleep(120);
      }
    } catch (e) {
      console.warn("Enrichissement (" + it.titre + ") : " + e.message);
    }
  }

  if (nouvellesLignes.length > 0) {
    meta.sheet.getRange(meta.sheet.getLastRow() + 1, 1, nouvellesLignes.length, 13).setValues(nouvellesLignes);
  }
  return { ajoutes: nouvellesLignes.length, restants: Math.max(0, queue.length - limite) };
}

/* ======================================================================================
 * 7. AUTOMATISATIONS : ROUTINE NOCTURNE + SAISIE INTELLIGENTE (onEdit)
 * ====================================================================================== */
function installerAutomatisationsBDD() {
  const ui = SpreadsheetApp.getUi();
  let pseudo = obtenirPseudoLetterboxd_();
  if (!pseudo) {
    const rep = ui.prompt(
      "🎞️ Configuration Letterboxd RSS",
      "Indique ton pseudo Letterboxd pour la synchro automatique nocturne (ou laisse vide pour passer) :",
      ui.ButtonSet.OK_CANCEL
    );
    if (rep.getSelectedButton() === ui.Button.OK && rep.getResponseText().trim()) {
      pseudo = rep.getResponseText().trim().replace(/^@/, "");
      PropertiesService.getDocumentProperties().setProperty(LB_USER_KEY, pseudo);
    }
  }

  const cibles = ["routineNocturneBDD", "autoMigrationSurEdition"];
  ScriptApp.getProjectTriggers().forEach(t => {
    if (cibles.includes(t.getHandlerFunction())) ScriptApp.deleteTrigger(t);
  });

  ScriptApp.newTrigger("routineNocturneBDD")
    .timeBased()
    .everyDays(1)
    .atHour(4)
    .create();

  ScriptApp.newTrigger("autoMigrationSurEdition")
    .forSpreadsheet(SpreadsheetApp.getActiveSpreadsheet())
    .onEdit()
    .create();

  ui.alert(
    "✅ Automatisations actives :\n" +
    `1. Chaque nuit (4h) : synchro RSS Letterboxd${pseudo ? " (" + pseudo + ")" : ""}, enrichissement des métadonnées et bascule des sorties passées du Calendrier.\n` +
    "2. À chaque saisie dans LISTES : ajout auto de « ❌ » sur les nouveaux titres À voir, conversion /5 ➔ /10 et migration auto vers Vus dès qu'une note ou ✔️ est saisi."
  );
}

function routineNocturneBDD() {
  try { synchroniserLetterboxdRSS(); } catch (e) { console.error("RSS Letterboxd : " + e.message); }
  try { enrichirLotBDD_(40); } catch (e) { console.error("Enrichissement BDD : " + e.message); }
  try { importerSortiesCalendrierSilencieux_(); } catch (e) { console.error("Pont Calendrier : " + e.message); }
}

function importerSortiesCalendrierSilencieux_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const calSheet = [CALENDAR_SHEET_NAME].concat(CALENDAR_SHEET_FALLBACKS).map(n => ss.getSheetByName(n)).find(Boolean);
  const listesSheet = ss.getSheetByName(LISTES_SHEET_NAME);
  if (!calSheet || !listesSheet || typeof _indexerGrille_ !== "function") return;

  const connus = new Set();
  collecterListes_(listesSheet).forEach(x => genererClesRecherche(x.titre, "").forEach(k => connus.add(k)));

  const fullData = calSheet.getDataRange().getValues();
  const index = _indexerGrille_(fullData);
  const annees = typeof YEARS !== "undefined" ? YEARS : [2026, 2027, 2028, 2029];
  const width = typeof BLOC_WIDTH !== "undefined" ? BLOC_WIDTH : 5;
  const aujourdhui = new Date();
  aujourdhui.setHours(23, 59, 59, 999);

  const ajoutsParCat = {};
  annees.forEach(annee => {
    for (let m = 0; m < 12; m++) {
      const info = index.mois[`${annee}_${m}`];
      if (!info || info.ligneData === -1) continue;
      const rStart = info.ligneData - 1, cStart = info.colDebut - 1;
      for (let r = 0; r < info.nbLignesData; r++) {
        const row = fullData[rStart + r];
        if (!row) continue;
        const titre = sanitizeName(row[cStart + OFF_TITRE]);
        if (!titre) continue;
        const statut = (row[cStart + OFF_STATUT] || "").toString().trim();
        if (/[✔✅✓☑]/.test(statut) || /\bvu\b/i.test(statut)) continue;

        const valJour = row[cStart + OFF_JOUR];
        let dt = null;
        if (valJour instanceof Date && !isNaN(valJour.getTime())) dt = valJour;
        else {
          const j = parseInt(String(valJour || ""), 10);
          if (!isNaN(j) && j >= 1 && j <= 31) dt = new Date(annee, m, j, 12, 0, 0);
        }
        if (!dt || dt > aujourdhui) continue;

        const cles = genererClesRecherche(titre, "");
        if (cles.some(k => connus.has(k))) continue;
        cles.forEach(k => connus.add(k));

        const blocTxt = normaliserTexte(row.slice(cStart, cStart + width).join(" "));
        const pairKey = /anime|crunchyroll/.test(blocTxt) ? "animes"
                      : /serie|saison/.test(blocTxt) ? "series"
                      : /jeu|ps5|switch|steam/.test(blocTxt) ? "jeux"
                      : /comic|manga|bd/.test(blocTxt) ? "comics" : "films";
        (ajoutsParCat[pairKey] = ajoutsParCat[pairKey] || []).push(titre);
      }
    }
  });

  if (Object.keys(ajoutsParCat).length === 0) return;
  avecVerrou(() => {
    Object.keys(ajoutsParCat).forEach(pairKey => {
      const cfg = CONFIGS.find(c => c.pairKey === pairKey);
      if (!cfg) return;
      const largeur = cfg.srcNote ? 2 : 1;
      const avoir = lireBloc(listesSheet, cfg.srcCheck, largeur);
      const ancien = avoir.length;
      ajoutsParCat[pairKey].forEach(t => avoir.push(largeur === 2 ? [t + " ❌", ""] : [t + " ❌"]));
      ecrireBloc(listesSheet, cfg.srcCheck, largeur, avoir, ancien);
      styliserPlageTitres(listesSheet, cfg.srcCheck, DATA_START_ROW, avoir.length, " ❌", 10);
    });
  });
}

/** Déclencheur installable onEdit : assiste toute saisie manuelle dans LISTES */
function autoMigrationSurEdition(e) {
  if (!e || !e.range) return;
  const sheet = e.range.getSheet();
  if (sheet.getName() !== LISTES_SHEET_NAME) return;
  const row = e.range.getRow();
  const col = e.range.getColumn();
  if (row < DATA_START_ROW) return;

  const val = e.range.getDisplayValue().trim();
  if (!val) return;

  // 1. Conversion automatique si saisie sur 5 (ex: "4.5/5" ou "4,5/5")
  const m5 = val.match(/^(\d+(?:[.,]\d+)?)\s*\/\s*5$/);
  if (m5) {
    const n5 = parseFloat(m5[1].replace(",", "."));
    if (!isNaN(n5) && n5 > 0 && n5 <= 5) {
      e.range.setValue(Math.round(n5 * 2 * 10) / 10);
    }
  }

  for (const cfg of CONFIGS) {
    if (cfg.hasMatrix) continue;

    // 2. Édition dans une colonne "À voir"
    const estColTitreAvoir = col === cfg.srcCheck;
    const estColNoteAvoir = cfg.srcNote && col === cfg.srcCheck + 1;
    if (estColTitreAvoir || estColNoteAvoir) {
      const titreBrut = sheet.getRange(row, cfg.srcCheck).getDisplayValue().trim();
      const noteVal = cfg.srcNote ? sheet.getRange(row, cfg.srcCheck + 1).getValue() : "";
      const cocheVu = /[✔✅✓☑]/.test(titreBrut);
      const aUneNote = typeof noteVal === "number" && noteVal > 0;

      if (cocheVu || aUneNote) {
        const clean = sanitizeName(titreBrut);
        if (!clean) return;
        sauvegarderFicheNote({
          pairKey: cfg.pairKey,
          statut: "VU",
          titre: clean,
          note: aUneNote ? String(noteVal) : "",
          critique: ""
        });
      } else if (estColTitreAvoir && !/[❌⏳]/.test(titreBrut)) {
        // Ajout automatique du suffixe ❌ lors d'une saisie manuelle brute
        const clean = sanitizeName(titreBrut);
        if (clean) {
          sheet.getRange(row, cfg.srcCheck).setValue(clean + " ❌");
          styliserPlageTitres(sheet, cfg.srcCheck, row, 1, " ❌", 10);
        }
      }
      return;
    }

    // 3. Modification directe d'une note dans une colonne "Vus" -> synchro vers NOTES_CRITIQUES
    if (cfg.nbColsVus >= 2 && col === cfg.dstFilm + 1) {
      const titreVu = sanitizeName(sheet.getRange(row, cfg.dstFilm).getDisplayValue());
      const noteVu = e.range.getValue();
      if (titreVu && typeof noteVu === "number" && noteVu > 0) {
        const tableNotes = obtenirOuCreerTableNotes_();
        const cleNorm = cfg.pairKey + "|" + normaliserTexte(titreVu);
        const existant = tableNotes.map.get(cleNorm);
        const dateAff = Utilities.formatDate(new Date(), FUSEAU, "yyyy-MM-dd");
        if (existant) {
          tableNotes.sheet.getRange(existant.row, 5, 1, 2).setValues([[noteVu, dateAff]]);
        } else {
          tableNotes.sheet.appendRow([cleNorm, NOMS_CATEGORIES[cfg.pairKey] || cfg.nom, titreVu, "VU", noteVu, dateAff, "", ""]);
        }
      }
      return;
    }
  }
}

/* ======================================================================================
 * 8. API JSON POUR TON SITE WEB
 * ====================================================================================== */
function configurerApiJson() {
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getDocumentProperties();
  const suggestion = props.getProperty(API_SECRET_KEY) || Utilities.getUuid().slice(0, 16);
  const rep = ui.prompt(
    "🌐 Configurer l'API JSON (doGet)",
    "Définis ta clé secrète (?key=...).\nEndpoints : ?key=CLE&action=all | encours | recent | watchlist | top | stats",
    ui.ButtonSet.OK_CANCEL
  );
  if (rep.getSelectedButton() !== ui.Button.OK) return;
  const cle = rep.getResponseText().trim() || suggestion;
  props.setProperty(API_SECRET_KEY, cle);
  ui.alert(`✅ Clé API enregistrée : ${cle}\n\nURL : URL_WEBAPP?key=${cle}&action=all`);
}

function doGetBase_(e) {
  const json = obj => ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
  try {
    const params = (e && e.parameter) || {};
    const expected = PropertiesService.getDocumentProperties().getProperty(API_SECRET_KEY);
    if (!expected || params.key !== expected) {
      return json({ ok: false, error: "Clé API invalide ou non configurée." });
    }

    const action = (params.action || "all").toLowerCase();
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
    if (!sheet) return json({ ok: false, error: "Feuille LISTES introuvable." });

    const snap = lireSnapshot(sheet);
    if (action === "stats") return json({ ok: true, version: SCRIPT_VERSION, stats: calculerStats(snap) });

    const full = requeterBaseComplete();
    if (action === "encours") {
      return json({
        ok: true,
        updatedAt: new Date().toISOString(),
        enCours: full.filter(x => x.statut === "EN_COURS"),
        derniersVus: full.filter(x => x.statut === "VU" && x.critique).slice(0, 10)
      });
    }
    if (action === "watchlist") return json({ ok: true, watchlist: full.filter(x => x.statut === "A_VOIR" || x.statut === "EN_COURS") });
    if (action === "top") return json({ ok: true, top: full.filter(x => x.statut === "VU" && x.note >= 9) });
    if (action === "recent") return json({ ok: true, recent: full.filter(x => x.critique).slice(0, 25) });
    if (action === "all") return json({ ok: true, total: full.length, items: full });

    return json({ ok: false, error: "Action inconnue (all, encours, recent, watchlist, top, stats)." });
  } catch (err) {
    return json({ ok: false, error: err.message });
  }
}

// ─── Critiques ───
/****************************************************************************************
 * MÉDIATHÈQUE L'ŒIL CRITIQUE — FICHES CRITIQUES, TAGS & ANNULATION (Critiques_v14.gs)
 ****************************************************************************************/

const CRITIQUES_SHEET_NAME     = "📝 CRITIQUES";
const CRITIQUES_UNDO_STACK_KEY = "CRITIQUES_UNDO_STACK";
const CRITIQUES_UNDO_MAX       = 5;

function construireMenuCritiques_(ui) {
  ui.createMenu("📝 Critiques & Avis")
    .addItem("✍️ Rédiger / éditer la fiche (cellule sélectionnée)", "ouvrirFicheDepuisSelection")
    .addItem("🔍 Rechercher dans mes critiques & tags", "ouvrirExplorateurCritiques")
    .addSeparator()
    .addItem("↩️ Annuler la dernière fiche critique", "annulerDerniereFicheCritique")
    .addToUi();
}

function obtenirOuCreerTableCritiques_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(CRITIQUES_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(CRITIQUES_SHEET_NAME);
    sh.getRange(1, 1, 1, 7).setValues([[
      "CleNorm", "Categorie", "Titre", "Note_10", "Date_MAJ", "Tags", "Critique"
    ]]).setFontWeight("bold").setBackground("#1B3B48").setFontColor("#FFFFFF");
    sh.setFrozenRows(1);
    sh.setColumnWidth(3, 240);
    sh.setColumnWidth(6, 160);
    sh.setColumnWidth(7, 520);
  }
  const map = new Map();
  if (sh.getLastRow() >= 2) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 7).getValues().forEach((r, idx) => {
      if (r[0]) {
        map.set(String(r[0]), {
          row: idx + 2,
          cle: String(r[0]),
          categorie: String(r[1] || ""),
          titre: String(r[2] || ""),
          note: r[3] !== "" ? Number(r[3]) : "",
          dateMaj: r[4] || "",
          tags: String(r[5] || ""),
          critique: String(r[6] || "")
        });
      }
    });
  }
  return { sheet: sh, map: map };
}

/** Indexe les critiques Letterboxd (colonnes E:G de LISTES) avec gestion des alias bilingues. */
function indexJournalFilms_(sheet) {
  const mapByKey = new Map();
  const list = [];
  lireBloc(sheet, JOURNAL_COL_TITLE, 3).forEach(r => {
    const titre = sanitizeName(r[0]);
    if (!titre) return;
    const note = (typeof r[1] === "number" && r[1] > 0) ? r[1] : "";
    const review = (r[2] || "").toString().trim();
    const item = { titre: titre, note: note, review: review };
    list.push(item);
    if (review) {
      genererClesRecherche(titre, "").forEach(k => {
        if (!mapByKey.has(k)) mapByKey.set(k, item);
      });
    }
  });
  return { mapByKey: mapByKey, list: list };
}

/** Lit ou rétablit le statut d'un titre dans l'onglet Calendrier. */
function statutCalendrierPourTitre_(titre, nouveauStatutOpt) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const calSheet = [CALENDAR_SHEET_NAME].concat(CALENDAR_SHEET_FALLBACKS).map(n => ss.getSheetByName(n)).find(Boolean);
  if (!calSheet || typeof _indexerGrille_ !== "function") return null;

  const cibles = new Set(genererClesRecherche(titre, ""));
  if (cibles.size === 0) return null;

  const fullData = calSheet.getDataRange().getValues();
  const index = _indexerGrille_(fullData);

  for (const annee of YEARS) {
    for (let m = 0; m < 12; m++) {
      const info = index.mois[`${annee}_${m}`];
      if (!info || info.ligneData === -1) continue;
      const rStart = info.ligneData - 1, cStart = info.colDebut - 1;
      for (let r = 0; r < info.nbLignesData; r++) {
        if (!fullData[rStart + r]) continue;
        const titreCal = (fullData[rStart + r][cStart + OFF_TITRE] || "").toString();
        if (genererClesRecherche(titreCal, "").some(k => cibles.has(k))) {
          const ancien = (fullData[rStart + r][cStart + OFF_STATUT] || "").toString();
          if (nouveauStatutOpt !== undefined && nouveauStatutOpt !== null) {
            calSheet.getRange(info.ligneData + r, info.colDebut + OFF_STATUT).setValue(nouveauStatutOpt);
            try { _rafraichirCompteursRapide_(calSheet); } catch (e) {}
            try { mettreEnValeurProchaineSortie(); } catch (e) {}
            try { _invaliderCacheJSON_(); } catch (e) {}
          }
          return ancien;
        }
      }
    }
  }
  return null;
}

/** Ouvre la fiche critique préremplie depuis la cellule active dans LISTES. */
function ouvrirFicheDepuisSelection() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getActiveSheet();
  let preselection = null;

  if (sheet && sheet.getName().trim().toUpperCase() === LISTES_SHEET_NAME.toUpperCase()) {
    const range = sheet.getActiveRange();
    if (range && range.getRow() >= DATA_START_ROW) {
      const r = range.getRow();
      const c = range.getColumn();
      if (c >= JOURNAL_COL_TITLE && c <= JOURNAL_COL_REVIEW) {
        const t = sanitizeName(sheet.getRange(r, JOURNAL_COL_TITLE).getDisplayValue());
        if (t) preselection = { pairKey: "films", titre: t };
      } else {
        for (const cfg of CONFIGS) {
          if (c === cfg.srcCheck || (cfg.srcNote && c === cfg.srcCheck + 1)) {
            const t = sanitizeName(sheet.getRange(r, cfg.srcCheck).getDisplayValue());
            if (t) preselection = { pairKey: cfg.pairKey, titre: t };
            break;
          }
          if (c === cfg.dstFilm || (cfg.nbColsVus >= 2 && c >= cfg.dstFilm + 1 && c < cfg.dstFilm + cfg.nbColsVus)) {
            const t = sanitizeName(sheet.getRange(r, cfg.dstFilm).getDisplayValue());
            if (t) preselection = { pairKey: cfg.pairKey, titre: t };
            break;
          }
        }
      }
    }
  }
  ouvrirFicheCritique(preselection);
}

function ouvrirFicheCritique(preselection) {
  const initJson = JSON.stringify(preselection || null).replace(/</g, "\\u003c");
  const html = HtmlService.createHtmlOutput(`
    <style>
      ${DIALOG_CSS}
      label.fld{display:block;font-size:11.5px;font-weight:bold;color:#1E293B;margin:8px 0 3px}
      .row2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
      select,input,textarea{width:100%;padding:7px 9px;border-radius:7px;border:1px solid #CBD5E1;font-family:inherit;font-size:12.5px;box-sizing:border-box}
      textarea{min-height:140px;resize:vertical;line-height:1.45}
      .hint{font-size:11px;color:#64748B;margin-top:4px;display:flex;justify-content:space-between}
      .conv{background:#E2E8F0;border:none;border-radius:5px;padding:2px 7px;font-size:10.5px;font-weight:bold;cursor:pointer;color:#0F172A}
    </style>
    <div class="card">
      <h3>✍️ Fiche Critique & Tags</h3>
      <div class="row2">
        <div>
          <label class="fld">Catégorie :</label>
          <select id="cat" onchange="majSuggestions()">
            <option value="films">🎬 Films</option>
            <option value="series">📺 Séries</option>
            <option value="animes">✨ Animés</option>
            <option value="jeux">🎮 Jeux</option>
            <option value="comics">📚 Comics</option>
          </select>
        </div>
        <div>
          <label class="fld">Statut :</label>
          <select id="statut">
            <option value="VU">✔️ Vu / Terminé</option>
            <option value="EN_COURS">⏳ En cours</option>
            <option value="A_VOIR">❌ À voir</option>
          </select>
        </div>
      </div>

      <label class="fld">Titre de l'œuvre :</label>
      <input list="titresDL" id="titre" placeholder="Tape ou choisis un titre..." oninput="chargerExistante()">
      <datalist id="titresDL"></datalist>

      <div class="row2">
        <div>
          <label class="fld">Note (/10) : <button type="button" class="conv" onclick="conv5()">×2 (depuis /5)</button></label>
          <input type="number" id="note" min="0.5" max="10" step="0.5" placeholder="Ex : 8.5">
        </div>
        <div>
          <label class="fld">Tags (optionnel) :</label>
          <input type="text" id="tags" placeholder="Ex : VO, Salle, S2, BO, 100%">
        </div>
      </div>

      <label class="fld">Critique / Notes personnelles :</label>
      <textarea id="critique" placeholder="Mise en scène, rythme, écriture, ressenti..." oninput="majCompteur()"></textarea>
      <div class="hint">
        <span id="etat">Nouvelle fiche ou mise à jour</span>
        <span id="compteur">0 car.</span>
      </div>

      <div class="btns">
        <button class="run" id="btnSave" onclick="sauver()">💾 Enregistrer</button>
      </div>
    </div>
    <script>
      const PRESEL = ${initJson};
      let CAT = {};

      google.script.run.withSuccessHandler(data => {
        CAT = data || {};
        if (PRESEL) {
          document.getElementById('cat').value = PRESEL.pairKey || 'films';
          majSuggestions();
          document.getElementById('titre').value = PRESEL.titre || '';
          chargerExistante();
        } else {
          majSuggestions();
        }
      }).chargerCatalogueCritiques_();

      function majSuggestions() {
        const list = CAT[document.getElementById('cat').value] || [];
        document.getElementById('titresDL').innerHTML = list.map(x => '<option value="' + x.titre.replace(/"/g, '&quot;') + '">').join('');
      }

      function chargerExistante() {
        const cat = document.getElementById('cat').value;
        const val = document.getElementById('titre').value.trim().toLowerCase();
        const hit = (CAT[cat] || []).find(x => x.titre.toLowerCase() === val);
        const etat = document.getElementById('etat');
        if (hit) {
          etat.textContent = "📌 Déjà dans la base (" + hit.statut + ")";
          document.getElementById('statut').value = hit.statut;
          if (hit.note !== "") document.getElementById('note').value = hit.note;
          if (hit.tags) document.getElementById('tags').value = hit.tags;
          if (hit.critique) document.getElementById('critique').value = hit.critique;
          majCompteur();
        } else {
          etat.textContent = "🆕 Sera ajouté à LISTES";
        }
      }

      function conv5() {
        const el = document.getElementById('note');
        const v = parseFloat(el.value);
        if (!isNaN(v) && v > 0 && v <= 5) el.value = Math.round(v * 2 * 10) / 10;
      }

      function majCompteur() {
        document.getElementById('compteur').textContent = document.getElementById('critique').value.length + " car.";
      }

      function sauver() {
        const payload = {
          pairKey: document.getElementById('cat').value,
          statut: document.getElementById('statut').value,
          titre: document.getElementById('titre').value.trim(),
          note: document.getElementById('note').value.trim(),
          tags: document.getElementById('tags').value.trim(),
          critique: document.getElementById('critique').value.trim()
        };
        if (!payload.titre) { alert("Indique un titre."); return; }
        const btn = document.getElementById('btnSave');
        btn.disabled = true; btn.textContent = "⏳ Enregistrement...";
        google.script.run.withSuccessHandler(msg => {
          alert(msg);
          google.script.host.close();
        }).withFailureHandler(e => {
          btn.disabled = false; btn.textContent = "💾 Enregistrer";
          alert("Erreur : " + e.message);
        }).enregistrerFicheCritique(payload);
      }
    </script>`).setWidth(560).setHeight(540);
  SpreadsheetApp.getUi().showModalDialog(html, "Fiche Critique — Médiathèque");
}

function chargerCatalogueCritiques_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  const res = { films: [], series: [], animes: [], jeux: [], comics: [] };
  if (!sheet) return res;

  const critMap = obtenirOuCreerTableCritiques_().map;
  const journal = indexJournalFilms_(sheet);

  collecterListes_(sheet).forEach(x => {
    if (!res[x.pairKey]) return;
    const cle = x.pairKey + "|" + normaliserTexte(x.titre);
    const entry = critMap.get(cle);
    let critJournal = "";
    if (x.pairKey === "films") {
      const hitJ = genererClesRecherche(x.titre, "").map(k => journal.mapByKey.get(k)).find(Boolean);
      if (hitJ) critJournal = hitJ.review;
    }
    const crit = (entry && entry.critique) || critJournal || "";
    res[x.pairKey].push({
      titre: x.titre,
      statut: x.statut,
      note: x.note !== "" ? x.note : (entry ? entry.note : ""),
      tags: entry ? entry.tags : "",
      critique: crit
    });
  });
  return res;
}

function empilerUndoCritique_(snap) {
  try {
    const props = PropertiesService.getDocumentProperties();
    const pile = JSON.parse(props.getProperty(CRITIQUES_UNDO_STACK_KEY) || "[]");
    pile.push(snap);
    while (pile.length > CRITIQUES_UNDO_MAX) pile.shift();
    props.setProperty(CRITIQUES_UNDO_STACK_KEY, JSON.stringify(pile));
  } catch (e) { console.warn("Undo critique : " + e.message); }
}

function enregistrerFicheCritique(payload) {
  const cfg = CONFIGS.find(c => c.pairKey === payload.pairKey);
  if (!cfg) throw new Error("Catégorie invalide.");
  const titre = sanitizeName(payload.titre);
  if (!titre) throw new Error("Titre invalide.");

  const parsed = payload.note ? parseFloat(String(payload.note).replace(",", ".")) : NaN;
  const note = (!isNaN(parsed) && parsed >= 0.5 && parsed <= 10) ? Math.round(parsed * 10) / 10 : "";
  const critique = (payload.critique || "").trim();
  const tags = (payload.tags || "").trim();
  const statut = payload.statut || "VU";

  return avecVerrou(() => {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
    if (!sheet) throw new Error("Onglet LISTES introuvable.");

    const largeurAvoir = cfg.srcNote ? 2 : 1;
    const avoir = lireBloc(sheet, cfg.srcCheck, largeurAvoir);
    const ancienAvoir = avoir.length;
    const vus = lireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, cfg.hasMatrix);
    const ancienVus = vus.length;

    const idxAvoir = indexParCles(avoir.map(r => genererClesRecherche(r[0], "")), titre, "");
    const idxVus = indexParCles(vus.map(r => genererClesRecherche(r[0], "")), titre, "");

    // Vérifie si ce titre vient de la watchlist (soit directement dans À voir, soit déplacé par onEdit juste avant)
    let fromWatchlist = idxAvoir !== -1;
    let watchlistRowData = idxAvoir !== -1 ? avoir[idxAvoir].slice() : null;
    let venaitDeUndoMove = false;

    if (!fromWatchlist && idxVus !== -1) {
      try {
        const movePile = JSON.parse(PropertiesService.getDocumentProperties().getProperty(UNDO_STACK_KEY) || "[]");
        const dernierMove = movePile[movePile.length - 1];
        if (dernierMove && dernierMove.pairKey === payload.pairKey) {
          const cibles = new Set(genererClesRecherche(titre, ""));
          const itemMove = (dernierMove.items || []).find(it =>
            it.cree && genererClesRecherche(it.titre, "").some(k => cibles.has(k))
          );
          if (itemMove) {
            fromWatchlist = true;
            venaitDeUndoMove = true;
            watchlistRowData = largeurAvoir === 2 ? [itemMove.titre + " ❌", ""] : [itemMove.titre + " ❌"];
          }
        }
      } catch (e) {}
    }

    const table = obtenirOuCreerTableCritiques_();
    const cleNorm = payload.pairKey + "|" + normaliserTexte(titre);
    const existant = table.map.get(cleNorm);

    let journal = [];
    let jIdx = -1;
    if (payload.pairKey === "films") {
      journal = lireBloc(sheet, JOURNAL_COL_TITLE, 3);
      jIdx = indexParCles(journal.map(r => genererClesRecherche(r[0], "")), titre, "");
    }

    const prevCalStatus = statut === "VU" ? statutCalendrierPourTitre_(titre, null) : null;

    // Sauvegarde de l'état exact avant modification pour pouvoir tout annuler en 1 clic
    empilerUndoCritique_({
      pairKey: payload.pairKey,
      titre: titre,
      fromWatchlist: fromWatchlist,
      venaitDeUndoMove: venaitDeUndoMove,
      watchlistRowData: watchlistRowData,
      hadInVus: idxVus !== -1 && !venaitDeUndoMove,
      vusRowData: (idxVus !== -1 && !venaitDeUndoMove) ? [vus[idxVus][0], cfg.hasMatrix ? "" : vus[idxVus][1]] : null,
      existedInCritiques: !!existant,
      prevCritiqueRow: existant ? [existant.cle, existant.categorie, existant.titre, existant.note, existant.dateMaj, existant.tags, existant.critique] : null,
      hadInJournal: jIdx !== -1,
      journalRowData: jIdx !== -1 ? journal[jIdx].slice() : null,
      prevCalStatus: prevCalStatus
    });

    if (statut === "VU") {
      if (idxAvoir !== -1) avoir.splice(idxAvoir, 1);
      if (idxVus !== -1) {
        vus[idxVus][0] = titre + " " + CHECK_MARK;
        if (!cfg.hasMatrix && note !== "") vus[idxVus][1] = note;
      } else {
        const ligne = new Array(cfg.nbColsVus).fill("");
        ligne[0] = titre + " " + CHECK_MARK;
        if (cfg.nbColsVus >= 2 && note !== "") ligne[1] = note;
        vus.push(ligne);
        if (cfg.hasMatrix) copyMatrix(sheet, DATA_START_ROW + vus.length - 1, cfg);
      }
      try { mettreAJourCalendrier([titre]); } catch (e) {}
    } else {
      const suf = statut === "EN_COURS" ? " ⏳" : " ❌";
      if (idxAvoir !== -1) {
        avoir[idxAvoir][0] = titre + suf;
        if (largeurAvoir === 2 && note !== "") avoir[idxAvoir][1] = note;
      } else if (idxVus === -1) {
        avoir.push(largeurAvoir === 2 ? [titre + suf, note] : [titre + suf]);
      }
    }

    ecrireBloc(sheet, cfg.srcCheck, largeurAvoir, avoir, ancienAvoir);
    if (avoir.length > 0) styliserPlageTitres(sheet, cfg.srcCheck, DATA_START_ROW, avoir.length, " ❌", 10);

    ecrireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, vus, ancienVus);
    if (vus.length > 0) styliserPlageTitres(sheet, cfg.dstFilm, DATA_START_ROW, vus.length, " " + CHECK_MARK, 10);

    // Sauvegarde dans 📝 CRITIQUES
    const dateIso = Utilities.formatDate(new Date(), FUSEAU, "yyyy-MM-dd");
    const noteFinale = note !== "" ? note : (existant ? existant.note : "");
    const critFinale = critique || (existant ? existant.critique : "");
    const tagsFinaux = tags || (existant ? existant.tags : "");

    const rowVals = [cleNorm, NOMS_CATEGORIES[cfg.pairKey] || cfg.nom, titre, noteFinale, dateIso, tagsFinaux, critFinale];
    if (existant) table.sheet.getRange(existant.row, 1, 1, 7).setValues([rowVals]);
    else table.sheet.appendRow(rowVals);

    // Synchronisation avec le Journal E:G s'il s'agit d'un film
    if (payload.pairKey === "films" && statut === "VU" && (critique || note !== "")) {
      if (jIdx !== -1) {
        if (note !== "") journal[jIdx][1] = note;
        if (critique) journal[jIdx][2] = critique;
        ecrireBloc(sheet, JOURNAL_COL_TITLE, 3, journal, journal.length);
      } else if (critique) {
        const totalJ = [[titre + " " + CHECK_MARK, note, critique]].concat(journal);
        ecrireBloc(sheet, JOURNAL_COL_TITLE, 3, totalJ, journal.length);
        styliserPlageTitres(sheet, JOURNAL_COL_TITLE, DATA_START_ROW, totalJ.length, " " + CHECK_MARK, 10);
      }
    }

    if (typeof journaliser_ === "function") {
      journaliser_([{
        type: statut,
        categorie: NOMS_CATEGORIES[cfg.pairKey] || cfg.nom,
        titre: titre,
        note: noteFinale,
        detail: critique ? "critique enregistrée" : "mise à jour fiche",
        source: "Fiche Critique"
      }]);
    }

    return `✅ « ${titre} » enregistré (${statut}${noteFinale !== "" ? " • " + noteFinale + "/10" : ""}).`;
  });
}

/** Annule la dernière fiche critique enregistrée et remet le titre dans À voir (watchlist) s'il en venait. */
function annulerDerniereFicheCritique() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const props = PropertiesService.getDocumentProperties();
  const pile = JSON.parse(props.getProperty(CRITIQUES_UNDO_STACK_KEY) || "[]");
  if (pile.length === 0) {
    ss.toast("Aucune fiche critique à annuler.", "Annuler ↩️", 4);
    return;
  }

  const snap = pile.pop();
  props.setProperty(CRITIQUES_UNDO_STACK_KEY, JSON.stringify(pile));

  const cfg = CONFIGS.find(c => c.pairKey === snap.pairKey);
  if (!cfg) return;
  const catNom = NOMS_CATEGORIES[cfg.pairKey] || cfg.nom;

  avecVerrou(() => {
    const sheet = ss.getSheetByName(LISTES_SHEET_NAME);
    if (sheet) {
      // 1. Restituer Vus (ou retirer le titre s'il venait de la watchlist / d'un ajout)
      const vus = lireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, cfg.hasMatrix);
      const ancienVus = vus.length;
      const idxVus = indexParCles(vus.map(r => genererClesRecherche(r[0], "")), snap.titre, "");

      if (snap.hadInVus && snap.vusRowData) {
        if (idxVus !== -1) {
          vus[idxVus][0] = snap.vusRowData[0];
          if (!cfg.hasMatrix) vus[idxVus][1] = snap.vusRowData[1];
        } else {
          const ligne = new Array(cfg.nbColsVus).fill("");
          ligne[0] = snap.vusRowData[0];
          if (!cfg.hasMatrix) ligne[1] = snap.vusRowData[1];
          vus.push(ligne);
          if (cfg.hasMatrix) copyMatrix(sheet, DATA_START_ROW + vus.length - 1, cfg);
        }
      } else if (idxVus !== -1) {
        vus.splice(idxVus, 1);
      }
      ecrireBloc(sheet, cfg.dstFilm, cfg.nbColsVus, vus, ancienVus);
      if (vus.length > 0) styliserPlageTitres(sheet, cfg.dstFilm, DATA_START_ROW, vus.length, " " + CHECK_MARK, 10);

      // 2. Remettre dans À voir (watchlist) si le titre en provenait
      const largeurAvoir = cfg.srcNote ? 2 : 1;
      const avoir = lireBloc(sheet, cfg.srcCheck, largeurAvoir);
      const ancienAvoir = avoir.length;
      const idxAvoir = indexParCles(avoir.map(r => genererClesRecherche(r[0], "")), snap.titre, "");

      if (snap.fromWatchlist && snap.watchlistRowData) {
        if (idxAvoir !== -1) avoir[idxAvoir] = snap.watchlistRowData.slice();
        else avoir.push(snap.watchlistRowData.slice());
      } else if (idxAvoir !== -1) {
        avoir.splice(idxAvoir, 1);
      }
      ecrireBloc(sheet, cfg.srcCheck, largeurAvoir, avoir, ancienAvoir);
      if (avoir.length > 0) styliserPlageTitres(sheet, cfg.srcCheck, DATA_START_ROW, avoir.length, " ❌", 10);

      // 3. Restituer Journal E:G si film
      if (snap.pairKey === "films") {
        const journal = lireBloc(sheet, JOURNAL_COL_TITLE, 3);
        const ancienJ = journal.length;
        const jIdx = indexParCles(journal.map(r => genererClesRecherche(r[0], "")), snap.titre, "");
        if (snap.hadInJournal && snap.journalRowData) {
          if (jIdx !== -1) journal[jIdx] = snap.journalRowData.slice();
          else journal.unshift(snap.journalRowData.slice());
        } else if (jIdx !== -1) {
          journal.splice(jIdx, 1);
        }
        ecrireBloc(sheet, JOURNAL_COL_TITLE, 3, journal, ancienJ);
        if (journal.length > 0) styliserPlageTitres(sheet, JOURNAL_COL_TITLE, DATA_START_ROW, journal.length, " " + CHECK_MARK, 10);
      }
    }

    // 4. Restituer 📝 CRITIQUES
    const table = obtenirOuCreerTableCritiques_();
    const cleNorm = snap.pairKey + "|" + normaliserTexte(snap.titre);
    const existant = table.map.get(cleNorm);
    if (snap.existedInCritiques && snap.prevCritiqueRow) {
      if (existant) table.sheet.getRange(existant.row, 1, 1, 7).setValues([snap.prevCritiqueRow]);
      else table.sheet.appendRow(snap.prevCritiqueRow);
    } else if (existant) {
      table.sheet.deleteRow(existant.row);
    }

    // 5. Rétablir le statut dans 📅 CALENDRIER 2026-2029 si modifié
    if (snap.prevCalStatus !== null && snap.prevCalStatus !== undefined && snap.prevCalStatus !== "✔️") {
      try { statutCalendrierPourTitre_(snap.titre, snap.prevCalStatus); } catch (e) {}
    }

    // 6. Nettoyer la pile undo du déplacement auto si on venait de là
    if (snap.venaitDeUndoMove) {
      try {
        const movePile = JSON.parse(props.getProperty(UNDO_STACK_KEY) || "[]");
        if (movePile.length > 0) {
          movePile.pop();
          props.setProperty(UNDO_STACK_KEY, JSON.stringify(movePile));
        }
      } catch (e) {}
    }

    // 7. Nettoyer l'entrée du journal des modifications si c'était un nouvel ajout en Vus
    if (!snap.hadInVus && typeof retirerDernierVuLog_ === "function") {
      retirerDernierVuLog_(catNom, snap.titre);
    }
  });

  const msgWatchlist = snap.fromWatchlist ? ` et remis dans ${cfg.nom} — À voir` : "";
  ss.toast(
    `Fiche annulée pour « ${snap.titre} »${msgWatchlist}.` + (pile.length > 0 ? ` (${pile.length} annulation(s) restante(s))` : ""),
    "Annulé ↩️", 5
  );
}

function ouvrirExplorateurCritiques() {
  const html = HtmlService.createHtmlOutput(`
    <style>
      ${DIALOG_CSS}
      .filters{display:grid;grid-template-columns:2fr 1fr 1fr;gap:6px;margin-bottom:6px}
      input[type="text"],select{padding:6px 8px;border-radius:6px;border:1px solid #CBD5E1;font-size:12px;font-family:inherit;width:100%;box-sizing:border-box}
      .subbar{display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#64748B;margin-bottom:6px}
      #res{max-height:390px;overflow:auto;border:1px solid #CBD5E1;border-radius:8px;background:#fff}
      .item{padding:9px 11px;border-bottom:1px solid #E2E8F0;display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
      .item:last-child{border-bottom:none}
      .crit{font-size:11.5px;color:#334155;background:#F8FAFC;border-left:3px solid #1B3B48;padding:5px 8px;margin-top:5px;border-radius:0 4px 4px 0;white-space:pre-wrap}
      .pill{background:#1B3B48;color:#fff;padding:2px 7px;border-radius:99px;font-size:11px;font-weight:bold}
      .tag{background:#E2E8F0;color:#1E293B;padding:1px 6px;border-radius:4px;font-size:10.5px;margin-left:5px}
      .btn-ed{background:#E2E8F0;border:none;border-radius:6px;padding:4px 8px;font-size:11px;font-weight:bold;cursor:pointer}
    </style>
    <div class="card">
      <h3>🔍 Mes Critiques & Notes (5 catégories)</h3>
      <div class="filters">
        <input type="text" id="q" placeholder="Titre, tag, mot dans une critique..." oninput="filtrer()">
        <select id="fCat" onchange="filtrer()">
          <option value="ALL">Toutes catégories</option>
          <option value="films">🎬 Films</option>
          <option value="series">📺 Séries</option>
          <option value="animes">✨ Animés</option>
          <option value="jeux">🎮 Jeux</option>
          <option value="comics">📚 Comics</option>
        </select>
        <select id="fNote" onchange="filtrer()">
          <option value="0">Toutes notes</option>
          <option value="9">≥ 9/10</option>
          <option value="8">≥ 8/10</option>
          <option value="7">≥ 7/10</option>
        </select>
      </div>
      <div class="subbar">
        <span id="count">⏳ Chargement...</span>
        <label style="cursor:pointer;display:flex;align-items:center;gap:4px">
          <input type="checkbox" id="showAllRated" onchange="filtrer()"> Inclure aussi les œuvres notées sans texte
        </label>
      </div>
      <div id="res"></div>
    </div>
    <script>
      let ALL = [];
      let CURRENT = [];
      function esc(s){return String(s||'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));}

      google.script.run
        .withSuccessHandler(data => { ALL = data || []; filtrer(); })
        .withFailureHandler(err => { document.getElementById('count').textContent = "❌ Erreur : " + err.message; })
        .listerToutesLesCritiques_();

      function filtrer() {
        const q = document.getElementById('q').value.trim().toLowerCase();
        const cat = document.getElementById('fCat').value;
        const minN = Number(document.getElementById('fNote').value);
        const includeAll = document.getElementById('showAllRated').checked;

        CURRENT = ALL.filter(x => {
          if (!includeAll && !x.critique && !x.tags) return false;
          if (cat !== 'ALL' && x.pairKey !== cat) return false;
          if (minN > 0 && (!x.note || x.note < minN)) return false;
          if (q && !(x.titre + ' ' + x.tags + ' ' + x.critique).toLowerCase().includes(q)) return false;
          return true;
        });

        document.getElementById('count').textContent = CURRENT.length + " résultat(s)";
        if (CURRENT.length === 0) {
          document.getElementById('res').innerHTML = '<div style="padding:16px;text-align:center;color:#64748B;font-size:12px">Aucune critique trouvée avec ces filtres.</div>';
          return;
        }
        document.getElementById('res').innerHTML = CURRENT.slice(0, 100).map((x, idx) =>
          '<div class="item"><div style="flex:1">' +
          '<div><b>' + esc(x.titre) + '</b> <span style="font-size:11px;color:#64748B">(' + esc(x.categorie) + ')</span> ' +
          (x.note !== "" ? '<span class="pill">' + x.note + '/10</span>' : '') +
          (x.tags ? '<span class="tag">' + esc(x.tags) + '</span>' : '') + '</div>' +
          (x.critique ? '<div class="crit">' + esc(x.critique) + '</div>' : '') +
          '</div><button class="btn-ed" onclick="editerIdx(' + idx + ')">✏️</button></div>'
        ).join('');
      }

      function editerIdx(idx) {
        const item = CURRENT[idx];
        if (!item) return;
        google.script.run.ouvrirFicheCritique({ pairKey: item.pairKey, titre: item.titre });
      }
    </script>`).setWidth(680).setHeight(560);
  SpreadsheetApp.getUi().showModalDialog(html, "Mes Critiques & Avis");
}

function listerToutesLesCritiques_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(LISTES_SHEET_NAME);
  const out = [];
  const vusCles = new Set();

  const marquerVu = (pairKey, titre) => {
    vusCles.add(pairKey + "|" + normaliserTexte(titre));
    genererClesRecherche(titre, "").forEach(k => vusCles.add(pairKey + "|" + k));
  };
  const dejaVu = (pairKey, titre) => {
    if (vusCles.has(pairKey + "|" + normaliserTexte(titre))) return true;
    return genererClesRecherche(titre, "").some(k => vusCles.has(pairKey + "|" + k));
  };

  const cat = chargerCatalogueCritiques_();
  Object.keys(cat).forEach(pairKey => {
    cat[pairKey].forEach(x => {
      marquerVu(pairKey, x.titre);
      out.push({
        pairKey: pairKey,
        categorie: NOMS_CATEGORIES[pairKey] || pairKey,
        titre: x.titre,
        note: x.note,
        tags: x.tags,
        critique: x.critique
      });
    });
  });

  const table = obtenirOuCreerTableCritiques_();
  table.map.forEach(entry => {
    const pairKey = entry.cle.split("|")[0] || "films";
    if (!dejaVu(pairKey, entry.titre)) {
      marquerVu(pairKey, entry.titre);
      out.push({
        pairKey: pairKey,
        categorie: entry.categorie || NOMS_CATEGORIES[pairKey] || pairKey,
        titre: entry.titre,
        note: entry.note,
        tags: entry.tags,
        critique: entry.critique
      });
    }
  });

  if (sheet) {
    indexJournalFilms_(sheet).list.forEach(j => {
      if (j.review && !dejaVu("films", j.titre)) {
        marquerVu("films", j.titre);
        out.push({
          pairKey: "films",
          categorie: NOMS_CATEGORIES.films,
          titre: j.titre,
          note: j.note,
          tags: "",
          critique: j.review
        });
      }
    });
  }

  return out.sort((a, b) => Number(!!b.critique) - Number(!!a.critique) || a.titre.localeCompare(b.titre, "fr", { sensitivity: "base" }));
}

// ─── Steelbooks ───
function creerCategorieSteelbooks() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheets = ss.getSheets();

  const findSheet = (target) => sheets.find(s => s.getName().trim().toUpperCase() === target.toUpperCase());
  const listes = findSheet("LISTES");
  const sbSheet = findSheet("STEELBOOK/BLURAY");

  if (!listes || !sbSheet) {
    const noms = sheets.map(s => `"${s.getName()}"`).join(", ");
    throw new Error(`Introuvable. Onglets présents dans ce fichier : ${noms}`);
  }

  // 1. Étendre LISTES à 45 colonnes (AO -> AS)
  if (listes.getMaxColumns() < 45) {
    listes.insertColumnsAfter(listes.getMaxColumns(), 45 - listes.getMaxColumns());
  }

  // 2. Séparateur colonne AO (41) + En-têtes AP:AS (42 à 45)
  listes.setColumnWidth(41, 22);
  listes.setColumnWidth(42, 230);
  listes.setColumnWidth(43, 130);
  listes.setColumnWidth(44, 240);
  listes.setColumnWidth(45, 110);

  listes.getRange(1, 41, listes.getMaxRows(), 1).setBackground("#E2E8F0");

  listes.getRange("AP1:AQ1").merge().setValue("💿 STEELBOOKS — POSSÉDÉS")
    .setBackground("#1E3A5F").setFontColor("#FFFFFF").setFontWeight("bold").setHorizontalAlignment("center");
  listes.getRange("AP2:AQ2").setValues([["Titre du Steelbook", "Groupe / Réal"]])
    .setBackground("#2C5282").setFontColor("#FFFFFF").setFontWeight("bold").setHorizontalAlignment("center");

  listes.getRange("AR1:AS1").merge().setValue("💿 STEELBOOKS — À ACHETER")
    .setBackground("#334E68").setFontColor("#FFFFFF").setFontWeight("bold").setHorizontalAlignment("center");
  listes.getRange("AR2:AS2").setValues([["Steelbook recherché", "Priorité / Prix"]])
    .setBackground("#486581").setFontColor("#FFFFFF").setFontWeight("bold").setHorizontalAlignment("center");

  // 3. Lecture automatique de STEELBOOKBLURAY
  const maxR = Math.min(sbSheet.getLastRow(), 100);
  const vals = sbSheet.getRange(5, 1, maxR - 4, 13).getDisplayValues();
  const bgs  = sbSheet.getRange(5, 1, maxR - 4, 13).getBackgrounds();

  const possedes = [];
  const aAcheter = [];

  [2, 6, 10].forEach(cIdx => {
    let groupe = cIdx === 10 ? "AUTRES" : "";
    for (let r = 0; r < vals.length; r++) {
      const titre = (vals[r][cIdx] || "").trim();
      const statut = (vals[r][cIdx + 1] || "").trim();
      const prixLien = (vals[r][cIdx + 2] || "").trim();
      const bg = (bgs[r][cIdx] || "").toLowerCase();

      if (bg === "#000000") {
        groupe = titre;
        continue;
      }
      if (!titre || titre === "I") continue;

      const prio = bg === "#b6d7a8" ? "Prioritaire" : (bg === "#f9cb9c" ? "Secondaire" : "");
      const infoAcheter = [prio, groupe, prixLien].filter(Boolean).join(" • ");

      if (statut === "✔️") {
        possedes.push([titre + " ✔️", groupe]);
      } else {
        aAcheter.push([titre + " ❌", infoAcheter]);
      }
    }
  });

  // 4. Écriture dans LISTES
  if (possedes.length > 0) {
    listes.getRange(3, 42, possedes.length, 2).setValues(possedes);
    if (typeof styliserPlageTitres === "function") {
      styliserPlageTitres(listes, 42, 3, possedes.length, " ✔️", 10);
    }
  }
  if (aAcheter.length > 0) {
    listes.getRange(3, 44, aAcheter.length, 2).setValues(aAcheter);
    if (typeof styliserPlageTitres === "function") {
      styliserPlageTitres(listes, 44, 3, aAcheter.length, " ❌", 10);
    }
  }

  ss.toast(
    `${possedes.length} possédé(s) et ${aAcheter.length} à acheter importés dans LISTES !`,
    "Steelbooks créés 💿", 6
  );
}