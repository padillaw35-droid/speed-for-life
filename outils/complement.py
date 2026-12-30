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
    # mode léger des téléphones
    ("const carte = new maplibregl.Map({container:'carte',", "// téléphones : réglages légers ; si la page s'est fermée toute seule juste avant (mémoire), on repart sans vent animé\nwindow.leger = matchMedia('(max-width: 760px), (pointer: coarse)').matches; window.secours = false;\nif (window.leger && top === self) try { const S = sessionStorage, t = +S.getItem('sfl_ouvert') || 0; if (t && Date.now() - t < 20000) { S.setItem('sfl_secours', '1'); window.plantage = true; } window.secours = S.getItem('sfl_secours') === '1';\n  const battre = () => { try { document.hidden ? S.removeItem('sfl_ouvert') : S.setItem('sfl_ouvert', Date.now()); } catch (e) {} }; battre(); setInterval(battre, 4000); document.addEventListener('visibilitychange', battre); addEventListener('pagehide', () => { try { S.removeItem('sfl_ouvert'); } catch (e) {} }); } catch (e) {}\nconst carte = new maplibregl.Map({container:'carte',", 1),
    ('maxTileCacheSize: 600', 'maxTileCacheSize: window.leger ? (window.secours ? 15 : 40) : 600', 1),
    ('voirParticules = true, enMouvement = false', 'voirParticules = !window.secours, enMouvement = false', 1),
    ('if (ecoule < 15) return;', 'if (ecoule < (window.leger ? 30 : 15)) return;', 1),
    ('if (ips < 32)', 'if (ips < (window.leger ? 20 : 32))', 1),
    ('else if (ips > 45)', 'else if (ips > (window.leger ? 26 : 45))', 1),
    ('|| INTENSITES.spectacle;', '|| INTENSITES.spectacle; if (window.leger) Object.values(INTENSITES).forEach(x => Object.assign(x, {n: x.n * 1.4, max: x.max * .4 | 0, queue: Math.min(x.queue, 11), halo: false}));', 1),
    ('  return tuilesRelief.get(cle);\n', '  const lu = tuilesRelief.get(cle); if (window.leger && tuilesRelief.size > 90) [...tuilesRelief.keys()].slice(0, 40).forEach(c => tuilesRelief.delete(c));\n  return lu;\n', 1),
    ("JSON.parse(localStorage.getItem('sfl_filtres') || '{}')", '(window.secours ? {therm: false, neige: false, finesse: false} : JSON.parse(localStorage.getItem(\'sfl_filtres\') || (window.leger ? \'{"therm":false,"neige":false,"finesse":false}\' : \'{}\')))', 1),
    ('    carte.flyTo({...vue, duration:2600, essential:true});', '    if (window.leger && distance([carte.getCenter().lng, carte.getCenter().lat], [p.lon, p.lat]) > 40000) setTimeout(() => carte.jumpTo(vue)); else carte.flyTo({...vue, duration:2600, essential:true});', 1),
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
