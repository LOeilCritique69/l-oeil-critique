"""Contrôle éditorial des dates de sortie: preuve FR, jamais de conversion US."""
from datetime import timedelta
import logging
import time
from urllib.parse import urlsplit

from ba_catalogue import CINEMA, UNKNOWN, fr_date, parse_day, season, today, work_key, variants, youtube_id
from ba_sources import CHANNELS, SITES, TMDb, france_release, http

log = logging.getLogger(__name__)
FIELDS = ("release_iso", "release_label", "verified_fr", "evidence", "date_conflict")
VALID = {"tmdb_fr", "source_fr", "source_fr_et_tmdb"}
FR_CHANNELS = {publisher for publisher, _, platform in CHANNELS if platform and (platform == CINEMA or publisher in {"Netflix France", "Prime Video France", "HBO Max France", "Crunchyroll FR", "Canal+", "ADN"})}
FR_DISTRIBUTORS = {urlsplit(url).hostname for url, _ in SITES.values()}
MAX_REQUESTS = 100
CACHE_DAYS = 5


def raw_date(row):
    return {k: row[k] for k in FIELDS if k in row}


def restore_candidate(row):
    """Réutiliser la preuve brute, pas une date calculée au passage précédent."""
    row = dict(row)
    if isinstance(row.get("date_raw"), dict):
        for k in FIELDS:
            row.pop(k, None)
        row.update({k:v for k,v in row["date_raw"].items() if k in FIELDS})
    return row


def official_source(row):
    if not parse_day(row.get("release_iso")) or row.get("verified_fr", 0) < 3:
        return False
    url = urlsplit(row.get("evidence") or "")
    if url.scheme != "https":
        return False
    if row["kind"] == "film" and row.get("platform") == CINEMA and url.hostname in FR_DISTRIBUTORS:
        return True
    key = youtube_id(row.get("evidence", ""))
    return bool(key and url.hostname in ("www.youtube.com","youtube.com","youtu.be") and
                any(youtube_id(v.get("video") or v.get("watch") or "") == key and
                    v.get("publisher") in FR_CHANNELS for v in variants(row)))


def signature(row):
    return [row["kind"], season(row["title"]), work_key(row["title"]), row.get("tmdb_id") or 0,
            row.get("release_iso") or "", row.get("evidence") or "", bool(row.get("date_conflict")),
            row.get("verified_fr", 0)]


def lookup(api, row):
    if row["kind"] not in ("film", "serie"):
        return None, "media_hors_tmdb"
    media = "tv" if row["kind"] == "serie" else "movie"
    mid = row.get("tmdb_id")
    if mid:
        try:
            mid = int(mid)
            if mid <= 0:
                return None, "identite_non_confirmee"
        except (ValueError,TypeError):
            return None, "identite_non_confirmee"
    else:
        query = row["title"]
        import re
        query = re.sub(r"\s*[-–(]?\s*\b(?:saison|season|s)\s*\d+\)?\s*$", "", query, flags=re.I)
        found = api.request("search/"+media, query=query)
        if not found:
            return None, "api_indisponible"
        titles = {work_key(t) for t in (row["title"], *row.get("aliases", [])) if t}
        matches = [x for x in found.get("results", []) if not x.get("adult") and x.get("id")
                   and titles & {work_key(x.get(k) or "") for k in ("title", "name", "original_title", "original_name")}]
        # Ne pas choisir arbitrairement un remake ou un homonyme.
        candidates = {x["id"] for x in matches}
        if len(candidates) != 1:
            return None, "identite_ambigue" if candidates else "fiche_introuvable"
        mid = next(iter(candidates))
    info = api.request(f"{media}/{mid}", **({"append_to_response":"release_dates"} if media=="movie" else {}))
    if not info:
        return None, "api_indisponible"
    if info.get("id") != mid or info.get("adult"):
        return None, "identite_non_confirmee"
    # Même avec un ID connu, refuser une fiche manifestement étrangère à l'œuvre.
    titles = {work_key(t) for t in (row["title"], *row.get("aliases", [])) if t}
    actual = {work_key(info.get(k) or "") for k in ("title","name","original_title","original_name")} - {""}
    if not titles & actual:
        return None, "identite_non_confirmee"
    if media == "movie":
        day = france_release(info)  # Seul type 3, exploitation normale en France.
        return {"id":mid,"fr":day.isoformat() if day else ""}, "ok"
    sn = season(row["title"])
    seasons = [s for s in info.get("seasons",[]) if s.get("season_number",0)>0]
    if sn is None and len(seasons)==1:
        sn = seasons[0]["season_number"]
    match = next((s for s in seasons if s.get("season_number")==sn),{})
    day = parse_day(match.get("air_date")) if match else None
    if not day and sn==1:
        day = parse_day(info.get("first_air_date"))
    # Même une date de saison exacte n'est pas une preuve territoriale française.
    return {"id":mid,"international":day.isoformat() if day else "", "season":sn}, "ok"


def apply_result(row, evidence, result, reason):
    claimed = parse_day(row.get("release_iso"))
    official = official_source(row)
    conflict = bool(row.get("date_conflict"))
    day = parse_day((result or {}).get("fr"))
    international = parse_day((result or {}).get("international"))
    # Une date FR de cinéma est pertinente seulement pour une sortie cinéma.
    theatrical = row["kind"]=="film" and row.get("platform")==CINEMA
    if (conflict and (official or not (theatrical and day))) or (official and theatrical and day and claimed != day):
        status, confirmed = "conflit", None
    elif theatrical and day:
        status, confirmed = ("source_fr_et_tmdb" if official and claimed==day else "tmdb_fr"), day
    elif official and claimed:
        # La France peut avoir un décalage réel. La preuve française prévaut;
        # la date mondiale est conservée à titre de comparaison dans date_check.
        status = "source_fr_et_tmdb" if international and claimed==international else "source_fr"
        confirmed = claimed
    else:
        status, confirmed = "a_confirmer", None
    evidence["status"] = status
    evidence["reason"] = reason
    if result:
        if result.get("id"):
            row["tmdb_id"] = result["id"]
        evidence.update({k:v for k,v in result.items() if v is not None})
    if confirmed:
        row["release_iso"] = confirmed.isoformat()
        row["release_label"] = fr_date(confirmed)
        row["verified_fr"] = 5 if theatrical and day else max(3,row.get("verified_fr",0))
        if theatrical and day and not official:
            row["evidence"] = f"https://www.themoviedb.org/movie/{result['id']}/releases?language=fr-FR"
        row.pop("date_conflict",None)
    else:
        candidate = claimed or international
        if candidate:
            evidence["candidate_iso"] = candidate.isoformat()
        if status == "conflit":
            row["release_iso"] = ""
            row["release_label"] = "Date France en désaccord"
        else:
            row["release_iso"] = ""
            row["release_label"] = UNKNOWN
        row["verified_fr"] = 0
        if status=="conflit":
            row["date_conflict"] = True


def audit_rows(rows, api=None):
    """En priorité les dates futures; cache stable, budget séparé de la découverte."""
    now = today()
    # Les sorties anciennes gardent leurs fiches historiques; contrôle des dates à venir,
    # inconnues et récemment annoncées.
    candidates = []
    for row in rows:
        day = parse_day(row.get("release_iso"))
        if day and day < now-timedelta(days=45):
            continue
        cache = row.get("date_check") or {}
        if not isinstance(cache, dict):
            cache = {}
        checked = parse_day(cache.get("checked_on"))
        sig = signature(row)
        fresh = checked and now-timedelta(days=CACHE_DAYS)<=checked<=now and cache.get("signature")==sig
        candidates.append((bool(fresh), checked or now-timedelta(days=9999), day or now+timedelta(days=366), row))
    candidates.sort(key=lambda x:x[:3])
    counts = {}
    for fresh, _, _, row in candidates:
        sig = signature(row)
        cache = row.get("date_check") or {}
        if not isinstance(cache, dict):
            cache = {}
        row["date_raw"] = raw_date(row)
        direct = row.get("date_tmdb") or {}
        direct_day = parse_day(direct.get("checked_on"))
        if row["kind"] in ("anime", "jeu"):
            kind = row["kind"]
            candidate = parse_day(row.get("anilist_release_iso" if kind == "anime" else "steam_release_iso"))
            # Une date Steam ne s'applique pas automatiquement aux consoles.
            if kind == "jeu" and row.get("platform", "").lower().strip() not in ("pc", "steam", "pc / steam", "🎮 pc", "🎮 pc / steam"):
                candidate = None
            result = {"international": candidate.isoformat()} if candidate else {}
            reason = "anilist_japon" if kind == "anime" else "steam_pc"
            check = {"signature":sig,"result":result,"checked_on":now.isoformat()}
        elif (row["kind"]=="film" and direct.get("id")==row.get("tmdb_id") and direct.get("id")
                and direct_day and now-timedelta(days=CACHE_DAYS)<=direct_day<=now
                and (not fresh or direct_day>=parse_day(cache.get("checked_on")))):
            result, reason = {"id":direct["id"], "fr":direct.get("fr","")}, "decouverte_tmdb"
            check = {"signature":sig,"result":result,"checked_on":direct["checked_on"]}
        elif fresh and cache.get("result") is not None:
            result, reason = cache["result"], "cache"
            check = dict(cache)
            # Une réexécution le même jour ne modifie pas le flux.
            reason = cache.get("reason", "ok")
        else:
            result, reason = None, "controle_en_attente"
            if api is not None and api.left and time.monotonic()<api.until:
                try:
                    result, reason = lookup(api,row)
                except (KeyError, TypeError, ValueError, AttributeError) as exc:
                    log.warning("Contrôle date %s : réponse inexploitable (%s)",row["title"],type(exc).__name__)
                    result, reason = None, "api_indisponible"
            check = {"signature":sig,"result":result}
            # Les échecs réseau et quotas restent immédiatement recontrôlables.
            if reason not in ("api_indisponible","controle_en_attente"):
                check["checked_on"] = now.isoformat()
                if result is None: check["result"] = {}
        apply_result(row, check, result, reason)
        # Stabiliser la signature après l'attribution d'un nouvel ID.
        check["signature"][3] = row.get("tmdb_id") or 0
        row["date_check"] = check
        status = check["status"]
        counts[status] = counts.get(status,0)+1
    return counts


def audit_catalogue(rows, key, since, deep=False):
    if not key:
        return audit_rows(rows)
    with http() as session:
        api=TMDb(session,key,since,180 if deep else MAX_REQUESTS)
        api.until=time.monotonic()+110
        return audit_rows(rows,api)