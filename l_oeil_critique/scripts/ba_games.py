"""Enrichissement V5 des jeux PC via le catalogue public Steam.
Les dates Steam ne constituent pas une confirmation des sorties console.
"""
import logging
import re
import time
from datetime import datetime
import requests
from ba_catalogue import clean, norm, fr_date, parse_day

log = logging.getLogger(__name__)
SEARCH = 'https://store.steampowered.com/api/storesearch/'
DETAIL = 'https://store.steampowered.com/api/appdetails'


def match(title, candidates):
    exact = [x for x in candidates if x.get('id') and norm(x.get('name')) == norm(title)]
    ids = {x['id'] for x in exact}
    return exact[0] if len(ids) == 1 else None


def steam_date(value):
    day = parse_day(value)
    if day:
        return day
    for fmt in ('%d %b, %Y', '%b %d, %Y', '%d %B %Y'):
        try:
            return datetime.strptime(value, fmt).date()
        except (ValueError, TypeError):
            pass
    return None


def enrich_games(items, max_requests=40, session=None):
    """Préserve toutes les lignes; budget HTTP partagé entre recherche et détail."""
    own = session is None
    session = session or requests.Session()
    cache = {}
    out = []
    count = 0
    stopped = False
    try:
        for raw in items:
            row = dict(raw)
            out.append(row)
            if stopped or row.get('kind') != 'jeu' or not row.get('title'):
                continue
            title = row['title']
            key = (norm(title), str(row.get('steam_id') or ''))
            if key not in cache:
                if count + 2 > max_requests:
                    continue
                cache[key] = None
                try:
                    count += 1
                    r = session.get(SEARCH, params={'term': title, 'l': 'english', 'cc': 'FR'}, timeout=(5, 12))
                    if r.status_code == 429:
                        stopped = True
                        continue
                    r.raise_for_status()
                    candidate = match(title, r.json().get('items', []))
                    if not candidate:
                        continue
                    appid = str(candidate['id'])
                    if row.get('steam_id') and str(row['steam_id']) != appid:
                        continue
                    time.sleep(.5)
                    count += 1
                    r = session.get(DETAIL, params={'appids': appid, 'l': 'english', 'cc': 'FR'}, timeout=(5, 12))
                    if r.status_code == 429:
                        stopped = True
                        continue
                    r.raise_for_status()
                    entry = r.json().get(appid, {})
                    data = entry.get('data') or {}
                    if entry.get('success') and data.get('type') == 'game' and norm(data.get('name')) == norm(title):
                        cache[key] = (appid, data)
                except (requests.RequestException, ValueError, TypeError, KeyError, AttributeError):
                    log.warning('Steam : enrichissement indisponible pour %s', title)
                finally:
                    time.sleep(.5)
            result = cache[key]
            if not result:
                continue
            appid, data = result
            row['steam_id'] = int(appid)
            row['steam_url'] = 'https://store.steampowered.com/app/' + appid + '/'
            if not row.get('thumb'):
                row['thumb'] = data.get('header_image') or ''
            if row.get('synopsis') in (None, '', 'Pas de synopsis'):
                row['synopsis'] = clean(re.sub(r'<[^>]+>', ' ', data.get('short_description') or ''))[:500] or 'Pas de synopsis'
            release = data.get('release_date') or {}
            label = clean(release.get('date'))
            day = steam_date(label)
            if label:
                row['steam_release_label'] = label
            if day:
                row['steam_release_iso'] = day.isoformat()
                if not row.get('release_iso') and not row.get('date_conflict') and norm(row.get('platform')) in ('pc', 'steam', 'pc steam'):
                    row.update(release_iso=day.isoformat(), release_label=fr_date(day), verified_fr=0, date_check='date_steam_a_verifier')
        if stopped:
            log.warning('Steam : quota atteint; annonces conservées')
        return out
    finally:
        if own:
            session.close()
