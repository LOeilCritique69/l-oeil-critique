#!/usr/bin/env python3
"""L'Œil Critique • v5. Collecte et transmission vers la file de validation Google Sheets."""
import argparse
import re
import hashlib
from collections import Counter
from ba_catalogue import work_key, season, UNKNOWN
import json
import logging
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from copy import deepcopy
from pathlib import Path

from ba_accueil import atomic_write_text, render_legacy, migrate_legacy_html
from ba_catalogue import Catalogue, make_item, parse_day, prepare, suggestions, today, variants, video_rank, sheet_candidates
from ba_anime import enrich_anime
from ba_games import enrich_games
from ba_sheets import envoyer
from ba_cinema import dynamic_sources
from ba_dates import audit_catalogue, restore_candidate
from ba_sources import CHANNELS, SITES, TMDb, channel_rows, http, parallel, site_rows

DIR = Path(__file__).resolve().parent
log = logging.getLogger("bandes-annonces")


def read(path, default):
    return json.loads(path.read_text(encoding="utf-8-sig")) if path.exists() else default


def collect(args, known, existing):
    pages = args.max_pages
    deep = bool(args.backfill or args.catch_up_since)
    since = args.since or (today() - timedelta(days=45))
    results = {}
    if not args.search:
        with ThreadPoolExecutor(max_workers=2) as pool:
            if "youtube" in args.sources:
                feeds = pool.submit(parallel, CHANNELS, lambda c: channel_rows(c, since), 4)
            if "sites" in args.sources:
                sites = pool.submit(parallel, list(SITES), lambda s: site_rows(s, 10 if deep else 6), 4)
            if "cinema" in args.sources:
                try:
                    results.update(dynamic_sources(known, pages, 55 if deep else 15, deep))
                except Exception as exc:
                    log.warning("Navigateur indisponible (%s), les autres sources continuent", type(exc).__name__)
            if "youtube" in args.sources:
                for channel, rows in zip(CHANNELS, feeds.result()):
                    results["YouTube " + channel[0]] = rows
            if "sites" in args.sources:
                for name, rows in zip(SITES, sites.result()):
                    results["Site " + name] = rows
    if "tmdb" in args.sources or args.search:
        key = os.getenv("TMDB_API_KEY", "").strip()
        if not key:
            if args.search:
                raise ValueError("La recherche distante nécessite TMDB_API_KEY")
            log.warning("TMDB_API_KEY absente, collecte des autres sources uniquement")
        else:
            seed = [i for group in results.values() if group for i in group if not i["video"] or not i.get("verified_fr")]
            now = today().isoformat()
            seed += [i for i in existing if not i.get("release_iso") or i["release_iso"] > now]
            with http() as session:
                api = TMDb(session, key, since, 260 if deep else 155)
                try:
                    results["TMDb"] = api.collect(seed, pages, args.horizon, args.search)
                except (KeyError, ValueError, TypeError, AttributeError) as exc:
                    log.warning("Réponse TMDb inexploitable (%s)", type(exc).__name__)
    return results


def restored(proposal):
    """Les futures sorties sans vidéo survivent à une panne de la source."""
    known = dict(proposal)
    video = known.pop("video", "")
    return make_item("veille::" + known["evidence"], known.pop("title"), known.pop("kind"),
                     known.pop("release_iso"), "", video, "", "veille", **known)


def retained(i):
    day = parse_day(i.get("release_iso")) or parse_day(i.get("published_iso")) or parse_day(i.get("added_iso"))
    return day is None or day >= today() - timedelta(days=365)


def rebuild(previous, history, groups, args, verify_dates=False):
    cat = Catalogue()
    for i in previous["items"]:
        cat.add(restore_candidate(i) if verify_dates else i)
    seen = set(history)
    new_ids = []
    skipped = 0
    for name, rows in groups.items():
        if rows is None:
            continue
        count = 0
        for raw in rows:
            i = prepare(raw)
            release = parse_day(i.get("release_iso"))
            if args.backfill and ((release and release < args.since) or (not release and not args.keep_unknown_dates)):
                continue
            if not i["video"] and not i.get("verified_fr"):
                continue
            # Les entrées au-delà de la limite ne sont jamais marquées comme traitées.
            if count >= args.max_new_per_source and not args.backfill and i["video"] and i["video"] not in cat.by_video:
                skipped += 1
                continue
            n = len(cat.items)
            cat.add(i)
            count += int(bool(i["video"]) and len(cat.items) > n)
            if i["video"] and i["id"] not in seen and not args.sheet_only_catchup:
                new_ids.append(i["id"])
                seen.add(i["id"])
    queue = previous.get("propositions", [])
    verification = {}
    if not (args.no_sheet or args.backfill or args.purge_only):
        # Intégrer les sorties sans vidéo avant le contrôle, y compris les anciennes propositions.
        active = {i.get("evidence") for i in cat.items if i.get("verified_fr")}
        for q in queue:
            if q["evidence"] not in active and not q.get("video") and q["release_iso"] > today().isoformat():
                cat.add(restore_candidate(restored(q)) if verify_dates else restored(q))
        if verify_dates:
            cat.items[:] = enrich_games(enrich_anime(cat.items))
            key = os.getenv("TMDB_API_KEY", "").strip() if "tmdb" in args.sources else ""
            verification = audit_catalogue(cat.items, key, args.since or today()-timedelta(days=45),
                                           bool(args.catch_up_since))
        for item in cat.items:
            if not isinstance(item.get("date_check", {}), dict):
                item["date_check"] = {"status":"a_confirmer", "reason":str(item["date_check"])}
        start = max(today() + timedelta(days=1), args.catch_up_since or today())
        queue = suggestions(cat.items, start, today() + timedelta(days=args.horizon), 350)
        if args.catch_up_since:
            queue = queue[:args.max_catchup]
    live = [i for i in cat.items if i.get("video") and retained(i)]
    live.sort(key=video_rank, reverse=True)
    live = live[:500]
    if args.sheet_only_catchup:
        live = previous["items"]
    report = {"par_source": {name: len(rows) if rows is not None else "indisponible" for name, rows in groups.items()}, "fiches": len(live),
              "regroupements": cat.merged, "videos":sum(len(variants(i)) for i in live), "reportees": skipped, "candidatures_avant_controle_sheet": len(queue),
              "sans_video": sum(not i.get("video") for i in queue),
              "dates_en_conflit": [i["title"] for i in cat.items if i.get("date_conflict")],
              "verification_dates": verification,
              "dates_corrigees": [{"titre": i["title"], "ancienne": i["date_raw"].get("release_iso"),
                                     "fr": i["release_iso"], "preuve": i.get("evidence")}
                                    for i in cat.items if i.get("date_raw", {}).get("release_iso")
                                    and i.get("release_iso") and i["date_raw"]["release_iso"] != i["release_iso"]],
              "dates_a_verifier": [{"titre": i["title"], "capture": i.get("date_raw",{}).get("release_iso"),
                                     "tmdb_fr": date_info(i).get("fr"),
                                     "tmdb_internationale": date_info(i).get("international"),
                                     "motif": date_info(i).get("reason")}
                                    for i in cat.items if date_info(i).get("status") in ("conflit","a_confirmer")]}
    report["sheet_candidates_v5"] = sheet_candidates(cat.items, args.since or today()-timedelta(days=45))
    return live, queue, history + new_ids, report


def options(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--dry-run", action="store_true", help="Simulation, aucun export ni modification de l’historique")
    p.add_argument("--search", metavar="TITRE", help="Recherche TMDb films et séries en lecture seule")
    p.add_argument("--sources", nargs="+", choices=("sites", "youtube", "cinema", "tmdb"),
                   default=["sites", "youtube", "cinema", "tmdb"])
    p.add_argument("--max-pages", type=int, default=3)
    p.add_argument("--max-new-per-source", type=int, default=12)
    p.add_argument("--horizon", type=int, default=365)
    p.add_argument("--send-sheet", action="store_true", help="Envoyer les candidats vers À VALIDER")
    p.add_argument("--no-sheet", action="store_true", help="Conserver les propositions déjà exportées")
    p.add_argument("--backfill", action="store_true", help="Rattrapage non destructif, sans nouvelles propositions")
    p.add_argument("--since", type=date.fromisoformat)
    p.add_argument("--keep-unknown-dates", action="store_true")
    p.add_argument("--purge-only", action="store_true")
    p.add_argument("--catch-up-since", type=date.fromisoformat)
    p.add_argument("--max-catchup", type=int, default=30)
    p.add_argument("--sheet-only-catchup", action="store_true")
    p.add_argument("--report", type=Path, help="Fichier diagnostic local facultatif")
    p.add_argument("--sheet-limit",type=int,help="Limiter les propositions par exécution, simulation comprise")
    args = p.parse_args(argv)
    if args.sheet_limit is not None and args.sheet_limit < 1:
        p.error("--sheet-limit doit être positif")
    if args.backfill and not args.since:
        args.since = today().replace(month=1, day=1)
    if args.sheet_only_catchup and not args.catch_up_since:
        p.error("--sheet-only-catchup nécessite --catch-up-since")
    if min(args.max_pages, args.max_new_per_source, args.horizon, args.max_catchup) < 1:
        p.error("Les limites doivent être positives")
    if args.report and args.report.resolve() in {DIR.parent / "bande_annonces.json", DIR.parent / "bande_annonces_blocs.html", DIR / "bande_annonces_log.json"}:
        p.error("Le rapport ne peut pas remplacer les données du site")
    return args


def date_info(item):
    check = item.get("date_check")
    return check if isinstance(check, dict) else {}


def receipt(item):
    # Une autre vidéo de la même œuvre ne doit pas recréer une demande.
    stable = next(((k, str(item[k])) for k in ("tmdb_id", "anilist_id", "gamebrain_id", "steam_id") if item.get(k)), None)
    title = item["title"]
    key = [item["kind"], stable or work_key(title) or title.casefold(), season(title),
           item.get("release_iso") if item.get("verified_fr") else ""]
    return "sheet-v5:" + hashlib.sha256(json.dumps(key).encode()).hexdigest()


def split_conflicts(items):
    """Mettre de côté les vidéos attribuées à plusieurs catégories."""
    kinds = {}
    for item in items:
        if item.get("video"):
            kinds.setdefault(item["video"], set()).add(item["kind"])
    clean, conflicts = [], []
    for item in items:
        if len(kinds.get(item.get("video"), ())) > 1:
            conflicts.append({key:item.get(key) for key in ("title", "kind", "video", "evidence")})
        else:
            clean.append(item)
    return clean, conflicts


def filter_sheet_games(items):
    """Séparer les annonces de sorties des contenus annexes, sans supprimer les vidéos du site."""
    kept, review = [], []
    for item in items:
        if item.get("kind") != "jeu":
            kept.append(item)
            continue
        title = item["title"]
        intro = (item.get("synopsis") or "")[:260]
        reason = ""
        if re.search(r"\b(?:in (?:theaters|theatres|cinemas)|au cinéma|movie trailer|movie,? in|film trailer)\b", intro, re.I):
            reason = "bande-annonce de film"
        elif re.search(r"\b(?:update(?:s)?|version\s*\d+|v\d+\.\d+|season\s*\d+|saison\s*\d+|patch\s*\d+|mise à jour)\b", title, re.I):
            reason = "mise à jour ou saison"
        elif re.search(r"\b(?:character|faction|testimonial|demo|démo|expansion|DLC|xmas|battle pass)\b|^steam .*\bfest\b",title,re.I):
            reason = "contenu annexe ou promotion"
        elif re.search(r"\b(?:out now|available now|now available|is live now|déjà disponible|disponible dès maintenant|play .{1,100} (?:now|today) on)\b",intro,re.I):
            reason = "disponibilité déjà annoncée"
        elif re.search(r"\s[-–—|]\s", title) and not re.search(r"\b(?:coming|launch(?:es|ing)?|releases?|pre[- ]order|wishlist|arrives?|sortira|précommande)\b", title+" "+intro,re.I):
            reason = "sous-titre à contrôler"
        if reason:
            review.append(dict(title=title, video=item.get("video"), motif=reason, source=item.get("publisher")))
            continue
        cleaned = re.sub(r"\s+[-–—|]\s*(?:pre[- ]order|\d+(?:st|nd|rd|th)|official release|xbox|ps5|nintendo switch 2?)\s*$","",title,flags=re.I)
        kept.append(dict(item,title=cleaned or title))
    return kept, review


def pending_items(items, history):
    seen = set(history)
    pending = []
    for item in items:
        item = dict(item)
        if not item.get("verified_fr") or item.get("date_conflict") or item.get("ambiguous"):
            item.update(release_iso="", release_label=UNKNOWN, verified_fr=0)
        key = receipt(item)
        if key not in seen:
            pending.append(item)
            seen.add(key)
    return pending


def run(args, folder=DIR):
    catalog_path = folder.parent / "bande_annonces.json"
    legacy = folder.parent / "bande_annonces_blocs.html"
    journal = folder / "bande_annonces_log.json"
    previous = read(catalog_path, {"items": []})
    if not isinstance(previous, dict) or not isinstance(previous.get("items"), list) or previous.get("count", len(previous["items"])) != len(previous["items"]):
        raise ValueError("Catalogue incomplet. Écriture annulée.")
    if not catalog_path.exists() and legacy.exists():
        previous["items"] = migrate_legacy_html(legacy.read_text(encoding="utf-8"))
    history = read(journal, [])
    if not isinstance(history, list) or any(not isinstance(i, str) for i in history):
        raise ValueError("Historique invalide. Écriture annulée.")
    known = set() if args.backfill else set(history)
    work = deepcopy(previous)
    groups = {} if args.purge_only else collect(args, known, work["items"])
    if args.search:
        results = Catalogue()
        for row in groups.get("TMDb", []):
            results.add(row)
        print(json.dumps(results.items, ensure_ascii=False, indent=2))
        return
    if args.sheet_only_catchup:
        work = previous
    items, queue, ids, report = rebuild(work, history, groups, args,
        verify_dates=not (args.no_sheet or args.backfill or args.purge_only))
    if previous["items"] and not items:
        raise ValueError("Aucune vidéo exploitable. Catalogue conservé.")
    candidates = report.pop("sheet_candidates_v5", [])
    report["candidats_v5"] = len(candidates)
    candidates, report["conflits_video"] = split_conflicts(candidates)
    candidates, report["jeux_a_controler"] = filter_sheet_games(candidates)
    candidates = pending_items(candidates, history)
    if args.sheet_limit:
        report["hors_limite_envoi"] = max(0,len(candidates)-args.sheet_limit)
        candidates = candidates[:args.sheet_limit]
    report["version_scraper"] = "5.3"
    report["sources_indisponibles"] = [k for k,v in report["par_source"].items() if v == "indisponible"]
    report["a_envoyer"] = len(candidates)
    report["a_envoyer_par_type"] = dict(Counter(i["kind"] for i in candidates))
    report["a_envoyer_sans_date_fr"] = sum(not i.get("release_iso") for i in candidates)
    report["a_envoyer_sans_video"] = sum(not i.get("video") for i in candidates)
    report["tmdb_cle_presente"] = bool(os.getenv("TMDB_API_KEY", "").strip())
    if args.report:
        atomic_write_text(args.report, json.dumps(dict(report, propositions=queue, envoi_v5=candidates), ensure_ascii=False, indent=2))
        print("Rapport enregistré dans", args.report.resolve())
    print(json.dumps(report, ensure_ascii=False, indent=2))
    if args.dry_run:
        for i in queue:
            print(i["release_iso"], i["title"], i["evidence"])
        return
    if not (args.no_sheet or args.backfill or args.purge_only) and args.send_sheet and candidates:
        results = envoyer(candidates)
        if len(results) != len(candidates):
            raise RuntimeError("Réponse Google Sheets incomplète")
        if any(r.get("status") not in ("queued", "already_pending") for r in results):
            raise RuntimeError("Certaines propositions ont été refusées par Apps Script")
        accepted = [receipt(i) for i in candidates]
        ids.extend(accepted)
        atomic_write_text(journal, json.dumps(history + accepted, ensure_ascii=False, indent=2))
        log.info("Google Sheets : %d nouvelles, %d déjà en attente", sum(r.get("status")=="queued" for r in results), sum(r.get("status")=="already_pending" for r in results))
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with Path(os.environ["GITHUB_STEP_SUMMARY"]).open("a", encoding="utf-8") as out:
            print("## Bandes-annonces", file=out)
            print(f"{len(items)} œuvres · {len(queue)} propositions avant contrôle Google Sheets · "
                  f"{report['sans_video']} sans vidéo\n", file=out)
            if report["verification_dates"]:
                print("### Vérification des dates France", file=out)
                for status, n in report["verification_dates"].items():
                    print(f"- {status} : {n}", file=out)
                print(f"- Dates rectifiées : {len(report['dates_corrigees'])}",file=out)
            print("| Source | Résultats avant regroupement |\n|---|---:|", file=out)
            for name, size in report["par_source"].items():
                print(f"| {name} | {size} |", file=out)
    if not args.purge_only and not any(groups.values()) and not args.catch_up_since and previous.get("schema")==4:
        log.info("Aucune nouveauté. Fichiers conservés.")
        return
    if previous.get("schema") != 4 or items != previous["items"] or queue != previous.get("propositions", []):
        payload = dict(previous, schema=4, updated=datetime.now(timezone.utc).isoformat(timespec="seconds"),
                       count=len(items), items=items, propositions=queue)
        if items != previous["items"] and not args.sheet_only_catchup:
            atomic_write_text(legacy, render_legacy(items))
        atomic_write_text(catalog_path, json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
    if ids != history:
        atomic_write_text(journal, json.dumps(ids, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    run(options())