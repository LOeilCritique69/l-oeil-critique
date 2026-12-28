"""Identités des œuvres et des vidéos, dates de sortie et export des propositions."""
import html
import re
import unicodedata
from datetime import date, datetime
from urllib.parse import unquote

MONTHS = "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split()
MONTH = r"(?:janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre)"
DAY = rf"\b(?:\d{{1,2}}(?:er)?\s+{MONTH}\s+20\d\d|\d{{1,2}}[./-]\d{{1,2}}[./-]20\d\d|20\d\d-\d\d-\d\d)\b"
SEASON = re.compile(r"\b(?:saison|season|s)\s*0*(\d{1,2})(?:\s*e\s*\d+)?\b", re.I)
UNKNOWN = "Date inconnue"
CINEMA = "🎥 Cinéma"
SERIES = "📺 Série"
ANIME = "🍿 Animés"
GAMES = "🎮 Jeux"
IDENTITY_FIELDS = ("tmdb_id", "allocine_id", "anilist_id", "gamebrain_id", "steam_id")

def default_platform(kind):
    return {"serie": SERIES, "anime": ANIME, "jeu": GAMES}.get(kind, CINEMA)

def media_kind(kind, anime=False):
    return "jeu" if kind in ("game", "jeu") else "anime" if anime or kind == "anime" else kind

YT = re.compile(r"(?:youtube(?:-nocookie)?\.com/(?:watch\?(?:[^#\s]*?&)?v=|embed/|shorts/)|youtu\.be/)([a-zA-Z0-9_-]{11})(?![\w-])")


def today():
    try:
        from zoneinfo import ZoneInfo
        return datetime.now(ZoneInfo("Europe/Paris")).date()
    except KeyError:  # Python Windows sans la base IANA, machine configurée en France
        return date.today()


def clean(text):
    return " ".join(html.unescape(str(text or "")).split())


def norm(text):
    text = clean(text).casefold().replace("œ", "oe").replace("æ", "ae").replace("&", " et ")
    text = "".join(c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c))
    return re.sub(r"[\W_]+", " ", text).strip()


def parse_day(label):
    """Refuse une date impossible, partielle ou extrapolée."""
    s = clean(label).lower()
    if not re.fullmatch(DAY, s, re.I):
        return None
    try:
        if s[4:5] == "-":
            return date.fromisoformat(s)
        d, m, y = re.split("[ ./-]", s)
        month = int(m) if m.isdecimal() else [norm(t) for t in MONTHS].index(norm(m)) + 1
        return date(int(y), month, int(d.removesuffix("er")))
    except (ValueError, IndexError):
        return None


def fr_date(day):
    return f"{day.day}{'er' if day.day == 1 else ''} {MONTHS[day.month - 1]} {day.year}"


def season(title):
    m = SEASON.search(title)
    return int(m[1]) if m else None


def base(title):
    s = re.sub(r"\[(?:hebdo|quotidien)[^\]]*\]|\((?:série|vf|vo|vostfr?)\)", " ", title, flags=re.I)
    s = re.sub(r"\s+(?:vf|vostfr?|vo|4k|hd)$", "", s, flags=re.I)
    return norm(SEASON.sub(" ", s))


def youtube_id(url):
    m = YT.search(unquote(clean(url)))
    return m[1] if m else ""


def video_url(url):
    value = unquote(clean(url))
    if value.startswith("//"):
        value = "https:" + value
    key = youtube_id(value)
    if key:
        return f"https://www.youtube.com/embed/{key}"
    m = re.fullmatch(r"https://player\.allocine\.fr/(\d+)\.html(?:\?.*)?", value)
    if m:
        return f"https://player.allocine.fr/{m[1]}.html"
    return ""


def make_item(ident, title, kind, release_label, synopsis, video, thumb, source,
              published_iso="", watch="", platform="", **extra):
    kind = media_kind(kind, extra.get("anime"))
    day = parse_day(release_label)
    return dict(id=ident, title=clean(title), kind=kind, platform=platform or default_platform(kind),
                release_label=fr_date(day) if day else clean(release_label) or UNKNOWN,
                release_iso=day.isoformat() if day else "", published_iso=published_iso,
                added_iso=today().isoformat(), synopsis=clean(synopsis)[:500] or "Pas de synopsis",
                thumb=thumb or "", video=video_url(video), source=source, watch=watch or "", **extra)


def prepare(item):
    i = {"thumb":"", "watch":"", "published_iso":"", "added_iso":today().isoformat(),
         "synopsis":"Pas de synopsis", "release_label":UNKNOWN, **item}
    if not parse_day(i.get("added_iso")):
        i["added_iso"] = today().isoformat()
    i["title"] = clean(i["title"])
    i["video"] = video_url(i.get("video"))
    s = season(i["title"])
    i["kind"] = media_kind(i["kind"], i.get("anime"))
    if s and i["kind"] == "film":
        i["kind"] = "serie"
    i.setdefault("platform", default_platform(i["kind"]))
    if i["kind"] in ("anime", "jeu") and i["platform"] in (CINEMA, SERIES, ""):
        i["platform"] = default_platform(i["kind"])
    if i["kind"] == "serie" and i["platform"] == CINEMA:
        i["platform"] = SERIES
    mid = re.match(r"tmdb::(?:id|movie|tv)::(\d+)", i["id"])
    if mid:
        i["tmdb_id"] = int(mid[1])
    aid = re.match(r"allocine(?:_serie)?::(\d+)", i["id"])
    if aid:
        i["allocine_id"] = int(aid[1])
    # La v3 remplissait le jour 01 même si seule l'année ou le mois était connu.
    d = parse_day(i.get("release_label"))
    i["release_iso"] = d.isoformat() if d else ""
    # Pour les anciennes fiches cinéma, une date atypique nécessite une preuve FR explicite.
    if d and i.get("source") == "cinehorizons" and d.weekday() != 2 and i.get("verified_fr", 0) <= 2:
        i["verified_fr"] = 0
    if d and i.get("source") in ("cinehorizons", "allocine") and i["kind"] == "film" and "verified_fr" not in i:
        link = i["watch"]
        if re.match(r"^https://www\.(?:cinehorizons\.net/film/|allocine\.fr/video/)", link):
            i.update(verified_fr=2, evidence=link)
    if not d:
        i.pop("verified_fr", None)
    if i.get("thumb") and ("empty_portrait" in i["thumb"] or not i["thumb"].startswith("https://")):
        i["thumb"] = ""
    if not i["thumb"] and youtube_id(i["video"]):
        i["thumb"] = f"https://i.ytimg.com/vi/{youtube_id(i['video'])}/hqdefault.jpg"
    return i


# Clés de franchise explicites : ne jamais supprimer un numéro de suite.
def work_key(title):
    t = base(title)
    t = re.sub(r"\bsonic the hedgehog\b", "sonic", t)
    if re.fullmatch(r"dune (?:part|partie)?\s*(?:iii|3|troisieme partie)", t):
        return "dune 3"
    if re.fullmatch(r"dune (?:part|partie)?\s*(?:ii|2|deuxieme partie)", t):
        return "dune 2"
    t = re.sub(r"\bkaamelott (?:deuxieme|2e|2eme|second) volet\b", "kaamelott volet 2", t)
    return t


def conflicting_ids(a, b):
    return any(a.get(k) and b.get(k) and str(a[k]) != str(b[k])
               for k in IDENTITY_FIELDS)


def names(item):
    return {work_key(x) for x in [item["title"], *item.get("aliases", [])] if work_key(x)}


def compatible(a, b):
    if a["kind"] != b["kind"] or season(a["title"]) != season(b["title"]):
        return False
    if conflicting_ids(a, b):
        return False
    for field in IDENTITY_FIELDS:
        if a.get(field) and b.get(field):
            return True
    if not names(a) & names(b):
        return False
    da, db = (parse_day(x.get("release_iso")) for x in (a, b))
    return not da or not db or abs((da - db).days) < 540


def video_info(i):
    return {k: i.get(k, "") for k in ("video", "source", "publisher", "published_iso", "audio", "clip", "watch", "added_iso")}


def variants(i):
    return [v for v in [video_info(i), *i.get("variants", [])] if video_url(v.get("video"))]


def video_rank(v):
    # La date de publication prime. Une récupération tardive ne rajeunit pas une vidéo.
    return (v.get("published_iso") or v.get("added_iso") or "",
            v.get("clip") != "Teaser", v.get("audio") == "VF", bool(youtube_id(v["video"])))


def merge(a, b):
    vv = {}
    for entry in variants(a) + variants(b):
        key = video_url(entry["video"])
        previous = vv.setdefault(key, dict(entry, video=key))
        for k, v in entry.items():
            if v and not previous.get(k):
                previous[k] = v
    if vv:
        ordered = sorted(vv.values(), key=video_rank, reverse=True)
        a.update(ordered[0])
        if len(ordered) > 1:
            a["variants"] = ordered[1:6]
        if youtube_id(a["video"]) and (not a.get("thumb") or "ytimg.com/" in a["thumb"] or "img.youtube.com/" in a["thumb"]):
            a["thumb"] = f"https://i.ytimg.com/vi/{youtube_id(a['video'])}/hqdefault.jpg"
    for field in (*IDENTITY_FIELDS, "thumb", "anime"):
        if not a.get(field) and b.get(field):
            a[field] = b[field]
    proof = b.get("date_tmdb")
    if (isinstance(proof,dict) and proof.get("id")==a.get("tmdb_id") and
        str(proof.get("checked_on","")) >= str((a.get("date_tmdb") or {}).get("checked_on",""))):
        a["date_tmdb"] = proof
    aliases = sorted(set(a.get("aliases", [])) | set(b.get("aliases", [])) | {a["title"], b["title"]})
    if a["title"].lower().startswith("untitled ") and not b["title"].lower().startswith("untitled "):
        a["title"] = b["title"]
    if b.get("ambiguous") and b.get("verified_fr", 0) > a.get("verified_fr", 0):
        a["ambiguous"] = True
    if not b.get("ambiguous") and b.get("verified_fr"):
        a.pop("ambiguous", None)
    aliases = [alias for alias in aliases if base(alias) and base(alias) != base(a["title"])]
    if aliases:
        a["aliases"] = aliases[:8]
    if b.get("synopsis") and (a.get("synopsis") in ("", "Pas de synopsis", None)
                              or ("http" in a["synopsis"] and "http" not in b["synopsis"] and len(b["synopsis"]) > 40)):
        a["synopsis"] = b["synopsis"]
    if a.get("platform") in ("", SERIES, CINEMA) and b.get("platform") not in ("", CINEMA, SERIES):
        a["platform"] = b["platform"]
    # Une source de même niveau en désaccord bloque la suggestion, sans inventer une autre date.
    old, new = a.get("verified_fr", 0), b.get("verified_fr", 0)
    corrected = new and new == old and a.get("evidence") and a.get("evidence") == b.get("evidence") and a["release_iso"] != b["release_iso"]
    if not corrected and new and new == old and a["release_iso"] != b["release_iso"]:
        a["date_conflict"] = True
    if corrected or new > old or (not old and not a.get("release_iso") and b.get("release_iso")):
        for field in ("release_iso", "release_label", "verified_fr", "evidence", "date_conflict"):
            a.pop(field, None)
            if field in b:
                a[field] = b[field]
        if b.get("platform") and not (b.get("source") == "tmdb" and a.get("platform") not in ("", SERIES, CINEMA)):
            a["platform"] = b["platform"]
    return a


class Catalogue:
    """Réunit les preuves et les versions avant de compter les nouvelles œuvres."""
    def __init__(self):
        self.items = []
        self.by_video = {}
        self.by_identity = {}
        self.by_name = {}
        self.merged = 0

    def add(self, raw):
        i = prepare(raw)
        if not base(i["title"]):
            return
        keys = [(i["kind"], season(i["title"]), k, str(i[k])) for k in IDENTITY_FIELDS if i.get(k)]
        target = next((self.by_video[v["video"]] for v in variants(i) if v["video"] in self.by_video), None)
        target = target or next((self.by_identity[k] for k in keys if k in self.by_identity), None)
        if not target:
            target = next((it for name in sorted(names(i)) for it in self.by_name.get(name, []) if compatible(it, i)), None)
        if target and (conflicting_ids(target, i) or target["kind"] != i["kind"] or season(target["title"]) != season(i["title"])):
            target = None
        if target:
            self.merged += 1
            merge(target, i)
        else:
            target = i
            self.items.append(i)
        for key in keys:
            self.by_identity[key] = target
        for v in variants(target):
            self.by_video[v["video"]] = target
        for name in names(target):
            bucket = self.by_name.setdefault(name, [])
            if target not in bucket:
                bucket.append(target)
        return target


def possible_match(a, b):
    """Comparaison prudente réservée à la file. Ne fusionne jamais les fiches approximatives."""
    if a["kind"] != b["kind"] or conflicting_ids(a, b):
        return False
    sa, sb = season(a["title"]), season(b["title"])
    if sa != sb:
        return False
    if any(a.get(k) and str(a[k]) == str(b.get(k)) for k in IDENTITY_FIELDS):
        return True
    for x in names(a):
        for y in names(b):
            if x == y or x.replace(" ", "") == y.replace(" ", ""):
                return True

    return False


def suggestions(items, start, stop, limit):
    rows = []
    for i in sorted(items, key=lambda it: (it.get("release_iso", ""), it["title"])):
        d = parse_day(i.get("release_iso"))
        if not d or not start <= d <= stop or not i.get("verified_fr") or i.get("date_conflict"):
            continue
        if i.get("date_check") and i["date_check"].get("status") not in ("tmdb_fr", "source_fr", "source_fr_et_tmdb"):
            continue
        if not i.get("evidence", "").startswith("https://") or i.get("ambiguous"):
            continue
        if any(possible_match(i, p) for p in rows):
            continue
        rows.append({k: i[k] for k in ("title", "kind", "release_iso", "platform", "evidence", "tmdb_id",
                                       "aliases", "video", "anime", "verified_fr", "date_check", "date_raw") if i.get(k)})
        if len(rows) == limit:
            break
    return rows


def sheet_candidates(items, since=None):
    """File de validation V5 : ne pas confondre date candidate et date FR prouvée."""
    rows = []
    for raw in items:
        i = prepare(raw)
        if i["kind"] not in ("film", "serie", "anime", "jeu"):
            continue
        if not i["video"] and not i.get("verified_fr"):
            continue
        published = parse_day(i.get("published_iso")) or parse_day(i.get("added_iso"))
        if since and published and published < since:
            continue
        d = parse_day(i.get("release_iso"))
        if d and d < today() and i.get("verified_fr") and not i.get("date_conflict"):
            continue
        if i.get("date_conflict") or i.get("ambiguous"):
            i["verified_fr"] = 0
            i["release_iso"] = ""
            i["release_label"] = UNKNOWN
        if not i.get("evidence"):
            i["evidence"] = i.get("watch") or i["video"]
        rows.append(i)
    return rows
