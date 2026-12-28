import sys
F = sys.argv[1]
t = open(F, encoding='utf-8', newline='').read()
nl = '\r\n' if '\r\n' in t else '\n'
t = t.replace('\r\n', '\n')


def r(a, b, n=1):
    global t
    assert t.count(a) == n, (t.count(a), a[:100])
    t = t.replace(a, b)


r("  #rRepere{width", """  /* ---- vidéos ---- */
  #fenVideo{z-index:76} #fenVideo input[type=text]{width:100%;box-sizing:border-box;background:#0b3350;color:#fff;border:1px solid #2b8fc4;border-radius:10px;padding:10px;font:inherit;font-size:16px;margin:3px 0 8px} #fenVideo input[type=range]{height:30px;margin:0}
  .astuceV{background:rgba(255,184,60,.12);border-left:3px solid #ffb83c;border-radius:8px;padding:8px 10px;font-size:13px;margin:9px 0} .vCase{display:flex;gap:8px;align-items:center;font-size:14px;padding:6px 0} .vCase input{width:20px;height:20px;accent-color:#3dff8a;flex:none}
  #vBarre{height:10px;border-radius:5px;background:#12405c;overflow:hidden;margin:7px 0} #vBarre[hidden]{display:none} #vBarre i{display:block;height:100%;width:0;background:#3dff8a;transition:width .2s} #vOnglets{display:flex;gap:6px;margin:6px 0} #vOnglets button{flex:1;margin:0}
  .video{display:flex;gap:10px;align-items:center;width:100%;text-align:left;margin:5px 0;padding:6px;border-radius:11px;background:rgba(3,18,32,.55)} .video>span:last-child{min-width:0;flex:1} .video b,.video small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap} .video b{font-size:13.5px} .video small{color:#9cc3d8;font-size:12px}
  .vImg{position:relative;flex:none;width:92px;height:56px;border-radius:8px;background:#0b3350 center/cover;display:grid;place-items:center;font-size:18px;color:#fff;text-shadow:0 0 6px #000} .vImg em{position:absolute;right:4px;bottom:3px;font:700 10.5px system-ui;background:rgba(0,0,0,.7);border-radius:4px;padding:1px 4px}
  #lecteur{position:fixed;inset:0;z-index:80;background:rgba(0,4,9,.88);display:grid;place-items:center;padding:10px} #lecteur[hidden]{display:none} .lBoite{width:min(900px,100%);max-height:100%;overflow:auto;background:#041424;border:1.5px solid #ffb83c;border-radius:16px;padding:12px;box-sizing:border-box}
  .lEcran{display:flex;min-height:200px;background:#000;border-radius:10px;overflow:hidden} .lEcran video{width:100%;max-height:66vh} .lEcran iframe{width:100%;aspect-ratio:16/9;border:0}
  #aCorps .genre{display:flex;gap:8px;margin:2px 0 10px} #aCorps .genre button{flex:1;margin:0;padding:12px 6px;font-size:15px;font-weight:700;border-radius:12px}
  #rRepere{width""")
r("""<div id="modes"><button id="ouvrirModes">""", """<div id="fenVideo" class="feuille" hidden><div class="feuille-tete"><b>🎬 POSTER UNE VIDÉO</b><button id="vFermer" aria-label="Fermer">✕</button></div><div id="vCorps"></div></div>
<input type="file" id="vFichier" accept="video/*,.mp4,.mov,.m4v,.mkv,.webm,.insv,.360,.lrv,.avi,.mts,.m2ts,.ts,.3gp,.wmv" style="display:none"><div id="lecteur" role="dialog" aria-label="Vidéo" hidden></div>
<div id="modes"><button id="ouvrirModes">""")
r("""  <div class="bloc" id="blocCommunaute">""", """  <div class="bloc" id="blocVideos"><h2>🎬 VIDÉOS DES ADHÉRENTS</h2><button id="vPoster" class="sGros">🎬 Poster mon run</button><div id="vOnglets"></div><div id="vListe"></div></div>
  <div class="bloc" id="blocCommunaute">""")
r("""{titre: 'Ajouter un spot', html: () => `<p>Tu connais""", """{titre: 'Ajouter', html: () => `<div class="genre"><button class="actif">📍 Un spot</button><button data-a="video">🎬 Une vidéo</button></div><p>Tu connais""")
r("""    if (d.a === 'gps') gps();""", """    if (d.a === 'video') { fermer(); window.ouvrirVideo({}); } else if (d.a === 'gps') gps();""")
r(""">➕ Spot</button></div>""", """>➕ Ajouter</button></div>""")
r("""title="Ajouter un spot qui n'est pas sur la carte">➕ Ajouter un spot</button>""", """title="Ajouter un spot ou une vidéo">➕ Ajouter</button>""")
r("""${mien ? `<button data-a="visible">${s.publique ? '🔒 Rendre privée' : '🌍 Partager'}</button><button data-a="suppr">🗑</button>` : ''}</div>`; }""", """${mien ? `<button data-a="visible">${s.publique ? '🔒 Rendre privée' : '🌍 Partager'}</button><button data-a="suppr">🗑</button>` : ''}</div>${window.videosDe ? window.videosDe(s.id) : ''}${mien ? '<button data-poster="1" class="sGros oui">🎬 Ajouter la vidéo du run</button>' : ''}`; }""")
r("""  // --- tracé venu d'un vario""", """  window.ouvrirSortie = ouvrir; window.sortieVue = () => ouverte;
  // --- tracé venu d'un vario""")
r("const OUVERTES = ['EXPLORER', 'SPOTS', 'SORTIES', 'DEPUIS']", "const OUVERTES = ['EXPLORER', 'SPOTS', 'SORTIES', 'VIDÉOS', 'DEPUIS']")
m = "dessiner(); majReprise(); relire(); setInterval(relire, 180000); };\n  if (carte.getSource('catalogue')) debut(); else carte.once('style.load', () => setTimeout(debut));\n})();\n"
r(m, m + open(sys.argv[2], encoding='utf-8').read())
open(F, 'w', encoding='utf-8', newline='').write(t.replace('\n', nl))
print('ok')
