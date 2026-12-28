"""Contrôle de l'espace adhérents (vidéos, sorties, spots) avec deux identités d'essai, puis nettoyage. Lancé à la main."""
import json
import re
import sys
import urllib.error
import urllib.request
import uuid
from pathlib import Path

page = (Path(__file__).resolve().parent.parent / "carte.html").read_text(encoding="utf-8")
conf = json.loads(re.search(r"const DIRECT_VOL = (\{.*?\});", page)[1])      # adresse et clé publiques, déjà dans la page
U, CLE, echecs = conf["url"], conf["cle"], 0


def appel(methode, chemin, jeton=CLE, corps=None, type_="application/json", **entetes):
    d = corps if isinstance(corps, bytes) or corps is None else json.dumps(corps).encode()
    r = urllib.request.Request(U + chemin, data=d, method=methode, headers={"apikey": CLE, "Authorization": "Bearer " + jeton, "Content-Type": type_, **{k.replace("_", "-"): v for k, v in entetes.items()}})
    try:
        with urllib.request.urlopen(r, timeout=40) as x:
            t = x.read()
            return x.status, (json.loads(t) if t[:1] in b"[{" and t else t)
    except urllib.error.HTTPError as e:
        return e.code, e.read()[:200].decode(errors="replace")


def verifier(nom, ok, detail=""):
    global echecs
    echecs += not ok
    print("OK   " if ok else "ÉCHEC", nom, "" if ok else str(detail)[:250], flush=True)


def adherent():
    s, j = appel("POST", "/auth/v1/signup", corps={})
    if s != 200:
        sys.exit(f"identité d'essai refusée : {s} {str(j)[:150]}")
    return j["access_token"], j["user"]["id"]


(ja, a), (jb, b) = adherent(), adherent()
rep, film, chemin = {"Prefer": "return=representation"}, b"\0\0\0\x18ftypmp42" + bytes(5000), f"{a}/{uuid.uuid4()}.mp4"
vid = None
try:
    s, r = appel("POST", f"/storage/v1/object/videos/{chemin}", ja, film, "video/mp4"); verifier("envoi du fichier", s == 200, (s, r))
    s, r = appel("POST", f"/storage/v1/object/videos/{b}/x.mp4", ja, film, "video/mp4"); verifier("envoi chez un autre refusé", s >= 400, (s, r))
    s, r = appel("POST", "/storage/v1/object/videos/" + chemin.replace(".mp4", ".exe"), ja, film, "application/x-msdownload"); verifier("fichier non vidéo refusé", s >= 400, (s, r))
    s, r = appel("POST", "/rest/v1/videos", ja, {"auteur": a, "pseudo": "TEST", "titre": "TEST automatique", "chemin": chemin, "taille": len(film), "publique": False}, **rep); verifier("fiche vidéo privée", s == 201, (s, r)); vid = r[0]["id"]
    signe = lambda j: appel("POST", f"/storage/v1/object/sign/videos/{chemin}", j, {"expiresIn": 60})
    verifier("privée invisible pour les autres", appel("GET", f"/rest/v1/videos?select=id&id=eq.{vid}")[1] == [] and signe(CLE)[0] >= 400 and signe(jb)[0] >= 400)
    s, r = signe(ja); verifier("lisible par son auteur", s == 200, (s, r))
    s, r = appel("PATCH", f"/rest/v1/videos?id=eq.{vid}", ja, {"publique": True}); verifier("partage", s in (200, 204), (s, r))
    s, r = signe(CLE); ok = s == 200
    if ok:
        s, r = appel("GET", "/storage/v1" + (r.get("signedURL") or r.get("signedUrl"))); ok = r == film
    verifier("partagée : lisible par tous", ok, (s, str(r)[:100]))
    appel("DELETE", f"/storage/v1/object/videos/{chemin}", jb); appel("DELETE", f"/rest/v1/videos?id=eq.{vid}", jb)
    verifier("un autre ne peut pas l'effacer", signe(CLE)[0] == 200 and len(appel("GET", f"/rest/v1/videos?select=id&id=eq.{vid}")[1]) == 1)
    s, r = appel("POST", "/rest/v1/videos", ja, {"auteur": a, "pseudo": "TEST", "titre": "TEST lien", "lien": "https://evil.example/x"}); verifier("lien inconnu refusé", s >= 400, (s, r))
    s, r = appel("POST", "/rest/v1/videos_signalements", jb, {"video": vid, "membre": b}); verifier("signalement", s == 201, (s, r))
    s, r = appel("PATCH", f"/rest/v1/videos?id=eq.{vid}", ja, {"masquee": False}); verifier("l'auteur ne peut pas annuler un masquage", s >= 400, (s, r))
    s, r = appel("POST", "/rest/v1/sorties", ja, {"auteur": a, "pseudo": "TEST", "titre": "TEST sortie", "lat": 43, "lon": 0, "vol": [[43, 0, 1, 0], [43.1, 0, 1, 9]]}, **rep); verifier("sortie privée", s == 201, (s, r))
    if s == 201:
        verifier("sortie invisible pour les autres", appel("GET", "/rest/v1/sorties?select=id&id=eq." + r[0]["id"], jb)[1] == [])
finally:
    s, r = appel("DELETE", f"/storage/v1/object/videos/{chemin}", ja, type_="application/octet-stream"); verifier("effacement du fichier", s == 200, (s, r))
    for t in ("videos", "sorties"):
        appel("DELETE", f"/rest/v1/{t}?auteur=eq.{a}", ja)
    reste = [appel("GET", f"/rest/v1/{t}?select=id&auteur=eq.{a}", ja)[1] for t in ("videos", "sorties")]
    l = appel("POST", "/storage/v1/object/list/videos", ja, {"prefix": a, "limit": 10})
    verifier("nettoyage", reste == [[], []] and l == (200, []), (reste, l, signe(ja)))
print("Tout est bon." if not echecs else f"{echecs} échec(s)")
sys.exit(bool(echecs))
