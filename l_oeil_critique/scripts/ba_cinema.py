"""Adaptateurs historiques pour les pages dynamiques de CineHorizons et AlloCiné."""
from __future__ import annotations
import json
import logging
import re
import time
from urllib.parse import urljoin

from bs4 import BeautifulSoup
from ba_catalogue import make_item, video_url as clean_video_url, clean as clean_text, parse_day, CINEMA
from typing import Optional, List, Dict, TYPE_CHECKING

logger = logging.getLogger(__name__)
if TYPE_CHECKING:
    from playwright.sync_api import Page, Route
DETAIL_POLITE_DELAY = .35
PAGE_TIMEOUT = 12000
LIST_CINE_URL = "https://www.cinehorizons.net/bandes-annonces-prochains-films"
LIST_ALLOCINE_URL = "https://www.allocine.fr/video/bandes-annonces/plus-recentes/"
LIST_ALLOCINE_SERIES_URL = "https://www.allocine.fr/series/video/recentes/"


ALLOCINE_FILM_LINK_RE = re.compile(r"player_gen_cmedia=(\d+)&cfilm=(\d+)")
ALLOCINE_SERIE_LINK_RE = re.compile(r"player_gen_cmedia=(\d+)&cserie=(\d+)")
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

def summarize_synopsis(synopsis: str, max_len: int = 500) -> str:
    synopsis = clean_text(synopsis)
    if len(synopsis) <= max_len:
        return synopsis
    return synopsis[:max_len].rsplit(" ", 1)[0] + "…"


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
    try:
        return _do()
    except Exception as exc:
        logger.warning("Navigation impossible (%s) %s", type(exc).__name__, url.split("?")[0])
        return False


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
            return items or None
        soup = BeautifulSoup(page.content(), "html.parser")
        blocs = soup.select(".view-content .views-row")
        if not blocs:
            logger.warning("CineHorizons : liste vide, vérifier le sélecteur")
            break
        nouveaux = 0
        for pos, bloc in enumerate(blocs):
            link = bloc.select_one('h3[itemprop="name"] a[href]')
            if not link:
                continue
            titre = clean_text(link.text)
            detail_url = urljoin(LIST_CINE_URL, link["href"])
            if not detail_url.startswith("https://www.cinehorizons.net/film/"):
                continue
            ident = f"cinehorizons::{titre}::{detail_url}"
            if ident in log_ids and (idx != 0 or int(time.time()//3600) % max(1,len(blocs)) != pos):
                continue
            if time.monotonic() > DEADLINE or len(items) >= BUDGET:
                return items
            time.sleep(DETAIL_POLITE_DELAY)
            d = extract_cinehorizons_detail(page, detail_url, titre)
            if not d or not d["video"]:
                logger.debug(f"CineHorizons sans vidéo ignoré : {titre}")
                continue
            items.append(make_item(
                ident, titre, "film", d["date_sortie"], d["synopsis"],
                d["video"], d["thumb"], "cinehorizons", watch=detail_url,
                platform=CINEMA, verified_fr=2 if parse_day(d["date_sortie"]) else 0, evidence=detail_url,
            ))
            nouveaux += int(ident not in log_ids)
            logger.info(f"CineHorizons : {titre}")
        if time.monotonic() > DEADLINE or (stop_when_no_new and nouveaux == 0):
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
            date_sortie = "Date inconnue"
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
    for idx in range(1, max_pages + 1):
        url = base if idx == 1 else f"{base}?page={idx}"
        if not goto(page, url, wait_selector='a[href*="player_gen_cmedia"]', wait_state="attached"):
            return items or None
        soup = BeautifulSoup(page.content(), "html.parser")
        liens = soup.select('a[href*="player_gen_cmedia"]')
        if not liens:
            break
        vus_page, nouveaux = set(), 0
        for lien in liens:
            m = link_re.search(lien.get("href", ""))
            if not m:
                continue
            if re.search(r"\b(extrait|interview|making.of|bonus|reportage|scène)\b", lien.get_text(), re.I):
                continue
            cmedia, content_id = m.group(1), m.group(2)
            if (cmedia, content_id) in vus_page:
                continue
            vus_page.add((cmedia, content_id))
            ident = f"{prefix}::{content_id}::{cmedia}"
            if ident in log_ids or ident in {i["id"] for i in items}:
                continue
            if time.monotonic() > DEADLINE or len(items) >= BUDGET:
                return items
            time.sleep(DETAIL_POLITE_DELAY)
            d = extract_allocine_detail(page, content_id, cmedia, ctype)
            if not d:
                continue
            items.append(make_item(
                ident, d["titre"], ctype, d["date_sortie"], d["synopsis"],
                d["video"], d["thumb"], "allocine", watch=d["watch"],
                platform=d["platform"], evidence=d["watch"],
                verified_fr=2 if ctype == "film" and parse_day(d["date_sortie"]) else 0,
                audio=audio_label(lien.get_text(" ", strip=True)),
                clip="Teaser" if "teaser" in lien.get_text().lower() else "Bande-annonce",
            ))
            nouveaux += 1
            logger.info(f"Allociné ({ctype}) : {d['titre']}")
        if time.monotonic() > DEADLINE or (stop_when_no_new and nouveaux == 0):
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

def audio_label(text):
    m = re.search(r"\b(VOSTFR|VOST|VF|VO)\b", text, re.I)
    return m[1].upper() if m else ""


def dynamic_sources(known, pages, limit, deep=False):
    global DEADLINE, BUDGET
    BUDGET = limit
    results = {}
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        try:
            browser = pw.chromium.launch(headless=True)
        except Exception:
            browser = pw.chromium.launch(channel="chrome", headless=True)
        try:
            context = browser.new_context(locale="fr-FR")
            context.route("**/*", _handle_route)
            for name, fn in [("cinehorizons", scrape_cinehorizons), ("allocine", scrape_allocine),
                             ("allocine_serie", scrape_allocine_series)]:
                page = context.new_page()
                DEADLINE = time.monotonic() + (120 if deep else 65)
                try:
                    results[name] = fn(known, page, pages, not deep)
                except Exception as exc:
                    results[name] = None
                    logger.warning("%s indisponible (%s)", name, type(exc).__name__)
                finally:
                    page.close()
        finally:
            browser.close()
    return results
