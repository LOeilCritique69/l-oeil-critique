"""Sortie historique pour la page d’accueil et reprise de l’ancien format."""
import html
import re
import logging
from pathlib import Path
from datetime import datetime
import os
import tempfile
from bs4 import BeautifulSoup
from typing import List, Dict
from ba_catalogue import (today, make_item, fr_date, clean as clean_text, video_url as clean_video_url,
                          youtube_id as extract_youtube_id, norm as norm_title)
logger = logging.getLogger(__name__)

def atomic_write_text(target: Path, content: str, encoding: str = "utf-8") -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_path = tempfile.mkstemp(dir=str(target.parent), prefix=f".{target.name}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding=encoding) as f:
            f.write(content)
        os.replace(tmp_path, target)
    except Exception:
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)
        raise


def migrate_legacy_html(content: str) -> List[Dict]:
    soup = BeautifulSoup(content, "html.parser")
    out, now = [], today().isoformat()
    for i, art in enumerate(soup.select("article.card-bande")):
        h2 = art.select_one("h2")
        if not h2:
            continue
        titre = clean_text(h2.text)
        date_el = art.select_one(".date-sortie")
        label = clean_text(date_el.text.replace("Sortie prévue :", "")) if date_el else "Date inconnue"
        syn = art.select_one(".synopsis")
        iframe = art.select_one("iframe")
        thumb_box = art.select_one(".video-thumb[data-embed]")
        video_src = (
            iframe["src"] if iframe and iframe.get("src")
            else (thumb_box["data-embed"] if thumb_box and thumb_box.get("data-embed") else "")
        )
        if not video_src:
            continue
        kind = "serie" if re.search(r"\((saison \d+|série)\)", titre, re.I) else "film"
        out.append(make_item(f"legacy::{i}::{norm_title(titre)}", titre, kind, label,
                             clean_text(syn.text) if syn else "", video_src, "", "legacy"))
    for it in out:
        it["added_iso"] = now
    logger.info(f"{len(out)} cartes migrées")
    return out


def _render_legacy_player(it: Dict) -> str:
    video_url = clean_video_url(it.get("video", ""))
    yt_id = extract_youtube_id(video_url)
    thumb_url = (it.get("thumb") or "").strip() or (
        f"https://i.ytimg.com/vi/{yt_id}/hqdefault.jpg" if yt_id else ""
    )
    esc_title = html.escape(it["title"])

    if thumb_url:
        sep = "&" if "?" in video_url else "?"
        autoplay_url = f"{video_url}{sep}autoplay=1" if yt_id else video_url
        return (
            f'<div class="video-thumb" data-embed="{html.escape(autoplay_url)}">\n'
            f'  <img src="{html.escape(thumb_url)}" alt="Bande-annonce — {esc_title}" loading="lazy" decoding="async" />\n'
            f'  <button type="button" class="play-button" aria-label="Lire la bande-annonce de {esc_title}"></button>\n'
            f'</div>'
        )

    return (
        f'<div class="video-responsive"><iframe width="560" height="315" '
        f'src="{html.escape(video_url)}" title="Bande-annonce — {esc_title}" '
        f'loading="lazy" frameborder="0" allowfullscreen></iframe></div>'
    )


def render_legacy(items: List[Dict]):
    now = today().isoformat()
    cards = []
    for it in items[:120]:
        badge = '<span class="badge-nouveau">NOUVEAU</span>\n' if it["added_iso"] == now else ""
        added = fr_date(datetime.strptime(it["added_iso"], "%Y-%m-%d").date())
        player_html = _render_legacy_player(it)
        cards.append(
            f'<article class="card-bande">\n{badge}<h2>{html.escape(it["title"])}</h2>\n'
            f'<p class="date-sortie">Sortie prévue : {html.escape(it["release_label"])}</p>\n'
            f'<p class="ajout-site">Ajouté le : {added}</p>\n'
            f'<p class="synopsis">{html.escape(it["synopsis"])}</p>\n'
            f'{player_html}\n</article>'
        )
    maj = f'<p class="maj-annonces">Mis à jour le {fr_date(today())}</p>'
    lazy_script = (
        '<script>\n'
        'document.addEventListener("click", function (e) {\n'
        '  var thumb = e.target.closest(".video-thumb[data-embed]");\n'
        '  if (!thumb) return;\n'
        '  var iframe = document.createElement("iframe");\n'
        '  iframe.src = thumb.dataset.embed;\n'
        '  iframe.title = thumb.querySelector("img") ? thumb.querySelector("img").alt : "Bande-annonce";\n'
        '  iframe.loading = "lazy";\n'
        '  iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";\n'
        '  iframe.allowFullscreen = true;\n'
        '  thumb.replaceWith(iframe);\n'
        '});\n'
        '</script>'
    )
    return "\n\n".join(cards) + "\n\n" + maj + "\n" + lazy_script
