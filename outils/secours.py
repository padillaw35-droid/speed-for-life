"""Relais automatique sur GitHub : quand l'ordinateur qui publie le site est éteint, met à jour la neige et les thermiques.

Le vent et les balises sont relus en direct par la page elle-même. Les notes des décos, elles, restent masquées tant que
l'ordinateur n'a pas republié : une note ancienne serait dangereuse. Aucune clé, aucune donnée personnelle.
"""
import base64
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

RACINE = Path(__file__).resolve().parent.parent
HEURES, JOURS, LOT, PAUSE_S = list(range(6, 21)), 4, 50, 8
CHAMPS_CIEL = ["snow_depth", "snowfall", "freezing_level_height", "boundary_layer_height", "shortwave_radiation", "temperature_2m"]
CHAMPS_THERM = ["shortwave_radiation", "boundary_layer_height", "cape", "wind_speed_10m", "precipitation", "snow_depth", "temperature_2m"]


def lire(nom):
    return json.loads((RACINE / nom).read_text(encoding="utf-8"))


def ecrire(nom, donnees):
    (RACINE / nom).write_text(json.dumps(donnees, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def age_min(iso):
    return (time.time() - datetime.fromisoformat(iso).timestamp()) / 60


def meteo(points, champs):
    """[(lat, lon, altitude ou None)] → un bulletin par point."""
    sortie = []
    for i in range(0, len(points), LOT):
        lot = points[i:i + LOT]
        q = {"latitude": ",".join(str(p[0]) for p in lot), "longitude": ",".join(str(p[1]) for p in lot), "hourly": ",".join(champs),
             "forecast_days": JOURS, "timezone": "Europe/Paris"}
        if lot[0][2] is not None:
            q["elevation"] = ",".join(str(p[2]) for p in lot)
        url = "https://api.open-meteo.com/v1/forecast?" + urllib.parse.urlencode(q)
        for essai in range(4):
            try:
                with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "speed-for-life"}), timeout=60) as r:
                    d = json.loads(r.read())
                break
            except urllib.error.HTTPError as erreur:
                raison = erreur.read().decode("utf-8", "replace")[:200]
                print(f"lot {i // LOT + 1} : refus {erreur.code} {raison}", flush=True)
                # quota de l'heure ou du jour épuisé pour cette adresse partagée : inutile d'insister, la suivante sera différente
                if essai == 3 or erreur.code != 429 or "inutely" not in raison:
                    sys.exit("Service météo saturé depuis cette machine : nouvel essai au prochain passage.")
                time.sleep(62)
            except (urllib.error.URLError, TimeoutError) as erreur:
                print(f"lot {i // LOT + 1} : {erreur}", flush=True)
                if essai == 3:
                    raise
                time.sleep(10)
        d = d if isinstance(d, list) else [d]
        if len(d) != len(lot):
            raise RuntimeError("réponse météo incomplète")
        sortie += d
        time.sleep(PAUSE_S)
    return sortie


def donnees_page(nom):
    """Tableau ou objet JSON déclaré dans carte.html (« const POINTS = … »)."""
    page = (RACINE / "carte.html").read_text(encoding="utf-8")
    m = re.search(rf"\bconst {nom} = ", page)
    return json.JSONDecoder().raw_decode(page, m.end())[0]


def octet(x, facteur, decalage=0):
    return 255 if x is None else max(0, min(254, round(x * facteur + decalage)))


def ciel():
    ancien, cat = lire("ciel.json"), donnees_page("CATALOGUE")["spots"]
    perso = {p["nom"]: p for p in donnees_page("POINTS")}
    spots = [cat[r] for r in ancien["rangs"]] + [perso[n] for n in ancien["noms"]]
    bulletins = meteo([(s["lat"], s["lon"], s.get("altitude") or 1000) for s in spots], CHAMPS_CIEL)
    jours = sorted({t[:10] for t in bulletins[0]["hourly"]["time"]})[:JOURS]
    octets = bytearray()
    for b in bulletins:
        h = b["hourly"]
        rang = {t[:13]: i for i, t in enumerate(h["time"])}
        for j in jours:
            for heure in HEURES:
                i = rang.get(f"{j}T{heure:02d}")
                v = (lambda c: None) if i is None else (lambda c: h[c][i])
                octets += bytes((octet(v("snow_depth"), 100), octet(v("snowfall"), 10), octet(v("freezing_level_height"), 1 / 50),
                                 octet(v("boundary_layer_height"), 1 / 20), octet(v("shortwave_radiation"), 1 / 4), octet(v("temperature_2m"), 1, 60)))
    ecrire("ciel.json", {**ancien, "jours": jours, "heures": HEURES, "octets": base64.b64encode(bytes(octets)).decode()})
    return len(spots)


def force(ray, couche, temp, vent, pluie, neige):
    """Vitesse convective (m/s) : force d'un bon thermique."""
    if ray is None or couche is None or ray < 60 or couche < 150 or (pluie or 0) >= 0.3:
        return 0.0
    w = (9.81 / ((12 if temp is None else temp) + 273.15) * 0.38 * ray * (0.3 if (neige or 0) > 0.05 else 1) / 1200 * couche) ** (1 / 3)
    return w * max(0.3, 1 - (vent - 20) / 40) if vent and vent > 20 else w


def thermiques():
    a = lire("thermiques.json")
    points = [(round(a["lat0"] + a["pas"] * i, 2), round(a["lon0"] + a["pas"] * j, 2), None) for i in range(a["nlat"]) for j in range(a["nlon"])]
    terre = [k for k, alt in enumerate(a["alt"]) if alt is not None]
    bulletins = dict(zip(terre, meteo([points[k] for k in terre], CHAMPS_THERM)))
    jours = sorted({t[:10] for t in bulletins[terre[0]]["hourly"]["time"]})[:JOURS]
    octets = bytearray()
    for k in range(len(points)):
        h = bulletins[k]["hourly"] if k in bulletins else None
        rang = {t[:13]: i for i, t in enumerate(h["time"])} if h else {}
        for j in jours:
            for heure in HEURES:
                i = rang.get(f"{j}T{heure:02d}")
                if i is None:
                    octets += b"\xff\xff\xff"
                    continue
                v = lambda c: h[c][i]
                w = force(v("shortwave_radiation"), v("boundary_layer_height"), v("temperature_2m"), v("wind_speed_10m"), v("precipitation"), v("snow_depth"))
                plafond = a["alt"][k] + 0.9 * (v("boundary_layer_height") or 0)
                octets += bytes((min(254, round(w * 50)), max(0, min(254, round(plafond / 50))),
                                 int((v("cape") or 0) >= 800) | (2 if (v("snow_depth") or 0) > 0.05 else 0)))
    ecrire("thermiques.json", {**a, "jours": jours, "heures": HEURES, "octets": base64.b64encode(bytes(octets)).decode()})
    return len(terre)


if __name__ == "__main__":
    etat = RACINE / "relais.json"
    dernier = lire("relais.json")["maj"] if etat.exists() else "2000-01-01T00:00:00+00:00"
    pc = age_min(lire("direct.json")["maj"])
    if "--forcer" not in sys.argv and (pc < 40 or age_min(dernier) < 170):
        print(f"Rien à faire : ordinateur vu il y a {pc:.0f} min, dernier relais il y a {age_min(dernier):.0f} min.")
        sys.exit()
    print("neige :", ciel(), "décos", flush=True)
    print("thermiques :", thermiques(), "points", flush=True)
    ecrire("relais.json", {"maj": datetime.now(ZoneInfo("Europe/Paris")).isoformat(timespec="seconds")})
