"""Accès à chaque déco → monde/acces-<pays>.json et monde/acces-ici.json (carte de France) : parkings, refuges et abris, sources,
sentiers balisés, remontées mécaniques, lignes électriques et câbles (OpenStreetMap, ODbL).

Lu à l'ouverture d'une fiche : la carte ne dépend plus des serveurs Overpass, souvent saturés. Reprend où il s'était arrêté, une
question à la fois ; chaque déco est relu au plus tous les 90 jours.   Usage : python outils/acces_monde.py [minutes]
"""
import json
import re
import sys
import time
import urllib.parse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from monde import OVERPASS, RACINE, SORTIE, Grille, deja_sur_la_carte, dist, lire, propre  # noqa: E402

LOT, JOUR = 30, int(time.time() // 86400)
LIFTS = "^(cable_car|gondola|mixed_lift|chair_lift|drag_lift|t-bar|platter|j-bar)$"


def question(lot):
    a = lambda s, r: f"(around:{r},{s['lat']},{s['lon']})"
    u = lambda f, r: "".join(f"{f}{a(s, r)};" for s in lot)
    return ("[out:json][timeout:170];(" + u('nwr[amenity=parking][access!~"^(private|no|customers)$"]', 4000) + u('nwr[tourism~"^(alpine_hut|wilderness_hut|camp_site)$"]', 5000)
            + u('nwr[amenity=shelter][shelter_type!~"public_transport|picnic_shelter|sun_shelter"]', 5000) + u("node[natural=spring]", 1500)
            + u('node[man_made~"^(mast|communications_tower)$"]', 1200) + u('node["generator:source"=wind]', 1200) + ");out center tags qt;("
            + u(f'way[aerialway~"{LIFTS}"]', 2500) + u('way[power~"^(line|minor_line)$"]', 1200) + u('way[aerialway~"^(goods|zip_line)$"]', 1200) + ");out geom tags qt;"
            + "".join(f'make s i="{n}";out;relation[route~"^(hiking|foot)$"]{a(s, 1000)};out tags 5;' for n, s in enumerate(lot)))


def demander(q):
    for n in range(6):
        serveur = OVERPASS[n % 3]
        try:
            r = json.loads(lire(serveur, urllib.parse.urlencode({"data": q}).encode(), 200, 1))
            if "error" in str(r.get("remark", "")):
                raise OSError(r["remark"][:80])
            return r["elements"]
        except Exception as e:
            print("  ", serveur.split("/")[2], type(e).__name__, str(e)[:70], flush=True)
            time.sleep(12 * (n + 1))
    return None


def trier(lot, elements):
    sentiers, n = {}, None                                  # après chaque repère « s », les sentiers qui passent à moins de 1 km de ce déco
    for e in elements:
        if e["type"] == "s":
            n = int(e["tags"]["i"])
        elif n is not None:
            sentiers.setdefault(n, []).append([propre(e["tags"].get("ref"), 12), propre(e["tags"].get("name"), 50), int(e["tags"].get("network") in ("iwn", "nwn"))])
    fin = next((i for i, e in enumerate(elements) if e["type"] == "s"), len(elements))
    elements = elements[:fin]
    pts = [(e, e.get("tags", {}), e.get("center", e)) for e in elements if "geometry" not in e]
    lignes = [(e, e["tags"], [(g["lat"], g["lon"]) for g in e["geometry"] if g]) for e in elements if e.get("geometry")]
    grille = Grille([{"lat": c["lat"], "lon": c["lon"], "e": e, "t": t} for e, t, c in pts if "lat" in c], .05)
    for rang, s in enumerate(lot):
        parkings, abris, sources, mats = [], [], 0, []
        for d, x in grille.proches(s["lat"], s["lon"], 5000):
            t, la, lo = x["t"], round(x["lat"], 5), round(x["lon"], 5)
            if t.get("amenity") == "parking":
                if d < 4000 and len(parkings) < 14:
                    parkings.append([la, lo, propre(t.get("name"), 40), {"yes": 1, "no": 0}.get(t.get("fee"), 2), propre(t.get("capacity"), 6)])
            elif t.get("tourism") or t.get("amenity") == "shelter":
                if len(abris) < 6:
                    abris.append([la, lo, t.get("tourism") or "shelter", propre(t.get("name"), 40)])
            elif t.get("natural") == "spring":
                sources += d < 1500
            elif d < 1200 and len(mats) < 12:
                mats.append([la, lo, "eolienne" if "generator:source" in t else "mat", propre(t.get("height"), 8)])
        r = {"j": JOUR}
        for cle, v in (("p", parkings), ("a", abris), ("s", sources), ("r", sentiers.get(rang)), ("m", mats)):
            if v:
                r[cle] = v
        lifts, fils = [], []
        for e, t, c in lignes:
            d = min(dist(s["lat"], s["lon"], *p) for p in c) if len(c) > 1 else 9e9
            lift = re.match(LIFTS, t.get("aerialway", ""))
            if lift and d < 2600 and len(lifts) < 8:
                lifts.append([e["id"], t["aerialway"], propre(t.get("name") or t.get("ref"), 40), [[round(lo, 5), round(la, 5)] for la, lo in (c if len(c) < 9 else c[::len(c) // 8] + c[-1:])]])
            elif not lift and d < 2500 and len(fils) < 14:
                proche = [p for i, p in enumerate(c) if any(dist(s["lat"], s["lon"], *q) < 1600 for q in c[max(0, i - 1):i + 2])]
                if len(proche) > 1:
                    fils.append([e["id"], "ht" if t.get("power") == "line" else "bt" if t.get("power") else "cable", propre(t.get("voltage"), 14), [[round(lo, 5), round(la, 5)] for la, lo in proche[:40]]])
        if lifts:
            r["l"] = lifts
        if fils:
            r["o"] = fils
        yield s, r


def principal():
    fin = time.time() + 60 * float(sys.argv[1] if len(sys.argv) > 1 else 90)
    index = json.loads((SORTIE / "index.json").read_text(encoding="utf-8"))
    codes = [c for c, _ in index["pays"]]
    spots = [{"id": s[0], "lat": s[2], "lon": s[3], "f": codes[s[11]]} for s in index["spots"]]
    spots += [{"id": f"{s['lat']:.4f},{s['lon']:.4f}", "lat": s["lat"], "lon": s["lon"], "f": "ici"} for s in deja_sur_la_carte()]
    fichiers = {f: SORTIE / f"acces-{f}.json" for f in {s["f"] for s in spots}}
    donnees = {f: json.loads(c.read_text(encoding="utf-8")) if c.exists() else {} for f, c in fichiers.items()}
    connus = {(s["f"], s["id"]) for s in spots}
    for f, d in donnees.items():
        for i in [i for i in d if (f, i) not in connus]:
            del d[i]
    a_faire = [s for s in spots if JOUR - donnees[s["f"]].get(s["id"], {}).get("j", 0) > 90]
    priorite = {"ici": 0, "fr": 1, "ch": 2, "it": 3, "at": 4, "es": 5}
    a_faire.sort(key=lambda s: (priorite.get(s["f"], 9), s["f"], round(s["lat"], 1), s["lon"]))
    print(len(spots), "décos,", len(a_faire), "à lire", flush=True)
    faits = rates = 0
    for i in range(0, len(a_faire), LOT):
        if time.time() > fin or rates > 5:
            break
        lot, debut = a_faire[i:i + LOT], time.time()
        elements = demander(question(lot))
        if elements is None:
            rates += 1
            continue
        for s, r in trier(lot, elements):
            donnees[s["f"]][s["id"]] = r
            faits += 1
        for f in {s["f"] for s in lot}:
            fichiers[f].write_text(json.dumps(donnees[f], ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"{faits}/{len(a_faire)} · {len(elements)} éléments · {time.time() - debut:.0f} s", flush=True)
        time.sleep(3)
    print("Lus :", faits, "· restent :", len(a_faire) - faits)


if __name__ == "__main__":
    principal()
