#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
Scraper de bandes-annonces — v3.0
Sources : CineHorizons, Allociné (films + séries), TMDb (films + séries récents),
          flux RSS YouTube de chaînes officielles.

Sorties :
- bande_annonces.json             (source de vérité, lue par bande-annonces.html)
- bande_annonces_blocs.html       (format historique lazy-load, conservé pour l'accueil)
- scripts/bande_annonces_log.json (identifiants déjà vus — jamais purgé)
- Envoi automatique des nouveautés (date de sortie >= 2026) vers Google Apps Script
"""

import os
import html
import re
import unicodedata
import json
import time
import logging
import argparse
import tempfile
import xml.etree.ElementTree as ET
from datetime import datetime, date, timedelta
from pathlib import Path
from typing import List, Optional, Callable, TypeVar, Dict
from urllib.parse import urljoin, unquote
from contextlib import contextmanager

import requests
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright, Page, Route

# ------------------------------
# CONFIGURATION
# ------------------------------

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent

LOG_FILE = SCRIPT_DIR / "bande_annonces_log.json"
JSON_FILE = ROOT_DIR / "bande_annonces.json"
LEGACY_HTML_FILE = ROOT_DIR / "bande_annonces_blocs.html"

APPS_SCRIPT_URL = (
    "https://script.google.com/macros/s/"
    "AKfycbwQe6wGGkeOKyNqnrSPbn4ybjaP9ktf-LkMqTTQYNDPGfGAUx6j0wAH4ELj5eH8AHVoyA/exec"
)
ENABLE_SHEET_PROPOSITIONS = True
SEND_PROPOSITIONS_ON_BACKFILL = False
SHEET_MIN_YEAR = 2026

LIST_CINE_URL = "https://www.cinehorizons.net/bandes-annonces-prochains-films"
LIST_ALLOCINE_URL = "https://www.allocine.fr/video/bandes-annonces/plus-recentes/"
LIST_ALLOCINE_SERIES_URL = "https://www.allocine.fr/series/video/recentes/"


def _load_tmdb_key() -> str:
    key = os.environ.get("TMDB_API_KEY", "").strip()
    if key:
        return key
    f = SCRIPT_DIR / "tmdb_key.txt"
    return f.read_text(encoding="utf-8").strip() if f.exists() else ""


TMDB_API_KEY = _load_tmdb_key()
TMDB_BASE_URL = "https://api.themoviedb.org/3"
TMDB_IMG = "https://image.tmdb.org/t/p/w780"
TMDB_MOVIE_ENDPOINTS = ["upcoming", "now_playing"]
TMDB_TV_ENDPOINTS = ["on_the_air"]
TMDB_TRAILER_MAX_AGE_DAYS = 30

YOUTUBE_CHANNELS = [
    "@AlloCine",
    "@warnerbrosfr",
    "@SonyPicturesFR",
    "UChbOoefuXz17nioY3sgvZxQ",  # Universal Pictures France
    "@disneyfr",
    "@NetflixFrance",
]
YOUTUBE_MAX_PER_CHANNEL = 15
YOUTUBE_KEYWORDS = re.compile(r"bande[- ]?annonce|trailer|teaser", re.I)

MAX_SYNOPSIS_LEN = 500

RETENTION_DAYS = 365
MAX_ITEMS = 250
LEGACY_MAX_CARDS = 120

DEFAULT_MAX_NEW_PER_SOURCE_PER_RUN = 8
DEFAULT_MAX_CATCHUP = 30

MAX_PAGES_CINE = 15
MAX_PAGES_ALLOCINE = 15
MAX_PAGES_ALLOCINE_SERIES = 6
MAX_PAGES_TMDB = 5

BACKFILL_MAX_PAGES_CINE = 40
BACKFILL_MAX_PAGES_ALLOCINE = 40
BACKFILL_MAX_PAGES_ALLOCINE_SERIES = 15
BACKFILL_MAX_PAGES_TMDB = 10

CATCHUP_MAX_PAGES_CINE = 30
CATCHUP_MAX_PAGES_ALLOCINE = 30
CATCHUP_MAX_PAGES_ALLOCINE_SERIES = 12
CATCHUP_MAX_PAGES_TMDB = 8

REQUEST_TIMEOUT = 10
PAGE_TIMEOUT = 15000
MAX_RETRIES = 2
RETRY_DELAY_SECONDS = 2
DETAIL_POLITE_DELAY = 0.3

ALLOCINE_FILM_LINK_RE = re.compile(r"player_gen_cmedia=(\d+)&cfilm=(\d+)")
ALLOCINE_SERIE_LINK_RE = re.compile(r"player_gen_cmedia=(\d+)&cserie=(\d+)")
YT_ID_RE = re.compile(
    r"(?:youtube(?:-nocookie)?\.com/(?:watch\?v=|embed/|shorts/)|youtu\.be/)([A-Za-z0-9_-]{11})"
)

FR_MONTHS = {
    "janvier": 1, "février": 2, "fevrier": 2, "mars": 3, "avril": 4, "mai": 5,
    "juin": 6, "juillet": 7, "août": 8, "aout": 8, "septembre": 9,
    "octobre": 10, "novembre": 11, "décembre": 12, "decembre": 12,
}
MOIS_FR = [
    "janvier", "février", "mars", "avril", "mai", "juin", "juillet",
    "août", "septembre", "octobre", "novembre", "décembre",
]

MONTHS_FR_PATTERN = (
    r"janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|"
    r"septembre|octobre|novembre|d[ée]cembre"
)
SEASONS_FR_PATTERN = r"printemps|[ée]t[ée]|automne|hiver"

DATE_PATTERNS = [
    re.compile(rf"\b(\d{{1,2}}(?:er)?\s+(?:{MONTHS_FR_PATTERN})\s+20\d{{2}})\b", re.IGNORECASE),
    re.compile(r"\b(\d{1,2}[./-]\d{1,2}[./-]20\d{2})\b"),
    re.compile(rf"\b((?:{MONTHS_FR_PATTERN}|{SEASONS_FR_PATTERN})\s+20\d{{2}})\b", re.IGNORECASE),
    re.compile(
        r"(?:en salles|au cin[ée]ma|sur \w+|disponible|sortie)\s+(?:en\s+)?(20\d{2})\b",
        re.IGNORECASE,
    ),
]
DAY_MONTH_ONLY_RE = re.compile(
    rf"(?:le\s+|salles\s+le\s+|disponible\s+le\s+)?\b(\d{{1,2}}(?:er)?\s+(?:{MONTHS_FR_PATTERN}))\b(?!\s+20\d{{2}})",
    re.IGNORECASE,
)

PLATFORM_PATTERNS = [
    (r"\bnetflix\b", "Netflix"),
    (r"\bprime\s*video\b|\bamazon\s*prime\b", "Prime Video"),
    (r"\bdisney\s*\+|\bdisney\s*plus\b", "Disney+"),
    (r"\bhbo\s*max\b|\bsur\s+max\b|\bdisponible\s+sur\s+max\b", "Max"),
    (r"\bapple\s*tv\s*\+?\b", "Apple TV+"),
    (r"\bcanal\s*\+\b", "Canal+"),
    (r"\bparamount\s*\+\b", "Paramount+"),
    (r"\bcrunchyroll\b", "Crunchyroll"),
    (r"\badn\b|\banime\s*digital\s*network\b", "ADN"),
]

TMDB_NETWORK_MAP = {
    "netflix": "Netflix",
    "amazon": "Prime Video",
    "prime video": "Prime Video",
    "disney+": "Disney+",
    "hbo": "Max",
    "max": "Max",
    "apple tv+": "Apple TV+",
    "apple tv": "Apple TV+",
    "canal+": "Canal+",
    "paramount+": "Paramount+",
    "crunchyroll": "Crunchyroll",
    "adn": "ADN",
}

SERIE_PATTERN = re.compile(
    r"\b(?:saison\s*\d+|season\s*\d+|mini[- ]?s[ée]rie|s\d{1,2}e\d{1,2}|s\d{1,2}\b|[ée]pisode\s*\d+|int[ée]grale)\b",
    re.IGNORECASE,
)

BLOCKED_RESOURCE_TYPES = {"image", "media", "font", "stylesheet"}
BLOCKED_URL_SNIPPETS = (
    "doubleclick.net",
    "googlesyndication.com",
    "googletagmanager.com",
    "google-analytics.com",
    "facebook.net",
    "criteo.com",
    "outbrain.com",
    "taboola.com",
    "smartadserver.com",
)

EXTRA_KNOWN: set = set()

# ------------------------------
# LOGGING
# ------------------------------

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[
        logging.StreamHandler(),
        logging.FileHandler(SCRIPT_DIR / "scraper.log", encoding="utf-8"),
    ],
)
logger = logging.getLogger(__name__)

T = TypeVar("T")

# ------------------------------
# OUTILS & ÉCRITURE ATOMIQUE
# ------------------------------


def atomic_write_text(target: Path, content: str, encoding: str = "utf-8") -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(dir=str(target.parent), prefix=f".{target.name}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding=encoding) as f:
            f.write(content)
        os.replace(tmp_path, target)
    except Exception:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)
        raise


def with_retries(func: Callable[[], T], description: str, retries: int = MAX_RETRIES) -> Optional[T]:
    last_error = None
    for attempt in range(1, retries + 2):
        try:
            return func()
        except Exception as e:
            last_error = e
            if attempt <= retries:
                logger.debug(f"Tentative {attempt} échouée ({description}) : {e}")
                time.sleep(RETRY_DELAY_SECONDS)
    logger.warning(f"Échec après {retries + 1} tentatives ({description}) : {last_error}")
    return None


def clean_text(text: str) -> str:
    return " ".join(text.strip().split()) if text else ""


def summarize_synopsis(synopsis: str, max_len: int = MAX_SYNOPSIS_LEN) -> str:
    synopsis = clean_text(synopsis)
    if len(synopsis) <= max_len:
        return synopsis
    return synopsis[:max_len].rsplit(" ", 1)[0] + "…"


def fr_date(d: date) -> str:
    return f"{d.day} {MOIS_FR[d.month - 1]} {d.year}"


def format_date(date_str, input_format: str = "%Y-%m-%d") -> str:
    if not date_str:
        return "Date inconnue"
    try:
        return fr_date(datetime.strptime(date_str, input_format).date())
    except ValueError:
        return str(date_str)


def parse_release_date(date_str: str) -> Optional[date]:
    if not date_str:
        return None
    date_str = clean_text(date_str)

    m = re.match(r"(?:S[ée]rie(?:\s+TV)?)\s+(\d{4})", date_str, re.IGNORECASE)
    if m:
        return date(int(m.group(1)), 1, 1)

    m = re.match(r"(\d{1,2})(?:er)?\s+([A-Za-zéûîôâÀ-ÿ]+)\s+(\d{4})", date_str)
    if m:
        month = FR_MONTHS.get(m.group(2).lower())
        if month:
            try:
                return date(int(m.group(3)), month, int(m.group(1)))
            except ValueError:
                try:
                    return date(int(m.group(3)), month, 1)
                except ValueError:
                    return None

    m = re.match(r"(\d{1,2})[./-](\d{1,2})[./-](20\d{2})$", date_str)
    if m:
        try:
            return date(int(m.group(3)), int(m.group(2)), int(m.group(1)))
        except ValueError:
            return None

    m = re.match(r"([A-Za-zéûîôâÀ-ÿ]+)\s+(20\d{2})$", date_str)
    if m:
        month = FR_MONTHS.get(m.group(1).lower())
        if month:
            return date(int(m.group(2)), month, 1)

    m = re.match(r"^(20\d{2})$", date_str)
    if m:
        return date(int(m.group(1)), 1, 1)

    return None


def item_date_for_filter(item: Dict) -> Optional[date]:
    """Retourne uniquement la date de sortie (jamais la date d'ajout ni de publication)."""
    iso = (item.get("release_iso") or "").strip()
    if re.match(r"^\d{4}-\d{2}-\d{2}$", iso):
        try:
            return datetime.strptime(iso, "%Y-%m-%d").date()
        except ValueError:
            return None
    return parse_release_date(item.get("release_label") or "")


def format_date_for_sheet(item: Dict) -> str:
    """Formate uniquement la date de sortie en JJ/MM/AAAA pour le Google Sheet."""
    iso = (item.get("release_iso") or "").strip()
    if re.match(r"^\d{4}-\d{2}-\d{2}$", iso):
        y, m, day = iso.split("-")
        return f"{day}/{m}/{y}"

    d = parse_release_date(item.get("release_label") or "")
    if d:
        return d.strftime("%d/%m/%Y")

    cleaned = clean_text(item.get("release_label") or "")
    if cleaned and cleaned.lower() != "date inconnue":
        return cleaned

    return ""


def _est_date_calendrier_valide(item: Dict, min_year: int = SHEET_MIN_YEAR) -> bool:
    d = item_date_for_filter(item)
    return bool(d and d.year >= min_year)


def norm_title(title: str) -> str:
    if not title:
        return ""
    s = html.unescape(title).lower()
    s = re.sub(r"[’‘ʼ`´]", "'", s)
    s = re.sub(r"[–—−]", "-", s)
    s = re.sub(r"\((?:vf\vert{}vo\vert{}vost\vert{}vostfr\vert{}s[ée]rie)\)", " ", s)
    s = re.sub(r"\bsaison\s*0+(\d+)\b", r"saison \1", s)
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode("ascii")
    s = re.sub(r"[^a-z0-9]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def clean_video_url(raw_url: str) -> str:
    if not raw_url:
        return ""
    url = unquote(html.unescape(html.unescape(raw_url.strip())))
    if url.startswith("//"):
        url = "https:" + url
    yt_match = YT_ID_RE.search(url)
    if yt_match:
        return f"https://www.youtube.com/embed/{yt_match.group(1)}"
    return url


def extract_youtube_id(url: str) -> Optional[str]:
    if not url:
        return None
    m = YT_ID_RE.search(url)
    return m.group(1) if m else None


def detect_kind_and_platform(
    title: str,
    description: str = "",
    channel: str = "",
    default_kind: Optional[str] = None,
    default_platform: str = "",
) -> tuple[str, str]:
    blob = f"{title} {description} {channel}"
    kind = default_kind or ("serie" if SERIE_PATTERN.search(blob) else "film")

    platform = default_platform
    if not platform:
        for pattern, label in PLATFORM_PATTERNS:
            if re.search(pattern, blob, re.IGNORECASE):
                platform = label
                break

    if not platform:
        platform = "📺 Série" if kind == "serie" else "🎥 Cinéma"

    return kind, platform


def load_log() -> List[str]:
    if not LOG_FILE.exists():
        return []
    try:
        data = json.loads(LOG_FILE.read_text(encoding="utf-8"))
        logger.info(f"{len(data)} identifiants chargés depuis le log")
        return data if isinstance(data, list) else []
    except Exception as e:
        logger.warning(f"Erreur lecture log : {e}")
        return []


def save_log(entries: List[str]):
    seen, deduped = set(), []
    for e in entries:
        if e and e not in seen:
            seen.add(e)
            deduped.append(e)
    logger.info(f"Sauvegarde du log ({len(deduped)} identifiants)")
    atomic_write_text(LOG_FILE, json.dumps(deduped, ensure_ascii=False, indent=2))


@contextmanager
def get_requests_session():
    session = requests.Session()
    session.headers.update({"User-Agent": "Mozilla/5.0 (compatible; OeilCritiqueBot/3.0)"})
    try:
        yield session
    finally:
        session.close()


def _handle_route(route: Route) -> None:
    req = route.request
    if req.resource_type in BLOCKED_RESOURCE_TYPES or any(
        snip in req.url for snip in BLOCKED_URL_SNIPPETS
    ):
        route.abort()
    else:
        route.continue_()


def goto(page: Page, url: str, wait_selector: Optional[str] = None,
         wait_state: str = "visible", wait_timeout: int = 8000) -> bool:
    def _do():
        page.goto(url, timeout=PAGE_TIMEOUT, wait_until="domcontentloaded")
        if wait_selector:
            page.wait_for_selector(wait_selector, timeout=wait_timeout, state=wait_state)
        return True
    return bool(with_retries(_do, f"navigation vers {url}"))


def make_item(ident: str, title: str, kind: str, release_label: str, synopsis: str,
              video: str, thumb: str, source: str, published_iso: str = "",
              watch: str = "", platform: str = "") -> Dict:
    d = parse_release_date(release_label)
    clean_vid = clean_video_url(video)
    if not platform:
        _, platform = detect_kind_and_platform(title, synopsis, default_kind=kind)
    if kind == "serie" and platform == "🎥 Cinéma":
        platform = "📺 Série"
    return {
        "id": ident,
        "title": clean_text(title),
        "kind": kind,
        "platform": platform,
        "release_label": release_label or "Date inconnue",
        "release_iso": d.isoformat() if d else "",
        "published_iso": published_iso or "",
        "added_iso": date.today().isoformat(),
        "synopsis": synopsis or "Pas de synopsis",
        "thumb": thumb or "",
        "video": clean_vid,
        "source": source,
        "watch": watch or "",
    }


def envoyer_proposition_sheet(session: requests.Session, item: Dict) -> bool:
    if not ENABLE_SHEET_PROPOSITIONS or not APPS_SCRIPT_URL:
        return False

    titre = item.get("title", "")
    if not _est_date_calendrier_valide(item, min_year=SHEET_MIN_YEAR):
        logger.info(
            f"Proposition Sheet ignorée (date de sortie absente ou < {SHEET_MIN_YEAR}) : "
            f"'{titre}' ({item.get('release_label')})"
        )
        return False

    date_sortie_sheet = format_date_for_sheet(item)
    if not date_sortie_sheet:
        logger.info(f"Proposition Sheet ignorée (aucune date de sortie) : '{titre}'")
        return False

    kind = item.get("kind", "film")
    categorie = "📺 Séries" if kind == "serie" else "🎬 Films"
    plateforme = item.get("platform") or detect_kind_and_platform(
        titre, item.get("synopsis", ""), default_kind=kind
    )[1]
    if kind == "serie" and plateforme == "🎥 Cinéma":
        plateforme = "📺 Série"
    lien = item.get("video") or item.get("watch") or ""

    payload = {
        "action": "proposer",
        "auteur": "Scraper",
        "nom": titre,
        "date": date_sortie_sheet,
        "categorie": categorie,
        "plateforme": plateforme,
        "lien": lien,
        "vu": "",
    }

    def _post() -> bool:
        resp = session.post(
            APPS_SCRIPT_URL,
            json=payload,
            timeout=REQUEST_TIMEOUT + 10,
            allow_redirects=True,
        )
        resp.raise_for_status()
        try:
            res_json = resp.json()
            if isinstance(res_json, dict) and res_json.get("ok") is False:
                err_msg = (res_json.get("error") or {}).get("message") or res_json.get("message") or res_json
                raise RuntimeError(f"Refus Apps Script : {err_msg}")
        except ValueError:
            pass
        return True

    ok = with_retries(_post, f"proposition Google Sheet pour '{titre}'", retries=1)
    if ok:
        logger.info(f"Proposition Sheet envoyée : {titre} ({payload['date']} — {plateforme})")
        return True
    logger.warning(f"Échec proposition Sheet pour '{titre}'")
    return False


def envoyer_propositions_batch(items: List[Dict]) -> int:
    if not items or not ENABLE_SHEET_PROPOSITIONS:
        return 0
    sent_count = 0
    with get_requests_session() as sheet_session:
        for item in items:
            if envoyer_proposition_sheet(sheet_session, item):
                sent_count += 1
    logger.info(f"{sent_count}/{len(items)} propositions envoyées vers Google Sheet")
    return sent_count

# ------------------------------
# CINEHORIZONS
# ------------------------------


def extract_cinehorizons_detail(page: Page, detail_url: str, titre: str) -> Optional[dict]:
    if not goto(page, detail_url, wait_selector=".block-synopsis", wait_state="attached"):
        logger.warning(f"Page injoignable pour {titre}")
        return None
    detail = BeautifulSoup(page.content(), "html.parser")
    date_elem = detail.select_one(".movie-release span")
    syn = detail.select_one(".block-synopsis .field-item.even p")
    iframe = detail.select_one(".ba .player iframe")
    og = detail.select_one('meta[property="og:image"]')
    raw_video = iframe["src"] if iframe and iframe.get("src") else ""
    return {
        "date_sortie": clean_text(date_elem.text) if date_elem else "Date inconnue",
        "synopsis": summarize_synopsis(syn.text) if syn else "Pas de synopsis",
        "video": clean_video_url(raw_video),
        "thumb": og["content"] if og and og.get("content") else "",
    }


def scrape_cinehorizons(log_ids: set, page: Page, max_pages: int, stop_when_no_new: bool = True) -> List[Dict]:
    logger.info("Scraping CineHorizons…")
    items: List[Dict] = []
    for idx in range(max_pages):
        url = LIST_CINE_URL if idx == 0 else f"{LIST_CINE_URL}?page={idx}"
        if not goto(page, url):
            break
        soup = BeautifulSoup(page.content(), "html.parser")
        blocs = soup.select(".view-content .views-row")
        if not blocs:
            break
        nouveaux = 0
        for bloc in blocs:
            link = bloc.select_one('h3[itemprop="name"] a[href]')
            if not link:
                continue
            titre = clean_text(link.text)
            detail_url = urljoin(LIST_CINE_URL, link["href"])
            ident = f"cinehorizons::{titre}::{detail_url}"
            if ident in log_ids:
                continue
            time.sleep(DETAIL_POLITE_DELAY)
            d = extract_cinehorizons_detail(page, detail_url, titre)
            if not d or not d["video"]:
                logger.debug(f"CineHorizons sans vidéo ignoré : {titre}")
                continue
            items.append(make_item(
                ident, titre, "film", d["date_sortie"], d["synopsis"],
                d["video"], d["thumb"], "cinehorizons", watch=detail_url,
                platform="🎥 Cinéma",
            ))
            nouveaux += 1
            logger.info(f"CineHorizons : {titre}")
        if stop_when_no_new and nouveaux == 0:
            break
    return items

# ------------------------------
# ALLOCINÉ
# ------------------------------


def extract_allocine_synopsis(soup: BeautifulSoup) -> str:
    selectors = [
        "section#synopsis-details .content-txt",
        "section.ovw-synopsis .content-txt",
        ".ovw-synopsis .content-txt",
        "[data-seance-synopsis] .content-txt",
        ".ovw-synopsis-txt",
    ]
    for sel in selectors:
        node = soup.select_one(sel)
        if node:
            txt = clean_text(node.get_text(" ", strip=True))
            if len(txt) > 30:
                return txt
    og_desc = soup.select_one('meta[property="og:description"]')
    return clean_text(og_desc["content"]) if og_desc and og_desc.get("content") else ""


def extract_allocine_video_season_info(page: Page, cmedia: str, cserie: str):
    url = f"https://www.allocine.fr/video/player_gen_cmedia={cmedia}&cserie={cserie}.html"
    if not goto(page, url, wait_selector="figure[data-model]", wait_state="attached"):
        return None, None
    fig = BeautifulSoup(page.content(), "html.parser").select_one("figure[data-model]")
    if not fig or not fig.get("data-model"):
        return None, None
    try:
        metas = json.loads(fig["data-model"]).get("videos", [{}])[0].get("metas", {})
        return metas.get("id_main_season"), metas.get("main_season_number")
    except Exception as e:
        logger.warning(f"data-model illisible (cmedia={cmedia}) : {e}")
        return None, None


def extract_allocine_season_release_date(page: Page, cserie: str, season_id) -> Optional[str]:
    if not season_id:
        return None
    if not goto(
        page,
        f"https://www.allocine.fr/series/ficheserie-{cserie}/saison-{season_id}/",
        wait_selector="body",
        wait_state="attached",
    ):
        return None
    texte = BeautifulSoup(page.content(), "html.parser").get_text(" ", strip=True)
    for pat in (
        r"Diffus[ée]e?\s*à partir de\s*:?\s*(\d{1,2}\s+[A-Za-zéûîôâÀ-ÿ]+\s+\d{4})",
        r"Diffus[ée]e?\s+le\s*:?\s*(\d{1,2}\s+[A-Za-zéûîôâÀ-ÿ]+\s+\d{4})",
        r"Diffusion\s*:?\s*(\d{1,2}\s+[A-Za-zéûîôâÀ-ÿ]+\s+\d{4})",
    ):
        m = re.search(pat, texte)
        if m:
            return clean_text(m.group(1))
    return None


def extract_allocine_detail(page: Page, content_id: str, cmedia: str, ctype: str) -> Optional[dict]:
    if ctype == "serie":
        url = f"https://www.allocine.fr/series/ficheserie_gen_cserie={content_id}.html"
    else:
        url = f"https://www.allocine.fr/film/fichefilm_gen_cfilm={content_id}.html"
    if not goto(page, url, wait_selector='meta[property="og:title"]', wait_state="attached"):
        return None
    detail = BeautifulSoup(page.content(), "html.parser")

    t = detail.select_one('meta[property="og:title"]')
    titre = clean_text(t["content"]) if t and t.get("content") else None
    if not titre:
        return None
    raw_syn = extract_allocine_synopsis(detail)
    synopsis = summarize_synopsis(raw_syn) if raw_syn else "Pas de synopsis"
    im = detail.select_one('meta[property="og:image"]')
    thumb = im["content"] if im and im.get("content") else ""
    page_text = detail.get_text(" ", strip=True)

    if ctype == "serie":
        season_id, season_number = extract_allocine_video_season_info(page, cmedia, content_id)
        date_sortie = extract_allocine_season_release_date(page, content_id, season_id)
        if not date_sortie:
            m = re.search(r"Série TV (\d{4})", page_text)
            date_sortie = f"Série {m.group(1)}" if m else "Date inconnue"
        titre = f"{titre} (saison {season_number})" if season_number else f"{titre} (série)"
        _, platform = detect_kind_and_platform(titre, f"{raw_syn} {page_text[:600]}", default_kind="serie")
    else:
        m = re.search(r"(\d{1,2}\s+[A-Za-zéûîôâ]+\s+\d{4})\s+en\s+salle", page_text)
        date_sortie = clean_text(m.group(1)) if m else "Date inconnue"
        platform = "🎥 Cinéma"

    return {
        "titre": titre,
        "date_sortie": date_sortie,
        "synopsis": synopsis,
        "platform": platform,
        "video": f"https://player.allocine.fr/{cmedia}.html",
        "thumb": thumb,
        "watch": f"https://www.allocine.fr/video/player_gen_cmedia={cmedia}&c{'serie' if ctype == 'serie' else 'film'}={content_id}.html",
    }


def _scrape_allocine_listing(log_ids: set, page: Page, base: str, link_re, prefix: str,
                             ctype: str, max_pages: int, stop_when_no_new: bool = True) -> List[Dict]:
    items: List[Dict] = []
    known_content = {
        e.split("::")[1] for e in log_ids
        if e.startswith(prefix + "::") and e.count("::") >= 2
    }
    seen_run = set()

    for idx in range(1, max_pages + 1):
        url = base if idx == 1 else f"{base}?page={idx}"
        if not goto(page, url, wait_selector='a[href*="player_gen_cmedia"]', wait_state="attached"):
            break
        soup = BeautifulSoup(page.content(), "html.parser")
        liens = soup.select('a[href*="player_gen_cmedia"]')
        if not liens:
            break
        vus_page, nouveaux = set(), 0
        for lien in liens:
            m = link_re.search(lien.get("href", ""))
            if not m:
                continue
            cmedia, content_id = m.group(1), m.group(2)
            if (cmedia, content_id) in vus_page:
                continue
            vus_page.add((cmedia, content_id))
            ident = f"{prefix}::{content_id}::{cmedia}"
            if ident in log_ids or ident in EXTRA_KNOWN:
                continue
            if ctype == "film" and (content_id in known_content or content_id in seen_run):
                EXTRA_KNOWN.add(ident)
                continue
            time.sleep(DETAIL_POLITE_DELAY)
            d = extract_allocine_detail(page, content_id, cmedia, ctype)
            if not d:
                continue
            seen_run.add(content_id)
            items.append(make_item(
                ident, d["titre"], ctype, d["date_sortie"], d["synopsis"],
                d["video"], d["thumb"], "allocine", watch=d["watch"],
                platform=d["platform"],
            ))
            nouveaux += 1
            logger.info(f"Allociné ({ctype}) : {d['titre']}")
        if stop_when_no_new and nouveaux == 0:
            break
    return items


def scrape_allocine(log_ids, page, max_pages, stop_when_no_new: bool = True):
    logger.info("Scraping Allociné (films)…")
    return _scrape_allocine_listing(
        log_ids, page, LIST_ALLOCINE_URL, ALLOCINE_FILM_LINK_RE,
        "allocine", "film", max_pages, stop_when_no_new=stop_when_no_new
    )


def scrape_allocine_series(log_ids, page, max_pages, stop_when_no_new: bool = True):
    logger.info("Scraping Allociné (séries)…")
    return _scrape_allocine_listing(
        log_ids, page, LIST_ALLOCINE_SERIES_URL, ALLOCINE_SERIE_LINK_RE,
        "allocine_serie", "serie", max_pages, stop_when_no_new=stop_when_no_new
    )

# ------------------------------
# TMDB (films + séries — bandes-annonces récentes uniquement)
# ------------------------------


def fetch_tmdb_trailer(session: requests.Session, media: str, media_id,
                       min_published: Optional[date] = None) -> Optional[dict]:
    def _try(params: dict) -> Optional[dict]:
        r = session.get(
            f"{TMDB_BASE_URL}/{media}/{media_id}/videos",
            params={"api_key": TMDB_API_KEY, **params},
            timeout=REQUEST_TIMEOUT,
        )
        videos = r.json().get("results", [])
        videos.sort(key=lambda x: x.get("published_at") or "", reverse=True)

        for typ in ("Trailer", "Teaser"):
            for v in videos:
                if v.get("type") != typ or v.get("site") != "YouTube" or not v.get("key"):
                    continue
                pub_raw = (v.get("published_at") or "")[:10]
                if min_published:
                    if not pub_raw:
                        continue
                    try:
                        if date.fromisoformat(pub_raw) < min_published:
                            continue
                    except ValueError:
                        continue
                return {"key": v["key"], "published_iso": pub_raw}
        return None

    return (
        with_retries(lambda: _try({"language": "fr-FR"}), f"vidéos TMDb {media} {media_id} fr", 1)
        or with_retries(lambda: _try({}), f"vidéos TMDb {media} {media_id}", 1)
    )


def fetch_tmdb_tv_latest_release(session: requests.Session, tv_id: int) -> tuple[str, str, str]:
    """Récupère le numéro de la dernière saison, sa date de sortie et la plateforme."""
    def _get():
        return session.get(
            f"{TMDB_BASE_URL}/tv/{tv_id}",
            params={"api_key": TMDB_API_KEY, "language": "fr-FR"},
            timeout=REQUEST_TIMEOUT,
        ).json()

    details = with_retries(_get, f"détails série TMDb {tv_id}", 1) or {}
    next_ep = details.get("next_episode_to_air") or {}
    last_ep = details.get("last_episode_to_air") or {}
    seasons = [s for s in (details.get("seasons") or []) if (s.get("season_number") or 0) > 0]
    latest_season = seasons[-1] if seasons else {}

    season_num = (
        next_ep.get("season_number")
        or latest_season.get("season_number")
        or last_ep.get("season_number")
    )
    release_iso = (
        latest_season.get("air_date")
        or next_ep.get("air_date")
        or last_ep.get("air_date")
        or details.get("first_air_date")
        or ""
    )

    platform = ""
    for net in details.get("networks") or []:
        net_name = (net.get("name") or "").strip().lower()
        if net_name in TMDB_NETWORK_MAP:
            platform = TMDB_NETWORK_MAP[net_name]
            break

    suffix = f" (saison {season_num})" if season_num else " (série)"
    return suffix, release_iso, platform


def scrape_tmdb(log_ids: set, max_pages: int, min_published: Optional[date] = None) -> List[Dict]:
    if not TMDB_API_KEY:
        logger.warning("Clé TMDb absente (variable TMDB_API_KEY ou fichier scripts/tmdb_key.txt) : source TMDb ignorée")
        return []
    logger.info("Scraping TMDb (nouvelles bandes-annonces)…")
    if min_published is None:
        min_published = date.today() - timedelta(days=TMDB_TRAILER_MAX_AGE_DAYS)

    items: List[Dict] = []
    jobs = [("movie", e) for e in TMDB_MOVIE_ENDPOINTS] + [("tv", e) for e in TMDB_TV_ENDPOINTS]

    with get_requests_session() as session:
        for media, endpoint in jobs:
            for page_num in range(1, max_pages + 1):
                def _fetch():
                    return session.get(
                        f"{TMDB_BASE_URL}/{media}/{endpoint}",
                        params={"api_key": TMDB_API_KEY, "language": "fr-FR", "region": "FR", "page": page_num},
                        timeout=REQUEST_TIMEOUT,
                    ).json()

                data = with_retries(_fetch, f"TMDb {media}/{endpoint} p{page_num}")
                if not data:
                    break
                results = data.get("results", [])
                if not results:
                    break
                for r in results:
                    mid = r.get("id")
                    ident = f"tmdb::id::{mid}" if media == "movie" else f"tmdb::tv::{mid}"
                    if ident in log_ids or ident in EXTRA_KNOWN:
                        continue

                    vid = fetch_tmdb_trailer(session, media, mid, min_published=min_published)
                    if not vid:
                        EXTRA_KNOWN.add(ident)
                        continue

                    key = vid["key"]
                    pub_iso = vid["published_iso"]

                    if media == "movie":
                        titre = r.get("title") or "Sans titre"
                        release = r.get("release_date") or ""
                        platform = "🎥 Cinéma"
                    else:
                        suffix, release, platform = fetch_tmdb_tv_latest_release(session, mid)
                        titre = f"{r.get('name') or 'Sans titre'}{suffix}"

                    label = format_date(release) if release else "Date inconnue"
                    thumb = (TMDB_IMG + r["backdrop_path"]) if r.get("backdrop_path") else (
                        f"https://img.youtube.com/vi/{key}/hqdefault.jpg"
                    )
                    items.append(make_item(
                        ident, titre, "film" if media == "movie" else "serie",
                        label, summarize_synopsis(r.get("overview", "")),
                        f"https://www.youtube.com/embed/{key}", thumb, "tmdb",
                        published_iso=pub_iso,
                        watch=f"https://www.youtube.com/watch?v={key}",
                        platform=platform,
                    ))
                    logger.info(f"TMDb ({media}/{endpoint}) : {titre} [BA du {pub_iso}]")
                if page_num >= data.get("total_pages", 1):
                    break
    return items

# ------------------------------
# YOUTUBE (flux RSS des chaînes officielles)
# ------------------------------

YT_NS = {
    "a": "http://www.w3.org/2005/Atom",
    "yt": "http://www.youtube.com/xml/schemas/2015",
    "m": "http://search.yahoo.com/mrss/",
}


def resolve_channel_id(session: requests.Session, channel: str) -> Optional[str]:
    if channel.startswith("UC") and len(channel) == 24:
        return channel

    def _get():
        r = session.get(
            f"https://www.youtube.com/{channel}",
            timeout=REQUEST_TIMEOUT,
            headers={"Accept-Language": "fr-FR,fr;q=0.9"},
            cookies={"CONSENT": "YES+1", "SOCS": "CAI"},
        )
        if "consent." in r.url:
            logger.warning(
                f"{channel} : YouTube renvoie sa page de consentement. "
                f"Mets plutôt l'identifiant UC… de la chaîne dans YOUTUBE_CHANNELS."
            )
            return None
        for pat in (
            r'"externalId":"(UC[\w-]{22})"',
            r'<link rel="canonical" href="https://www\.youtube\.com/channel/(UC[\w-]{22})"',
            r'"channelId":"(UC[\w-]{22})"',
        ):
            m = re.search(pat, r.text)
            if m:
                return m.group(1)
        logger.warning(f"{channel} : HTTP {r.status_code}, identifiant introuvable dans la page")
        return None

    cid = with_retries(_get, f"chaîne YouTube {channel}", 1)
    if not cid:
        logger.warning(f"Chaîne YouTube introuvable : {channel} (handle à vérifier)")
    return cid


def extract_yt_release_label(title: str, description: str = "", published_iso: str = "") -> str:
    for text in (title, description):
        if not text:
            continue
        for pat in DATE_PATTERNS:
            m = pat.search(text)
            if m:
                label = clean_text(m.group(1))
                return label[0].upper() + label[1:]

    # Date partielle « JJ mois » sans année -> déduit l'année depuis la date de publication
    ref_date = date.today()
    if re.match(r"^\d{4}-\d{2}-\d{2}$", published_iso):
        try:
            ref_date = date.fromisoformat(published_iso)
        except ValueError:
            pass

    for text in (title, description):
        if not text:
            continue
        m = DAY_MONTH_ONLY_RE.search(text)
        if m:
            raw_dm = clean_text(m.group(1))
            parts = raw_dm.split()
            if len(parts) == 2:
                month_num = FR_MONTHS.get(parts[1].lower())
                if month_num:
                    inferred_year = ref_date.year + (1 if month_num < ref_date.month - 1 else 0)
                    return f"{raw_dm} {inferred_year}"

    return "Date inconnue"


def clean_yt_title(title: str) -> str:
    t = re.sub(r"\[[^\]]*\]", " ", title)
    t = re.sub(
        r"\s*[-–—|:]?\s*(?:nouvelle\s+)?(?:bande[- ]?annonce|trailer|teaser).*$",
        "",
        t,
        flags=re.I,
    )
    t = re.sub(r"\s*\((vf|vo|vost|vostfr)\)\s*", " ", t, flags=re.I)
    t = re.sub(r"\s*\|\s*$", "", t)
    return clean_text(t) or clean_text(title)


def scrape_youtube(log_ids: set) -> List[Dict]:
    logger.info("Scraping YouTube RSS…")
    items: List[Dict] = []
    with get_requests_session() as session:
        for channel in YOUTUBE_CHANNELS:
            cid = resolve_channel_id(session, channel)
            if not cid:
                continue

            def _feed():
                r = session.get(f"https://www.youtube.com/feeds/videos.xml?channel_id={cid}",
                                timeout=REQUEST_TIMEOUT)
                r.raise_for_status()
                return ET.fromstring(r.content)

            root = with_retries(_feed, f"flux {channel}")
            if root is None:
                continue
            for e in root.findall("a:entry", YT_NS)[:YOUTUBE_MAX_PER_CHANNEL]:
                vid = e.findtext("yt:videoId", namespaces=YT_NS)
                titre_brut = e.findtext("a:title", namespaces=YT_NS) or ""
                ident = f"youtube::{vid}"
                if not vid or ident in log_ids or ident in EXTRA_KNOWN:
                    continue
                if not YOUTUBE_KEYWORDS.search(titre_brut):
                    EXTRA_KNOWN.add(ident)
                    continue
                desc = e.findtext("m:group/m:description", namespaces=YT_NS) or ""
                pub = (e.findtext("a:published", namespaces=YT_NS) or "")[:10]
                release_label = extract_yt_release_label(titre_brut, desc, pub)
                kind, platform = detect_kind_and_platform(titre_brut, desc, channel)
                items.append(make_item(
                    ident, clean_yt_title(titre_brut), kind, release_label,
                    summarize_synopsis(desc), f"https://www.youtube.com/embed/{vid}",
                    f"https://img.youtube.com/vi/{vid}/hqdefault.jpg", "youtube", pub,
                    watch=f"https://www.youtube.com/watch?v={vid}",
                    platform=platform,
                ))
                logger.info(f"YouTube ({channel}) : {titre_brut} [{kind} / {platform}]")
    return items

# ------------------------------
# STOCKAGE JSON + PURGE GLISSANTE + EXPORT HTML HISTORIQUE
# ------------------------------


def load_items() -> List[Dict]:
    if JSON_FILE.exists():
        try:
            data = json.loads(JSON_FILE.read_text(encoding="utf-8"))
            return data.get("items", [])
        except Exception as e:
            logger.warning(f"JSON illisible : {e}")
    if LEGACY_HTML_FILE.exists():
        logger.info("Migration de bande_annonces_blocs.html vers JSON…")
        return migrate_legacy_html(LEGACY_HTML_FILE.read_text(encoding="utf-8"))
    return []


def migrate_legacy_html(content: str) -> List[Dict]:
    soup = BeautifulSoup(content, "html.parser")
    out, today = [], date.today().isoformat()
    for i, art in enumerate(soup.select("article.card-bande")):
        h2 = art.select_one("h2")
        if not h2:
            continue
        titre = clean_text(h2.text)
        date_el = art.select_one(".date-sortie")
        label = clean_text(date_el.text.replace("Sortie prévue :", "")) if date_el else "Date inconnue"
        syn = art.select_one(".synopsis")
        iframe = art.select_one("iframe")
        thumb_box = art.select_one(".video-thumb[data-embed]")
        video_src = (
            iframe["src"] if iframe and iframe.get("src")
            else (thumb_box["data-embed"] if thumb_box and thumb_box.get("data-embed") else "")
        )
        if not video_src:
            continue
        kind = "serie" if re.search(r"\((saison \d+|série)\)", titre, re.I) else "film"
        out.append(make_item(f"legacy::{i}::{norm_title(titre)}", titre, kind, label,
                             clean_text(syn.text) if syn else "", video_src, "", "legacy"))
    for it in out:
        it["added_iso"] = today
    logger.info(f"{len(out)} cartes migrées")
    return out


def prune_old_items(items: List[Dict], retention_days: int = RETENTION_DAYS) -> List[Dict]:
    """Aère la liste en retirant les vieilles bandes-annonces tout en gardant les sorties à venir."""
    if retention_days <= 0:
        return items[:MAX_ITEMS]

    cutoff = date.today() - timedelta(days=retention_days)
    kept: List[Dict] = []

    for it in items:
        rel_d = item_date_for_filter(it)
        if rel_d is not None:
            if rel_d >= cutoff:
                kept.append(it)
            continue

        ref_str = (it.get("published_iso") or it.get("added_iso") or "").strip()
        if re.match(r"^\d{4}-\d{2}-\d{2}$", ref_str):
            try:
                if date.fromisoformat(ref_str) >= cutoff:
                    kept.append(it)
                continue
            except ValueError:
                pass
        kept.append(it)

    removed = len(items) - len(kept)
    if removed > 0:
        logger.info(f"Purge glissante ({retention_days}j) : {removed} anciennes bandes-annonces retirées")
    return kept[:MAX_ITEMS]


def save_items(items: List[Dict]):
    items = prune_old_items(items, RETENTION_DAYS)
    payload = {
        "updated": datetime.now().isoformat(timespec="seconds"),
        "count": len(items),
        "items": items,
    }
    atomic_write_text(JSON_FILE, json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
    logger.info(f"{len(items)} bandes-annonces écrites dans {JSON_FILE.name}")
    write_legacy_html(items)


def _render_legacy_player(it: Dict) -> str:
    video_url = clean_video_url(it.get("video", ""))
    yt_id = extract_youtube_id(video_url)
    thumb_url = (it.get("thumb") or "").strip() or (
        f"https://i.ytimg.com/vi/{yt_id}/hqdefault.jpg" if yt_id else ""
    )
    esc_title = html.escape(it["title"])

    if thumb_url:
        sep = "&" if "?" in video_url else "?"
        autoplay_url = f"{video_url}{sep}autoplay=1" if yt_id else video_url
        return (
            f'<div class="video-thumb" data-embed="{html.escape(autoplay_url)}">\n'
            f'  <img src="{html.escape(thumb_url)}" alt="Bande-annonce — {esc_title}" loading="lazy" decoding="async" />\n'
            f'  <button type="button" class="play-button" aria-label="Lire la bande-annonce de {esc_title}"></button>\n'
            f'</div>'
        )

    return (
        f'<div class="video-responsive"><iframe width="560" height="315" '
        f'src="{html.escape(video_url)}" title="Bande-annonce — {esc_title}" '
        f'loading="lazy" frameborder="0" allowfullscreen></iframe></div>'
    )


def write_legacy_html(items: List[Dict]):
    today = date.today().isoformat()
    cards = []
    for it in items[:LEGACY_MAX_CARDS]:
        badge = '<span class="badge-nouveau">NOUVEAU</span>\n' if it["added_iso"] == today else ""
        added = fr_date(datetime.strptime(it["added_iso"], "%Y-%m-%d").date())
        player_html = _render_legacy_player(it)
        cards.append(
            f'<article class="card-bande">\n{badge}<h2>{html.escape(it["title"])}</h2>\n'
            f'<p class="date-sortie">Sortie prévue : {html.escape(it["release_label"])}</p>\n'
            f'<p class="ajout-site">Ajouté le : {added}</p>\n'
            f'<p class="synopsis">{html.escape(it["synopsis"])}</p>\n'
            f'{player_html}\n</article>'
        )
    maj = f'<p class="maj-annonces">Mis à jour le {fr_date(date.today())}</p>'
    lazy_script = (
        '<script>\n'
        'document.addEventListener("click", function (e) {\n'
        '  var thumb = e.target.closest(".video-thumb[data-embed]");\n'
        '  if (!thumb) return;\n'
        '  var iframe = document.createElement("iframe");\n'
        '  iframe.src = thumb.dataset.embed;\n'
        '  iframe.title = thumb.querySelector("img") ? thumb.querySelector("img").alt : "Bande-annonce";\n'
        '  iframe.loading = "lazy";\n'
        '  iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";\n'
        '  iframe.allowFullscreen = true;\n'
        '  thumb.replaceWith(iframe);\n'
        '});\n'
        '</script>'
    )
    atomic_write_text(LEGACY_HTML_FILE, "\n\n".join(cards) + "\n\n" + maj + "\n" + lazy_script)

# ------------------------------
# DÉDOUBLONNAGE, ENRICHISSEMENT & MÉLANGE
# ------------------------------


def interleave_sources(*sources: List[Dict]) -> List[Dict]:
    result = []
    for idx in range(max((len(s) for s in sources), default=0)):
        for s in sources:
            if idx < len(s):
                result.append(s[idx])
    return result


def _enrich_existing_item(target: Dict, candidate: Dict) -> bool:
    """Complète une fiche existante si le doublon apporte une date, un synopsis ou une vignette manquante."""
    updated = False
    if not target.get("release_iso") and candidate.get("release_iso"):
        target["release_iso"] = candidate["release_iso"]
        target["release_label"] = candidate["release_label"]
        updated = True
    if (not target.get("synopsis") or target["synopsis"] == "Pas de synopsis") and (
        candidate.get("synopsis") and candidate["synopsis"] != "Pas de synopsis"
    ):
        target["synopsis"] = candidate["synopsis"]
        updated = True
    if not target.get("thumb") and candidate.get("thumb"):
        target["thumb"] = candidate["thumb"]
        updated = True
    if not target.get("platform") and candidate.get("platform"):
        target["platform"] = candidate["platform"]
        updated = True
    return updated


def dedupe(
    items: List[Dict],
    seen_map: Dict[str, Dict],
    dropped: list,
    enriched_counter: Optional[List[int]] = None,
) -> List[Dict]:
    kept = []
    for it in items:
        key = norm_title(it["title"])
        if not key:
            dropped.append(it["id"])
            continue
        if key in seen_map:
            if _enrich_existing_item(seen_map[key], it) and enriched_counter is not None:
                enriched_counter[0] += 1
            dropped.append(it["id"])
            continue
        seen_map[key] = it
        kept.append(it)
    return kept

# ------------------------------
# MAIN
# ------------------------------


def parse_args():
    p = argparse.ArgumentParser(description="Scraper de bandes-annonces v3.0")
    p.add_argument("--backfill", action="store_true", help="Reconstruit tout depuis --since (défaut : 1er janvier)")
    p.add_argument("--since", default=None, help="Date de départ YYYY-MM-DD (pour --backfill)")
    p.add_argument("--max-pages", type=int, default=None)
    p.add_argument("--keep-unknown-dates", action="store_true")
    p.add_argument("--max-new-per-source", type=int, default=DEFAULT_MAX_NEW_PER_SOURCE_PER_RUN)
    p.add_argument("--no-sheet", action="store_true", help="Désactive l'envoi vers Google Sheet pour ce run")
    p.add_argument("--purge-only", action="store_true",
                   help="Aère immédiatement bande_annonces.json et bande_annonces_blocs.html sans scraper")
    p.add_argument("--catch-up-since", default=None,
                   help="Rattrapage sans écraser l'existant : envoie vers le Sheet les sorties "
                        "à partir de cette date de sortie (ex : 2026-09-01) non présentes dans le log.")
    p.add_argument("--max-catchup", type=int, default=DEFAULT_MAX_CATCHUP,
                   help=f"Nombre max de propositions envoyées en mode --catch-up-since (déf : {DEFAULT_MAX_CATCHUP})")
    p.add_argument("--sheet-only-catchup", action="store_true",
                   help="Avec --catch-up-since : envoie uniquement vers le Sheet sans modifier "
                        "bande_annonces.json ni bande_annonces_blocs.html")
    return p.parse_args()


def run_sources(log_ids: set, mp_cine, mp_allo, mp_series, mp_tmdb,
                stop_when_no_new: bool = True, tmdb_min_published: Optional[date] = None):
    cine, allo, series, tmdb, yt = [], [], [], [], []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(
            locale="fr-FR",
            user_agent=(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
            ),
        )
        page = context.new_page()
        page.route("**/*", _handle_route)
        for name, fn, args in (
            ("CineHorizons", scrape_cinehorizons, (log_ids, page, mp_cine, stop_when_no_new)),
            ("Allociné films", scrape_allocine, (log_ids, page, mp_allo, stop_when_no_new)),
            ("Allociné séries", scrape_allocine_series, (log_ids, page, mp_series, stop_when_no_new)),
        ):
            try:
                res = fn(*args)
            except Exception as e:
                logger.error(f"Échec {name} : {e}", exc_info=True)
                res = []
            if name == "CineHorizons":
                cine = res
            elif name == "Allociné films":
                allo = res
            else:
                series = res
        context.close()
        browser.close()
    try:
        tmdb = scrape_tmdb(log_ids, mp_tmdb, min_published=tmdb_min_published)
    except Exception as e:
        logger.error(f"Échec TMDb : {e}", exc_info=True)
    try:
        yt = scrape_youtube(log_ids)
    except Exception as e:
        logger.error(f"Échec YouTube : {e}", exc_info=True)
    return cine, allo, series, tmdb, yt


def main():
    logger.info("==== Début du script bandes-annonces v3.0 ====")
    args = parse_args()

    if args.purge_only:
        existing = load_items()
        save_items(existing)
        logger.info("Purge glissante terminée.")
        return

    if args.no_sheet:
        global ENABLE_SHEET_PROPOSITIONS
        ENABLE_SHEET_PROPOSITIONS = False

    catch_up_date: Optional[date] = None
    if args.catch_up_since:
        catch_up_date = datetime.strptime(args.catch_up_since, "%Y-%m-%d").date()

    since = datetime.strptime(
        args.since or date.today().replace(month=1, day=1).isoformat(),
        "%Y-%m-%d",
    ).date()

    log_list = [] if args.backfill else load_log()
    log_ids = set(log_list)
    existing = [] if args.backfill else load_items()

    stop_when_no_new = not (args.backfill or bool(catch_up_date))
    tmdb_min_pub = catch_up_date if catch_up_date else (since if args.backfill else None)

    def mp(daily, catchup_p, back):
        if args.max_pages:
            return args.max_pages
        if args.backfill:
            return back
        if catch_up_date:
            return catchup_p
        return daily

    cine, allo, series, tmdb, yt = run_sources(
        log_ids,
        mp(MAX_PAGES_CINE, CATCHUP_MAX_PAGES_CINE, BACKFILL_MAX_PAGES_CINE),
        mp(MAX_PAGES_ALLOCINE, CATCHUP_MAX_PAGES_ALLOCINE, BACKFILL_MAX_PAGES_ALLOCINE),
        mp(MAX_PAGES_ALLOCINE_SERIES, CATCHUP_MAX_PAGES_ALLOCINE_SERIES, BACKFILL_MAX_PAGES_ALLOCINE_SERIES),
        mp(MAX_PAGES_TMDB, CATCHUP_MAX_PAGES_TMDB, BACKFILL_MAX_PAGES_TMDB),
        stop_when_no_new=stop_when_no_new,
        tmdb_min_published=tmdb_min_pub,
    )
    all_scraped = cine + allo + series + tmdb + yt

    if catch_up_date:
        logger.info(f"MODE RATTRAPAGE (date de sortie >= {catch_up_date}, max {args.max_catchup} propositions)")
        seen_map = {norm_title(i["title"]): i for i in existing if norm_title(i["title"])}
        dropped: List[str] = []
        enriched_count = [0]
        cine_d, tmdb_d, allo_d, series_d, yt_d = (
            dedupe(s, seen_map, dropped, enriched_count) for s in (cine, tmdb, allo, series, yt)
        )
        interleaved = interleave_sources(cine_d, tmdb_d, allo_d, series_d, yt_d)
        candidates = []
        for it in interleaved:
            d_val = item_date_for_filter(it)
            if d_val is not None and d_val >= catch_up_date:
                candidates.append(it)
                if len(candidates) >= args.max_catchup:
                    break

        logger.info(f"{len(candidates)} éléments retenus pour rattrapage (date de sortie >= {catch_up_date})")
        if not candidates and enriched_count[0] == 0:
            if EXTRA_KNOWN or dropped:
                save_log(log_list + sorted(EXTRA_KNOWN) + dropped)
            logger.info("Rien à rattraper.")
            return

        sent_count = envoyer_propositions_batch(candidates)

        if not args.sheet_only_catchup:
            save_items(candidates + existing)

        save_log(log_list + [i["id"] for i in candidates] + dropped + sorted(EXTRA_KNOWN))

        logger.info(f"Rattrapage terminé ({sent_count}/{len(candidates)} envoyées vers Sheet)")
        logger.info("==== Fin du script bandes-annonces ====")
        return

    if args.backfill:
        def keep(it):
            d = item_date_for_filter(it)
            if d is None:
                return args.keep_unknown_dates
            return d >= since

        cine, allo, series, tmdb, yt = ([i for i in s if keep(i)] for s in (cine, allo, series, tmdb, yt))

    seen_map = {norm_title(i["title"]): i for i in existing if norm_title(i["title"])}
    dropped: List[str] = []
    enriched_count = [0]
    cine, tmdb, allo, series, yt = (
        dedupe(s, seen_map, dropped, enriched_count) for s in (cine, tmdb, allo, series, yt)
    )
    logger.info(f"{len(dropped)} doublons écartés ({enriched_count[0]} fiches existantes enrichies)")

    if not args.backfill:
        n = args.max_new_per_source
        cine, tmdb, allo, series, yt = (s[:n] for s in (cine, tmdb, allo, series, yt))

    nouveaux = interleave_sources(cine, tmdb, allo, series, yt)
    logger.info(f"{len(nouveaux)} bandes-annonces retenues pour ce run")

    if not nouveaux and enriched_count[0] == 0 and not args.backfill:
        if EXTRA_KNOWN or dropped:
            save_log(log_list + sorted(EXTRA_KNOWN) + dropped)
        logger.info("Rien de nouveau, arrêt")
        return

    final_items = nouveaux + existing
    save_items(final_items)

    if ENABLE_SHEET_PROPOSITIONS and (not args.backfill or SEND_PROPOSITIONS_ON_BACKFILL):
        envoyer_propositions_batch(nouveaux)

    if args.backfill:
        save_log([i["id"] for i in all_scraped] + sorted(EXTRA_KNOWN))
    else:
        save_log(log_list + [i["id"] for i in nouveaux] + dropped + sorted(EXTRA_KNOWN))

    logger.info("==== Fin du script bandes-annonces ====")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        logger.warning("Interruption utilisateur")
    except Exception as e:
        logger.critical(f"Erreur critique : {e}", exc_info=True)
        raise SystemExit(1)