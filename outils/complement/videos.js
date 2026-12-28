// ---- 🎬 vidéos des adhérents : compressées sur l'appareil avant l'envoi, ou simple lien (YouTube, Vimeo, Instagram…)
(() => {
  const $ = id => document.getElementById(id), C = window.communaute, U = DIRECT_VOL && DIRECT_VOL.url, F = $('fenVideo'), corps = $('vCorps');
  const LIEN = /^https:\/\/((www\.|m\.)?youtube\.com\/(watch\?v=|shorts\/|live\/)|youtu\.be\/|(www\.|player\.)?vimeo\.com\/|(www\.)?instagram\.com\/(p|reel|tv)\/|(www\.)?facebook\.com\/|fb\.watch\/|(www\.)?insta360\.com\/|gopro\.com\/)[A-Za-z0-9_.\/?=&%:-]+$/;
  const MAX = 30e6, CIBLE = 22e6, DUREE_MAX = 420;
  const Mo = o => o >= 1e9 ? (o / 1e9).toFixed(1).replace('.', ',') + ' Go' : (o / 1e6).toFixed(o < 1e7 ? 1 : 0).replace('.', ',') + ' Mo', mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const moi = () => window.randoMonId && window.randoMonId();
  let V = null, liste = [], onglet = 'toutes', conversion = null, requete = null, verrou = null, biblio = null;
  const charger = () => biblio ??= import('./lib/mediabunny.min.mjs').catch(() => { biblio = null; throw new Error('le module vidéo ne se charge pas, vérifie ta connexion'); });

  function ouvrir(contexte = {}) {
    if (window.panneauBaisser) window.panneauBaisser();
    const p = decoActif === null ? null : POINTS[decoActif];
    V = {titre: '', spot: p ? p.nom : '', lat: p ? p.lat : null, lon: p ? p.lon : null, sortie: null, muet: true, publique: true, ...contexte};
    F.hidden = false; afficher();
  }
  function afficher() {
    if (V.fichier || V.lien) { corps.innerHTML = formulaire(); brancher(); return; }
    corps.innerHTML = `<button id="vChoisir" class="sGros oui">🎬 Choisir une vidéo</button>
      <div class="petit" style="margin:4px 0 10px">GoPro, Insta360, DJI, téléphone, appareil photo, Xbox… Elle est compressée sur ton appareil avant l'envoi : même un gros fichier passe.</div>
      <label class="petit">Ou colle un lien (YouTube, Vimeo, Instagram, Facebook)</label><input type="text" id="vLien" inputmode="url" placeholder="https://youtu.be/…"><button id="vLienOk" class="sGros">Utiliser ce lien</button>
      <div class="astuceV">💡 <b>Plus rapide :</b> avec une GoPro, prends le petit fichier <b>.LRV</b> de la carte. Avec une vidéo 360° (.insv ou .360), exporte d'abord ton cadrage depuis l'appli Insta360 ou GoPro.</div><div id="vMsg"></div>`;
    $('vChoisir').onclick = () => $('vFichier').click();
    $('vLienOk').onclick = () => { const l = $('vLien').value.trim(); if (!LIEN.test(l) || l.length > 200) return dire('Ce lien n\'est pas reconnu. Copie-le depuis YouTube, Vimeo, Instagram ou Facebook.'); V.lien = l; afficher(); };
  }
  const dire = (t, c = 'non') => { const m = $('vMsg'); if (m) m.innerHTML = t ? `<div class="${c}" style="margin:7px 0">${echapper(t)}</div>` : ''; };

  // --- lecture du fichier : durée, taille, et est-ce que cet appareil sait l'ouvrir ?
  $('vFichier').onchange = async e => {
    const f = e.target.files[0], v = V; e.target.value = ''; if (!f || !v) return;
    dire('⏳ Lecture de la vidéo…', '');
    try {
      const M = await charger(), entree = new M.Input({source: new M.BlobSource(f), formats: M.ALL_FORMATS}); let piste;
      try { piste = await entree.getPrimaryVideoTrack(); } catch (x) { throw new Error('ce format n\'est pas lisible par le navigateur'); }
      if (!piste) throw new Error('il n\'y a pas d\'image dans ce fichier');
      const duree = await entree.computeDuration(), l = await piste.getDisplayWidth(), h = await piste.getDisplayHeight();
      if (!await piste.canDecode()) throw new Error('cet appareil ne sait pas décoder cette vidéo (souvent du HEVC, aussi appelé H.265)');
      if (V !== v) return;
      Object.assign(V, {fichier: f, entree, piste, duree, l, h, debut: 0, fin: Math.min(duree, DUREE_MAX), p360: /\.(insv|360)$/i.test(f.name)});
      V.vignette = await vignette(M, piste, V.fin / 3).catch(() => null);
      if (V === v) afficher();
    } catch (x) { if (V !== v) return; afficher(); dire(`Impossible : ${x.message}. Exporte-la en MP4 (H.264) depuis l'appli de ta caméra, essaie sur un autre appareil, ou colle un lien YouTube.`); }
  };
  async function vignette(M, piste, t) {
    const k = 360 / Math.max(V.l, V.h), s = new M.CanvasSink(piste, {width: Math.max(2, Math.round(V.l * k)), height: Math.max(2, Math.round(V.h * k)), fit: 'fill'}), w = await s.getCanvas(t);
    if (!w) return null;
    const cv = document.createElement('canvas'); cv.width = w.canvas.width; cv.height = w.canvas.height; cv.getContext('2d').drawImage(w.canvas, 0, 0);
    for (const q of [.65, .45, .3]) { const d = cv.toDataURL('image/jpeg', q); if (d.length < 44000) return d; }
    return null;
  }
  // compression la plus forte qui reste agréable : 720p au plus, et moins de débit quand la vidéo est longue
  function reglage() {
    const d = Math.max(1, V.fin - V.debut), son = V.muet ? 0 : 48000, debit = Math.round(Math.max(340000, Math.min(1100000, CIBLE * 8 / d - son)));
    const court = Math.min(V.l, V.h), cote = Math.min(court, debit > 850000 ? 720 : debit > 500000 ? 540 : 480), k = cote / court, pair = x => Math.max(2, Math.round(x * k / 2) * 2);
    return {d, debit, son, w: pair(V.l), h: pair(V.h), cote, taille: (debit + son) * d / 8};
  }
  const LIBELLE = () => { const r = reglage(); return `${mmss(r.d)} · ${r.cote}p · ${Mo(V.fichier.size)} → <b class="ok">environ ${Mo(Math.min(r.taille, V.fichier.size))}</b>`; };
  function formulaire() {
    return `${V.fichier ? `${V.vignette ? `<img src="${V.vignette}" alt="" style="display:block;max-width:100%;max-height:170px;margin:0 auto 8px;border-radius:10px">` : ''}<div class="sL" id="vTaille">${LIBELLE()}</div>
      ${V.p360 ? '<div class="astuceV">⚠ Vidéo 360° brute : l\'image sera déformée. Exporte plutôt ton cadrage depuis l\'appli de la caméra.</div>' : ''}
      <label class="petit">Garder de <b id="vD">${mmss(V.debut)}</b> à <b id="vF">${mmss(V.fin)}</b>${V.duree > DUREE_MAX ? ' (7 minutes au plus)' : ''}</label>
      <input type="range" id="vDebut" min="0" max="${V.duree.toFixed(1)}" step="0.5" value="${V.debut}" aria-label="Début"><input type="range" id="vFin" min="0" max="${V.duree.toFixed(1)}" step="0.5" value="${V.fin}" aria-label="Fin">
      <label class="vCase"><input type="checkbox" id="vMuet" ${V.muet ? 'checked' : ''}> 🔇 Couper le son (bruit du vent)</label>` : `<div class="sL">🔗 ${echapper(V.lien)}</div>`}
      <label class="petit">Titre</label><input type="text" id="vTitre" maxlength="60" placeholder="Ex. Run du matin à Accous" value="${echapper(V.titre)}">
      <label class="petit">Spot</label><input type="text" id="vSpot" list="vSpots" maxlength="80" placeholder="Commence à taper…" value="${echapper(V.spot)}"><datalist id="vSpots">${[...POINTS, ...CAT].filter(p => !p.cache).map(p => `<option value="${echapper(p.nom)}">`).join('')}</datalist>
      ${C && C.pseudo().length < 2 ? '<label class="petit">Ton pseudo</label><input type="text" id="vPseudo" maxlength="24">' : ''}
      <label class="vCase"><input type="checkbox" id="vPublique" ${V.publique ? 'checked' : ''}> 🌍 Visible par tous</label>
      <div class="petit" style="margin:4px 0">Poste tes propres images, avec l'accord des personnes filmées. Une vidéo signalée 3 fois est masquée.</div>
      <div id="vMsg"></div><div id="vBarre" hidden><i></i></div><div class="rangee"><button id="vAnnuler" class="sGros">Annuler</button><button id="vEnvoyer" class="sGros oui">🎬 Poster</button></div>`;
  }
  function brancher() {
    const mini = Math.min(1, V.duree || 1), maj = () => { $('vTaille').innerHTML = LIBELLE(); $('vD').textContent = mmss(V.debut); $('vF').textContent = mmss(V.fin); $('vDebut').value = V.debut; $('vFin').value = V.fin; };
    if (V.fichier) {
      $('vDebut').oninput = e => { V.debut = Math.max(0, Math.min(+e.target.value, V.duree - mini)); V.fin = Math.min(V.duree, Math.max(V.fin, V.debut + mini), V.debut + DUREE_MAX); maj(); };
      $('vFin').oninput = e => { V.fin = Math.min(V.duree, Math.max(+e.target.value, mini)); V.debut = Math.max(0, Math.min(V.debut, V.fin - mini), V.fin - DUREE_MAX); maj(); };
      $('vMuet').onchange = e => { V.muet = e.target.checked; maj(); };
    }
    $('vTitre').oninput = e => { V.titre = e.target.value; }; $('vSpot').oninput = e => { V.spot = e.target.value; }; $('vPublique').onchange = e => { V.publique = e.target.checked; };
    $('vAnnuler').onclick = () => fermer(); $('vEnvoyer').onclick = poster;
  }
  function avance(t, p) { const b = $('vBarre'); if (!b) return; b.hidden = false; b.firstElementChild.style.width = Math.round(p * 100) + '%'; dire(`${t} ${Math.round(p * 100)} %`, ''); }

  async function compresser() {
    const M = await charger(), r = reglage(), entier = V.debut < .3 && V.fin > V.duree - .3, options = {width: r.w, height: r.h, bitrate: r.debit};
    const h264 = await M.canEncodeVideo('avc', options), vp9 = h264 ? false : await M.canEncodeVideo('vp9', options);
    if (!h264 && !vp9) throw new Error('ce navigateur ne sait pas compresser. Mets-le à jour, ou utilise Chrome, Edge ou Safari récent');
    let son = {discard: true};
    if (!V.muet) { const aac = h264 && await M.canEncodeAudio('aac', {numberOfChannels: 1, sampleRate: 48000, bitrate: 48000}); son = {codec: aac ? 'aac' : 'opus', numberOfChannels: 1, sampleRate: 48000, bitrate: 48000, forceTranscode: true}; }
    const cible = new M.BufferTarget(), sortie = new M.Output({format: h264 ? new M.Mp4OutputFormat({fastStart: 'in-memory'}) : new M.WebMOutputFormat(), target: cible});
    conversion = await M.Conversion.init({input: V.entree, output: sortie, tracks: 'primary', video: {width: r.w, height: r.h, fit: 'fill', frameRate: 30, codec: h264 ? 'avc' : 'vp9', bitrate: r.debit, keyFrameInterval: 4, forceTranscode: true}, audio: son, ...(entier ? {} : {trim: {start: V.debut, end: V.fin}})});
    if (!conversion.isValid) throw new Error('cette vidéo ne peut pas être convertie sur cet appareil');
    conversion.onProgress = p => avance('🗜 Compression', p); await conversion.execute(); conversion = null;
    const blob = new Blob([cible.buffer], {type: h264 ? 'video/mp4' : 'video/webm'});
    if (blob.size > MAX) throw new Error(`encore trop lourde (${Mo(blob.size)}) : raccourcis-la un peu`);
    return blob;
  }
  const envoyer = (blob, chemin, jeton) => new Promise((ok, ko) => {
    const x = requete = new XMLHttpRequest(); x.open('POST', `${U}/storage/v1/object/videos/${chemin}`);
    x.setRequestHeader('apikey', DIRECT_VOL.cle); x.setRequestHeader('Authorization', 'Bearer ' + jeton); x.setRequestHeader('Content-Type', blob.type); x.setRequestHeader('Cache-Control', 'max-age=31536000');
    x.upload.onprogress = e => { if (e.lengthComputable) avance('📤 Envoi', e.loaded / e.total); };
    x.onload = () => x.status < 300 ? ok() : ko(new Error(/row-level security|Unauthorized/i.test(x.responseText) ? 'plus de place : 5 vidéos envoyées au plus par adhérent, ou espace commun plein. Supprime une ancienne vidéo, ou colle un lien YouTube' : x.responseText.slice(0, 140)));
    x.onerror = () => ko(new Error('connexion coupée')); x.onabort = () => ko(new Error('envoi annulé')); x.send(blob);
  });
  async function poster() {
    const ch = $('vPseudo'); if (ch) { $('pseudoRando').value = ch.value; $('pseudoRando').dispatchEvent(new Event('change')); $('pseudoRando').dispatchEvent(new Event('input')); }
    if (!C || !U) return dire('Envoi indisponible ici.');
    const titre = V.titre.replace(/[<>`\s]+/g, ' ').trim(); if (titre.length < 2) return dire('Donne un titre à ta vidéo.'); if (C.pseudo().length < 2) return dire('Choisis un pseudo de 2 caractères minimum.');
    const E = $('vEnvoyer'), v = V, champs = [...corps.querySelectorAll('input')]; E.disabled = true; champs.forEach(i => { i.disabled = true; });
    let chemin = null, blob = null;
    try {
      try { if (navigator.wakeLock) verrou = await navigator.wakeLock.request('screen'); } catch (e) {}
      let s = await C.session();
      if (v.fichier) {
        avance('🗜 Compression', 0); blob = await compresser(); if (V !== v) return;
        s = await C.session(); const nom = `${s.id}/${crypto.randomUUID()}.${blob.type === 'video/webm' ? 'webm' : 'mp4'}`; await envoyer(blob, nom, s.jeton); chemin = nom; if (V !== v) { oterFichier(chemin, s); return; }
      }
      dire('⏳ Enregistrement…', '');
      const spot = v.spot.trim(), p = [...POINTS, ...CAT].find(p => p.nom === spot), pos = p || (v.sortie && v.lat != null ? v : null);
      const r = await fetch(U + '/rest/v1/videos?select=id', {method: 'POST', headers: {...C.entetes(s), Prefer: 'return=representation'}, body: JSON.stringify({auteur: s.id, pseudo: C.pseudo(), titre: titre.slice(0, 60), spot: spot.slice(0, 80), lat: pos ? pos.lat : null, lon: pos ? pos.lon : null, sortie: v.sortie, publique: v.publique,
        ...(chemin ? {chemin, duree: Math.round(v.fin - v.debut), taille: blob.size, vignette: v.vignette} : {lien: v.lien})})});
      if (!r.ok) { let m = await r.text(); try { m = JSON.parse(m).message || m; } catch (e) {} if (chemin) await oterFichier(chemin, s); throw new Error(m.slice(0, 140)); }
      const id = (await r.json())[0].id; fermer(true); onglet = 'miennes'; await relire(); voir(id);
    } catch (e) {
      conversion = null; if (V === v) { champs.forEach(i => { i.disabled = false; }); E.disabled = false; $('vBarre').hidden = true; dire('Pas encore postée : ' + e.message + '.'); }
    } finally { requete = null; if (verrou) { verrou.release().catch(() => {}); verrou = null; } }
  }
  const oterFichier = (chemin, s) => fetch(`${U}/storage/v1/object/videos/${chemin}`, {method: 'DELETE', headers: {apikey: DIRECT_VOL.cle, Authorization: 'Bearer ' + s.jeton}});
  function fermer(fini) {
    if (!fini && (conversion || requete) && !confirm('Arrêter l\'envoi de cette vidéo ?')) return;
    V = null; if (conversion) conversion.cancel().catch(() => {}); if (requete && !fini) requete.abort(); conversion = requete = null; F.hidden = true; corps.innerHTML = '';
  }

  // --- la rubrique et le lecteur
  const visible = v => v.publique && !v.masquee, idYT = v => ((v.lien || '').match(/(?:v=|shorts\/|live\/|youtu\.be\/)([A-Za-z0-9_-]{11})/) || [])[1];
  async function relire() {
    if (!U || document.hidden) return;
    try {
      let j = DIRECT_VOL.cle; try { if (localStorage.getItem('sfl_session') && C) j = (await C.session()).jeton; } catch (e) {}
      const r = await fetch(U + '/rest/v1/videos?select=id,auteur,pseudo,titre,spot,lat,lon,sortie,chemin,lien,duree,taille,vignette,publique,masquee,cree&order=cree.desc&limit=100', {headers: {apikey: DIRECT_VOL.cle, Authorization: 'Bearer ' + j}});
      if (!r.ok) return; liste = await r.json(); dessiner(); if (decoActif !== null) ecrireFiche();
    } catch (e) { console.warn('vidéos :', e); }
  }
  const image = v => /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(v.vignette || '') ? v.vignette : idYT(v) ? `https://i.ytimg.com/vi/${idYT(v)}/mqdefault.jpg` : '';
  const carteV = v => `<button class="video" data-id="${echapper(v.id)}"><span class="vImg"${image(v) ? ` style="background-image:url('${image(v)}')"` : ''}>▶${v.duree ? `<em>${mmss(v.duree)}</em>` : ''}</span><span><b>${echapper(v.titre)}</b><small>${v.auteur === moi() ? (v.masquee ? '⚠ masquée' : v.publique ? '🌍 toi' : '🔒 toi') : '👤 ' + echapper(v.pseudo)}${v.spot ? ' · ' + echapper(v.spot) : ''}</small></span></button>`;
  function dessiner() {
    const m = moi(), l = onglet === 'miennes' ? liste.filter(v => v.auteur === m) : liste.filter(visible), envoyees = liste.filter(v => v.auteur === m && v.chemin);
    $('vOnglets').innerHTML = [['toutes', '🌍 Toutes'], ['miennes', '👤 Les miennes']].map(([k, n]) => `<button data-o="${k}" class="${onglet === k ? 'actif' : ''}">${n}</button>`).join('');
    $('vListe').innerHTML = (l.slice(0, 40).map(carteV).join('') || `<div class="petit" style="padding:6px 0">${onglet === 'miennes' ? 'Tu n\'as pas encore posté de vidéo.' : 'Pas encore de vidéo. Poste la première !'}</div>`)
      + (onglet === 'miennes' && envoyees.length ? `<div class="petit">${envoyees.length} / 5 vidéos envoyées · ${Mo(envoyees.reduce((a, v) => a + (v.taille || 0), 0))}</div>` : '');
  }
  async function voir(id) {
    const v = liste.find(x => x.id === id); if (!v) return; if (window.panneauBaisser) window.panneauBaisser();
    const L = $('lecteur'), mien = v.auteur === moi(), y = idYT(v), m = (v.lien || '').match(/vimeo\.com\/(?:video\/)?(\d+)/);
    L.innerHTML = `<div class="lBoite"><div class="feuille-tete"><b style="letter-spacing:0">${echapper(v.titre)}</b><button data-a="fermer" aria-label="Fermer">✕</button></div>
      <div class="lEcran">${y || m ? `<iframe src="${y ? 'https://www.youtube-nocookie.com/embed/' + y + '?rel=0' : 'https://player.vimeo.com/video/' + m[1]}" allow="fullscreen; picture-in-picture; encrypted-media" allowfullscreen title="${echapper(v.titre)}"></iframe>` : v.lien ? '<button data-a="lien" class="sGros oui" style="width:auto;flex:none;margin:auto;padding:14px 22px">▶ Voir la vidéo ↗</button>' : '<span class="petit" style="margin:auto">⏳ Chargement…</span>'}</div>
      <div class="petit" style="margin:7px 0">👤 ${echapper(v.pseudo)}${v.spot ? ' · 📍 ' + echapper(v.spot) : ''} · ${new Date(v.cree).toLocaleDateString('fr-FR', {day: 'numeric', month: 'long', year: 'numeric'})}</div>
      <div class="sBoutons">${v.lat != null ? '<button data-a="carte">📍 Sur la carte</button>' : ''}${v.sortie ? '<button data-a="sortie">🪂 Le tracé</button>' : ''}${mien ? `<button data-a="visible">${v.publique ? '🔒 Rendre privée' : '🌍 Partager'}</button><button data-a="suppr">🗑</button>` : '<button data-a="signaler">⚠ Signaler</button>'}</div></div>`;
    L.dataset.id = id; L.hidden = false; if (!v.chemin) return;
    const ecran = L.querySelector('.lEcran');
    try {
      const j = mien && C ? (await C.session()).jeton : DIRECT_VOL.cle, r = await fetch(`${U}/storage/v1/object/sign/videos/${v.chemin}`, {method: 'POST', headers: {apikey: DIRECT_VOL.cle, Authorization: 'Bearer ' + j, 'Content-Type': 'application/json'}, body: '{"expiresIn":7200}'});
      if (!r.ok) throw 0; const d = await r.json(); if (!ecran.isConnected) return;
      const x = document.createElement('video'); x.controls = x.playsInline = true; x.preload = 'metadata'; if (image(v)) x.poster = image(v); x.src = U + '/storage/v1' + (d.signedURL || d.signedUrl); ecran.replaceChildren(x); x.play().catch(() => {});
    } catch (e) { ecran.innerHTML = '<span class="non" style="margin:auto">Vidéo indisponible pour le moment.</span>'; }
  }
  const fermerLecteur = () => { $('lecteur').hidden = true; $('lecteur').innerHTML = ''; };
  $('lecteur').onclick = async e => {
    if (e.target === $('lecteur')) return fermerLecteur();
    const a = e.target.closest('button')?.dataset.a, v = liste.find(x => x.id === $('lecteur').dataset.id); if (!a) return; if (a === 'fermer' || !v) return fermerLecteur();
    if (a === 'lien') return window.open(v.lien, '_blank', 'noopener,noreferrer');
    if (a === 'carte') { fermerLecteur(); return carte.flyTo({center: [v.lon, v.lat], zoom: 13.5}); }
    if (a === 'sortie') { fermerLecteur(); return window.ouvrirSortie && window.ouvrirSortie(v.sortie); }
    if (a === 'suppr' && !confirm('Supprimer définitivement cette vidéo ?')) return;
    if (a === 'signaler' && !confirm('Signaler cette vidéo (choquante, illégale, volée ou dangereuse) ?')) return;
    try {
      const s = await C.session(), h = C.entetes(s), u = U + '/rest/v1/'; let r;
      if (a === 'suppr') { if (v.chemin) { const o = await oterFichier(v.chemin, s); if (!o.ok && !/not.?found/i.test(await o.text())) throw 0; } r = await fetch(`${u}videos?id=eq.${encodeURIComponent(v.id)}`, {method: 'DELETE', headers: h}); }
      else if (a === 'visible') r = await fetch(`${u}videos?id=eq.${encodeURIComponent(v.id)}`, {method: 'PATCH', headers: h, body: JSON.stringify({publique: !v.publique})});
      else { r = await fetch(u + 'videos_signalements', {method: 'POST', headers: {...h, Prefer: 'return=minimal'}, body: JSON.stringify({video: v.id, membre: s.id})}); if (r.ok || r.status === 409) { alert('Merci, c\'est signalé.'); return fermerLecteur(); } }
      if (!r.ok) throw 0; await relire(); a === 'suppr' ? fermerLecteur() : voir(v.id);
    } catch (x) { alert('Pas enregistré, réessaie plus tard.'); }
  };
  $('vOnglets').onclick = e => { const b = e.target.closest('button'); if (b) { onglet = b.dataset.o; dessiner(); } };
  $('vPoster').onclick = () => ouvrir(); $('vFermer').onclick = () => fermer();
  document.addEventListener('click', e => {
    if (!e.target.closest) return; const v = e.target.closest('button.video'); if (v) return void voir(v.dataset.id);
    if (e.target.closest('[data-poster]')) { const s = window.sortieVue && window.sortieVue(); ouvrir(s ? {sortie: s.id, titre: s.titre, spot: s.spot || '', lat: s.lat, lon: s.lon} : {}); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('lecteur').hidden) fermerLecteur(); });
  window.ouvrirVideo = ouvrir; window.videosDe = id => liste.filter(v => v.sortie === id && (visible(v) || v.auteur === moi())).map(carteV).join('');
  const ficheAvant = ficheHTML;
  ficheHTML = p => { const l = liste.filter(v => v.lat != null && (visible(v) || v.auteur === moi()) && distance([v.lon, v.lat], [p.lon, p.lat]) < 600).slice(0, 4);
    return ficheAvant(p) + (l.length ? `<div style="margin-top:8px"><b style="color:#ffc65c">🎬 Vidéos d'ici</b>${l.map(carteV).join('')}</div>` : ''); };
  dessiner(); setTimeout(relire, 2500); setInterval(relire, 240000);
})();
