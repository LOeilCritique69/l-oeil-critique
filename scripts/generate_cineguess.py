
#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""
CinéGuess 2.0 — L'Œil Critique
Générateur automatique de la base et des défis quotidiens.

Dépendances : bibliothèque standard Python uniquement.
Variable d'environnement : TMDB_API_KEY.
"""

import os
import json
import time
import random
import hashlib
import logging
import argparse

from pathlib import Path
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from concurrent.futures import ThreadPoolExecutor
from urllib.request import Request, urlopen
from urllib.parse import urlencode
from urllib.error import HTTPError, URLError


# ==========================================================
# CONFIGURATION
# ==========================================================

ROOT = Path(__file__).resolve().parents[1]

OUTPUT = (
    ROOT
    / "l_oeil_critique"
    / "assets"
    / "data"
    / "cineguess.json"
)

API_KEY = os.getenv("TMDB_API_KEY", "").strip()
API_BASE = "https://api.themoviedb.org/3"

PARIS = ZoneInfo("Europe/Paris")

TARGETS = {
    "movie": 2000,
    "tv": 1000,
    "anime": 1000,
}

CATEGORIES = ("movie", "tv", "anime")

DAYS_AHEAD = 30
MAX_WORKERS = 4
MAX_RETRIES = 4
TIMEOUT = 25

GENRES = {
    12: "Aventure",
    14: "Fantastique",
    16: "Animation",
    18: "Drame",
    27: "Horreur",
    28: "Action",
    35: "Comédie",
    36: "Histoire",
    37: "Western",
    53: "Thriller",
    80: "Crime",
    99: "Documentaire",
    878: "Science-fiction",
    9648: "Mystère",
    10402: "Musique",
    10749: "Romance",
    10751: "Familial",
    10752: "Guerre",
    10759: "Action et aventure",
    10762: "Jeunesse",
    10763: "Actualités",
    10764: "Télé-réalité",
    10765: "Science-fiction et fantastique",
    10766: "Soap",
    10767: "Talk-show",
    10768: "Guerre et politique",
    10770: "Téléfilm",
}

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(message)s",
    datefmt="%H:%M:%S",
)

log = logging.getLogger("cineguess")


# ==========================================================
# CLIENT TMDB
# ==========================================================

def tmdb(path, **params):
    if not API_KEY:
        raise RuntimeError("TMDB_API_KEY est absente.")

    query = {
        "language": "fr-FR",
        **params,
    }

    headers = {
        "Accept": "application/json",
        "User-Agent": "LOeilCritique-CineGuess/2.0",
    }

    if API_KEY.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {API_KEY}"
    else:
        query["api_key"] = API_KEY

    url = f"{API_BASE}/{path.lstrip('/')}?{urlencode(query)}"

    for attempt in range(MAX_RETRIES):
        try:
            request = Request(url, headers=headers)

            with urlopen(request, timeout=TIMEOUT) as response:
                return json.loads(response.read().decode("utf-8"))

        except HTTPError as error:
            if error.code in (401, 403):
                raise RuntimeError(
                    "Authentification TMDB refusée."
                ) from None

            if error.code == 404:
                return {}

            if error.code == 429:
                try:
                    delay = float(
                        error.headers.get("Retry-After", "5")
                    )
                except ValueError:
                    delay = 5

                log.warning("Limite TMDB : attente %.1f s", delay)
                time.sleep(max(1, delay))
                continue

            if error.code >= 500:
                time.sleep(2 ** attempt)
                continue

            log.warning("Erreur TMDB %s : %s", error.code, path)
            return {}

        except (URLError, TimeoutError, OSError, ValueError):
            time.sleep(2 ** attempt)

    log.warning("Requête abandonnée : %s", path)
    return {}


# ==========================================================
# BASE EXISTANTE
# ==========================================================

def empty_database():
    return {
        "version": 2,
        "generated_at": None,
        "timezone": "Europe/Paris",
        "source": "TMDB",
        "statistics": {
            "total": 0,
            "movie": 0,
            "tv": 0,
            "anime": 0,
        },
        "items": [],
        "daily": {},
    }


def load_database():
    if not OUTPUT.exists():
        return empty_database()

    try:
        data = json.loads(OUTPUT.read_text(encoding="utf-8"))

        if not isinstance(data, dict):
            raise ValueError("Format invalide.")

        if not isinstance(data.get("items"), list):
            raise ValueError("Liste des œuvres invalide.")

        if not isinstance(data.get("daily"), dict):
            raise ValueError("Programmation invalide.")

        return data

    except (OSError, ValueError) as error:
        raise RuntimeError(
            "Base existante illisible. "
            "Génération interrompue pour éviter une perte de données."
        ) from error


def item_key(item):
    return f"{item['category']}:{item['id']}"


# ==========================================================
# CATÉGORIES
# ==========================================================

def is_anime(item):
    genres = item.get("genre_ids", [])
    countries = item.get("origin_country", [])

    return (
        16 in genres
        and (
            item.get("original_language") == "ja"
            or "JP" in countries
        )
    )


def is_playable(item, category):
    if item.get("adult"):
        return False

    if not item.get("id"):
        return False

    if not item.get("poster_path"):
        return False

    title = item.get("title") or item.get("name")

    if not title or not title.strip():
        return False

    date = (
        item.get("release_date")
        or item.get("first_air_date")
        or ""
    )

    if len(date) < 4:
        return False

    if date > datetime.now(PARIS).date().isoformat():
        return False

    if category == "anime" and not is_anime(item):
        return False

    if category == "tv" and is_anime(item):
        return False

    minimum_votes = {
        "movie": 100,
        "tv": 50,
        "anime": 30,
    }

    return item.get("vote_count", 0) >= minimum_votes[category]


# ==========================================================
# RECHERCHE DES ŒUVRES
# ==========================================================

def discover_parameters(category):
    today = datetime.now(PARIS).date().isoformat()

    params = {
        "include_adult": "false",
        "sort_by": "popularity.desc",
        "vote_count.gte": 100 if category == "movie" else 30,
    }

    if category == "movie":
        params["primary_release_date.lte"] = today

    else:
        params["first_air_date.lte"] = today

    if category == "anime":
        params["with_genres"] = 16
        params["with_original_language"] = "ja"

    return params


def discover_category(category, target):
    endpoint = (
        "discover/movie"
        if category == "movie"
        else "discover/tv"
    )

    params = discover_parameters(category)

    results = {}
    page = 1

    max_pages = min(
        500,
        max(15, target // 20 * 3)
    )

    while len(results) < target and page <= max_pages:
        data = tmdb(endpoint, page=page, **params)

        if not data:
            break

        entries = data.get("results", [])

        if not entries:
            break

        for item in entries:
            if is_playable(item, category):
                results[item["id"]] = item

            if len(results) >= target:
                break

        if page % 10 == 0:
            log.info(
                "%s : %s/%s œuvres trouvées",
                category,
                len(results),
                target,
            )

        if page >= data.get("total_pages", 1):
            break

        page += 1
        time.sleep(0.1)

    log.info(
        "%s : %s candidats récupérés",
        category,
        len(results),
    )

    return list(results.values())


# ==========================================================
# NORMALISATION DES DONNÉES
# ==========================================================

def clean_title(value):
    return " ".join(str(value or "").split())


def normalize_item(raw, category):
    title = clean_title(
        raw.get("title") or raw.get("name")
    )

    original_title = clean_title(
        raw.get("original_title")
        or raw.get("original_name")
        or title
    )

    date = (
        raw.get("release_date")
        or raw.get("first_air_date")
        or ""
    )

    genres = [
        GENRES[genre]
        for genre in raw.get("genre_ids", [])
        if genre in GENRES
    ]

    return {
        "id": raw["id"],
        "category": category,
        "title": title,
        "original_title": original_title,
        "aliases": sorted(
            {title, original_title} - {""}
        ),
        "year": int(date[:4]) if date[:4].isdigit() else None,
        "poster_path": raw.get("poster_path"),
        "backdrop_path": raw.get("backdrop_path"),
        "overview": raw.get("overview", ""),
        "genres": genres,
        "cast": [],
        "country": "",
        "popularity": raw.get("popularity", 0),
        "vote_count": raw.get("vote_count", 0),
        "vote_average": raw.get("vote_average", 0),
        "original_language": raw.get("original_language", ""),
        "enriched": False,
    }


# ==========================================================
# ENRICHISSEMENT
# ==========================================================

def enrich_item(item):
    media_type = (
        "movie"
        if item["category"] == "movie"
        else "tv"
    )

    data = tmdb(
        f"{media_type}/{item['id']}",
        append_to_response="credits,alternative_titles",
    )

    if not data or not data.get("id"):
        return item

    aliases = set(item.get("aliases", []))

    for field in (
        "title",
        "name",
        "original_title",
        "original_name",
    ):
        value = clean_title(data.get(field))

        if value:
            aliases.add(value)

    alternative = data.get("alternative_titles", {})

    alternative_entries = (
        alternative.get("titles")
        or alternative.get("results")
        or []
    )

    accepted_countries = {
        "FR", "US", "GB", "JP", "CA", "BE", "CH"
    }

    for entry in alternative_entries:
        if entry.get("iso_3166_1") not in accepted_countries:
            continue

        title = clean_title(entry.get("title"))

        if title:
            aliases.add(title)

    cast = [
        person["name"]
        for person in data.get("credits", {}).get("cast", [])[:8]
        if person.get("name")
    ]

    countries = [
        country.get("name", "")
        for country in data.get("production_countries", [])
        if country.get("name")
    ]

    genres = [
        genre["name"]
        for genre in data.get("genres", [])
        if genre.get("name")
    ]

    item.update({
        "aliases": sorted(aliases),
        "cast": cast,
        "country": ", ".join(countries),
        "genres": genres or item.get("genres", []),
        "overview": (
            data.get("overview")
            or item.get("overview", "")
        ),
        "backdrop_path": (
            data.get("backdrop_path")
            or item.get("backdrop_path")
        ),
        "poster_path": (
            data.get("poster_path")
            or item.get("poster_path")
        ),
        "enriched": True,
    })

    return item


def enrich_batch(items, limit):
    pending = [
        item for item in items
        if not item.get("enriched")
    ]

    pending.sort(
        key=lambda item: item.get("popularity", 0),
        reverse=True,
    )

    pending = pending[:limit]

    if not pending:
        log.info("Aucune œuvre à enrichir.")
        return

    log.info("Enrichissement de %s œuvres", len(pending))

    with ThreadPoolExecutor(
        max_workers=MAX_WORKERS
    ) as executor:

        for index, _ in enumerate(
            executor.map(enrich_item, pending),
            start=1,
        ):
            if index % 25 == 0:
                log.info(
                    "Enrichissement : %s/%s",
                    index,
                    len(pending),
                )


# ==========================================================
# ACTUALISATION DE LA BASE
# ==========================================================

def refresh_catalog(database):
    existing = {
        item_key(item): item
        for item in database["items"]
        if item.get("category") in CATEGORIES
        and item.get("id") is not None
    }

    for category in CATEGORIES:
        target = TARGETS[category]

        discovered = discover_category(
            category,
            target,
        )

        added = 0

        for raw in discovered:
            item = normalize_item(raw, category)
            key = item_key(item)

            if key not in existing:
                existing[key] = item
                added += 1

            else:
                previous = existing[key]

                for field in (
                    "popularity",
                    "vote_count",
                    "vote_average",
                ):
                    previous[field] = item[field]

        log.info(
            "%s : %s nouvelles œuvres",
            category,
            added,
        )

    database["items"] = list(existing.values())


# ==========================================================
# DÉFIS QUOTIDIENS
# ==========================================================

def daily_candidates(items, category):
    minimum_votes = {
        "movie": 500,
        "tv": 150,
        "anime": 100,
    }

    candidates = [
        item
        for item in items
        if item.get("category") == category
        and item.get("poster_path")
        and item.get("overview")
        and item.get("year")
        and item.get("vote_count", 0)
            >= minimum_votes[category]
    ]

    if not candidates:
        candidates = [
            item
            for item in items
            if item.get("category") == category
            and item.get("poster_path")
        ]

    return sorted(
        candidates,
        key=lambda item: str(item["id"]),
    )


def seeded_random(date, category):
    value = f"cineguess-v2:{date}:{category}"

    digest = hashlib.sha256(
        value.encode("utf-8")
    ).hexdigest()

    return random.Random(int(digest, 16))


def generate_daily_schedule(database, days):
    schedule = database["daily"]
    items = database["items"]

    today = datetime.now(PARIS).date()

    pools = {
        category: daily_candidates(items, category)
        for category in CATEGORIES
    }

    valid_ids = {
        category: {
            str(item["id"])
            for item in items
            if item["category"] == category
        }
        for category in CATEGORIES
    }

    for category in CATEGORIES:
        if not pools[category]:
            raise RuntimeError(
                f"Aucune œuvre disponible pour {category}."
            )

    generated = 0

    for offset in range(days):
        date = (
            today + timedelta(days=offset)
        ).isoformat()

        day = schedule.setdefault(date, {})

        for category in CATEGORIES:
            # Ne jamais remplacer un défi déjà programmé.
            if category in day:
                if str(day[category]) not in valid_ids[category]:
                    raise RuntimeError(
                        f"Défi invalide : {date} / {category}"
                    )

                continue

            used = {
                str(entry[category])
                for entry in schedule.values()
                if category in entry
            }

            available = [
                item
                for item in pools[category]
                if str(item["id"]) not in used
            ]

            # Si toutes les œuvres ont déjà été utilisées,
            # éviter au minimum les répétitions récentes.
            if not available:
                recent_dates = sorted(
                    schedule.keys(),
                    reverse=True,
                )[:90]

                recent_ids = {
                    str(schedule[key][category])
                    for key in recent_dates
                    if category in schedule[key]
                }

                available = [
                    item
                    for item in pools[category]
                    if str(item["id"]) not in recent_ids
                ]

            if not available:
                available = pools[category]

            rng = seeded_random(date, category)
            selected = rng.choice(available)

            day[category] = selected["id"]
            generated += 1

    database["daily"] = dict(
        sorted(schedule.items())
    )

    log.info(
        "%s nouveaux défis programmés",
        generated,
    )


# ==========================================================
# VALIDATION
# ==========================================================

def validate_database(database):
    items = database["items"]

    keys = [item_key(item) for item in items]

    if len(keys) != len(set(keys)):
        raise RuntimeError(
            "Des doublons subsistent dans la base."
        )

    index = {
        (item["category"], str(item["id"]))
        for item in items
    }

    for date, challenges in database["daily"].items():
        for category, identifier in challenges.items():
            if (category, str(identifier)) not in index:
                raise RuntimeError(
                    f"Défi sans œuvre : {date}/{category}"
                )

    for category in CATEGORIES:
        count = sum(
            item["category"] == category
            for item in items
        )

        if count == 0:
            raise RuntimeError(
                f"Catégorie vide : {category}"
            )

    log.info("Validation de la base réussie.")


# ==========================================================
# EXPORT ATOMIQUE
# ==========================================================

def save_database(database):
    database["generated_at"] = (
        datetime.now(timezone.utc).isoformat()
    )

    database["statistics"] = {
        "total": len(database["items"]),
        **{
            category: sum(
                item["category"] == category
                for item in database["items"]
            )
            for category in CATEGORIES
        },
    }

    database["items"].sort(
        key=lambda item: (
            item["category"],
            item["id"],
        )
    )

    OUTPUT.parent.mkdir(
        parents=True,
        exist_ok=True,
    )

    temporary = OUTPUT.with_suffix(".json.tmp")

    temporary.write_text(
        json.dumps(
            database,
            ensure_ascii=False,
            separators=(",", ":"),
        ) + "\n",
        encoding="utf-8",
    )

    temporary.replace(OUTPUT)

    size_mb = OUTPUT.stat().st_size / 1024 / 1024

    log.info("Base enregistrée : %s", OUTPUT)
    log.info("Taille : %.2f Mo", size_mb)


# ==========================================================
# EXÉCUTION
# ==========================================================

def main():
    parser = argparse.ArgumentParser(
        description="Générateur CinéGuess"
    )

    parser.add_argument(
        "--refresh",
        action="store_true",
        help="Actualiser le catalogue TMDB",
    )

    parser.add_argument(
        "--enrich",
        type=int,
        default=100,
        help="Nombre maximum d'œuvres à enrichir",
    )

    parser.add_argument(
        "--days",
        type=int,
        default=DAYS_AHEAD,
        help="Nombre de jours à programmer",
    )

    args = parser.parse_args()

    if args.days < 1 or args.enrich < 0:
        parser.error("Paramètres numériques invalides.")

    database = load_database()

    if args.refresh or not database["items"]:
        refresh_catalog(database)

    if args.enrich > 0:
        enrich_batch(
            database["items"],
            args.enrich,
        )

    generate_daily_schedule(
        database,
        args.days,
    )

    validate_database(database)
    save_database(database)

    log.info("=" * 50)
    log.info("CINÉGUESS — GÉNÉRATION TERMINÉE")
    log.info("=" * 50)

    for category, count in database["statistics"].items():
        log.info("%s : %s", category, count)

    log.info(
        "Jours programmés : %s",
        len(database["daily"]),
    )


if __name__ == "__main__":
    try:
        main()

    except Exception as error:
        log.error("%s", error)
        raise SystemExit(1)
