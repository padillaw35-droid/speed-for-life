"""Ajoute à carte.html les nouveautés d'interface que le programme chiffré du relais ne connaît pas encore (PC éteint).
Sans effet dès que la carte les contient déjà.   Usage : python outils/complement.py [carte.html]"""
import hashlib
import re
import subprocess
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
CARTE, DOSSIER = Path(sys.argv[1]) if len(sys.argv) > 1 else RACINE / "carte.html", RACINE / "outils" / "complement"

# Spots du monde (monde.js) : les endroits de la page qui supposaient que tous les décos sont en France
AILLEURS = [
    ("const note = p => {", "const note = p => { if (p.monde) return noteMonde(p);", 1),
    (".startsWith('nuit'))).length > CAT.length / 2", ".startsWith('nuit'))).length > CAT.filter(s => !s.monde).length / 2", 2),
    ("CAT.filter(s => (s.raisons", "CAT.filter(s => !s.monde && (s.raisons", 2),
    ("[...CAT, ...POINTS].forEach(s => { s.vent =", "[...CAT, ...POINTS].forEach(s => { if (s.monde) return; s.vent =", 1),
    ("async function meteoDirect() {\n", "async function meteoDirect() {\n  const ICI = POINTS.filter(p => !p.monde), choisi = decoActif === null || POINTS[decoActif].monde ? null : POINTS[decoActif];\n", 1),
    ("&latitude=${POINTS.map(p => p.lat).join(',')}&longitude=${POINTS.map(p => p.lon).join(',')}", "&latitude=${ICI.map(p => p.lat).join(',')}&longitude=${ICI.map(p => p.lon).join(',')}", 1),
    ("&elevation=${POINTS.map(p =>", "&elevation=${ICI.map(p =>", 1),
    ("decoActif === null || pousse ? null : fetch(", "!choisi || pousse ? null : fetch(", 1),
    ("const p = POINTS[i], m = d.minutely_15", "const p = ICI[i], m = d.minutely_15", 1),
    ("if (i === decoActif && comparaison", "if (p === choisi && comparaison", 1),
    ("p.modeles = lireModeles(comparaison.minutely_15, true);\n      majMarqueurDeco(i);", "p.modeles = lireModeles(comparaison.minutely_15, true);\n      majMarqueurDeco(POINTS.indexOf(p));", 1),
    ("const nuit = () => !jourNotes && CAT.filter(", "let nuitA = -1e9, nuitV = false; const nuit = () => { if (jourNotes) return false; if (performance.now() - nuitA > 2000) { nuitA = performance.now(); nuitV = nuitLue(); } return nuitV; }, nuitLue = () => CAT.filter(", 1),
    ("const az = (180 + (+heureSel.value - 13) * 15) * Math.PI / 180, cand", "const az = (window.azimutSoleil ? azimutSoleil((O + E) / 2, latM) : 180 + (+heureSel.value - 13) * 15) * Math.PI / 180, cand", 1),
    ("Math.max(vitesse, 6) / vitesse", "Math.max(vitesse, 11) / vitesse", 1),
]


def monde(page, version=""):
    for avant, apres, fois in AILLEURS:
        if page.count(avant) != fois:
            return None, avant
        page = page.replace(avant, apres)
    page = re.sub(r"Speed (?:for|4) Life", "speed4life", page)          # nom du site
    fin = page.rindex("</body>") if "</body>" in page else len(page)
    return page[:fin] + f'<script src="monde.js?v={version}"></script>\n' + page[fin:], None


def principal():
    page = CARTE.read_text(encoding="utf-8")
    if 'id="blocVideos"' not in page:
        r = subprocess.run([sys.executable, str(DOSSIER / "videos.py"), str(CARTE), str(DOSSIER / "videos.js")], capture_output=True, text=True)
        print("Complément vidéos :", "ajouté" if r.returncode == 0 else "impossible, carte laissée telle quelle")
        page = CARTE.read_text(encoding="utf-8")
    if 'src="monde.js' not in page:
        neuve, manque = monde(page, hashlib.md5((RACINE / "monde.js").read_bytes()).hexdigest()[:8])
        if neuve:
            CARTE.write_text(neuve, encoding="utf-8", newline="\n")
        print("Spots du monde :", "ajoutés" if neuve else f"impossible, carte laissée telle quelle ({manque[:50]!r} introuvable)")


if __name__ == "__main__":
    principal()
