"""Spots de speed flying du monde entier → monde/index.json (liste légère) et monde/<pays>.json (détails lus à l'ouverture d'une fiche).

Sources libres, citées sur le site : OpenStreetMap (ODbL) et ParaglidingEarth (CC BY-SA 3.0). Relief : tuiles Terrarium (AWS Open Data).
Aucune base ne liste « le speed flying » : un déco est retenu s'il est cité pour cette pratique, ou si le relief s'y prête (mêmes seuils que
la carte de France : pente d'au moins 30 % et 250 m de dénivelé à moins de 2 km). Un site où elle est interdite est écarté.
Lancé une fois par mois par .github/workflows/monde.yml.   Usage : python outils/monde.py
"""
import io
import json
import math
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
SORTIE = RACINE / "monde"
AGENT = {"User-Agent": "speed-for-life/1.0 (carte de vol libre ; https://github.com/padillaw35-droid/speed-for-life)"}
DIRS = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"]
PENTE, DENIVELE = 30, 250
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter",
            "https://maps.mail.ru/osm/tools/overpass/api/interpreter"]
PGE = ["https://paragliding.earth/api/geojson/getCountrySites.php", "https://www.paraglidingearth.com/api/geojson/getCountrySites.php"]
# Copie publique du catalogue ParaglidingEarth (mise à jour chaque semaine) : seules ses lignes venant uniquement de ParaglidingEarth sont lues,
# les autres guides qu'elle contient (DHV, ANSG) n'ayant pas de licence libre
PGE_COPIE = "https://raw.githubusercontent.com/Kevin-McIsaac/paragliding_site_federation/main/sites/{}.json"
# code ISO → nom français (pays où l'on vole)
PAYS = dict(x.split(":") for x in (
    "ad:Andorre|ae:Émirats arabes unis|af:Afghanistan|al:Albanie|am:Arménie|ar:Argentine|at:Autriche|au:Australie|az:Azerbaïdjan|ba:Bosnie-Herzégovine|"
    "bd:Bangladesh|be:Belgique|bg:Bulgarie|bo:Bolivie|br:Brésil|bt:Bhoutan|bw:Botswana|by:Biélorussie|ca:Canada|ch:Suisse|cl:Chili|cm:Cameroun|cn:Chine|"
    "co:Colombie|cr:Costa Rica|cu:Cuba|cv:Cap-Vert|cy:Chypre|cz:Tchéquie|de:Allemagne|dk:Danemark|do:République dominicaine|dz:Algérie|ec:Équateur|"
    "ee:Estonie|eg:Égypte|es:Espagne|et:Éthiopie|fi:Finlande|fj:Fidji|fo:Îles Féroé|fr:France|gb:Royaume-Uni|ge:Géorgie|gf:Guyane|gh:Ghana|gl:Groenland|"
    "gp:Guadeloupe|gr:Grèce|gt:Guatemala|hk:Hong Kong|hn:Honduras|hr:Croatie|ht:Haïti|hu:Hongrie|id:Indonésie|ie:Irlande|il:Israël|in:Inde|iq:Irak|ir:Iran|"
    "is:Islande|it:Italie|jm:Jamaïque|jo:Jordanie|jp:Japon|ke:Kenya|kg:Kirghizistan|kh:Cambodge|kr:Corée du Sud|kz:Kazakhstan|la:Laos|lb:Liban|"
    "li:Liechtenstein|lk:Sri Lanka|ls:Lesotho|lt:Lituanie|lu:Luxembourg|lv:Lettonie|ma:Maroc|mc:Monaco|md:Moldavie|me:Monténégro|mg:Madagascar|"
    "mk:Macédoine du Nord|mm:Birmanie|mn:Mongolie|mq:Martinique|mt:Malte|mu:Maurice|mw:Malawi|mx:Mexique|my:Malaisie|mz:Mozambique|na:Namibie|"
    "nc:Nouvelle-Calédonie|ng:Nigéria|ni:Nicaragua|nl:Pays-Bas|no:Norvège|np:Népal|nz:Nouvelle-Zélande|om:Oman|pa:Panama|pe:Pérou|pf:Polynésie française|"
    "pg:Papouasie-Nouvelle-Guinée|ph:Philippines|pk:Pakistan|pl:Pologne|pr:Porto Rico|ps:Palestine|pt:Portugal|py:Paraguay|re:La Réunion|ro:Roumanie|"
    "rs:Serbie|ru:Russie|rw:Rwanda|sa:Arabie saoudite|se:Suède|sg:Singapour|si:Slovénie|sk:Slovaquie|sm:Saint-Marin|sn:Sénégal|sv:Salvador|sy:Syrie|"
    "sz:Eswatini|th:Thaïlande|tj:Tadjikistan|tm:Turkménistan|tn:Tunisie|tr:Turquie|tt:Trinité-et-Tobago|tw:Taïwan|tz:Tanzanie|ua:Ukraine|ug:Ouganda|"
    "us:États-Unis|uy:Uruguay|uz:Ouzbékistan|ve:Venezuela|vn:Viêt Nam|xk:Kosovo|ye:Yémen|za:Afrique du Sud|zm:Zambie|zw:Zimbabwe").split("|"))
CITE = re.compile(r"speed[\s-]?(?:fly|rid|wing|glid)|mini[\s-]?(?:wing|voile|ala)|ground[\s-]?launch", re.I)
# Lieux où le speed flying est documenté (steffen-hirzel.de, « Speedflying best spots ») : mot du nom, position, rayon de 9 km
CONNUS = [("aiguille du midi|plan de l aiguille", 45.90, 6.89), ("plan ?praz", 45.94, 6.85), ("kronplatz|corones", 46.74, 11.96), ("baldo|malcesine", 45.76, 10.86), ("stoder", 47.46, 13.83),
          ("schilt|murren", 46.56, 7.88), ("aurland|stegastein", 60.91, 7.21)]
SEUL_SPEED = re.compile(r"speed[\s-]?(?:fly|rid|wing|glid)", re.I)
INTERDIT = re.compile(r"(?:no|not?\s+allowed|forbidden|prohibited|interdit\w*|verboten|vietat\w*|prohibid\w*|banned)[^.\n]{0,40}speed[\s-]?(?:fly|rid|wing|glid)"
                      r"|speed[\s-]?(?:fly|rid|wing|glid)\w*[^.\n]{0,40}(?:not?\s+allowed|forbidden|prohibited|interdit\w*|verboten|vietat\w*|prohibid\w*|banned)", re.I)
FERME = re.compile(r"\b(?:site|launch|take-?off|d[ée]co\w*)\b[^.\n]{0,25}\b(?:closed|ferm[ée])\b|\bclosed (?:site|launch)\b|^\s*closed\b", re.I)


def lire(url, donnees=None, delai=60, essais=4):
    for n in range(essais):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, data=donnees, headers=AGENT), timeout=delai) as r:
                return r.read()
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
            if n == essais - 1 or getattr(e, "code", 0) in (400, 404):
                raise
            time.sleep(8 * (n + 1))


def propre(t, limite=0):
    t = re.sub(r"<[^>]+>", " ", str(t or ""))
    t = " ".join(re.sub(r"[<>`{}\\]", " ", t.replace("&nbsp;", " ").replace("&amp;", "&").replace("&quot;", '"').replace("&#39;", "'")).split())
    return t if not limite or len(t) <= limite else t[:limite].rsplit(" ", 1)[0] + "…"


def dist(a, b, c, d):
    x = math.radians(d - b) * math.cos(math.radians((a + c) / 2))
    return 6371000 * math.hypot(x, math.radians(c - a))


def decaler(lat, lon, cap, m):
    r = math.radians(cap)
    return lat + m * math.cos(r) / 111320, lon + m * math.sin(r) / (111320 * max(.02, math.cos(math.radians(lat))))


def nombre(x, bas=-450, haut=8800):
    try:
        v = float(str(x).lower().replace("m", "").replace(",", ".").strip())
        return round(v) if bas <= v <= haut and v != 0 else None
    except ValueError:
        return None


# ------------------------------------------------------------------ OpenStreetMap
def osm():
    # une question par étiquette, valeur exacte : le serveur répond en quelques secondes au lieu de fouiller tous les sports du monde
    vus, manque = {}, []
    for f in ('["free_flying:site"]', '["sport"="free_flying"]', '["free_flying:takeoff"]', '["free_flying:landing"]', '["free_flying:speedflying"]', '["sport"="paragliding"]'):
        for serveur in OVERPASS * 2:
            try:
                r = json.loads(lire(serveur, urllib.parse.urlencode({"data": f"[out:json][timeout:240];nwr{f};out center tags;"}).encode(), 260, 1))
                if "error" in str(r.get("remark", "")):
                    raise OSError(r["remark"][:80])
                vus.update({(e["type"], e["id"]): e for e in r["elements"]})
                print("Overpass", f, len(r["elements"]), "par", serveur.split("/")[2], flush=True)
                break
            except Exception as e:
                print("Overpass", f, serveur.split("/")[2], type(e).__name__, str(e)[:90], flush=True)
                time.sleep(5)
        else:
            manque.append(f)
        time.sleep(3)
    d = list(vus.values())
    decos, poses = [], []
    for e in d:
        t, c = e.get("tags", {}), e.get("center", e)
        if "lat" not in c:
            continue
        site = t.get("free_flying:site", "").lower()
        oui = lambda k: t.get("free_flying:" + k, "").lower() in ("yes", "permissive", "designated", "potential")
        nom = propre((t.get("name") or t.get("name:fr") or t.get("name:en") or "").split(";")[0], 60)
        x = {"nom": nom, "lat": round(c["lat"], 5), "lon": round(c["lon"], 5), "alt": nombre(t.get("ele")), "source": "OpenStreetMap",
             "lien": f"https://www.openstreetmap.org/{e['type']}/{e['id']}", "id": f"{e['type'][0]}{e['id']}"}
        if "landing" in site or oui("landing"):
            poses.append(x)
        if not ("takeoff" in site or oui("takeoff")) or t.get("access") in ("no", "private") or t.get("free_flying:paragliding") == "no" \
                or t.get("free_flying:speedflying") == "no" or t.get("status", "").lower() in ("closed", "fermé"):
            continue
        o = []
        for v in re.split(r"[;,/ ]+", (t.get("free_flying:site_orientation") or t.get("direction") or "").upper().replace("W", "O")):
            if v in DIRS and v not in o:
                o.append(v)
        w = t.get("website") or t.get("contact:website") or ""
        decos.append({**x, "orient": o, "notes": propre(t.get("description") or t.get("note"), 420), "site": w if w.startswith("http") else "",
                      "officiel": t.get("free_flying:official") == "yes", "commune": propre(t.get("addr:town") or t.get("addr:city") or t.get("is_in"), 40),
                      "cite": oui("speedflying"), "poses": [], "acces": "", "pk": None, "pays": (t.get("addr:country") or "").lower()[:2]})
    print("OpenStreetMap :", len(d), "éléments,", len(decos), "décos,", len(poses), "posés", flush=True)
    return decos, poses


# ------------------------------------------------------------------ ParaglidingEarth
def pge():
    decos, poses, erreurs, base_url = [], [], 0, None
    for u in PGE:                                          # le service répond-il ? un petit pays suffit pour le savoir
        try:
            if json.loads(lire(f"{u}?iso=li&style=detailled", delai=40, essais=2)).get("features") is not None:
                base_url = u
                break
        except Exception as e:
            print("ParaglidingEarth", u.split("/")[2], type(e).__name__, str(e)[:80], flush=True)
    if base_url is None:
        return pge_copie()
    for iso in PAYS:
        try:
            brut = lire(f"{base_url}?iso={iso}&style=detailled", delai=90, essais=3)
            traits = json.loads(brut).get("features") or []
        except Exception as e:
            erreurs += 1
            print("ParaglidingEarth", iso, type(e).__name__, str(e)[:80], flush=True)
            if erreurs > 12 and len(decos) < 200:
                return pge_copie()
            continue
        for f in traits:
            p, g = f.get("properties") or {}, (f.get("geometry") or {}).get("coordinates") or []
            if len(g) < 2:
                continue
            lon, lat = float(g[0]), float(g[1])
            if not (-90 < lat < 90 and -180 <= lon <= 180) or abs(lat) < .01 and abs(lon) < .01:
                continue
            nom, base = propre(p.get("name"), 60), {"lat": round(lat, 5), "lon": round(lon, 5), "source": "ParaglidingEarth"}
            ident = str(p.get("pge_site_id") or p.get("id") or "")
            if "landing" in str(p.get("place") or "").lower() and "takeoff" not in str(p.get("place") or "").lower():
                poses.append({**base, "nom": nom, "alt": nombre(p.get("landing_altitude") or p.get("takeoff_altitude")), "id": "p" + ident})
                continue
            if str(p.get("paragliding", "1")) == "0":
                continue
            textes = {k: propre(p.get(k)) for k in ("takeoff_description", "landing_description", "comments", "flight_rules", "going_there", "weather")}
            tout = nom + " " + " ".join(textes.values())
            if INTERDIT.search(tout) or FERME.search(nom + ". " + textes["flight_rules"][:200]):
                continue
            o = sorted((k for k in DIRS if str(p.get(k.replace("O", "W")) or "0") not in ("0", "")), key=lambda k: -int(float(str(p.get(k.replace("O", "W"))) or 0)))
            pose = []
            la, lo = p.get("landing_lat"), p.get("landing_lng") or p.get("landing_lon")
            try:
                la, lo = float(la), float(lo)
                if abs(la) > .01 and 100 < dist(lat, lon, la, lo) < 9000:
                    pose = [{"nom": "Posé " + (nom or "du site"), "lat": round(la, 5), "lon": round(lo, 5), "alt": nombre(p.get("landing_altitude")), "source": "ParaglidingEarth"}]
            except (TypeError, ValueError):
                pass
            try:
                pk = [round(float(p["takeoff_parking_lat"]), 5), round(float(p["takeoff_parking_lng"]), 5)]
                pk = pk if abs(pk[0]) > .01 and dist(lat, lon, *pk) < 15000 else None
            except (KeyError, TypeError, ValueError):
                pk = None
            notes = " ".join(x for x in (textes["takeoff_description"], textes["comments"], ("Règles : " + textes["flight_rules"]) if textes["flight_rules"] else "") if x)
            lien = str(p.get("pge_link") or "")
            decos.append({**base, "nom": nom, "alt": nombre(p.get("takeoff_altitude")), "id": "p" + ident, "orient": o, "notes": propre(notes, 520), "site": "",
                          "lien": lien if lien.startswith("http") else f"https://www.paraglidingearth.com/?site={ident}", "officiel": False, "commune": "",
                          "cite": bool(SEUL_SPEED.search(tout)), "poses": pose, "acces": propre(textes["going_there"], 320), "pk": pk, "pays": iso})
        time.sleep(1.2)
    print("ParaglidingEarth :", len(decos), "décos,", len(poses), "posés,", erreurs, "pays en erreur", flush=True)
    return decos, poses


def pge_copie():
    """Service en panne : positions, altitudes et orientations du catalogue ParaglidingEarth, sans les textes."""
    decos, poses = [], []
    for iso in PAYS:
        try:
            l = json.loads(lire(PGE_COPIE.format(iso), essais=2))
        except Exception:
            continue
        for s in l:
            if set(s["sources"]) != {"pge"} or s.get("tow"):
                continue
            num = str(s["sources"]["pge"]).split("-")[0]
            x = {"nom": propre(s["name"], 60), "lat": round(s["lat"], 5), "lon": round(s["lon"], 5), "alt": nombre(s.get("altitude")), "source": "ParaglidingEarth", "id": "p" + num}
            if s.get("role") != "launch":
                poses.append({**x, "id": x["id"] + "z"})
                continue
            if FERME.search(x["nom"] + "."):
                continue
            vents = sorted((s.get("wind") or {}).items(), key=lambda v: -v[1])
            decos.append({**x, "orient": [k.replace("W", "O") for k, v in vents if v], "notes": "", "site": "", "lien": f"https://www.paraglidingearth.com/?site={num}", "officiel": False,
                          "commune": "", "cite": bool(SEUL_SPEED.search(x["nom"])), "poses": [], "acces": "", "pk": None, "pays": iso})
    print("ParaglidingEarth (copie publique) :", len(decos), "décos,", len(poses), "posés", flush=True)
    return decos, poses


# ------------------------------------------------------------------ relief
_tuiles, _echecs = {}, Counter()


def tuile(z, x, y):
    from PIL import Image
    cle = (z, x, y)
    if cle not in _tuiles:
        try:
            _tuiles[cle] = Image.open(io.BytesIO(lire(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png", delai=30, essais=3))).convert("RGB")
        except Exception as e:
            _echecs[type(e).__name__] += 1
            _tuiles[cle] = None
    return _tuiles[cle]


def altitude(lat, lon, z=13):
    n = 2 ** z * 256
    px, py = (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    im = tuile(z, int(px // 256) % 2 ** z, int(py // 256))
    if im is None:
        return None
    r, v, b = im.getpixel((int(px % 256), int(py % 256)))
    return r * 256 + v + b / 256 - 32768


def analyser(s):
    lat, lon = s["lat"], s["lon"]
    sol = altitude(lat, lon)
    if sol is None or sol < -430:
        return
    if not s["alt"] or abs(s["alt"] - sol) > 150:
        s["alt"] = round(sol)
    if not s["orient"]:
        chutes = {o: sol - (altitude(*decaler(lat, lon, i * 45, 200)) or sol) for i, o in enumerate(DIRS)}
        o = max(chutes, key=chutes.get)
        if chutes[o] > 30:
            s["orient"], s["deduit"] = [o], 1
    caps = [DIRS.index(o) * 45 for o in s["orient"]] or list(range(0, 360, 45))
    s["pente"] = max(0, round(max((sol - (altitude(*decaler(lat, lon, c, 250)) or sol)) / 2.5 for c in caps)))
    s["deniv"] = max(0, round(sol - min(max(0, altitude(*decaler(lat, lon, c, d), 12) or 0) for c in range(0, 360, 30) for d in (700, 1300, 2000))))
    for p in s["poses"]:
        a = altitude(p["lat"], p["lon"], 12)
        if a is not None and (not p["alt"] or abs(p["alt"] - a) > 150):
            p["alt"] = round(a)


# ------------------------------------------------------------------ assemblage
def simple(t):
    return re.sub(r"[^a-z0-9]+", " ", unicodedata.normalize("NFD", t.lower()).encode("ascii", "ignore").decode()).strip()


def nom_court(n):
    m = re.sub(r"^(?:d[ée]co(?:llage)?|take[\s-]?off|launch|startplatz|decollo|despegue|decolagem)\b[\s:–-]*", "", n, flags=re.I)
    m = re.sub(r"[\s:–-]*\b(?:take[\s-]?off|launch|startplatz|decollo|despegue)$", "", m, flags=re.I).strip(" -–:,")
    return m if len(simple(m)) > 1 else n


class Grille:
    def __init__(self, points, pas=.1):
        self.pas, self.g = pas, {}
        for p in points:
            self.ajouter(p)

    def ajouter(self, p):
        self.g.setdefault((int(p["lat"] // self.pas), int(p["lon"] // self.pas)), []).append(p)

    def proches(self, lat, lon, m):
        n, k = int(m / 111320 / self.pas) + 1, int(m / (111320 * max(.05, math.cos(math.radians(lat)))) / self.pas) + 1
        i, j = int(lat // self.pas), int(lon // self.pas)
        l = [(dist(lat, lon, p["lat"], p["lon"]), p) for a in range(i - n, i + n + 1) for b in range(j - k, j + k + 1) for p in self.g.get((a, b), ())]
        return sorted((x for x in l if x[0] <= m), key=lambda x: x[0])


def deja_sur_la_carte():
    """Les décos de la carte actuelle (Pyrénées, est de la France) : jamais en double."""
    try:
        page = (RACINE / "carte.html").read_text(encoding="utf-8")
        lire_js = lambda n: json.JSONDecoder().raw_decode(page, page.index(f"const {n} = ") + len(f"const {n} = "))[0]
        return [{"lat": s["lat"], "lon": s["lon"]} for s in lire_js("CATALOGUE")["spots"] + lire_js("POINTS")]
    except (OSError, ValueError):
        return []


def principal():
    debut = time.time()
    a, pa = osm()
    b, pb = pge()
    if len(a) + len(b) < 1500 or not a:
        sys.exit("Trop peu de sites reçus : l'ancienne liste est gardée.")
    existants, garde, grille = Grille(deja_sur_la_carte()), [], Grille([])
    for s in b + a:                                        # la fiche la plus complète d'abord ; un même déco vu deux fois est réuni
        if existants.proches(s["lat"], s["lon"], 300):
            continue
        double = next((p for d, p in grille.proches(s["lat"], s["lon"], 250)), None)
        if double is None:
            garde.append(s)
            grille.ajouter(s)
            continue
        for k in ("notes", "site", "acces", "commune", "pays", "nom"):
            double[k] = double[k] or s[k]
        double["orient"], double["alt"], double["pk"] = double["orient"] or s["orient"], double["alt"] or s["alt"], double["pk"] or s["pk"]
        double["cite"], double["officiel"] = double["cite"] or s["cite"], double["officiel"] or s["officiel"]
        if double["source"] != s["source"] and "+" not in double["source"]:
            double["source"] += " + " + s["source"]
    print("Sites distincts :", len(garde), flush=True)
    par_tuile = sorted(garde, key=lambda s: (round(s["lat"]), round(s["lon"], 1)))
    for i in range(0, len(par_tuile), 600):                # par paquets géographiques : la mémoire reste petite
        with ThreadPoolExecutor(24) as fils:
            list(fils.map(analyser, par_tuile[i:i + 600]))
        _tuiles.clear()
        print(f"relief {min(i + 600, len(par_tuile))}/{len(par_tuile)} ({time.time() - debut:.0f} s)", flush=True)
    for s in garde:
        s["cite"] = s["cite"] or any(re.search(mot, simple(s["nom"])) and dist(s["lat"], s["lon"], la, lo) < 9000 for mot, la, lo in CONNUS)
    speed = [s for s in garde if s.get("pente") is not None and (s["cite"] or s["pente"] >= PENTE and s["deniv"] >= DENIVELE)]
    gp, sites = Grille(pa + pb), Grille([x for x in garde if x["pays"]], .5)
    for s in speed:
        for d, p in gp.proches(s["lat"], s["lon"], 6000):
            if len(s["poses"]) >= 3:
                break
            if p.get("alt") is None:
                p["alt"] = round(altitude(p["lat"], p["lon"], 12) or 0)
            if p["alt"] < s["alt"] - 50 and all(dist(p["lat"], p["lon"], x["lat"], x["lon"]) > 150 for x in s["poses"]):
                s["poses"].append({k: p[k] for k in ("lat", "lon", "alt", "source")} | {"nom": p["nom"] or "Atterrissage"})
        s["poses"] = [p for p in s["poses"] if (p["alt"] or 0) < s["alt"] - 50]
        if s["pays"] not in PAYS:                          # OpenStreetMap ne dit pas le pays : celui du site connu le plus proche
            v = sites.proches(s["lat"], s["lon"], 60000) or sites.proches(s["lat"], s["lon"], 250000)
            s["pays"] = v[0][1]["pays"] if v and v[0][1]["pays"] in PAYS else "zz"
        s["nom"] = nom_court(s["nom"]) or f"Déco {s['lat']:.3f}, {s['lon']:.3f}"
    speed.sort(key=lambda s: (s["pays"], simple(s["nom"]), s["lat"]))
    vus = Counter()
    for s in speed:
        cle = simple(s["nom"]) + s["pays"]
        vus[cle] += 1
        s["nom"] += f" {vus[cle]}" if vus[cle] > 1 else ""
    codes = sorted({s["pays"] for s in speed})
    SORTIE.mkdir(exist_ok=True)
    for f in (f for f in SORTIE.glob("*.json") if not f.name.startswith(("acces-", "france"))):
        f.unlink()
    ecrire = lambda nom, d: (SORTIE / nom).write_text(json.dumps(d, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    ecrire("index.json", {"date": time.strftime("%Y-%m-%d"), "pays": [[c, PAYS.get(c, "Autres")] for c in codes], "champs": "id,nom,lat,lon,alt,orientations,deduit,pente,denivele,cite,officiel,pays",
                          "spots": [[s["id"], s["nom"], s["lat"], s["lon"], s["alt"], sum(1 << DIRS.index(o) for o in s["orient"]), s.get("deduit", 0), s["pente"], s["deniv"],
                                     int(s["cite"]), int(s["officiel"]), codes.index(s["pays"])] for s in speed]})
    for c in codes:
        ecrire(c + ".json", {s["id"]: {k: v for k, v in (("c", s["commune"]), ("n", s["notes"]), ("a", s["acces"]), ("s", s["site"]), ("l", s["lien"]), ("k", s["pk"]), ("r", s["source"]),
                             ("p", [[p["nom"], p["lat"], p["lon"], p["alt"], p["source"]] for p in s["poses"]])) if v} for s in speed if s["pays"] == c})
    rapport = {"osm": len(a), "paraglidingearth": len(b), "distincts": len(garde), "speed": len(speed), "cites": sum(s["cite"] for s in speed), "avec_pose": sum(bool(s["poses"]) for s in speed),
               "echecs_relief": dict(_echecs), "duree_s": round(time.time() - debut), "par_pays": Counter(PAYS.get(s["pays"], "Autres") for s in speed).most_common()}
    ecrire("rapport.json", rapport)
    print(json.dumps(rapport, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    principal()
