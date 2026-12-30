"""Contrôles hors ligne. Depuis la racine : python -B l_oeil_critique/scripts/validate_site.py"""

import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from collections import defaultdict
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit


ROOT = Path(__file__).resolve().parents[2]
SITE = "https://l-oeil-critique.netlify.app/"
LEGACY_HOSTS = {"www.l-oeil-critique.com", "l-oeil-critique.com"}
DIRECTORY_INDEXES = {"index.html": SITE, "series/index.html": SITE + "series/"}
LEGACY_URL = re.compile(r"https?://(?:www\.)?l-oeil-critique\.com(?=[/:?#\"\'\s]|$)", re.I)
PREFIX = "l_oeil_critique/"
INDEX = PREFIX + "assets/data/articles_index.json"
NOTIFICATIONS = PREFIX + "assets/data/notifications.json"
REVIEWS = PREFIX + "articles/reviews/"
CSS_URL = re.compile(r"""url\(\s*(?:"([^"]+)"|'([^']+)'|([^()'"]+))\s*\)""", re.I)
RATING = re.compile(r"(\d+(?:[.,]\d+)?)\s*(?:/|sur)\s*(\d+)")


def inventory():
    # La casse vient de Git, même sur Windows. S désigne les fichiers hors du checkout partiel.
    raw = subprocess.check_output(
        ["git", "ls-files", "-zt", "--cached", "--others", "--exclude-standard"], cwd=ROOT
    )
    return {entry[2:] for entry in raw.decode().split("\0") if entry and
            (entry[0] == "S" or (ROOT / entry[2:]).is_file())}


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.meta = defaultdict(list)
        self.links = []
        self.head = False
        self.h1 = 0
        self.note = []
        self.note_depth = 0
        self.in_title = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        line = self.getpos()[0]
        if tag == "head":
            self.head = True
        if tag == "title":
            self.in_title = True
            self.meta["title"].append("")
        if tag == "h1":
            self.h1 += 1
        if tag == "div" and (self.note_depth or "note" in (a.get("class") or "").split()):
            self.note_depth += 1
        if tag == "meta":
            key = a.get("property") or a.get("name")
            self.meta[key].append(a.get("content") or "")
        if tag == "link" and "canonical" in (a.get("rel") or "").split():
            self.meta["canonical"].append(a.get("href") or "")
        for key in ("href", "src", "poster"):
            if a.get(key):
                self.links.append((line, a[key]))
        if a.get("srcset") and not a["srcset"].startswith("data:"):
            for candidate in a["srcset"].split(","):
                if candidate.strip():
                    self.links.append((line, candidate.split()[0]))
        if a.get("style"):
            self.links.extend((line, url) for url in css_urls(a["style"]))

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False
        if tag == "div" and self.note_depth:
            self.note_depth -= 1

    def handle_data(self, data):
        if self.in_title:
            self.meta["title"][-1] += data
        if self.note_depth:
            self.note.append(data)


def css_urls(css):
    for match in CSS_URL.finditer(re.sub(r"/\*.*?\*/", "", css, flags=re.S)):
        yield next(v for v in match.groups() if v).strip()


class Audit:
    def __init__(self, files):
        self.files = files
        self.casing = {p.casefold(): p for p in files}
        self.errors = []
        self.reviews = {}
        self.pages = set()
        self.links = 0

    def error(self, source, message):
        self.errors.append(f"{source} — {message}")

    def link(self, source, url, base="", line=None):
        if not isinstance(url, str) or not url.strip():
            self.error(source, "URL vide ou invalide")
            return None
        if url.startswith(("#", "mailto:", "tel:", "data:", "blob:")):
            return None
        where = f"{source}:{line}" if line else source
        try:
            target = urlsplit(urljoin(SITE + base, url))
            if target.hostname in LEGACY_HOSTS:
                self.error(where, "ancien domaine public : utiliser Netlify")
            elif target.hostname != urlsplit(SITE).hostname:
                return None
        except ValueError:
            self.error(where, "URL mal formée")
            return None
        path = unquote(target.path).lstrip("/")
        if path.startswith(".netlify/"):
            return None
        if not path or path.endswith("/"):
            path += "index.html"
        self.links += 1
        if path not in self.files:
            correct = self.casing.get(path.casefold())
            self.error(where, f"casse incorrecte : {path} → {correct}" if correct else f"cible absente : {path}")
        return path

    def html(self, path, text):
        if LEGACY_URL.search(text):
            self.error(path, "URL absolue vers l’ancien domaine")
        page = Page()
        page.feed(text)
        page.close()
        for line, url in page.links:
            self.link(path, url, path, line)
        if not page.head:  # Fragments inclus dans les pages d’actualités.
            return
        self.pages.add(path)
        if page.h1 != 1:
            self.error(path, f"{page.h1} titres h1 au lieu d’un")
        if path.startswith(REVIEWS):
            match = RATING.search(" ".join(page.note))
            self.reviews[path] = f"{match[1]}/{match[2]}" if match else None
        if path == PREFIX + "movies/movies.html":  # Catalogue hors sitemap.
            return
        canonical = DIRECTORY_INDEXES.get(path, SITE + path)
        for key in ("title", "description", "canonical", "og:url", "og:title", "og:description", "og:image"):
            values = page.meta[key]
            if len(values) != 1 or not values[0].strip():
                self.error(path, f"{key} absent, vide ou dupliqué")
            elif key in ("canonical", "og:url") and unquote(values[0]) != canonical:
                self.error(path, f"{key} ne correspond pas au chemin publié")
            elif key == "og:image":
                if not values[0].startswith("https://"):
                    self.error(path, "og:image doit être une URL HTTPS absolue")
                self.link(path, values[0], path)

    def entries(self, source, items):
        if not isinstance(items, list) or (source == INDEX and not items):
            self.error(source, "liste invalide ou index vide")
            return
        seen = set()
        for i, item in enumerate(items):
            where = f"{source}[{i}]"
            if not isinstance(item, dict):
                self.error(where, "objet attendu")
                continue
            path = self.link(where, item.get("url"))
            if item.get("image"):
                self.link(where, item["image"])
            if source != INDEX:
                continue
            if not path or path not in self.pages or path in seen:
                self.error(where, "page invalide ou dupliquée")
            seen.add(path)
            if not all(isinstance(item.get(k), str) and item[k].strip() for k in ("title", "type")):
                self.error(where, "titre ou catégorie invalide")
            if (item.get("type") == "Review") != (path in self.reviews):
                self.error(where, "catégorie de critique incohérente")
            expected = self.reviews.get(path)
            if item.get("rating") != expected:
                self.error(where, f"note différente de la source {path}")
            if expected and (not expected.endswith("/5") or float(expected.split("/")[0].replace(",", ".")) > 5):
                self.error(path, "note hors échelle /5")
        if source == INDEX:
            for path in sorted(self.reviews.keys() - seen):
                self.error(source, f"critique non indexée : {path}")

    def sitemap(self, xml):
        seen = set()
        for element in ET.fromstring(xml).findall(".//{*}loc"):
            url = element.text or ""
            if not url.startswith(SITE) or url in seen:
                self.error("sitemap.xml", "domaine incorrect ou URL dupliquée")
            seen.add(url)
            self.link("sitemap.xml", url)
        published = {unquote(url) for url in seen}
        for path in sorted(self.pages - {PREFIX + "movies/movies.html"}):
            if DIRECTORY_INDEXES.get(path, SITE + path) not in published:
                self.error("sitemap.xml", f"page manquante : {path}")

    def run(self):
        data = {}
        for path in sorted(self.files | {"index.html", "sitemap.xml", INDEX, NOTIFICATIONS}):
            if not (path.startswith(PREFIX) or path in ("index.html", "series/index.html", "sitemap.xml", "package.json", "robots.txt")):
                continue
            if "/assets/js/sheets/" in path or not path.endswith((".html", ".css", ".json", ".webmanifest", ".xml", ".txt")):
                continue
            try:
                text = (ROOT / path).read_text(encoding="utf-8-sig")
                if path.endswith(".html"):
                    self.html(path, text)
                elif path.endswith(".css"):
                    for url in css_urls(text):
                        self.link(path, url, path)
                elif path == "robots.txt":
                    if re.findall(r"^Sitemap:\s*(\S+)\s*$", text, re.M | re.I) != [SITE + "sitemap.xml"]:
                        self.error(path, "sitemap absent ou domaine incorrect")
                elif path == "sitemap.xml":
                    data[path] = text
                elif path.endswith((".json", ".webmanifest")):
                    obj = json.loads(text)
                    if path in (INDEX, NOTIFICATIONS):
                        data[path] = obj
            except (OSError, UnicodeError, json.JSONDecodeError, ET.ParseError) as exc:
                self.error(path, f"lecture ou syntaxe invalide ({type(exc).__name__}, ligne {getattr(exc, 'lineno', '?')})")
        if "sitemap.xml" in data:
            try:
                self.sitemap(data.pop("sitemap.xml"))
            except ET.ParseError as exc:
                self.error("sitemap.xml", f"XML invalide : {exc}")
        for path, items in data.items():
            self.entries(path, items)


if __name__ == "__main__":
    audit = Audit(inventory())
    audit.run()
    print(f"{len(audit.pages)} pages, {audit.links} liens locaux, "
          f"{len(audit.reviews)} critiques, {len(audit.errors)} erreur(s).")
    for error in audit.errors[:25]:
        print(error, file=sys.stderr)
    sys.exit(bool(audit.errors))
