#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
Scraper de bandes-annonces — v2
Sources : CineHorizons, Allociné (films + séries), TMDb (films + séries),
          flux RSS YouTube de chaînes officielles.

Sorties :
- bande_annonces.json        (source de vérité, lue par bande-annonces.html)
- bande_annonces_blocs.html  (format historique, conservé pour l'accueil)
- scripts/bande_annonces_log.json (identifiants déjà vus)

WORKFLOW
  ÉTAPE 1 (une fois)      : python3 scraper_bandes_annonces.py --backfill
  ÉTAPE 2 (tous les jours): python3 scraper_bandes_annonces.py

  Premier lancement sans bande_annonces.json : l'ancien
  bande_annonces_blocs.html est converti automatiquement en JSON (migration).

Options : --since YYYY-MM-DD, --max-pages N, --keep-unknown-dates,
          --max-new-per-source N, --no-push

Variables d'environnement :
  TMDB_API_KEY   clé TMDb (OBLIGATOIRE pour la source TMDb ; ne plus la
                 mettre en dur dans le code — régénère celle qui a fuité)
"""

import os
import re
import json
import time
import html
import logging
import argparse
import subprocess
import unicodedata
import xml.etree.ElementTree as ET
from datetime import datetime, date
from pathlib import Path
from typing import List, Optional, Callable, TypeVar, Dict
from urllib.parse import unquote, urljoin
from contextlib import contextmanager

import requests
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright, Page

# ------------------------------
# CONFIGURATION
# ------------------------------

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT_DIR = SCRIPT_DIR.parent  # dossier qui contient bande-annonces.html

LOG_FILE = SCRIPT_DIR / "bande_annonces_log.json"
JSON_FILE = ROOT_DIR / "bande_annonces.json"
LEGACY_HTML_FILE = ROOT_DIR / "bande_annonces_blocs.html"

LIST_CINE_URL = "https://www.cinehorizons.net/bandes-annonces-prochains-films"
LIST_ALLOCINE_URL = "https://www.allocine.fr/video/bandes-annonces/plus-recentes/"
LIST_ALLOCINE_SERIES_URL = "https://www.allocine.fr/series/video/recentes/"

TMDB_API_KEY = os.environ.get("TMDB_API_KEY", "")
TMDB_BASE_URL = "https://api.themoviedb.org/3"
TMDB_IMG = "https://image.tmdb.org/t/p/w780"
TMDB_MOVIE_ENDPOINTS = ["upcoming", "now_playing"]
TMDB_TV_ENDPOINTS = ["on_the_air", "airing_today"]

# Chaînes YouTube officielles : identifiant "UC..." (direct, sans mur RGPD) ou @handle.
YOUTUBE_CHANNELS = [
    "UC5i9ji_nljs6-mp0jz_hOHg",  # Allociné | Bandes Annonces
    "@warnerbrosfr",              # Warner Bros. France
    "UC2I1RkNIDzTCAWB8M7BbAQw",  # Sony Pictures France (@SonyPicturesFR)
    "UChbOoefuXz17nioY3sgvZxQ",  # Universal Pictures France (@UniversalPicturesFR)
    "UCakQLdwrxuo0KhJ49Sq2csA",  # Disney France (@DisneyFrance)
    "UCroNr00O68n25IqSNapMK8w",  # Netflix France (@NetflixFrance)
]
YOUTUBE_MAX_PER_CHANNEL = 15
YOUTUBE_KEYWORDS = re.compile(r"bande[- ]?annonce|trailer|teaser", re.I)
YOUTUBE_COOKIES = {
    "SOCS": "CAESEwgDEgk0ODE3Nzk3MjQaAmVuIAEaBgiA_LyaBg",
    "CONSENT": "PENDING+987",
}

MAX_SYNOPSIS_LEN = 500
MAX_ITEMS = 5000          # taille max du JSON
LEGACY_MAX_CARDS = 120    # taille du fichier HTML historique (accueil)

DEFAULT_MAX_NEW_PER_SOURCE_PER_RUN = 8

MAX_PAGES_CINE = 15
MAX_PAGES_ALLOCINE = 15
MAX_PAGES_ALLOCINE_SERIES = 6
MAX_PAGES_TMDB = 5
BACKFILL_MAX_PAGES_CINE = 40
BACKFILL_MAX_PAGES_ALLOCINE = 40
BACKFILL_MAX_PAGES_ALLOCINE_SERIES = 15
BACKFILL_MAX_PAGES_TMDB = 10

REQUEST_TIMEOUT = 10
PAGE_TIMEOUT = 15000
MAX_RETRIES = 2
RETRY_DELAY_SECONDS = 2

ALLOCINE_FILM_LINK_RE = re.compile(r"player_gen_cmedia=(\d+)&cfilm=(\d+)")
ALLOCINE_SERIE_LINK_RE = re.compile(r"player_gen_cmedia=(\d+)&cserie=(\d+)")

FR_MONTHS = {
    "janvier": 1, "février": 2, "fevrier": 2, "mars": 3, "avril": 4, "mai": 5,
    "juin": 6, "juillet": 7, "août": 8, "aout": 8, "septembre": 9,
    "octobre": 10, "novembre": 11, "décembre": 12, "decembre": 12,
}
MOIS_FR = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet",
           "août", "septembre", "octobre", "novembre", "décembre"]

# Identifiants "vus mais non retenus" (vidéos d'un film déjà connu, etc.) :
# ajoutés au log pour ne pas être re-testés demain.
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
# OUTILS
# ------------------------------

def with_retries(func: Callable[[], T], description: str, retries: int = MAX_RETRIES) -> Optional[T]:
    last_error = None
    for attempt in range(1, retries + 2):
        try:
            return func()
        except Exception as e:
            last_error = e
            if attempt <= retries:
                logger.debug(f"Tentative {attempt} échouée ({description}): {e}")
                time.sleep(RETRY_DELAY_SECONDS)
    logger.warning(f"Échec après {retries + 1} tentatives ({description}): {last_error}")
    return None


def clean_text(text: str) -> str:
    return " ".join(text.strip().split()) if text else ""


def nettoyer_url_video(raw_url: str) -> str:
    if not raw_url:
        return ""
    url = html.unescape(unquote(raw_url.strip()))
    if url.startswith("//"):
        url = "https:" + url

    # Extraction de l'ID YouTube (embed, watch?v=, youtu.be)
    yt_match = re.search(
        r"(?:youtube(?:-nocookie)?\.com/(?:embed/|watch\?v=)|youtu\.be/)([A-Za-z0-9_-]{11})",
        url,
    )
    if yt_match:
        video_id = yt_match.group(1)
        return f"https://www.youtube-nocookie.com/embed/{video_id}"

    return url


def summarize_synopsis(synopsis: str, max_len: int = MAX_SYNOPSIS_LEN) -> str:
    synopsis = clean_text(synopsis)
    if len(synopsis) <= max_len:
        return synopsis
    return synopsis[:max_len].rsplit(" ", 1)[0] + "…"


def fr_date(d: date) -> str:
    """Date française indépendante de la locale du serveur."""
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
    m = re.match(r"(\d{1,2})\s+([A-Za-zéûîôâÀ-ÿ]+)\s+(\d{4})", date_str)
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
    return None


def norm_title(title: str) -> str:
    """Clé de comparaison : sans accents, sans ponctuation, sans mention VF/VO."""
    t = unicodedata.normalize("NFKD", title or "").encode("ascii", "ignore").decode().lower()
    t = re.sub(r"\b(vf|vo|vostfr|bande annonce|trailer|teaser)\b", " ", t)
    return re.sub(r"[^a-z0-9]+", " ", t).strip()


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
        if e not in seen:
            seen.add(e)
            deduped.append(e)
    logger.info(f"Sauvegarde du log ({len(deduped)} identifiants)")
    LOG_FILE.write_text(json.dumps(deduped, ensure_ascii=False, indent=2), encoding="utf-8")


@contextmanager
def get_requests_session():
    session = requests.Session()
    session.headers.update({
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    })
    try:
        yield session
    finally:
        session.close()


def goto(page: Page, url: str, wait_selector: Optional[str] = None,
         wait_state: str = "visible", wait_timeout: int = 8000) -> bool:
    def _do():
        page.goto(url, timeout=PAGE_TIMEOUT)
        if wait_selector:
            page.wait_for_selector(wait_selector, timeout=wait_timeout, state=wait_state)
        return True
    return bool(with_retries(_do, f"navigation vers {url}"))


def make_item(ident: str, title: str, kind: str, release_label: str, synopsis: str,
              video: str, thumb: str, source: str, published_iso: str = "") -> Dict:
    d = parse_release_date(release_label)
    return {
        "id": ident,
        "title": clean_text(title),
        "kind": kind,                       # "film" | "serie"
        "release_label": release_label or "Date inconnue",
        "release_iso": d.isoformat() if d else "",
        "published_iso": published_iso,
        "added_iso": date.today().isoformat(),
        "synopsis": synopsis or "Pas de synopsis",
        "thumb": thumb or "",
        "video": nettoyer_url_video(video),  # URL d'embed nettoyée
        "source": source,
    }

# ------------------------------
# CINEHORIZONS
# ------------------------------

def extract_cinehorizons_detail(page: Page, detail_url: str, titre: str) -> Optional[dict]:
    if not goto(page, detail_url, wait_selector=".block-synopsis"):
        logger.warning(f"Page injoignable pour {titre}")
        return None
    detail = BeautifulSoup(page.content(), "html.parser")
    date_elem = detail.select_one(".movie-release span")
    syn = detail.select_one(".block-synopsis .field-item.even p")
    iframe = detail.select_one(".ba .player iframe")
    og = detail.select_one('meta[property="og:image"]')
    return {
        "date_sortie": clean_text(date_elem.text) if date_elem else "Date inconnue",
        "synopsis": summarize_synopsis(syn.text) if syn else "Pas de synopsis",
        "video": iframe["src"] if iframe and iframe.get("src") else "",
        "thumb": og["content"] if og and og.get("content") else "",
    }


def scrape_cinehorizons(log_ids: set, page: Page, max_pages: int) -> List[Dict]:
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
            d = extract_cinehorizons_detail(page, detail_url, titre)
            if not d or not d["video"]:
                logger.debug(f"CineHorizons sans vidéo ignoré : {titre}")
                continue
            items.append(make_item(ident, titre, "film", d["date_sortie"], d["synopsis"],
                                   d["video"], d["thumb"], "cinehorizons"))
            nouveaux += 1
            logger.info(f"CineHorizons : {titre}")
        if nouveaux == 0:
            break
    return items

# ------------------------------
# ALLOCINÉ
# ------------------------------

def extract_allocine_video_season_info(page: Page, cmedia: str, cserie: str):
    url = f"https://www.allocine.fr/video/player_gen_cmedia={cmedia}&cserie={cserie}.html"
    if not goto(page, url, wait_selector="figure[data-model]"):
        return None, None
    fig = BeautifulSoup(page.content(), "html.parser").select_one("figure[data-model]")
    if not fig or not fig.get("data-model"):
        return None, None
    try:
        metas = json.loads(fig["data-model"]).get("videos", [{}])[0].get("metas", {})
        return metas.get("id_main_season"), metas.get("main_season_number")
    except Exception as e:
        logger.warning(f"data-model illisible (cmedia={cmedia}): {e}")
        return None, None


def extract_allocine_season_release_date(page: Page, cserie: str, season_id) -> Optional[str]:
    if not season_id:
        return None
    if not goto(page, f"https://www.allocine.fr/series/ficheserie-{cserie}/saison-{season_id}/",
                wait_selector="body"):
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
    d = detail.select_one('meta[property="og:description"]')
    synopsis = summarize_synopsis(d["content"]) if d and d.get("content") else "Pas de synopsis"
    im = detail.select_one('meta[property="og:image"]')
    thumb = im["content"] if im and im.get("content") else ""

    if ctype == "serie":
        season_id, season_number = extract_allocine_video_season_info(page, cmedia, content_id)
        date_sortie = extract_allocine_season_release_date(page, content_id, season_id)
        if not date_sortie:
            m = re.search(r"Série TV (\d{4})", detail.get_text(" ", strip=True))
            date_sortie = f"Série {m.group(1)}" if m else "Date inconnue"
        titre = f"{titre} (saison {season_number})" if season_number else f"{titre} (série)"
    else:
        m = re.search(r"(\d{1,2}\s+[A-Za-zéûîôâ]+\s+\d{4})\s+en\s+salle", detail.get_text(" ", strip=True))
        date_sortie = clean_text(m.group(1)) if m else "Date inconnue"

    return {"titre": titre, "date_sortie": date_sortie, "synopsis": synopsis,
            "video": f"https://player.allocine.fr/{cmedia}.html", "thumb": thumb}


def _scrape_allocine_listing(log_ids: set, page: Page, base: str, link_re, prefix: str,
                             ctype: str, max_pages: int) -> List[Dict]:
    items: List[Dict] = []
    known_content = {e.split("::")[1] for e in log_ids
                     if e.startswith(prefix + "::") and e.count("::") >= 2}
    seen_run = set()

    for idx in range(1, max_pages + 1):
        url = base if idx == 1 else f"{base}?page={idx}"
        if not goto(page, url, wait_selector='a[href*="player_gen_cmedia"]'):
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
            d = extract_allocine_detail(page, content_id, cmedia, ctype)
            if not d:
                continue
            seen_run.add(content_id)
            items.append(make_item(ident, d["titre"], ctype, d["date_sortie"], d["synopsis"],
                                   d["video"], d["thumb"], "allocine"))
            nouveaux += 1
            logger.info(f"Allociné ({ctype}) : {d['titre']}")
        if nouveaux == 0:
            break
    return items


def scrape_allocine(log_ids, page, max_pages):
    logger.info("Scraping Allociné (films)…")
    return _scrape_allocine_listing(log_ids, page, LIST_ALLOCINE_URL, ALLOCINE_FILM_LINK_RE,
                                    "allocine", "film", max_pages)


def scrape_allocine_series(log_ids, page, max_pages):
    logger.info("Scraping Allociné (séries)…")
    return _scrape_allocine_listing(log_ids, page, LIST_ALLOCINE_SERIES_URL, ALLOCINE_SERIE_LINK_RE,
                                    "allocine_serie", "serie", max_pages)

# ------------------------------
# TMDB (films + séries)
# ------------------------------

def fetch_tmdb_trailer(session: requests.Session, media: str, media_id) -> Optional[str]:
    def _try(params: dict) -> Optional[str]:
        r = session.get(f"{TMDB_BASE_URL}/{media}/{media_id}/videos",
                        params={"api_key": TMDB_API_KEY, **params}, timeout=REQUEST_TIMEOUT)
        videos = r.json().get("results", [])
        for typ in ("Trailer", "Teaser"):
            v = next((v for v in videos if v.get("type") == typ and v.get("site") == "YouTube"), None)
            if v:
                return v.get("key")
        return None
    return (with_retries(lambda: _try({"language": "fr-FR"}), f"vidéos TMDb {media} {media_id} fr", 1)
            or with_retries(lambda: _try({}), f"vidéos TMDb {media} {media_id}", 1))


def scrape_tmdb(log_ids: set, max_pages: int) -> List[Dict]:
    if not TMDB_API_KEY:
        logger.warning("TMDB_API_KEY absente : source TMDb ignorée")
        return []
    logger.info("Scraping TMDb…")
    items: List[Dict] = []
    jobs = [("movie", e) for e in TMDB_MOVIE_ENDPOINTS] + [("tv", e) for e in TMDB_TV_ENDPOINTS]

    with get_requests_session() as session:
        for media, endpoint in jobs:
            for page_num in range(1, max_pages + 1):
                def _fetch():
                    return session.get(
                        f"{TMDB_BASE_URL}/{media}/{endpoint}",
                        params={"api_key": TMDB_API_KEY, "language": "fr-FR",
                                "region": "FR", "page": page_num},
                        timeout=REQUEST_TIMEOUT).json()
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
                    key = fetch_tmdb_trailer(session, media, mid)
                    if not key:
                        continue
                    titre = r.get("title") if media == "movie" else f"{r.get('name')} (série)"
                    release = r.get("release_date") if media == "movie" else r.get("first_air_date")
                    label = format_date(release) if media == "movie" else (
                        f"Série {release[:4]}" if release else "Date inconnue")
                    thumb = (TMDB_IMG + r["backdrop_path"]) if r.get("backdrop_path") else \
                            f"https://img.youtube.com/vi/{key}/hqdefault.jpg"
                    items.append(make_item(
                        ident, titre or "Sans titre", "film" if media == "movie" else "serie",
                        label, summarize_synopsis(r.get("overview", "")),
                        f"https://www.youtube-nocookie.com/embed/{key}", thumb, "tmdb"))
                    logger.info(f"TMDb ({media}/{endpoint}) : {titre}")
                if page_num >= data.get("total_pages", 1):
                    break
    return items

# ------------------------------
# YOUTUBE (flux RSS des chaînes officielles — pas de scraping HTML)
# ------------------------------

YT_NS = {"a": "http://www.w3.org/2005/Atom",
         "yt": "http://www.youtube.com/xml/schemas/2015",
         "m": "http://search.yahoo.com/mrss/"}


def resolve_channel_id(session: requests.Session, channel: str) -> Optional[str]:
    if channel.startswith("UC") and len(channel) == 24:
        return channel
    def _get():
        r = session.get(
            f"https://www.youtube.com/{channel}",
            timeout=REQUEST_TIMEOUT,
            headers={"Accept-Language": "fr-FR,fr;q=0.9"},
            cookies=YOUTUBE_COOKIES,
        )
        for pattern in (
            r'"channelId":"(UC[\w-]{22})"',
            r'"externalId":"(UC[\w-]{22})"',
            r'"browseId":"(UC[\w-]{22})"',
            r'youtube\.com/channel/(UC[\w-]{22})',
        ):
            m = re.search(pattern, r.text)
            if m:
                return m.group(1)
        return None
    cid = with_retries(_get, f"chaîne YouTube {channel}", 1)
    if not cid:
        logger.warning(f"Chaîne YouTube introuvable : {channel} (handle à vérifier)")
    return cid


def clean_yt_title(title: str) -> str:
    t = re.sub(r"\s*[-–—|:]?\s*(bande[- ]?annonce|trailer|teaser).*$", "", title, flags=re.I)
    t = re.sub(r"\s*\((vf|vo|vostfr)\)\s*", " ", t, flags=re.I)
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
                kind = "serie" if re.search(r"\b(saison|season)\s*\d+\b|\bs[ée]rie\b", titre_brut, re.I) else "film"
                items.append(make_item(
                    ident, clean_yt_title(titre_brut), kind, "Date inconnue",
                    summarize_synopsis(desc), f"https://www.youtube-nocookie.com/embed/{vid}",
                    f"https://img.youtube.com/vi/{vid}/hqdefault.jpg", "youtube", pub))
                logger.info(f"YouTube ({channel}) : {titre_brut}")
    return items

# ------------------------------
# STOCKAGE JSON (+ migration de l'ancien HTML + export historique)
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
        if not iframe or not iframe.get("src"):
            continue
        kind = "serie" if re.search(r"\((saison \d+|série)\)", titre, re.I) else "film"
        out.append(make_item(f"legacy::{i}::{norm_title(titre)}", titre, kind, label,
                             clean_text(syn.text) if syn else "", iframe["src"], "", "legacy"))
    for it in out:
        it["added_iso"] = today
    logger.info(f"{len(out)} cartes migrées")
    return out


def save_items(items: List[Dict]):
    items = items[:MAX_ITEMS]
    for it in items:
        it["video"] = nettoyer_url_video(it.get("video", ""))
    payload = {"updated": datetime.now().isoformat(timespec="seconds"),
               "count": len(items), "items": items}
    JSON_FILE.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    logger.info(f"{len(items)} bandes-annonces écrites dans {JSON_FILE.name}")
    write_legacy_html(items)


def write_legacy_html(items: List[Dict]):
    """Format historique (cartes .card-bande) pour les pages qui le lisent encore."""
    today = date.today().isoformat()
    cards = []
    for it in items[:LEGACY_MAX_CARDS]:
        badge = '<span class="badge-nouveau">NOUVEAU</span>\n' if it["added_iso"] == today else ""
        added = fr_date(datetime.strptime(it["added_iso"], "%Y-%m-%d").date())
        cards.append(
            f'<article class="card-bande">\n{badge}<h2>{html.escape(it["title"])}</h2>\n'
            f'<p class="date-sortie">Sortie prévue : {html.escape(it["release_label"])}</p>\n'
            f'<p class="ajout-site">Ajouté le : {added}</p>\n'
            f'<p class="synopsis">{html.escape(it["synopsis"])}</p>\n'
            f'<div class="video-responsive"><iframe width="560" height="315" '
            f'src="{html.escape(it["video"])}" frameborder="0" allowfullscreen></iframe></div>\n</article>'
        )
    maj = f'<p class="maj-annonces">Mis à jour le {fr_date(date.today())}</p>'
    LEGACY_HTML_FILE.write_text("\n\n".join(cards) + "\n\n" + maj, encoding="utf-8")

# ------------------------------
# GIT
# ------------------------------

def push_to_github() -> bool:
    try:
        top = subprocess.run(
            ["git", "rev-parse", "--show-toplevel"],
            cwd=SCRIPT_DIR,
            capture_output=True,
            text=True,
            check=True,
        ).stdout.strip()

        def git(*args, check=True):
            return subprocess.run(
                ["git", *args],
                cwd=top,
                check=check,
                capture_output=True,
                text=True,
            )

        if os.environ.get("GITHUB_ACTIONS"):
            git("config", "user.name", "github-actions[bot]")
            git("config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com")

        git("add", ".")

        if git("diff", "--cached", "--quiet", check=False).returncode == 0:
            logger.info("Rien à commiter : fichiers inchangés.")
            return True

        git("commit", "-m", "Mise a Jour des bandes annonces.")
        git("pull", "--rebase", "origin", "main")
        git("push", "origin", "main")
        logger.info("Push GitHub réussi")
        return True
    except subprocess.CalledProcessError as e:
        logger.error(f"Erreur git : {e.stderr or e}")
        return False

# ------------------------------
# DÉDOUBLONNAGE / MÉLANGE
# ------------------------------

def interleave_sources(*sources: List[Dict]) -> List[Dict]:
    result = []
    for idx in range(max((len(s) for s in sources), default=0)):
        for s in sources:
            if idx < len(s):
                result.append(s[idx])
    return result


def dedupe(items: List[Dict], seen_titles: set, dropped: list) -> List[Dict]:
    kept = []
    for it in items:
        key = norm_title(it["title"])
        if not key or key in seen_titles:
            dropped.append(it["id"])
            continue
        seen_titles.add(key)
        kept.append(it)
    return kept

# ------------------------------
# MAIN
# ------------------------------

def parse_args():
    p = argparse.ArgumentParser(description="Scraper de bandes-annonces v2")
    p.add_argument("--backfill", action="store_true", help="Reconstruit tout depuis le début de l'année")
    p.add_argument("--since", default=None, help="Backfill : date de départ YYYY-MM-DD")
    p.add_argument("--max-pages", type=int, default=None)
    p.add_argument("--keep-unknown-dates", action="store_true")
    p.add_argument("--max-new-per-source", type=int, default=DEFAULT_MAX_NEW_PER_SOURCE_PER_RUN)
    p.add_argument("--no-push", action="store_true")
    return p.parse_args()


def run_sources(log_ids: set, mp_cine, mp_allo, mp_series, mp_tmdb):
    cine, allo, series, tmdb, yt = [], [], [], [], []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page()
        for name, fn, args in (
            ("CineHorizons", scrape_cinehorizons, (log_ids, page, mp_cine)),
            ("Allociné films", scrape_allocine, (log_ids, page, mp_allo)),
            ("Allociné séries", scrape_allocine_series, (log_ids, page, mp_series)),
        ):
            try:
                res = fn(*args)
            except Exception as e:
                logger.error(f"Échec {name}: {e}", exc_info=True)
                res = []
            if name == "CineHorizons": cine = res
            elif name == "Allociné films": allo = res
            else: series = res
        browser.close()
    try:
        tmdb = scrape_tmdb(log_ids, mp_tmdb)
    except Exception as e:
        logger.error(f"Échec TMDb: {e}", exc_info=True)
    try:
        yt = scrape_youtube(log_ids)
    except Exception as e:
        logger.error(f"Échec YouTube: {e}", exc_info=True)
    return cine, allo, series, tmdb, yt


def main():
    logger.info("==== Début du script bandes-annonces v2 ====")
    args = parse_args()
    since = datetime.strptime(args.since or date.today().replace(month=1, day=1).isoformat(),
                              "%Y-%m-%d").date()

    log_list = [] if args.backfill else load_log()
    log_ids = set(log_list)
    existing = [] if args.backfill else load_items()

    mp = lambda daily, back: args.max_pages or (back if args.backfill else daily)
    cine, allo, series, tmdb, yt = run_sources(
        log_ids,
        mp(MAX_PAGES_CINE, BACKFILL_MAX_PAGES_CINE),
        mp(MAX_PAGES_ALLOCINE, BACKFILL_MAX_PAGES_ALLOCINE),
        mp(MAX_PAGES_ALLOCINE_SERIES, BACKFILL_MAX_PAGES_ALLOCINE_SERIES),
        mp(MAX_PAGES_TMDB, BACKFILL_MAX_PAGES_TMDB),
    )
    all_scraped = cine + allo + series + tmdb + yt

    if args.backfill:
        def keep(it):
            d = it["release_iso"] or it["published_iso"]
            if not d:
                return args.keep_unknown_dates
            return date.fromisoformat(d) >= since
        cine, allo, series, tmdb, yt = ([i for i in s if keep(i)] for s in (cine, allo, series, tmdb, yt))

    # Dédoublonnage inter-sources ET contre l'existant (priorité = ordre ci-dessous)
    seen_titles = {norm_title(i["title"]) for i in existing}
    dropped: List[str] = []
    cine, tmdb, allo, series, yt = (dedupe(s, seen_titles, dropped) for s in (cine, tmdb, allo, series, yt))
    logger.info(f"{len(dropped)} doublons écartés")

    if not args.backfill:
        n = args.max_new_per_source
        cine, tmdb, allo, series, yt = (s[:n] for s in (cine, tmdb, allo, series, yt))

    nouveaux = interleave_sources(cine, tmdb, allo, series, yt)
    logger.info(f"{len(nouveaux)} bandes-annonces retenues pour ce run")

    if not nouveaux and not args.backfill:
        if EXTRA_KNOWN or dropped:
            save_log(log_list + sorted(EXTRA_KNOWN) + dropped)
        logger.info("Rien de nouveau, arrêt")
        return

    final_items = nouveaux + existing
    save_items(final_items)

    if args.backfill:
        save_log([i["id"] for i in all_scraped] + sorted(EXTRA_KNOWN))
    else:
        save_log(log_list + [i["id"] for i in nouveaux] + dropped + sorted(EXTRA_KNOWN))

    if not args.no_push:
        push_to_github()
    logger.info("==== Fin du script bandes-annonces ====")


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        logger.warning("Interruption utilisateur")
    except Exception as e:
        logger.critical(f"Erreur critique: {e}", exc_info=True)
        raise SystemExit(1)