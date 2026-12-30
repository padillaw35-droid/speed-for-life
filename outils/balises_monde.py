"""Vent mesuré dans le monde entier → balises-monde.json, relu par la carte toutes les 5 minutes.

Réseaux publics qu'une page web ne peut pas lire elle-même : aéroports du monde (NOAA/AWC) et stations nationales ouvertes. Un réseau muet
est simplement absent. Les Pioupiou et winds.mobi (dont Holfuy) sont lus en direct par la page.   Usage : python outils/balises_monde.py
"""
import csv
import gzip
import io
import json
import re
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
AGENT = {"User-Agent": "speed-for-life/1.0 (carte de vol libre ; https://github.com/padillaw35-droid/speed-for-life)"}


def lire(url, delai=25):
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=delai) as r:
        b = r.read()
    return gzip.decompress(b) if b[:2] == b"\x1f\x8b" else b


def quand(t):
    d = datetime.fromisoformat(re.sub(r"([+-]\d{2})(\d{2})$", r"\1:\2", str(t).strip().replace("Z", "+00:00")))
    return int((d if d.tzinfo else d.replace(tzinfo=timezone.utc)).timestamp())


def nb(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


def aeroports():
    t = lire("https://aviationweather.gov/data/cache/metars.cache.csv.gz").decode("utf-8", "replace")
    for m in csv.DictReader(io.StringIO(t[t.index("raw_text"):])):
        v = nb(m.get("wind_speed_kt"))
        if v is None or not m.get("latitude"):
            continue
        yield m["station_id"], float(m["latitude"]), float(m["longitude"]), nb(m.get("elevation_m")), v * 1.852, (nb(m.get("wind_gust_kt")) or 0) * 1.852, \
            nb(m.get("wind_dir_degrees")) if v and m.get("wind_dir_degrees") not in ("VRB", "0", "") else None, quand(m["observation_time"])


def autriche():
    base = "https://dataset.api.hub.geosphere.at/v1/station/current/tawes-v1-10min"
    st = {str(s["id"]): s for s in json.loads(lire(base + "/metadata"))["stations"] if s.get("is_active", True)}
    ids = list(st)
    for i in range(0, len(ids), 100):
        d = json.loads(lire(f"{base}?parameters=DD,FF,FFX&station_ids={','.join(ids[i:i + 100])}"))
        t = quand(d["timestamps"][-1])
        for f in d["features"]:
            p, s = f["properties"]["parameters"], st.get(str(f["properties"]["station"]))
            val = lambda k: nb((p.get(k) or {}).get("data", [None])[-1])
            if s and val("FF") is not None:
                yield s["name"].title(), s["lat"], s["lon"], s.get("altitude"), val("FF") * 3.6, (val("FFX") or 0) * 3.6, val("DD"), t


def tyrol_sud():
    st = {f["properties"]["SCODE"]: f for f in json.loads(lire("http://daten.buergernetz.bz.it/services/meteo/v1/stations"))["features"]}
    mesures = {}
    for x in json.loads(lire("http://daten.buergernetz.bz.it/services/meteo/v1/sensors")):
        if x.get("TYPE") in ("WG", "WR", "WG.BOE") and x.get("VALUE") is not None:
            mesures.setdefault(x["SCODE"], {})[x["TYPE"]] = x
    for c, m in mesures.items():
        if c in st and "WG" in m:
            p = st[c]["properties"]
            t = re.sub(r"(CET|CEST)$", lambda z: "+01:00" if z[1] == "CET" else "+02:00", m["WG"]["DATE"])
            yield p.get("NAME_I") or c, float(p["LAT"]), float(p["LONG"]), nb(p.get("ALT")), m["WG"]["VALUE"] * 3.6, m.get("WG.BOE", {}).get("VALUE", 0) * 3.6, m.get("WR", {}).get("VALUE"), quand(t)


def japon():
    t = datetime.fromisoformat(lire("https://www.jma.go.jp/bosai/amedas/data/latest_time.txt").decode().strip())
    st = json.loads(lire("https://www.jma.go.jp/bosai/amedas/const/amedastable.json"))
    for c, m in json.loads(lire(f"https://www.jma.go.jp/bosai/amedas/data/map/{t:%Y%m%d%H%M%S}.json")).items():
        v, d, s = (m.get("wind") or [None])[0], (m.get("windDirection") or [None])[0], st.get(c)
        if v is not None and s:
            yield s.get("enName") or s["kjName"], s["lat"][0] + s["lat"][1] / 60, s["lon"][0] + s["lon"][1] / 60, s.get("alt"), v * 3.6, 0, d * 22.5 % 360 if d else None, int(t.timestamp())


def slovenie():
    import xml.etree.ElementTree as ET
    for m in ET.fromstring(lire("https://meteo.arso.gov.si/uploads/probase/www/observ/surface/text/en/observationAms_si_latest.xml")).iter("metData"):
        g = lambda k: (m.findtext(k) or "").strip()
        v = nb(g("ff_val_kmh")) if nb(g("ff_val_kmh")) is not None else (nb(g("ff_val")) or 0) * 3.6 if g("ff_val") else None
        if v is None:
            continue
        t = datetime.strptime(g("tsUpdated_UTC").replace(" UTC", ""), "%d.%m.%Y %H:%M").replace(tzinfo=timezone.utc)
        yield g("domain_longTitle") or g("domain_title"), float(g("domain_lat")), float(g("domain_lon")), nb(g("domain_altitude")), v, nb(g("ffmax_val_kmh")) or 0, nb(g("dd_val")), int(t.timestamp())


def bouees():
    for l in lire("https://www.ndbc.noaa.gov/data/latest_obs/latest_obs.txt").decode("ascii", "replace").splitlines()[2:]:
        c = l.split()
        if len(c) > 10 and c[9] != "MM":
            yield "Bouée ou côte " + c[0], float(c[1]), float(c[2]), 0, float(c[9]) * 3.6, (nb(c[10]) or 0) * 3.6, nb(c[8]), int(datetime(*map(int, c[3:8]), tzinfo=timezone.utc).timestamp())


def canada():
    fin = datetime.now(timezone.utc)
    vus, debut = {}, fin - timedelta(minutes=75)
    champs = "stn_nam-value,stn_elev-value,avg_wnd_spd_10m_pst10mts,avg_wnd_dir_10m_pst10mts,max_wnd_spd_10m_pst10mts,date_tm-value"
    for page in range(4):
        d = json.loads(lire("https://api.weather.gc.ca/collections/swob-realtime/items?f=json&limit=2000&sortby=-date_tm-value"
                            f"&offset={page * 2000}&datetime={debut:%Y-%m-%dT%H:%M:%SZ}/..&properties={champs}", 60))["features"]
        for f in d:
            p, g = f["properties"], f["geometry"]["coordinates"]
            v = nb(p.get("avg_wnd_spd_10m_pst10mts"))
            if v is not None and p.get("stn_nam-value") not in vus:
                vus[p.get("stn_nam-value")] = (str(p.get("stn_nam-value") or "station").title(), g[1], g[0], nb(p.get("stn_elev-value")), v, nb(p.get("max_wnd_spd_10m_pst10mts")) or 0,
                                              nb(p.get("avg_wnd_dir_10m_pst10mts")), quand(p["date_tm-value"]))
        if len(d) < 2000:
            break
    yield from vus.values()


RESEAUX = [("aéroport", aeroports), ("GeoSphere Autriche", autriche), ("Météo Haut-Adige", tyrol_sud), ("JMA Japon", japon), ("ARSO Slovénie", slovenie),
           ("NOAA NDBC", bouees), ("Environnement Canada", canada)]


def un(x):
    try:
        return x[0], list(x[1]()), None
    except Exception as e:                                 # réseau en panne ou format changé : les autres restent servis
        return x[0], [], f"{type(e).__name__} {str(e)[:90]}"


def principal():
    maintenant, b, noms = time.time(), [], []
    with ThreadPoolExecutor(7) as fils:
        for nom, l, erreur in fils.map(un, RESEAUX):
            r = len(noms)
            bons = [x for x in l if maintenant - 5400 < x[7] < maintenant + 900 and -90 < x[1] < 90 and -180 <= x[2] <= 180 and 0 <= x[4] < 300]
            print(f"{nom} : {len(bons)} stations récentes sur {len(l)}" + (f" ({erreur})" if erreur else ""), flush=True)
            if bons:
                noms.append(nom)
            b += [[re.sub(r"[<>&\"]", "", str(n))[:40], r, round(la, 3), round(lo, 3), None if alt is None else round(alt), round(v), round(max(raf, v)),
                   None if d is None else round(d) % 360, int(t // 60)] for n, la, lo, alt, v, raf, d, t in bons]
    if len(b) < 500:
        raise SystemExit("Trop peu de stations : l'ancien fichier est gardé.")
    (RACINE / "balises-monde.json").write_text(json.dumps({"maj": int(maintenant), "reseaux": noms, "b": b}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(b), "stations en tout")


if __name__ == "__main__":
    principal()
