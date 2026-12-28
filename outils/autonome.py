"""Site totalement autonome : GitHub ouvre le programme chiffré (outils/programme.bin), fait une mise à jour complète, puis l'efface.

Sans le secret RELAIS_CLE, rien n'est lisible. Les erreurs n'affichent que leur type : le journal de GitHub est public.
"""
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import time
from datetime import datetime
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
PROGRAMME = Path(os.environ.get("RELAIS_DOSSIER", "/tmp/relais"))

CACHE = Path(os.environ.get("RELAIS_CACHE", "/tmp/relais-cache"))      # bulletins météo seulement : ils servent plusieurs heures
BULLETINS = ("cache_catalogue.json", "cache_meteo.json", "cache_vent_actuel.json", "thermiques_sud.json")


def age_min(iso):
    return (time.time() - datetime.fromisoformat(iso).timestamp()) / 60


def ordinateur_actif():
    d = json.loads((RACINE / "direct.json").read_text(encoding="utf-8"))
    return not d.get("relais") and age_min(d["maj"]) < 20


def ouvrir():
    clair = subprocess.run(["openssl", "enc", "-d", "-aes-256-cbc", "-pbkdf2", "-iter", "300000", "-pass", "env:RELAIS_CLE",
                            "-in", str(RACINE / "outils" / "programme.bin")], capture_output=True, check=True).stdout
    with tarfile.open(fileobj=io.BytesIO(clair), mode="r:gz") as t:
        t.extractall(PROGRAMME, filter="data")
    for f in BULLETINS:
        if (CACHE / f).is_file():
            shutil.copy2(CACHE / f, PROGRAMME / "donnees" / "vol" / f)


def mettre_a_jour():
    page = (RACINE / "carte.html").read_text(encoding="utf-8")
    m = re.search(r"const DIRECT_VOL = (\{.*?\});", page)       # adresse et clé PUBLIQUES du direct, déjà dans la page
    if m:
        d = json.loads(m[1])
        os.environ.update(JARVIS_SUPABASE_URL=d["url"], JARVIS_SUPABASE_CLE=d["cle"])
    sys.path.insert(0, str(PROGRAMME))
    from jarvis.noyau import site_vol, speedflying
    site_vol.DOSSIER, speedflying.PATIENTER = RACINE, True
    faits = site_vol.construire(True)
    CACHE.mkdir(parents=True, exist_ok=True)
    for f in BULLETINS:
        if (PROGRAMME / "donnees" / "vol" / f).is_file():
            shutil.copy2(PROGRAMME / "donnees" / "vol" / f, CACHE / f)
    direct = json.loads((RACINE / "direct.json").read_text(encoding="utf-8"))
    if len(direct["balises"]) < 50 or len(direct.get("catalogue", [])) < 100:
        raise RuntimeError("données incomplètes")
    (RACINE / "direct.json").write_text(json.dumps({**direct, "relais": True}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("Mis à jour :", ", ".join(faits), "·", len(direct["balises"]), "balises,", len(direct["catalogue"]), "décos")


if __name__ == "__main__":
    if "--ordinateur-actif" in sys.argv:
        sys.exit(0 if ordinateur_actif() else 1)
    if ordinateur_actif() and "--essai" not in sys.argv:
        print("L'ordinateur publie : rien à faire.")
        sys.exit()
    try:
        ouvrir()
        mettre_a_jour()
    except Exception as erreur:
        sys.exit(f"Relais impossible : {type(erreur).__name__}")
    finally:
        shutil.rmtree(PROGRAMME, ignore_errors=True)
