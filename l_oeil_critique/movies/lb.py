#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Synchronise le journal Letterboxd depuis le flux RSS vers movies.json.

- Source principale : https://letterboxd.com/oni_le_chan/rss/
- Le TMDB ID fourni par le flux est utilisé directement.
- Les films sans durée (imports CSV) sont recherchés sur TMDB et validés par le réalisateur.
- Les anciennes entrées de catalog et diary sont conservées.
- Les entrées RSS sont fusionnées sans créer de doublons.

Configuration facultative :
  TMDB_API_KEY : clé API TMDB pour récupérer réalisateur, genres, durée et acteurs.
  RSS_URL      : autre URL de flux RSS Letterboxd.

Usage : python lb.py
       python lb.py --rss-file flux.xml   # test avec un flux local
       python lb.py --dry-run             # affiche les changements sans écrire movies.json
"""

import argparse
import datetime as dt
import html
import json
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent

env_file = BASE_DIR / ".env"
if env_file.exists():
    for line in env_file.read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.strip().startswith("#"):
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))

RSS_URL = os.environ.get("RSS_URL", "https://letterboxd.com/oni_le_chan/rss/").strip()
TMDB_API_KEY = os.environ.get("TMDB_API_KEY", "").strip()
USER_AGENT = "Mozilla/5.0 (compatible; LOeilCritique/1.0; +https://letterboxd.com/)"
OUTPUT_FILE = BASE_DIR / "movies.json"
CACHE_FILE = BASE_DIR / "poster_cache.json"
LEGACY_CACHE_FILE = BASE_DIR / "tmdb_cache.json"
TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p/w500"

NS = {
    "letterboxd": "https://letterboxd.com",
    "tmdb": "https://themoviedb.org",
}


class ReviewHTMLParser(HTMLParser):
    """Extrait une critique lisible du HTML de description RSS."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.skip_depth = 0

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in ("script", "style"):
            self.skip_depth += 1
        elif tag == "img":
            return
        elif tag in ("p", "br", "div", "li") and self.parts:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in ("script", "style") and self.skip_depth:
            self.skip_depth -= 1
        elif tag in ("p", "div", "li"):
            self.parts.append("\n")

    def handle_data(self, data):
        if not self.skip_depth:
            text = data.strip()
            if text:
                self.parts.append(text)


def clean_review(raw_html):
    if not raw_html:
        return ""
    parser = ReviewHTMLParser()
    try:
        parser.feed(raw_html)
    except Exception:
        return html.unescape(re.sub(r"<[^>]+>", " ", raw_html)).strip()
    text = " ".join(parser.parts)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r" *\n *", "\n", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return html.unescape(text).strip()


def fetch_bytes(url, timeout=20):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/rss+xml, application/xml, text/xml, */*"})
    with urllib.request.urlopen(req, timeout=timeout) as response:
        return response.read()


def fetch_json(url):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=15) as response:
        return json.loads(response.read().decode("utf-8"))


def text_of(node, path, default=""):
    found = node.find(path, NS)
    return (found.text or "").strip() if found is not None else default


def parse_rating(value):
    try:
        number = float(str(value).strip())
        return round(number * 2) / 2 if number > 0 else 0.0
    except (TypeError, ValueError):
        return 0.0


def parse_pub_date(value):
    if not value:
        return ""
    try:
        from email.utils import parsedate_to_datetime
        parsed = parsedate_to_datetime(value)
        return parsed.date().isoformat()
    except Exception:
        return ""


def parse_rss(xml_bytes):
    # Accepte aussi un XML copié dans un fichier Markdown avec des fences ```xml.
    if isinstance(xml_bytes, str):
        xml_text = xml_bytes
    else:
        xml_text = xml_bytes.decode("utf-8-sig", errors="replace")
    xml_text = xml_text.strip()
    if xml_text.startswith("```"):
        xml_text = re.sub(r"^```[^\n]*\n", "", xml_text, count=1)
        xml_text = re.sub(r"\n```\s*$", "", xml_text)
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError as exc:
        raise ValueError(f"Le flux RSS reçu n'est pas un XML valide : {exc}") from exc

    channel = root.find("channel")
    if channel is None:
        raise ValueError("Le flux RSS ne contient pas de canal <channel>.")

    entries = []
    for item in channel.findall("item"):
        name = text_of(item, "letterboxd:filmTitle")
        year_raw = text_of(item, "letterboxd:filmYear")
        if not name:
            # Le titre RSS reste un recours si le champ Letterboxd manque.
            title = text_of(item, "title")
            match = re.match(r"^(.*?),\s*(\d{4})\s*-", title)
            if match:
                name, year_raw = match.group(1).strip(), match.group(2)
        if not name:
            continue

        year = int(year_raw) if year_raw.isdigit() else 0
        watched_date = text_of(item, "letterboxd:watchedDate")
        pub_date = text_of(item, "pubDate")
        link = text_of(item, "link")
        guid = text_of(item, "guid")
        rating = parse_rating(text_of(item, "letterboxd:memberRating"))
        rewatch = text_of(item, "letterboxd:rewatch").lower() in ("yes", "true", "1")
        liked = text_of(item, "letterboxd:memberLike").lower() in ("yes", "true", "1")
        tmdb_raw = text_of(item, "tmdb:movieId")
        tmdb_id = int(tmdb_raw) if tmdb_raw.isdigit() else None
        description = text_of(item, "description")

        poster_match = re.search(r'<img\b[^>]*\bsrc=["\']([^"\']+)', description, re.I)
        poster_url = poster_match.group(1).strip() if poster_match else ""
        review = clean_review(description)
        # Le flux ajoute parfois un avertissement spoiler au début : on le garde
        # uniquement si une vraie critique suit, sinon cela ne constitue pas un avis.
        if review.lower().startswith("this review may contain spoilers"):
            review = re.sub(r"^this review may contain spoilers\s*", "", review, flags=re.I).strip()

        entries.append({
            "Name": name,
            "Year": year,
            "Date": watched_date,
            "LoggedDate": parse_pub_date(pub_date),
            "Letterboxd URI": link,
            "Rating": rating,
            "Rewatch": rewatch,
            "Liked": liked,
            "Review": review,
            "poster_url": poster_url,
            "tmdb_id": tmdb_id,
            "guid": guid,
        })
    return entries


def norm_key(name, year):
    clean_name = re.sub(r"\s+", " ", str(name or "").strip().lower())
    return f"{clean_name}|{year or ''}"


def film_key(entry):
    # Le CSV utilise parfois une URL courte (boxd.it) alors que le RSS donne
    # l'URL longue /film/... : le couple titre + année reste donc la clé stable.
    return "name:" + norm_key(entry.get("Name"), entry.get("Year"))


def diary_key(entry):
    # Une même fiche film peut apparaître plusieurs fois dans le journal.
    return (film_key(entry), str(entry.get("Date") or ""), bool(entry.get("Rewatch")))


def load_cache():
    cache = {}
    for path in (LEGACY_CACHE_FILE, CACHE_FILE):
        if path.exists():
            try:
                data = json.loads(path.read_text(encoding="utf-8"))
                if isinstance(data, dict):
                    for key, value in data.items():
                        if isinstance(value, dict):
                            cache[key] = {**cache.get(key, {}), **value}
            except (OSError, json.JSONDecodeError):
                print(f"[!] Cache illisible ignoré : {path.name}")
    return cache


def save_cache(cache):
    CACHE_FILE.write_text(json.dumps(cache, ensure_ascii=False, indent=2), encoding="utf-8")


def tmdb_metadata(tmdb_id):
    if not TMDB_API_KEY or not tmdb_id:
        return {}
    params = urllib.parse.urlencode({
        "api_key": TMDB_API_KEY,
        "language": "fr-FR",
        "append_to_response": "credits",
    })
    try:
        data = fetch_json(f"https://api.themoviedb.org/3/movie/{tmdb_id}?{params}")
    except Exception as exc:
        print(f"  [!] TMDB {tmdb_id} indisponible : {exc}")
        return {}

    poster_path = data.get("poster_path") or ""
    credits = data.get("credits") or {}
    crew = credits.get("crew") or []
    cast = credits.get("cast") or []
    directors = [person.get("name") for person in crew if person.get("job") == "Director" and person.get("name")]
    return {
        "tmdb_id": tmdb_id,
        "poster_path": poster_path,
        "poster_url": f"{TMDB_IMAGE_BASE}{poster_path}" if poster_path else "",
        "Director": ", ".join(directors),
        "Actors": ", ".join(person.get("name", "") for person in cast[:4] if person.get("name")),
        "Genres": [genre.get("name") for genre in data.get("genres", []) if genre.get("name")],
        "Runtime": int(data.get("runtime") or 0),
    }


def get_metadata(entry, cache):
    key = norm_key(entry.get("Name"), entry.get("Year"))
    cached = cache.get(key, {})
    # Pour une entrée RSS, les infos TMDB sont demandées par identifiant.
    needs_tmdb = entry.get("tmdb_id") and not (cached.get("Director") and cached.get("Genres") and cached.get("Runtime"))
    fetched = tmdb_metadata(entry.get("tmdb_id")) if needs_tmdb else {}
    merged = {**cached, **{k: v for k, v in fetched.items() if v not in (None, "", [])}}
    if entry.get("poster_url") and not merged.get("poster_url"):
        merged["poster_url"] = entry["poster_url"]
    if entry.get("tmdb_id"):
        merged["tmdb_id"] = entry["tmdb_id"]
    if merged:
        cache[key] = merged
    return merged


def load_existing():
    if not OUTPUT_FILE.exists():
        return {"generated_at": "", "catalog": [], "diary": []}
    try:
        data = json.loads(OUTPUT_FILE.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise ValueError(f"{OUTPUT_FILE.name} est invalide : {exc}") from exc
    if not isinstance(data, dict):
        raise ValueError("movies.json doit contenir un objet JSON.")
    data.setdefault("catalog", [])
    data.setdefault("diary", [])
    if not isinstance(data["catalog"], list) or not isinstance(data["diary"], list):
        raise ValueError("Les champs catalog et diary doivent être des listes.")
    return data


def merge_entries(existing, rss_entries, cache):
    catalog = existing["catalog"]
    diary = existing["diary"]

    catalog_index = {film_key(movie): i for i, movie in enumerate(catalog) if isinstance(movie, dict)}
    diary_index = {diary_key(entry) for entry in diary if isinstance(entry, dict)}

    added_diary = 0
    updated_catalog = 0
    added_catalog = 0

    # Le flux est généralement du plus récent au plus ancien.
    for entry in rss_entries:
        metadata = get_metadata(entry, cache)
        key = film_key(entry)
        existing_diary_entry = {
            "Name": entry["Name"],
            "Year": entry["Year"],
            "Date": entry["Date"],
            "LoggedDate": entry["LoggedDate"],
            "Letterboxd URI": entry["Letterboxd URI"],
            "Rating": entry["Rating"],
            "Rewatch": entry["Rewatch"],
            "Tags": [],
            "Review": entry["Review"],
            **{k: v for k, v in metadata.items() if v not in (None, "", [])},
        }
        if entry.get("poster_url") and not existing_diary_entry.get("poster_url"):
            existing_diary_entry["poster_url"] = entry["poster_url"]

        dkey = diary_key(existing_diary_entry)
        if dkey not in diary_index:
            diary.append(existing_diary_entry)
            diary_index.add(dkey)
            added_diary += 1
        else:
            # Complète une entrée existante si le flux apporte une critique ou une affiche.
            for old in diary:
                if diary_key(old) == dkey:
                    if entry["Review"] and not old.get("Review"):
                        old["Review"] = entry["Review"]
                    if entry["Rating"]:
                        old["Rating"] = entry["Rating"]
                    if entry.get("poster_url") and not old.get("poster_url"):
                        old["poster_url"] = entry["poster_url"]
                    for field, value in metadata.items():
                        if value not in (None, "", []) and not old.get(field):
                            old[field] = value
                    break

        if key in catalog_index:
            movie = catalog[catalog_index[key]]
            # Ne remplace pas les champs édités manuellement par des valeurs vides.
            movie["Name"] = entry["Name"]
            movie["Year"] = entry["Year"]
            if not movie.get("Letterboxd URI") and entry["Letterboxd URI"]:
                movie["Letterboxd URI"] = entry["Letterboxd URI"]
            if entry["Date"] and entry["Date"] > str(movie.get("Date") or ""):
                movie["Date"] = entry["Date"]
                movie["Rating"] = entry["Rating"]
            elif not movie.get("Rating") and entry["Rating"]:
                movie["Rating"] = entry["Rating"]
            for field, value in metadata.items():
                if value not in (None, "", []) and (not movie.get(field) or field in ("poster_url", "tmdb_id")):
                    movie[field] = value
            if entry.get("poster_url") and not movie.get("poster_url"):
                movie["poster_url"] = entry["poster_url"]
            updated_catalog += 1
        else:
            movie = {
                "Name": entry["Name"],
                "Year": entry["Year"],
                "Date": entry["Date"],
                "Letterboxd URI": entry["Letterboxd URI"],
                "Rating": entry["Rating"],
                "RewatchCount": 1,
                **{k: v for k, v in metadata.items() if v not in (None, "", [])},
            }
            if entry.get("poster_url") and not movie.get("poster_url"):
                movie["poster_url"] = entry["poster_url"]
            catalog_index[key] = len(catalog)
            catalog.append(movie)
            added_catalog += 1

    # Recalcule seulement à la hausse : le RSS ne contient pas forcément tout l'historique.
    watch_counts = {}
    for item in diary:
        watch_counts[film_key(item)] = watch_counts.get(film_key(item), 0) + 1
    for movie in catalog:
        count = watch_counts.get(film_key(movie), 0)
        if count:
            movie["RewatchCount"] = max(int(movie.get("RewatchCount") or 0), count)

    return added_catalog, added_diary, updated_catalog


def norm_text(value):
    """Comparaison de titres et de noms : sans accents, casse, ponctuation ni article initial."""
    text = unicodedata.normalize("NFKD", str(value or "")).replace("&", " and ")
    text = re.sub(r"^(?:the|le|la|les|l')\s+", "", text.strip(), flags=re.IGNORECASE)
    return "".join(c for c in text.casefold() if c.isalnum())


def director_set(value):
    return {norm_text(name) for name in str(value or "").split(",") if norm_text(name)}


def tmdb_search(name, year=None):
    params = {"api_key": TMDB_API_KEY, "query": name, "language": "en-US"}
    if year:
        params["year"] = year
    data = fetch_json(f"https://api.themoviedb.org/3/search/movie?{urllib.parse.urlencode(params)}")
    return data.get("results") or []


def find_by_title(movie, taken_ids):
    """Retrouve un film sans identifiant TMDB (import CSV).

    Avec un réalisateur connu, il doit correspondre. Sans réalisateur, il faut
    un seul résultat au titre et à l'année identiques. Dans le doute : rien.
    """
    name, year = movie.get("Name"), int(movie.get("Year") or 0)
    wanted = norm_text(name)
    known_directors = director_set(movie.get("Director"))

    def exact(result):
        titles = {
            norm_text(result.get("title")),
            norm_text(result.get("original_title")),
        }
        titles.discard("")
        return wanted in titles or any(wanted in t for t in titles if len(wanted) >= 4)

    def release_year(result):
        value = str(result.get("release_date") or "")[:4]
        return int(value) if value.isdigit() else 0

    checked = set()
    for search_year in ([year, None] if year else [None]):
        results = [
            r for r in tmdb_search(name, search_year)
            if r.get("id") not in taken_ids
            and (not year or abs(release_year(r) - year) <= 1)
        ]
        if not known_directors:
            same = [r for r in results if exact(r) and release_year(r) == year]
            if len(same) == 1:
                return tmdb_metadata(same[0]["id"])
            continue

        matches = []
        for result in sorted(results, key=lambda r: not exact(r))[:8]:
            if result["id"] in checked:
                continue
            checked.add(result["id"])
            meta = tmdb_metadata(result["id"])
            time.sleep(0.03)
            if known_directors & director_set(meta.get("Director")):
                if exact(result):
                    return meta
                matches.append(meta)
        if len(matches) == 1:
            return matches[0]
    return {}


def backfill_runtimes(existing, cache):
    """Complète la durée de tous les films qui n'en ont pas encore."""
    catalog = existing["catalog"]
    missing = [m for m in catalog if not m.get("Runtime")]
    if not missing:
        return
    if not TMDB_API_KEY:
        print(f"[!] TMDB_API_KEY absente : {len(missing)} films restent sans durée.")
        return

    print(f"Recherche des durées manquantes : {len(missing)} films...")
    taken_ids = {m["tmdb_id"] for m in catalog if m.get("tmdb_id")}
    unresolved = []

    for movie in missing:
        try:
            if movie.get("tmdb_id"):
                meta = tmdb_metadata(movie["tmdb_id"])
            else:
                meta = find_by_title(movie, taken_ids)
        except urllib.error.HTTPError as exc:
            if exc.code == 401:
                print("[!] Clé TMDB refusée (401) : recherche des durées arrêtée.")
                return
            meta = {}
        except (OSError, ValueError) as exc:
            print(f"  [!] {movie.get('Name')} : {exc}")
            meta = {}

        if not meta.get("Runtime"):
            unresolved.append(f"{movie.get('Name')} ({movie.get('Year')})")
            continue

        for field, value in meta.items():
            if value not in (None, "", []) and not movie.get(field):
                movie[field] = value
        taken_ids.add(movie.get("tmdb_id"))
        key = norm_key(movie.get("Name"), movie.get("Year"))
        cache[key] = {**cache.get(key, {}), **{k: v for k, v in meta.items() if v not in (None, "", [])}}
        for entry in existing["diary"]:
            if film_key(entry) == film_key(movie):
                for field, value in meta.items():
                    if value not in (None, "", []) and not entry.get(field):
                        entry[field] = value
        time.sleep(0.03)

    print(f"Durées ajoutées : {len(missing) - len(unresolved)} | Introuvables : {len(unresolved)}")
    for title in unresolved:
        print(f"  [?] {title}")


def main():
    parser = argparse.ArgumentParser(description="Synchronise Letterboxd RSS vers movies.json")
    parser.add_argument("--rss-file", help="Lit un flux RSS XML local au lieu du flux en ligne")
    parser.add_argument("--dry-run", action="store_true", help="N'écrit aucun fichier")
    args = parser.parse_args()

    try:
        if args.rss_file:
            rss_bytes = Path(args.rss_file).read_bytes()
            source = args.rss_file
        else:
            print(f"Récupération du flux : {RSS_URL}")
            rss_bytes = fetch_bytes(RSS_URL)
            source = RSS_URL
        entries = parse_rss(rss_bytes)
        if not entries:
            raise ValueError("Aucun film exploitable trouvé dans le flux RSS. movies.json n'a pas été modifié.")

        existing = load_existing()
        cache = load_cache()
        print(f"Flux lu : {len(entries)} entrées. Base actuelle : {len(existing['catalog'])} films, {len(existing['diary'])} entrées de journal.")
        added_catalog, added_diary, updated_catalog = merge_entries(existing, entries, cache)
        backfill_runtimes(existing, cache)
        existing["generated_at"] = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

        print(f"Source : {source}")
        print(f"Nouveaux films : {added_catalog} | Nouvelles entrées diary : {added_diary} | Films actualisés : {updated_catalog}")
        print(f"Résultat : {len(existing['catalog'])} films dans catalog, {len(existing['diary'])} entrées dans diary.")

        if args.dry_run:
            print("Mode dry-run : aucun fichier modifié.")
            return 0

        # Écrit d'abord un fichier temporaire, puis remplace movies.json.
        temp_file = OUTPUT_FILE.with_suffix(".json.tmp")
        temp_file.write_text(json.dumps(existing, ensure_ascii=False, indent=2), encoding="utf-8")
        temp_file.replace(OUTPUT_FILE)
        save_cache(cache)
        print(f"[OK] movies.json mis à jour : {OUTPUT_FILE}")
        return 0

    except (OSError, urllib.error.URLError, ValueError, ET.ParseError) as exc:
        print(f"[ERREUR] {exc}", file=sys.stderr)
        print("La base movies.json existante a été laissée intacte.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())