"""Ajoute à carte.html les nouveautés d'interface que le programme chiffré du relais ne connaît pas encore (PC éteint).
Sans effet dès que la carte les contient déjà."""
import subprocess
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
CARTE, DOSSIER = RACINE / "carte.html", RACINE / "outils" / "complement"
if 'id="blocVideos"' not in CARTE.read_text(encoding="utf-8"):
    r = subprocess.run([sys.executable, str(DOSSIER / "videos.py"), str(CARTE), str(DOSSIER / "videos.js")], capture_output=True, text=True)
    print("Complément vidéos :", "ajouté" if r.returncode == 0 else "impossible, carte laissée telle quelle")
