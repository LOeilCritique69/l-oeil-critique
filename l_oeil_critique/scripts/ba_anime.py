"""Enrichissement prudent des bandes-annonces anime via AniList (V5)."""
import logging
import os
import re
import time
from datetime import date
import requests
from ba_catalogue import clean, norm, season, parse_day, fr_date, prepare

log = logging.getLogger(__name__)
URL = 'https://graphql.anilist.co'
QUERY = '''query ($search: String) { Page(page: 1, perPage: 12) { media(search: $search, type: ANIME, isAdult: false) { id siteUrl title { romaji english native } synonyms format seasonYear startDate { year month day } description(asHtml: false) coverImage { large } trailer { id site } } } }'''


def titles(media):
    return list(dict.fromkeys(clean(x) for x in [*(media.get('title') or {}).values(), *(media.get('synonyms') or [])] if x))


def key(title):
    return norm(title)


def match(title, candidates):
    # Ne jamais assimiler une saison à une autre sur une simple ressemblance.
    exact = [m for m in candidates if key(title) in {key(t) for t in titles(m)}]
    if len(exact) == 1:
        return exact[0]
    return None


def enrich_anime(items, max_requests=25, session=None):
    """Retourne les lignes enrichies; une panne ne supprime aucune annonce."""
    if os.getenv('ANILIST_ENABLED', 'false').lower() not in ('1','true','yes'):
        return list(items)
    own = session is None
    session = session or requests.Session()
    cache = {}
    count = 0
    out = []
    try:
        for raw in items:
            row = dict(raw)
            out.append(row)
            if row.get('kind') != 'anime' or not row.get('title'):
                continue
            title = row['title']
            k = key(title)
            if k not in cache:
                if count >= max_requests:
                    continue
                count += 1
                try:
                    r = session.post(URL, json={'query': QUERY, 'variables': {'search': title}}, timeout=(5, 15))
                    if r.status_code == 429:
                        log.warning('AniList : quota atteint; enrichissement interrompu')
                        break
                    r.raise_for_status()
                    payload = r.json()
                    if payload.get('errors'):
                        raise ValueError('GraphQL errors')
                    cache[k] = match(title, payload['data']['Page']['media'])
                except (requests.RequestException, ValueError, KeyError, TypeError):
                    log.warning('AniList : recherche indisponible pour %s', title)
                    cache[k] = None
                time.sleep(1.1)
            m = cache[k]
            if not m:
                continue
            row['anilist_id'] = m['id']
            row['anilist_url'] = m.get('siteUrl') or ''
            row['aliases'] = list(dict.fromkeys([*row.get('aliases', []), *titles(m)]))[:12]
            if row.get('synopsis') in (None, '', 'Pas de synopsis'):
                row['synopsis'] = clean(re.sub(r'<[^>]+>', ' ', m.get('description') or ''))[:500] or 'Pas de synopsis'
            if not row.get('thumb'):
                row['thumb'] = (m.get('coverImage') or {}).get('large') or ''
            d = m.get('startDate') or {}
            try:
                day = date(d['year'], d['month'], d['day'])
            except (KeyError, TypeError, ValueError):
                day = None
            if day:
                row['anilist_release_iso'] = day.isoformat()
                if not row.get('release_iso') and not row.get('date_conflict'):
                    row.update(release_iso=day.isoformat(), release_label=fr_date(day), verified_fr=0, date_check='date_japonaise_non_confirmee_fr')
            elif d.get('year') and not row.get('release_iso'):
                row['anilist_release_year'] = d['year']
        # En cas de quota, conserver aussi toutes les lignes non parcourues.
        out.extend(items[len(out):])
        return out
    finally:
        if own:
            session.close()
