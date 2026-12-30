#!/usr/bin/env python3
# -*- coding: utf-8 -*-

"""Injecte automatiquement des métadonnées SEO dans les pages HTML du site."""

from __future__ import annotations

import json
import os
import re
from html import escape
from pathlib import Path
from typing import List, Optional
from urllib.parse import quote, unquote, urljoin, urlsplit

from bs4 import BeautifulSoup

REPO_ROOT = Path(__file__).resolve().parent
SITE_URL = "https://l-oeil-critique.netlify.app"
DEFAULT_IMAGE = "/l_oeil_critique/assets/img/logo_chef_doeuvre_processed_copy.jpg"
META_OR_LINK = re.compile(r"""<(?:meta|link)\b(?:[^>"']|"[^"]*"|'[^']*')*>""", re.I)
EXCLUDED_DIRS = {
    "assets",
    "css",
    "scripts",
    "movies",
    ".git",
    ".github",
    ".venv",
    "node_modules",
}


def clean_text(text: Optional[str]) -> str:
    if not text:
        return ""
    return re.sub(r"\s+", " ", text).strip()


def to_site_url(path: Path) -> str:
    relative = path.relative_to(REPO_ROOT).as_posix()
    if relative in {"index.html", "series/index.html"}:
        return SITE_URL + "/" + relative.removesuffix("index.html")
    return f"{SITE_URL}/{quote(relative)}"


def get_page_title(soup: BeautifulSoup, path: Path) -> str:
    title_tag = soup.find("title")
    if title_tag and title_tag.get_text(strip=True):
        return clean_text(title_tag.get_text(strip=True))

    h1 = soup.find("h1")
    if h1 and h1.get_text(strip=True):
        return clean_text(h1.get_text(strip=True))

    return path.stem.replace("-", " ").replace("_", " ").strip().title()


def get_page_description(soup: BeautifulSoup, title: str) -> str:
    # Conserver les descriptions rédigées, écarter les dates et fils d’Ariane générés.
    for selector in ('meta[name="description"]', 'meta[property="og:description"]'):
        tag = soup.head.select_one(selector)
        value = tag.get("content", "").strip() if tag else ""
        if value and not value.startswith(("Publié le ", "Critiques/", "Accueil/")):
            return value
    intro = soup.select_one(".article-content > p, .page-description, .tierlist-page__intro")
    text = clean_text(intro.get_text(" ", strip=True)) if intro else ""
    return text if 45 <= len(text) <= 200 else title


def get_page_image(soup: BeautifulSoup, canonical: str) -> str:
    for tag in (soup.head.select_one('meta[property="og:image"]'),
                soup.select_one(".article-image img[src]"), soup.select_one("img[src]")):
        if not tag:
            continue
        src = tag.get("content") or tag.get("src")
        if not src:
            continue
        url = urlsplit(urljoin(canonical, src))
        if url.scheme not in ("http", "https"):
            continue
        if url.hostname not in ("l-oeil-critique.netlify.app", "www.l-oeil-critique.com", "l-oeil-critique.com"):
            return url.geturl()
        relative = unquote(url.path).lstrip("/")
        if relative.startswith("assets/"):
            relative = "l_oeil_critique/" + relative
        if not Path(relative).anchor and ".." not in Path(relative).parts and (REPO_ROOT / relative).is_file():
            return SITE_URL + "/" + quote(relative)
    return SITE_URL + DEFAULT_IMAGE


def get_page_type(path: Path) -> str:
    rel = path.as_posix().lower()
    if rel.endswith("index.html") or path.name == "index.html":
        return "website"
    if "/articles/" in rel or "/news/" in rel:
        return "article"
    return "website"


def extract_article_meta(soup: BeautifulSoup) -> dict:
    meta = soup.find("p", class_="article-meta")
    author = None
    date = None
    if meta:
        text = meta.get_text(" ", strip=True)
        author_match = re.search(r"par\s+(.+)", text)
        if author_match:
            author = author_match.group(1)
        date_match = re.search(r"Publié le\s+(\d{1,2}\s+\w+\s+\d{4})", text)
        if date_match:
            raw = date_match.group(1)
            months = {
                "janvier": "01", "février": "02", "mars": "03", "avril": "04", "mai": "05", "juin": "06",
                "juillet": "07", "août": "08", "septembre": "09", "octobre": "10", "novembre": "11", "décembre": "12"
            }
            day, month_name, year = raw.split()
            month = months.get(month_name.lower())
            if month:
                date = f"{year}-{month}-{int(day):02d}"

    return {"author": author, "date": date}


def extract_review_rating(soup: BeautifulSoup) -> Optional[dict]:
    note_block = soup.find("div", class_="note")
    text = note_block.get_text(" ", strip=True) if note_block else ""

    matches = re.findall(r"([0-9]+(?:[.,][0-9]+)?)\s*(?:/|sur)\s*([0-9]+)", text)
    if not matches:
        return None

    value, best = matches[0]
    value = value.replace(",", ".")
    return {"@type": "Rating", "ratingValue": value, "bestRating": best}


def build_review_jsonld(soup: BeautifulSoup, title: str, description: str, image: str, path: Path) -> str:
    meta = extract_article_meta(soup)
    rating = extract_review_rating(soup)
    item_type = "TVSeries" if "/reviews/series/" in path.as_posix().lower() or "/series/" in path.as_posix().lower() else "Movie"
    author = meta.get("author") or "L’Œil Critique"
    pub_date = meta.get("date") or ""
    payload = {
        "@context": "https://schema.org",
        "@type": "Review",
        "name": title,
        "description": description,
        "image": image,
        "author": {"@type": "Person", "name": author},
        "itemReviewed": {"@type": item_type, "name": title},
        "reviewBody": description,
    }
    if rating:
        payload["reviewRating"] = rating
    if pub_date:
        payload["datePublished"] = pub_date
    return "<script type=\"application/ld+json\">" + json.dumps(payload, ensure_ascii=False).replace("</", "<\\/") + "</script>"


def inject_head_metadata(path: Path) -> bool:
    original = path.read_bytes().decode("utf-8")
    soup = BeautifulSoup(original, "html.parser")
    if not soup.head:
        return False

    title = get_page_title(soup, path)
    description = get_page_description(soup, title)
    canonical = to_site_url(path)
    image = get_page_image(soup, canonical)
    values = {
        "description": description,
        "og:title": title,
        "og:description": description,
        "og:image": image,
        "og:type": get_page_type(path),
        "og:locale": "fr_FR",
        "og:url": canonical,
        "twitter:card": "summary_large_image",
        "canonical": canonical,
    }
    if soup.head.select_one('meta[name="twitter:image"]'):
        values["twitter:image"] = image
    titles = soup.head.select('meta[property="og:title"]')
    if len(titles) > 1:
        values["og:title"] = titles[-1].get("content") or title

    # Les positions du parseur permettent de ne jamais sérialiser le corps des pages.
    offsets = [0] + [m.end() for m in re.finditer(r"\n", original)]
    edits = []
    seen = set()
    for tag in soup.head.find_all(["meta", "link"]):
        if tag.name == "link":
            if "canonical" not in tag.get("rel", []):
                continue
            key, attr = "canonical", "href"
        else:
            key = tag.get("property") or tag.get("name")
            attr = "content"
        if key not in values:
            continue
        start = offsets[tag.sourceline - 1] + tag.sourcepos
        match = META_OR_LINK.match(original, start)
        if not match:
            raise ValueError(f"Balise illisible dans {path.name}, ligne {tag.sourceline}")
        if key in seen:
            edits.append((start, match.end(), ""))
            continue
        seen.add(key)
        current = tag.get(attr, "")
        if current and key in ("og:type", "og:locale", "twitter:card"):
            continue
        if current and key == "og:title" and len(titles) == 1:
            continue
        if current and key == "og:description" and not current.startswith(("Publié le ", "Critiques/", "Accueil/")):
            continue
        if current != values[key]:
            # Un ancien <link> non fermé peut contenir le reste du head dans BeautifulSoup.
            if key == "og:title":
                new = soup.new_tag("meta", attrs={"property": key, attr: values[key]})
            else:
                new = soup.new_tag(tag.name, attrs={**tag.attrs, attr: values[key]})
            edits.append((start, match.end(), str(new)))

    additions = []
    for key, value in values.items():
        if key in seen:
            continue
        content = escape(value, quote=True)
        if key == "canonical":
            additions.append(f'<link rel="canonical" href="{content}">')
        else:
            attr = "property" if key.startswith("og:") else "name"
            additions.append(f'<meta {attr}="{key}" content="{content}">')

    # Ne pas supprimer les schémas spécifiques des pages calendrier et critiques.
    is_review = "reviews" in path.relative_to(REPO_ROOT).parts
    has_review = False
    for script in soup.head.find_all("script", type="application/ld+json"):
        raw = script.string
        if not raw:
            continue
        data = json.loads(raw)
        if not isinstance(data, dict):
            continue
        if is_review and data.get("@type") == "Review":
            has_review = True
            data["image"] = image
            if (data.get("description") or "").startswith("Publié le "):
                data["description"] = description
            replacement = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
        elif data.get("@type") == "CollectionPage" and "url" in data:
            data["url"] = canonical
            replacement = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
        elif path.name == "calendrier.html" and "@graph" in data:
            replacement = re.sub(r"https?://(?:www\.)?l-oeil-critique\.com(?=/)", SITE_URL, raw, flags=re.I)
        else:
            continue
        if replacement != raw:
            start = original.index(raw, offsets[script.sourceline - 1] + script.sourcepos)
            edits.append((start, start + len(raw), replacement))
    if is_review and not has_review:
        additions.append(build_review_jsonld(soup, title, description, image, path))

    head, closing, body = original.partition("</head>")
    if not closing:
        raise ValueError(f"Fin de head absente dans {path.name}")
    for start, end, new in sorted(edits, reverse=True):
        if not 0 <= start < end <= len(head):
            raise ValueError(f"Balise hors du head dans {path.name}")
        head = head[:start] + new + head[end:]
    head = head.replace("</link>", "")
    if additions:
        newline = "\r\n" if "\r\n" in head else "\n"
        head += newline.join(additions) + newline
    result = head + closing + body
    if result == original:
        return False
    path.write_bytes(result.encode("utf-8"))
    return True



def find_html_files() -> List[Path]:
    files = []
    for root, dirs, names in os.walk(REPO_ROOT):
        dirs[:] = [d for d in dirs if d not in EXCLUDED_DIRS and not d.startswith(".")]
        files.extend(Path(root) / name for name in names if name.endswith(".html"))
    return sorted(files)


def process_repo() -> List[Path]:
    changed_files = []
    for path in find_html_files():
        if inject_head_metadata(path):
            changed_files.append(path)
    return changed_files


if __name__ == "__main__":
    changed_files = process_repo()
    print(f"✅ SEO injecté sur {len(changed_files)} pages HTML.")
