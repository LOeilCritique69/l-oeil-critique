"""Flux officiels, fiches des distributeurs français et découverte TMDb."""
import logging
import re
import time
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from urllib.parse import urljoin, urlsplit

import requests
from bs4 import BeautifulSoup
from ba_catalogue import (CINEMA, DAY, MONTH, SERIES, UNKNOWN, ANIME, GAMES, base, clean, fr_date, make_item,
                          norm, parse_day, season, today, video_url, youtube_id, work_key)
from ba_cinema import audio_label

log = logging.getLogger(__name__)
# Éditeur, chaîne, plateforme. Un identifiant reste valable si le nom public change.
CHANNELS = [
    ("Universal Pictures France", "UChbOoefuXz17nioY3sgvZxQ", CINEMA),
    ("Paramount Pictures France", "UCgBl5P2pybImwvroU8fK2Zw", CINEMA),
    ("Warner Bros. France", "UCZ0o1IeuSSceEixZbSATWtw", CINEMA),
    ("Disney France", "UCakQLdwrxuo0KhJ49Sq2csA", CINEMA),
    ("20th Century Studios France", "UCmLpWGO9eyDugKPxLSYW3kQ", CINEMA),
    ("Gaumont", "UCKnyzIyfL5Zj7cHhcC6bTyg", CINEMA),
    ("Studiocanal France", "UCCKPoUe4nvn6H-HaoY2UM0g", CINEMA),
    ("SND", "UCHzqRMGxW953fchyYhteCfw", CINEMA),
    ("Metropolitan Films", "UCl01THIfTUqU2lMVgNG7mBQ", CINEMA),
    ("Le Pacte", "UCAwwZRQ3NEOMyt8sot2A9Rw", CINEMA),
    ("Ad Vitam", "UCV1bnw3keR-u71KOZh2ak8Q", CINEMA),
    ("Diaphana", "UCcsu5MaMohKr0XF8QRK6CnA", CINEMA),
    ("Wild Bunch", "UCY6zLKMdauZgU8BvqQipKcg", CINEMA),
    ("Netflix France", "UCroNr00O68n25IqSNapMK8w", "Netflix"),
    ("Prime Video France", "UC4YtyYW5RpGBgQqChMyjfIg", "Prime Video"),
    ("HBO Max France", "UCrZ9ku2VGO3DoaCZBPymlcw", "Max"),
    ("Crunchyroll FR", "UCf2L21tpe1P-Y4QjOXkCIvQ", "Crunchyroll"),
    ("Canal+", "UCb4UAZwZqS4a35FrBcLlMXA", "Canal+"),
    ("Sony Pictures FR", "@SonyPicturesFR", CINEMA),
    ("AlloCiné", "UCwXc5G-RAKu9oC2yO4cXmuw", ""),
    ("ADN", "UCguBmD8D2uN6Sn6Ch-cVk_g", "ADN"),
    ("Crunchyroll", "UC6pGDc4bFGD1_36IKv3FnYg", "Crunchyroll"),
    ("PlayStation", "UC-2Y8dQb0S6DtpxNgAKoJKA", "PlayStation"),
    ("Xbox", "UCjBp_7RuDBUYbd1LegWEJ8g", "Xbox"),
    ("Nintendo", "UCGIY_O-8vW4rfX98KlMkvRg", "Switch"),
    ("Ubisoft", "UC0KU8F9jJqSLS11LRXvFWmg", GAMES),
    ("Capcom", "UCW7h-1mymnJ96akzjrmiIgA", GAMES),
    ("Bandai Namco Entertainment America", "UC_ntXHv-XdKCD7CPynVvnQw", GAMES),
    ("Devolver Digital", "UCSc6s-ZJXKlSQr51dsox34g", GAMES),
    ("SEGA", "UCWfXR0-F7MI-TbqikgEdJcQ", GAMES),
    ("Square Enix", "UCA5SLTAVA6unn1M-6lbo1NA", GAMES),
    ("Steam", "UChmZ6QbxgHlmX3ISIHxIpQQ", "PC / Steam"),
]
# Une page d'entrée et une famille d'URL de fiches par distributeur.
SITES = {
    "Pathé Films": ("https://www.pathefilms.com/fr/", r"/fr/films/[^/]+/?"),
    "Haut et Court": ("https://www.hautetcourt.com/", r"/films/[^/]+/?"),
    "Diaphana": ("https://diaphana.fr/", r"/film/[^/]+/?"),
    "Ad Vitam": ("https://www.advitamdistribution.com/", r"/films/[^/]+/?"),
    "Le Pacte": ("https://le-pacte.com/france", r"/france/film/[^/]+/?"),
    "SND": ("https://www.snd-films.com/", r"/movies/\d+/?"),
}
TRAILER = re.compile(r"\b(?:bande[-\s]?annonce|teaser|trailer)\b", re.I)
EXCLUDE = re.compile(r"\b(?:reaction|interview|making of|best of|parodie|extrait|recap|analyse|decryptage|fan made|spot tv|bande annonce de la semaine|compilation|bêtisier|podcast|commentaire)\b")
GAME_PLATFORMS = {"PlayStation", "Xbox", "Switch", GAMES, "PC / Steam"}
ANIME_PLATFORMS = {"Crunchyroll", "ADN"}
NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015", "m": "http://search.yahoo.com/mrss/"}


def http():
    s = requests.Session()
    s.headers.update({"User-Agent": "OeilCritiqueBot/4.0 (+https://l-oeil-critique.netlify.app/)",
                      "Accept-Language": "fr-FR,fr;q=0.9"})
    return s


def get(s, url, **params):
    for attempt in range(2):
        r = s.get(url, params=params, timeout=(4, 8))
        if not attempt and r.status_code in (502, 503, 504):
            time.sleep(1)
            continue
        r.raise_for_status()
        return r


def title_from_feed(text):
    text = re.sub(r"\[[^]]*\]", "", text)
    text = re.sub(r"^(?:(?:nouvelle?|official)\s+)?(?:bande[- ]?annonce|teaser|trailer)(?:\s+(?:officielle?|VF|VOSTFR|HD|finale?))*\s*[:|–—-]\s*", "", text, flags=re.I)
    text = re.sub(r"\s*(?:[-–—|:]\s*)?(?:(?:nouvelle?|official|final|premi[èe]re|dern[iè]ere)\s+)?(?:bande[- ]?annonce|trailer|teaser)\b.*$", "", text, flags=re.I)
    text = re.sub(r"\s*(?:\((?:VF|VOSTFR|VOST|VO|HD|4K)\)|\|\s*(?:Netflix|Prime Video|Disney\+)(?: France)?)\s*$", "", text, flags=re.I)
    return clean(text.strip(" |:-–—"))


def feed_release(text, platform=""):
    # Une date dans un synopsis, une billetterie, une avant-première ou un marché étranger
    # n'est pas une date de sortie française. Plusieurs dates différentes => ambiguïté.
    intro = re.split(r"https?://|abonnez|suivez.nous", clean(text), maxsplit=1, flags=re.I)[0][:900]
    candidates = []
    for m in re.finditer(DAY, intro, re.I):
        before = intro[max(0, m.start()-55):m.start()]
        after = intro[m.end():m.end()+70]
        context = before + m[0] + after
        if re.search(r"États-Unis|Etats-Unis|\bUSA\b|\bUS\b|Québec|Canada|Belgique|Suisse|Royaume-Uni|avant[- ]première|festival|billetterie|places en vente|précommande|rediffusion|réédition|ressortie", context, re.I):
            continue
        cinema = (re.search(r"(?:au cin[ée]ma|en salles?|sortie (?:en salles?|cinéma))\s*[:–-]?\s*(?:d[èe]s\s+|le\s+)?$", before, re.I)
                  or re.match(r"\s*(?:au cin[ée]ma|en salles?)\b", after, re.I))
        streaming = (re.search(r"(?:d[èe]s le|disponible le|sortie le|[àa] partir du|le)\s*$", before,re.I)
                     and re.match(r"\s*(?:en exclusivit[ée]\s+)?sur\s+(?:Netflix|Prime Video|Disney\+|Canal\+|Max|HBO Max|Crunchyroll|Apple TV\+|Paramount\+)",after,re.I))
        if (platform==CINEMA and not cinema) or (platform and platform!=CINEMA and not streaming) or (not platform and not (cinema or streaming)):
            continue
        d = parse_day(m[0])
        if d: candidates.append(d)
    if len(set(candidates))==1:
        return fr_date(candidates[0]), True
    partial = re.search(rf"\b(?:{MONTH}|automne|[ée]t[ée]|printemps|hiver)\s+20\d\d\b", intro, re.I)
    return (partial[0].capitalize(), False) if partial and not candidates else (UNKNOWN, False)

def parse_feed(content, publisher, platform, since):
    root = ET.fromstring(content)
    rows = []
    for e in root.findall("a:entry", NS)[:15]:
        vid = e.findtext("yt:videoId", "", NS)
        raw = clean(e.findtext("a:title", "", NS))
        pub = e.findtext("a:published", "", NS)[:10]
        if not re.fullmatch(r"[\w-]{11}", vid):
            continue
        if not parse_day(pub) or not since <= parse_day(pub) <= today() or not TRAILER.search(raw) or EXCLUDE.search(norm(raw)):
            continue
        if platform not in GAME_PLATFORMS and re.search(r"\b(?:gameplay|jeu video)\b", norm(raw)):
            continue
        title = title_from_feed(raw)
        if platform in GAME_PLATFORMS:
            if re.search(r"\b(?:steam (?:winter|spring|summer|autumn) sale|steam next fest|showcase|weekly roundup|free weekend|games of the month)\b", norm(raw)):
                continue
            title = re.sub(r"\s+(?:[-–—|:]\s*)?(?:official\s+)?(?:launch|reveal|announcement|gameplay|story|cinematic|release date)\s*$", "", title, flags=re.I).rstrip(" |:-–—")
        if not title or len(title) > 160 or not base(title):
            continue
        desc = clean(e.findtext("m:group/m:description", "", NS))
        label, precise = feed_release(raw + " " + desc, platform)
        blob = raw + " " + desc[:250]
        series = season(raw) or re.search(r"\b(?:série|épisodes?|saison|mini-série)\b", blob, re.I)
        film = re.search(r"\b(?:film|cinéma|en salles?)\b", blob, re.I)
        kind = "serie" if series or (platform == "Crunchyroll" and not film) else "film"
        if platform in GAME_PLATFORMS:
            kind = "jeu"
        elif platform in ANIME_PLATFORMS:
            kind = "anime"
        if kind != "jeu" and season(raw) and not season(title):
            title += f" (saison {season(raw)})"
        uncertain = platform not in GAME_PLATFORMS | ANIME_PLATFORMS | {CINEMA} and not (series or film)
        watch = f"https://www.youtube.com/watch?v={vid}"
        syn = re.split(r"https?://|►|#|Abonnez|Suivez.nous", desc, maxsplit=1, flags=re.I)[0]
        rows.append(make_item(f"youtube::{vid}", title, kind, label, syn, watch,
                              f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg", "youtube", pub, watch, platform,
                              publisher=publisher, audio=audio_label(raw), evidence=watch,
                              clip="Teaser" if re.search("teaser", raw, re.I) else "Bande-annonce",
                              verified_fr=3 if precise and platform and publisher != "Crunchyroll" and platform not in GAME_PLATFORMS else 0, anime=kind == "anime",
                              ambiguous=bool(uncertain)))
    return rows


def channel_id_from_page(raw):
    """Lire les métadonnées de la chaîne, jamais les chaînes recommandées."""
    raw = raw.replace(r'\u002F', '/').replace(r'\/', '/')
    soup = BeautifulSoup(raw, 'html.parser')
    values = []
    for node in soup.select('meta[itemprop="channelId"], link[rel="canonical"], link[type="application/rss+xml"], meta[property="og:url"]'):
        value = node.get('content') or node.get('href') or ''
        match = re.search(r'(?:^|/channel/|[?&]channel_id=)(UC[A-Za-z0-9_-]{22})(?:$|[/?&#])', value)
        if match:
            values.append(match[1])
    values += re.findall(r'"externalId"\s*:\s*"(UC[A-Za-z0-9_-]{22})"', raw)
    if len(set(values)) == 1:
        return values[0]
    raise ValueError("Identifiant absent ou ambigu")


def resolve_channel(s, handle):
    import os
    key = os.getenv("YOUTUBE_API_KEY", "").strip()
    if key:
        try:
            response = s.get("https://www.googleapis.com/youtube/v3/channels",
                             params={"part":"id", "forHandle":handle.lstrip("@"), "key":key},
                             timeout=(4, 8))
            response.raise_for_status()
            items = response.json().get("items", [])
            if len(items) == 1 and re.fullmatch(r"UC[\w-]{22}", items[0].get("id","")):
                return items[0]["id"]
        except (requests.RequestException, ValueError, AttributeError):
            log.warning("%s : résolution API impossible, lecture de la page", handle)
    for suffix in ("", "/videos"):
        try:
            page = get(s, "https://www.youtube.com/" + handle + suffix)
            return channel_id_from_page(page.text)
        except (requests.RequestException, ValueError) as exc:
            code = getattr(getattr(exc, "response", None), "status_code", "")
            log.warning("%s : résolution de chaîne impossible (%s %s)", handle, type(exc).__name__, code)
            if code in (403, 429):
                raise
    raise ValueError("Chaîne sans identifiant public unique")


def channel_rows(channel, since):
    publisher, cid, platform = channel
    with http() as s:
        if cid.startswith("@"):
            cid = resolve_channel(s, cid)
        try:
            feed = get(s, "https://www.youtube.com/feeds/videos.xml", channel_id=cid).content
            root = ET.fromstring(feed)
            if root.tag != "{%s}feed" % NS["a"] or root.findtext("yt:channelId", cid, NS).strip() not in (cid, cid[2:]):
                raise ValueError("Flux incorrect")
            return parse_feed(feed, publisher, platform, since)
        except (requests.RequestException, ValueError, ET.ParseError):
            log.warning("%s : flux RSS indisponible ou invalide (%s)", publisher, cid)
            raise


def publisher_links(source, content):
    url, pattern = SITES[source]
    doc = BeautifulSoup(content, "html.parser")
    result = {}
    for link in doc.select("a[href]"):
        candidate = urlsplit(urljoin(url, link["href"]))
        if candidate.hostname != urlsplit(url).hostname or not re.fullmatch(pattern, candidate.path):
            continue
        page = "https://" + candidate.hostname + candidate.path
        result.setdefault(page, "")
        # Bande-annonce voisine de la fiche sur les carrousels d'Ad Vitam et Haut et Court.
        for parent in list(link.parents)[:3]:
            local = parent.select("a[href]")
            if len(local) > 4:
                break
            matches = [video_url(x["href"]) for x in local if TRAILER.search(x.get_text(" ")) and video_url(x["href"])]
            if len(matches) == 1 and sum(bool(re.fullmatch(pattern, urlsplit(x["href"]).path)) for x in local) == 1:
                result[page] = matches[0]
                break
    return result


def publisher_row(source, url, content, linked=""):
    doc = BeautifulSoup(content, "html.parser")
    def meta(key):
        tag = doc.find("meta", property="og:" + key)
        return tag.get("content", "") if tag else ""
    section = doc.find("main") or doc.find("article") or doc
    heading = next((h for h in section.find_all("h2" if source == "Ad Vitam" else "h1")
                    if norm(h.get_text()) not in ("", "haut et court", "accueil", "diaphana", "snd")), None)
    title = clean(heading.get_text(" ") if heading else meta("title"))
    if not title or norm(title) in ("haut et court", "accueil", "diaphana", "snd"):
        title = clean(meta("title"))
    title = re.split(r"\s*/\s*Au cinéma|\s+\|\s+|\s+[–-]\s+(?:Haut Et Court|Ad Vitam|En salles|Pathé Films|SND)\b", title, flags=re.I)[0]
    if not title or len(title) > 170:
        return
    text = clean(section.get_text(" "))
    match = re.search(rf"(?:date de sortie(?: salles)?|au cin[ée]ma|en salles?)\s*:?\s*(?:le\s+)?({DAY})", text, re.I)
    if not match and source == "Diaphana":
        match = re.search(rf"{re.escape(title)}\s+({DAY})", text, re.I)
    day = parse_day(match[1]) if match else None
    if day and match:
        context = text[max(0,match.start()-45):match.end()+45]
        if re.search(r"avant[- ]première|festival|billetterie|places en vente|États-Unis|Etats-Unis|Québec|Canada|Belgique|Suisse|Royaume-Uni",context,re.I):
            day = None
    if day and day < today() - timedelta(days=42):
        return
    video = linked
    for node in section.select("iframe, a[href], [data-youtube-id], [data-video], [data-src], [data-youtube]"):
        desc = clean(" ".join([node.get("title", ""), node.get_text(" "), *node.get("class", [])]))
        if EXCLUDE.search(norm(desc)):
            continue
        if not TRAILER.search(desc) and node.name != "iframe" and not any("youtube" in k for k in node.attrs):
            continue
        raw = next((node.get(k) for k in ("data-youtube-id", "data-youtube", "data-video", "data-src", "src", "href") if node.get(k)), "")
        if re.fullmatch(r"[\w-]{11}", raw):
            raw = "https://youtu.be/" + raw
        if video_url(raw) and (TRAILER.search(desc) or (not video and TRAILER.search(text) and len(section.select("iframe")) == 1)):
            video = video_url(raw)
            break
    if not day and not video:
        return
    return make_item(f"site::{url}::{youtube_id(video)}", title, "film", fr_date(day) if day else UNKNOWN,
                     meta("description"), video, urljoin(url, meta("image")) if meta("image") else "",
                     "distributeur", watch=url, platform=CINEMA, publisher=source, evidence=url, verified_fr=4 if day else 0)


def site_rows(source, limit):
    rows = []
    with http() as s:
        links = publisher_links(source, get(s, SITES[source][0]).content)
        if not links:
            raise ValueError("Aucune fiche détectée")
        # Garder les 3 premières fiches et faire tourner les autres chaque heure.
        details = list(links.items())
        if len(details) > limit:
            rest = details[3:]
            slot = int(time.time() // 3600) % len(rest)
            details = details[:3] + rest[slot:] + rest[:slot]
        for url, video in details[:limit]:
            time.sleep(.45)
            try:
                row = publisher_row(source, url, get(s, url).content, video)
                if row:
                    rows.append(row)
            except Exception as exc:
                log.warning("%s : fiche impossible à lire (%s)", source, type(exc).__name__)
    return rows


def parallel(names, func, workers):
    def safe(name):
        try:
            rows = func(name)
            log.info("%s : %d résultats", name if isinstance(name, str) else name[0], len(rows))
            return rows
        except Exception as exc:
            code = getattr(getattr(exc, "response", None), "status_code", "")
            log.warning("%s : %s %s", name if isinstance(name, str) else name[0], type(exc).__name__, code)
            return None
    with ThreadPoolExecutor(max_workers=workers) as pool:
        return list(pool.map(safe, names))


NETWORKS = {"netflix": "Netflix", "prime video": "Prime Video", "amazon": "Prime Video", "disney": "Disney+",
            "hbo": "Max", "hbo max": "Max", "max": "Max", "apple tv": "Apple TV+", "canal": "Canal+",
            "crunchyroll": "Crunchyroll", "paramount": "Paramount+"}


def france_release(details):
    """Première exploitation normale FR (type 3), jamais US, festival, limitée ou VOD."""
    dates = [(entry.get("type"), parse_day(str(entry.get("release_date", ""))[:10]))
             for region in details.get("release_dates", {}).get("results", []) if region.get("iso_3166_1") == "FR"
             for entry in region.get("release_dates", [])]
    days = [d for t, d in dates if t == 3 and d]
    return min(days) if days else None


def select_videos(videos, since):
    valid = [v for v in videos if v.get("site") == "YouTube" and v.get("type") in ("Trailer", "Teaser")
             and v.get("official") is True and re.fullmatch(r"[a-zA-Z0-9_-]{11}", v.get("key") or "")
             and v.get("iso_639_1") in ("fr", "en")
             and (pub := parse_day((v.get("published_at") or "")[:10])) and since <= pub <= today()]
    ordered = sorted(valid, key=lambda v: (v["iso_639_1"] == "fr", v["published_at"], v["type"] == "Trailer"), reverse=True)
    return ordered[:4]


def resolve_search(row, results):
    exact = []
    for r in results:
        if work_key(row["title"]) not in {work_key(r.get(k) or "") for k in ("title", "name", "original_title", "original_name")}:
            continue
        d = parse_day(r.get("release_date") or r.get("first_air_date"))
        ref = parse_day(row.get("release_iso"))
        if row["kind"] == "film" and d and abs(d.year - (ref or today()).year) > 1:
            continue
        if not r.get("adult"):
            exact.append(r)
    return exact[0] if len(exact) == 1 else None


class TMDb:
    def __init__(self, session, key, since, budget):
        self.session = session
        self.key = key
        self.since = since
        self.left = budget
        self.seen = set()
        self.search_mode = False
        self.until = time.monotonic() + 175
        self.errors = 0

    def request(self, path, **params):
        if self.left <= 0 or time.monotonic() >= self.until:
            return {}
        self.left -= 1
        time.sleep(.14)
        try:
            if len(self.key) > 60:
                self.session.headers.update({"Authorization": "Bearer " + self.key})
            else:
                params["api_key"] = self.key
            return get(self.session, "https://api.themoviedb.org/3/" + path, language="fr-FR", **params).json()
        except (requests.RequestException, ValueError) as exc:
            self.errors += 1
            status = getattr(getattr(exc, "response", None), "status_code", None)
            log.warning("TMDb %s : %s", path, status or type(exc).__name__)
            if status in (401, 403, 429) or self.errors >= 4:
                self.left = 0
            return {}

    def detail(self, media, mid, sn=None):
        key = (media, mid, sn)
        if key in self.seen or not self.left:
            return []
        self.seen.add(key)
        path = f"{media}/{mid}"
        info = self.request(path, append_to_response="release_dates,videos" if media == "movie" else "videos",
                            include_video_language="fr,en")
        if not info or info.get("adult"):
            return []
        title = info.get("title") or info.get("name")
        if not title:
            return []
        original = info.get("original_title") or info.get("original_name")
        videos = info.get("videos", {}).get("results", [])
        kind, platform = "film", CINEMA
        d = france_release(info)
        level = 3 if d else 0
        if media == "tv":
            kind = "serie"
            seasons = [s for s in info.get("seasons", []) if s.get("season_number", 0) > 0]
            sn = sn or (info.get("next_episode_to_air") or {}).get("season_number") or max((s["season_number"] for s in seasons), default=1)
            match = next((s for s in seasons if s["season_number"] == sn), {})
            d = parse_day(match.get("air_date") or (info.get("first_air_date") if sn == 1 else ""))
            title += f" (saison {sn})"
            platform = next((NETWORKS[norm(n["name"])] for n in info.get("networks", [])
                             if norm(n.get("name")) in NETWORKS), SERIES)
            path += f"/season/{sn}"
            own = self.request(path + "/videos", include_video_language="fr,en").get("results", [])
            videos = own + [v for v in videos if season(v.get("name") or "") == sn or
                            (sn == 1 and len(seasons) < 2 and not season(v.get("name") or ""))]
            # Une date d'épisode US ou internationale ne constitue pas un lancement français.
            level = 0
        url = "https://www.themoviedb.org/" + path
        selected = select_videos(videos, self.since)
        if not selected and not (d and d > today() and level) and not self.search_mode:
            return []
        rows = []
        for v in selected or [{}]:
            vid = v.get("key", "")
            evidence = url + ("?language=fr-FR" if media == "tv" else "/releases?language=fr-FR")
            thumb = "https://image.tmdb.org/t/p/w780" + info["backdrop_path"] if info.get("backdrop_path") else ""
            watch = "https://www.youtube.com/watch?v=" + vid if vid else ""
            rows.append(make_item(f"tmdb::{media}::{mid}::{sn or 0}::{vid}", title, kind,
                                  fr_date(d) if d else UNKNOWN, info.get("overview"), watch, thumb, "tmdb",
                                  (v.get("published_at") or "")[:10], watch or url, platform,
                                  verified_fr=level, tmdb_id=mid, evidence=evidence, aliases=[original] if original else [],
                                  clip="Teaser" if v.get("type") == "Teaser" else "Bande-annonce",
                                  audio=audio_label(v.get("name") or "") or ("VO" if v.get("iso_639_1") == "en" else "")))
        # La réponse de découverte a déjà interrogé release_dates. Réutiliser cette
        # preuve datée au contrôle final, au lieu de demander la même fiche deux fois.
        if media == "movie":
            for row in rows:
                row["date_tmdb"] = {"id":mid, "fr": d.isoformat() if d else "",
                                    "checked_on":today().isoformat()}
        return rows

    def collect(self, seed, pages, horizon, query=""):
        rows = []
        if query:
            self.search_mode = True
            for media in ("movie", "tv"):
                for r in self.request("search/" + media, query=query).get("results", [])[:6]:
                    if not r.get("adult"):
                        rows.extend(self.detail(media, r["id"]))
            return rows
        # Résoudre les titres des autres sites avant de parcourir les listes de nouveautés.
        # Alterner aussi les anciennes fiches à compléter.
        offset = (int(time.time() // 3600) * 6) % max(1,len(seed))
        searched = set()
        for item in (seed[:6] + (seed[offset:] + seed[:offset])[:6]):
            if item["kind"] in ("jeu", "anime"):
                continue
            if not self.left:
                continue
            if item.get("tmdb_id"):
                rows.extend(self.detail("tv" if item["kind"] == "serie" else "movie",item["tmdb_id"],season(item["title"])))
                continue
            media = "tv" if item["kind"] == "serie" else "movie"
            query = re.sub(r"\s*[-–(]?\s*\b(?:saison|season|s)\s*\d+\)?\s*$", "", item["title"], flags=re.I)
            if (media,query) in searched:
                continue
            searched.add((media,query))
            res = self.request("search/" + media, query=query)
            match = resolve_search(item, res.get("results", []))
            if match:
                item.setdefault("tmdb_id",match["id"])
                original = match.get("original_title") or match.get("original_name")
                if original and base(original) != base(item["title"]):
                    item["aliases"] = sorted(set(item.get("aliases",[])) | {original})
                rows.extend(self.detail(media, match["id"], season(item["title"])))
        start = today()
        end = start + timedelta(days=horizon)
        jobs = [
            ("movie", "discover/movie", {"region": "FR", "with_release_type": "3|2",
                "release_date.gte": (start + timedelta(days=1)).isoformat(), "release_date.lte": end.isoformat(), "sort_by": "popularity.desc"}),
            ("tv", "discover/tv", {"first_air_date.gte": start.isoformat(), "first_air_date.lte": end.isoformat(), "sort_by": "popularity.desc"}),
            ("movie", "movie/upcoming", {"region": "FR"}),
            ("tv", "tv/on_the_air", {}),
            ("movie", "movie/now_playing", {"region": "FR"}),
        ]
        # Parcours tournant des pages secondaires en complément de la tête du classement.
        slot = int(time.time() // 3600)
        if pages > 1:
            jobs.append(("movie", "discover/movie", dict(jobs[0][2], sort_by="release_date.asc")))
        for page in range(1, pages + 1):
            batches = []
            for media, path, params in jobs:
                pnum = 1 + (slot + page - 1) % pages if path.startswith("discover/") and params["sort_by"] != "popularity.desc" else page
                batches.append((media, self.request(path, page=pnum, **params).get("results", [])))
            for rank in range(20):
                for media, batch in batches:
                    if not self.left or time.monotonic() >= self.until:
                        return rows
                    if rank < len(batch) and not batch[rank].get("adult"):
                        rows.extend(self.detail(media, batch[rank]["id"]))
        return rows
