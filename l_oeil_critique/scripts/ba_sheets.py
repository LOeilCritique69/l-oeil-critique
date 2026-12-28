"""Envoyer les propositions validées du rapport du scraper vers Google Sheets."""
import argparse
import json
import os
import re
from pathlib import Path
from urllib.parse import urlsplit
import requests

FIELDS = ('title', 'kind', 'platform', 'release_iso', 'release_label', 'verified_fr',
          'date_check', 'video', 'evidence', 'tmdb_id', 'anilist_id', 'gamebrain_id', 'steam_id')
KINDS = ('film', 'serie', 'anime', 'jeu', 'game')
KNOWN_ERRORS = ('AUTH', 'TABLEUR_ABSENT', 'CALENDRIER_ABSENT', 'OCCUPE', 'LOT_INVALIDE')


def configuration(url=None, token=None):
    url = (url or os.environ.get('BA_SHEETS_URL', '')).strip()
    token = (token or os.environ.get('BA_SHEETS_TOKEN', '')).strip()
    if not re.fullmatch(r'https://script\.google\.com/macros/s/[a-zA-Z0-9_-]+/exec', url) or not token:
        raise ValueError('Configurer BA_SHEETS_URL (URL /exec) et BA_SHEETS_TOKEN')
    return url, token


def post_lot(batch, url, token):
    # Le POST contient un secret. Ne jamais le suivre vers un domaine arbitraire.
    # ContentService renvoie normalement une redirection GET vers googleusercontent.
    try:
        r = requests.post(url, json={'action':'ba_import_v5','token':token,'items':batch},
                          timeout=(10,90), allow_redirects=False)
        if r.status_code in (302, 303):
            target = r.headers.get('Location', '')
            dest = urlsplit(target)
            if dest.scheme != 'https' or dest.netloc != 'script.googleusercontent.com':
                raise RuntimeError('Redirection inattendue : vérifie les accès Apps Script')
            r = requests.get(target, timeout=(10,60), allow_redirects=False)
        r.raise_for_status()
        result = r.json()
    except (requests.RequestException, ValueError):
        # Aucun retry immédiat d'un POST dont le traitement serveur reste incertain.
        raise RuntimeError('Transmission non confirmée. Vérifier la file À VALIDER.') from None
    if not isinstance(result, dict):
        raise RuntimeError('Réponse Apps Script non reconnue')
    if result.get('ok') is not True:
        error = result.get('error')
        raise RuntimeError('Apps Script : ' + (error if error in KNOWN_ERRORS else 'réponse non reconnue'))
    rows = result.get('results')
    if not isinstance(rows, list) or len(rows) != len(batch):
        raise RuntimeError('Réponse Apps Script incomplète')
    if any(not isinstance(row, dict) for row in rows):
        raise RuntimeError('Réponse Apps Script invalide')
    return rows


def verifier_connexion(url=None, token=None):
    url, token = configuration(url, token)
    post_lot([], url, token)
    return True


def envoyer(items, url=None, token=None):
    url, token = configuration(url, token)
    rows = []
    for item in items:
        if item.get('kind') not in KINDS or not item.get('title'):
            raise ValueError('Proposition invalide : titre ou catégorie manquant')
        rows.append({k: item.get(k, '') for k in FIELDS})
    results = []
    for start in range(0, len(rows), 20):
        results.extend(post_lot(rows[start:start+20], url, token))
    return results


def transmettre_rapport(path, journal, limit=20, dry_run=False):
    from scraper_bandes_annonces import receipt, pending_items
    from ba_accueil import atomic_write_text

    if not 1 <= limit <= 20:
        raise ValueError('La limite doit être comprise entre 1 et 20')
    report = json.loads(path.read_text(encoding='utf-8-sig'))
    candidates = report.get('envoi_v5')
    if not isinstance(candidates, list):
        raise ValueError('Rapport V5 sans liste de propositions')
    history = json.loads(journal.read_text(encoding='utf-8-sig')) if journal.exists() else []
    if not isinstance(history, list) or any(not isinstance(x,str) for x in history):
        raise ValueError('Historique invalide')
    if any(not isinstance(x,dict) or not x.get('title') or x.get('kind') not in KINDS for x in candidates):
        raise ValueError('Proposition invalide dans le rapport')
    pending = pending_items(candidates, history)
    # Donner la priorité aux dates FR confirmées. Les annonces sans date restent éligibles.
    pending.sort(key=lambda i: (not bool(i.get('release_iso') and i.get('verified_fr')),
                                i.get('release_iso') or '9999-12-31', i['title'].casefold()))
    planned = pending[:limit]
    verifier_connexion()
    print('Google Sheets : secrets valides, connexion confirmée.')
    print(f'{len(planned)} proposition(s) dans ce lot, {len(pending)-len(planned)} reportée(s).')
    if dry_run or not planned:
        if dry_run:
            print('Simulation : aucune fiche envoyée.')
        return 0
    results = envoyer(planned)
    accepted = []
    count = {'queued':0, 'already_pending':0, 'invalid':0}
    for item, result in zip(planned, results):
        status = result.get('status')
        if result.get('title') == item['title'] and status in ('queued','already_pending'):
            accepted.append(receipt(item))
            count[status] += 1
        else:
            count['invalid'] += 1
    if accepted:
        atomic_write_text(journal, json.dumps(list(dict.fromkeys(history + accepted)), ensure_ascii=False, indent=2))
    print(f"Google Sheets : {count['queued']} nouvelle(s), {count['already_pending']} déjà en attente, {count['invalid']} non confirmée(s).")
    # Les reçus des fiches acceptées seront publiés même si certaines sont refusées.
    return int(bool(count['invalid']))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('report', type=Path)
    parser.add_argument('--journal', type=Path, required=True)
    parser.add_argument('--limit', type=int, default=20)
    parser.add_argument('--dry-run', action='store_true')
    args = parser.parse_args()
    try:
        raise SystemExit(transmettre_rapport(args.report, args.journal, args.limit, args.dry_run))
    except (ValueError, RuntimeError, OSError) as exc:
        # Ces exceptions contiennent des messages contrôlés ou des chemins locaux.
        print(f'Google Sheets : {exc}')
        raise SystemExit(1) from None
