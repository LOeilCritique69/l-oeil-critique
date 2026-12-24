#!/usr/bin/env python3
"""Normalise les imports publicitaires des pages du site.

Usage : python ajouter_adsense.py [dossier]
Les deux emplacements et le chargement d'AdSense sont gérés par ads.js.
"""

import re
import sys
from pathlib import Path

IMPORTS = """<link rel="stylesheet" href="/l_oeil_critique/css/ads.css">
<script defer src="/l_oeil_critique/assets/js/ads.js"></script>"""

# Supprimer le saut de ligne uniquement si la balise occupe toute la ligne.
IMPORT_PUB = re.compile(
    r"""
    (?P<debut>^)?[ \t]*
    (?:
        <script\b[^>]*\bsrc=["'](?:
            https://pagead2\.googlesyndication\.com/pagead/js/adsbygoogle\.js
            | /l_oeil_critique/assets/js/ads\.js
        )(?:\?[^"']*)?["'][^>]*>\s*</script>
        | <link\b[^>]*\bhref=["']/l_oeil_critique/css/ads\.css["'][^>]*>
    )
    [ \t]*(?(debut)\r?\n|)
    """,
    re.IGNORECASE | re.MULTILINE | re.VERBOSE,
)


def normaliser(contenu: str, fichier: Path) -> str:
    fin_ligne = "\r\n" if "\r\n" in contenu else "\n"
    contenu = IMPORT_PUB.sub("", contenu)
    # Ni les fragments inclus dans d'autres pages ni les outils Sheets
    # ne doivent demander d'annonces. SpideyTrack reste sans publicité.
    if not re.search(r"<body\b", contenu, re.IGNORECASE):
        return contenu
    if any(part.lower() in {"sheets", "spideytrack"} for part in fichier.parts):
        return contenu

    fin_head = re.search(r"</head>", contenu, re.IGNORECASE)
    if not fin_head:
        return contenu

    avant = contenu[:fin_head.start()].rstrip(" \t\r\n")
    imports = IMPORTS.replace("\n", fin_ligne)
    return fin_ligne.join((avant, imports, contenu[fin_head.start():]))


def traiter_dossier(dossier: Path):
    modifies = 0
    for fichier in dossier.rglob("*"):
        if fichier.suffix.lower() not in {".html", ".htm"} or not fichier.is_file():
            continue
        if any(part in {".git", ".netlify", "node_modules", ".venv", "venv"}
               for part in fichier.parts):
            continue
        source = fichier.read_bytes()
        try:
            contenu = source.decode("utf-8")
        except UnicodeDecodeError:
            print(f"Encodage non UTF-8, fichier ignoré : {fichier}")
            continue
        resultat = normaliser(contenu, fichier)
        if resultat != contenu:
            fichier.write_bytes(resultat.encode("utf-8"))
            modifies += 1
    print(f"Fichiers modifiés : {modifies}")


if __name__ == "__main__":
    racine = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else Path(__file__).resolve().parent
    if not racine.is_dir():
        sys.exit(f"Dossier introuvable : {racine}")
    traiter_dossier(racine)
