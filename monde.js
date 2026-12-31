/* speed4life : spots du monde, balises mondiales, accès et parkings, marche et vol, finesse par voile.
   Se greffe sur carte.html (outils/complement.py). Données : OpenStreetMap (ODbL), ParaglidingEarth (CC BY-SA 3.0), Open-Meteo,
   NOAA et services météo nationaux. */
// le site ne s'affiche que chez lui : pas de copie telle quelle, pas d'incrustation dans un autre site
(() => { let cadre = false; try { cadre = top !== self && top.location.host !== location.host; } catch (e) { cadre = true; }
  if (['padillaw35-droid.github.io', 'localhost', '127.0.0.1', ''].includes(location.hostname) && !cadre) return;
  document.body.innerHTML = '<p style="padding:40px;text-align:center;font-size:20px;color:#fff">Copie non autorisée. Le vrai site : <a target="_top" style="color:#ffb43a" href="https://padillaw35-droid.github.io/speed-for-life/">speed4life</a></p>'; throw new Error('copie non autorisée'); })();
if (DIRECT_VOL) (() => { try { const j = new Date().toDateString(); if (location.hostname !== 'padillaw35-droid.github.io' || localStorage.getItem('sfl_visite') === j) return; localStorage.setItem('sfl_visite', j);
  const appli = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, tel = matchMedia('(pointer: coarse)').matches;
  for (const p of [appli ? 'appli' : 'site', tel ? 'telephone' : 'ordinateur']) fetch(DIRECT_VOL.url + '/rest/v1/rpc/compter_visite', {method: 'POST', headers: {apikey: DIRECT_VOL.cle, Authorization: 'Bearer ' + DIRECT_VOL.cle, 'Content-Type': 'application/json'}, body: JSON.stringify({p})}).catch(() => {}); } catch (e) {} })();
document.getElementById('compteTxt')?.insertAdjacentHTML('afterend', '<div class="petit" style="margin-top:5px">🔒 Ton adresse n\'est jamais montrée aux autres pilotes : seul l\'administrateur du site la voit. Avec un compte, il voit aussi quand tu ouvres l\'application (heure et type d\'appareil, effacés au bout de 2 jours). Le site compte les spots regardés et les boutons utilisés, sans savoir par qui.</div>');
// compteurs anonymes : spots regardés, boutons utilisés (une fois par jour et par appareil), présence sur la carte ; jamais qui
if (DIRECT_VOL && location.hostname === 'padillaw35-droid.github.io') (() => {
  const envoyer = k => fetch(DIRECT_VOL.url + '/rest/v1/rpc/compter_action', {method: 'POST', headers: {apikey: DIRECT_VOL.cle, Authorization: 'Bearer ' + DIRECT_VOL.cle, 'Content-Type': 'application/json'}, body: JSON.stringify({k})}).catch(() => {});
  const jour = new Date().toDateString(); let vus = {}; try { vus = JSON.parse(localStorage.getItem('sfl_vus') || '{}'); } catch (e) {} if (vus.jour !== jour) vus = {jour, l: []};
  const noter = k => { if (vus.l.includes(k) || vus.l.length > 200) return; vus.l.push(k); try { localStorage.setItem('sfl_vus', JSON.stringify(vus)); } catch (e) {} envoyer(k); };
  let dernier = null; setInterval(() => { if (decoActif === null || decoActif === dernier) return; dernier = decoActif; const p = POINTS[dernier]; if (p && p.nom) noter('spot:' + p.nom.replace(/[<>]/g, '').slice(0, 80)); }, 2500);
  const B = {voileGarder: 'voile', ouvrirRecherche: 'recherche', voirFiche: 'fiche', suivreRando: 'suivi', partageRando: 'partage', ajouterSpot: 'ajouter', ajouterSpot2: 'ajouter', ajouterSpot3: 'ajouter'}; if (window.plantage) envoyer('bouton:plantage');
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button, input'); if (!b) return; const f = b.dataset.filtre, o = b.getAttribute('onclick') || ''; if (f) noter('filtre:' + f); else if (B[b.id]) noter('bouton:' + B[b.id]); else if (o.startsWith('marcheEtVol')) noter('bouton:circuit'); else if (o.startsWith('gpxCircuit')) noter('bouton:gpx'); }, true);
  const present = () => { if (!document.hidden) envoyer('present'); }; present(); setInterval(present, 300000);
  // membre connecté à son compte : l'administrateur voit qu'il est en ligne (annoncé dans 👤 Compte) ; sans compte, rien n'est envoyé ici
  const enLigne = async () => { try { if (document.hidden || !window.communaute || !(JSON.parse(localStorage.getItem('sfl_session') || 'null') || {}).email) return; const s = await communaute.session();
    if (s && s.email) await fetch(DIRECT_VOL.url + '/rest/v1/rpc/signaler_presence', {method: 'POST', headers: communaute.entetes(s), body: JSON.stringify({appareil: matchMedia('(pointer: coarse)').matches ? 'telephone' : 'ordinateur'})}); } catch (e) {} };
  setTimeout(enLigne, 3000); setInterval(enLigne, 60000); document.addEventListener('visibilitychange', () => { if (!document.hidden) enLigne(); });
})();
(() => {
  const $ = id => document.getElementById(id), RAD = Math.PI / 180, DIRS8M = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  const deg = o => DIRS8M.indexOf(o) * 45, borne = (x, a, b) => Math.max(a, Math.min(b, x)), kmTxt = m => m < 950 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km';
  const obtenir = async (u, o = {}, delai = 25000) => { const r = await fetch(u, {...o, signal: AbortSignal.timeout(delai)}); if (!r.ok) throw new Error('réponse ' + r.status); return r.json(); };
  const actif = p => decoActif !== null && POINTS[decoActif] === p;

  // ============================================================ 🪂 finesse et vitesse de CHAQUE voile, à partir des données du constructeur
  // Surface, allongement et charge alaire → traînée induite (allongement) + traînée du pilote et des suspentes (elle pèse d'autant plus
  // que la voile est petite) + traînée du profil. Calé sur des finesses publiées : Mac Para Muse 4 = 9 ; mini-voile de 16 m² ≈ 7 à 8 et
  // Ozone Dragonfly 16 ≈ 5 (speedflyingschool.com). Presque aucun fabricant ne publie de finesse pour ses voiles de speed.
  const PUBLIEES = {'Mac Para|Muse 4': 9};
  function profil(v) {                                 // [traînée du profil, portance bras hauts, traînée pilote + suspentes en m²]
    if (v.mini) return [.024, .6, .42];
    if (v.type === 'parapente') { const c = v.classe || 'B';
      return [/CCC/.test(c) ? .015 : /^D/.test(c) ? .0165 : /^C/.test(c) ? .018 : /^A/.test(c) ? .023 : .0205, /^[CD]/.test(c) ? .55 : .58, .5]; }
    if (v.type === 'mini') return [.024, .6, .42];
    if (v.marque === 'Flare') return [v.type === 'hybride' ? .03 : .04, .6, .42];
    if (v.type === 'hybride') return [.059, .6, .42];
    return [.045 + Math.max(0, 3.8 - (v.ar || 3.6)) * .03, .6, .42];
  }
  function polaireVoile(v, t, poids) {                 // [réglage, vitesse km/h au niveau de la mer, finesse]
    const [cp, cl, sp] = profil(v), ar = v.ar || (v.type === 'parapente' ? 5.2 : 3.6), para = v.type === 'parapente';
    const point = (nom, k, plus) => { const c = cl * k; return [nom, 3.6 * Math.sqrt(2 * 9.81 * poids / (1.225 * t * c)), c / (cp + plus + sp / t + c * c / (Math.PI * .9 * ar))]; };
    const l = para ? [point('bras hauts', 1, 0), point('demi-accéléré', .8, .004), point('accéléré', .64, .010)]
      : [point('trims fermés', 1, 0), point('trims au milieu', .74, v.type === 'mini' ? .008 : .013), point('trims ouverts', .55, v.type === 'mini' ? .016 : .03)];
    const pub = PUBLIEES[v.marque + '|' + v.modele]; if (pub) { const r = pub / l[0][2]; l.forEach(x => { x[2] *= r; }); }
    return l.map(([n, V, f]) => [n, Math.round(V), Math.round(f * 10) / 10]);
  }
  estimerVoile = (v, t, poids) => {
    const para = v.type === 'parapente', charge = poids / t, polaire = polaireVoile(v, t, poids);
    return {finesse: polaire[0][2], vitesse: polaire[0][1], polaire, publiee: !!PUBLIEES[v.marque + '|' + v.modele], charge: Math.round(charge * 10) / 10,
      ptv: (v.ptv_par_taille || {})[tailleTxt(t)] || v.ptv, pente: para ? 20 : charge < 7 ? 35 : charge < 9 ? 40 : 45};
  };
  // Finesse par rapport au sol dans une direction : triangle des vitesses (vent de face, de dos ET de travers), air moins dense en altitude,
  // au meilleur des réglages de la voile
  function finesseSol(polaire, vent, vientDe, altitude) {
    const k = Math.pow(1 - 2.25577e-5 * borne(altitude || 0, 0, 7000), -2.128);
    return cap => { let mieux = 0;
      for (const [, V0, f] of polaire) { const V = V0 * k, a = vent == null ? 0 : (cap - (vientDe || 0) - 180) * RAD, w = vent || 0, travers = w * Math.sin(a);
        if (Math.abs(travers) >= V) continue;
        mieux = Math.max(mieux, f * (Math.sqrt(V * V - travers * travers) + w * Math.cos(a)) / V); }
      return Math.max(mieux, .05); };
  }
  const polaireMienne = () => { if (!voile || !voile.polaire) return null; const r = voile.finesse / voile.polaire[0][2]; return voile.polaire.map(([n, V, f]) => [n, V, f * r]); };
  const polaireDe = (f, V) => { if (voile && voile.finesse === f && voile.vitesse === V) return polaireMienne() || [['', V, f]];
    const k = CATEG_FIN.find(k => k.polaire && k.finesse === f && k.vitesse === V); return k ? k.polaire : [['', V || 38, f]]; };
  CATEG_FIN.forEach(k => { if (!k.choisir) return;      // chaque catégorie : le modèle médian de la base, taille du milieu, 85 kg
    const l = VOILES.filter(k.choisir).map(v => estimerVoile(v, v.tailles[Math.floor(v.tailles.length / 2)], 85)).sort((a, b) => a.finesse - b.finesse);
    if (l.length) { const m = l[Math.floor(l.length / 2)]; Object.assign(k, {finesse: m.finesse, vitesse: m.vitesse, polaire: m.polaire}); } });
  $('voileFinesse').max = 14;
  // Tous les parapentes homologués depuis 2015 (voiles.json), et la voile enregistrée sur la page d'accueil ou sur la carte
  let voilesPretes = false;
  const taillesAvant = remplirTailles;
  remplirTailles = () => { taillesAvant(); const v = voileChoisie(); if (v && v.noms) [...selTaille.options].forEach(o => { o.text = `${v.noms[String(+o.value)]} (≈ ${String(+o.value).replace('.', ',')} m²)`; }); };
  function reprendreVoile() {
    let memo = null; try { memo = JSON.parse(localStorage.getItem('sfl_ma_voile') || 'null'); } catch (e) {}
    const v = memo && VOILES.find(x => x.marque === memo.marque && x.modele === memo.modele && (x.type === 'parapente') === (memo.type === 'parapente'));
    if (v) { selType.value = v.type === 'parapente' ? 'parapente' : 'speed'; remplirMarques(); selMarque.value = v.marque; remplirModeles(); selModele.value = v.modele; remplirTailles();
      selTaille.value = v.tailles.reduce((a, b) => Math.abs(b - memo.taille) < Math.abs(a - memo.taille) ? b : a); inPoids.value = memo.poids || 85;
      finesseManuelle = !!memo.finesse; if (memo.finesse) inFinesse.value = memo.finesse; }
    majVoile(finesseManuelle); voilesPretes = true; }
  fetch('voiles.json').then(r => r.ok ? r.json() : Promise.reject(r.status)).then(d => { VOILES.push(...d.plus); const choix = [selMarque.value, selModele.value, selTaille.value]; remplirMarques(); selMarque.value = choix[0]; remplirModeles(); selModele.value = choix[1]; remplirTailles(); selTaille.value = choix[2]; })
    .catch(() => {}).then(reprendreVoile);
  $('voileGarder').addEventListener('click', e => { majVoile(finesseManuelle); const b = e.currentTarget, t = "💾 C'est ma voile"; b.textContent = '✅ Voile enregistrée'; setTimeout(() => { b.textContent = t; }, 2500); });
  const majVoileAvant = majVoile;
  majVoile = (...a) => { majVoileAvant(...a); if (!voile || !voile.polaire) return;
    const e = document.createElement('div'); e.className = 'petit'; e.style.marginTop = '3px';
    e.innerHTML = polaireMienne().map(([n, V, f]) => `${n} <b>${f.toFixed(1).replace('.', ',')}</b> à ${V} km/h`).join(' · ')
      + `<br>${finesseManuelle ? 'Finesse que tu as entrée, appliquée à tous les réglages.' : voile.publiee ? 'Finesse publiée pour ce modèle.' : voileChoisie()?.homologue ? `Homologation officielle (${sur(voileChoisie().homologue)}). Finesse estimée d\'après la classe et la surface : le constructeur n\'en publie pas.` : 'Calculé avec la surface, l\'allongement et la charge du constructeur, qui ne publie pas de finesse pour ce modèle.'}`;
    if (voilesPretes) localStorage.setItem('sfl_ma_voile', JSON.stringify({type: voile.type, marque: voile.marque, modele: voile.modele, taille: voile.taille, poids: voile.poids, finesse: finesseManuelle ? voile.finesse : null}));
    $('voileTxt').insertBefore(e, $('porteeTxt')); zonesCache.clear(); if (carte.getSource('zones-finesse')) { dessinerPuces(); majFinesseVue(); } };
  [selTaille, inPoids].forEach(e => { e.onchange = () => majVoile(); });
  zoneFinesse = async (s, f, V) => {                   // contour atteignable : 36 directions, relief et vent compris
    const cle = `${s.lat.toFixed(4)},${s.lon.toFixed(4)}|${f}|${V}|${s.vent ?? ''}|${s.direction ?? ''}`;
    if (zonesCache.has(cle)) return zonesCache.get(cle);
    const N = 36, K = 24, pol = polaireDe(f, V), alt0 = await altitudeDepart(s), bas = (s.denivele ? alt0 - s.denivele - 400 : 250), dMax = borne((alt0 - Math.max(-50, bas)) * f * 1.3, 1500, 25000), pas = dMax / K, pts = [];
    for (let r = 0; r < N; r++) for (let k = 1; k <= K; k++) pts.push(decaler(s.lon, s.lat, r * 360 / N, k * pas));
    const sol = await altitudes(pts, 11), fe = finesseSol(pol, s.vent, s.direction, alt0), contour = [];
    for (let r = 0; r < N; r++) { const cap = r * 360 / N, fx = fe(cap); let atteint = 0;
      for (let k = 1; k <= K; k++) { const d = k * pas, z = sol[r * K + k - 1]; if (z == null) continue;
        if (alt0 - d / fx < z + MARGE * Math.min(1, d / 1000)) break; atteint = d; }
      contour.push(decaler(s.lon, s.lat, cap, Math.max(atteint, 80))); }
    contour.push(contour[0]); contour.maxi = Math.max(...contour.map(c => distance([s.lon, s.lat], c)));
    if (sol.some(z => z != null)) zonesCache.set(cle, contour); return contour;
  };
  const capVers = (a, b) => { const y = Math.sin((b[0] - a[0]) * RAD) * Math.cos(b[1] * RAD), x = Math.cos(a[1] * RAD) * Math.sin(b[1] * RAD) - Math.sin(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.cos((b[0] - a[0]) * RAD);
    return (Math.atan2(y, x) / RAD + 360) % 360; };
  portee = async p => {                                // la zone de TA voile depuis le déco choisi, et les posés atteints
    if (p.vent == null) { if (p.monde) chargerMeteo(p); else if (Date.now() - ventDemande > 60000) { ventDemande = Date.now(); cielLu = 0; meteoDirect(); } return; }
    const n = ++calculPortee, src = carte.getSource('portee'), txt = t => { const e = $('porteeTxt'); if (e) e.innerHTML = t; };
    if (!voile || !p.altitude || !src) return;
    txt('Calcul de la portée sur le relief…');
    let alt, alt0; try { [alt, alt0] = await Promise.all([reliefAutour(p), altitudeDepart(p)]); } catch (e) { txt('Relief indisponible (hors ligne ?)'); return; }
    if (n !== calculPortee) return;
    const fe = finesseSol(polaireMienne() || [['', voile.vitesse, voile.finesse]], p.vent, p.direction, alt0), portees = [], contour = [];
    for (let r = 0; r < RAYONS; r++) { const cap = r * 360 / RAYONS, f = fe(cap); let atteint = 0;
      for (let k = 1; k <= ECHANTILLONS; k++) { const d = k * PAS_M, sol = alt[r * ECHANTILLONS + k - 1]; if (sol == null) continue;
        if (alt0 - d / f < sol + MARGE * Math.min(1, d / 1000)) break; atteint = d; }
      portees.push(atteint); contour.push(decaler(p.lon, p.lat, cap, Math.max(atteint, 60))); }
    contour.push(contour[0]);
    src.setData({type: 'FeatureCollection', features: [{type: 'Feature', properties: {}, geometry: {type: 'Polygon', coordinates: [contour]}}]});
    const poses = LIGNES.filter(l => Math.abs(l.de[0] - p.lon) < 1e-6 && Math.abs(l.de[1] - p.lat) < 1e-6).map(l => { const d = distance([p.lon, p.lat], [l.lon, l.lat]), cap = capVers([p.lon, p.lat], [l.lon, l.lat]),
      arrivee = Math.round(alt0 - d / fe(cap) - (l.altitude || 0)); return {nom: l.nom, ok: d <= portees[Math.round(cap / (360 / RAYONS)) % RAYONS] + PAS_M && arrivee > 0, arrivee, besoin: d / Math.max(1, alt0 - (l.altitude || 0))}; });
    const maxi = Math.max(...portees), sens = portees.indexOf(maxi) * 360 / RAYONS;
    txt(`<div class="ligne">🟢 Portée depuis ${sur(p.court)} avec ta ${sur(voile.modele)} : jusqu'à <b>${(maxi / 1000).toFixed(1).replace('.', ',')} km</b> vers le ${dir8(sens)} (vent ${p.vent} km/h du ${dir8(p.direction)} compris)</div>`
      + (poses.length ? '<div class="ligne">' + poses.map(x => `<span class="${x.ok ? 'ok' : 'non'}">${x.ok ? '✔' : '✘'} ${sur(x.nom)} : ${x.ok ? `arrivée avec ${x.arrivee} m de marge` : x.besoin < voile.finesse * .95 ? 'relief ou vent contraire sur le trajet' : `il faut une finesse de ${x.besoin.toFixed(1).replace('.', ',')} sans vent`}</span>`).join('<br>') + '</div>' : '')
      + (p.pente ? `<div class="ligne">${p.pente >= voile.pente ? `<span class="ok">pente ${p.pente} % : adaptée</span>` : `<span class="juste">pente ${p.pente} % : juste pour ${voile.charge} kg/m²</span>`}</div>` : ''));
  };
  majVoile(finesseManuelle);

  // ============================================================ 📡 balises du monde
  let monde = [], reseauxMonde = [];
  const loinDeFrance = () => { const c = carte.getCenter(); return !dansRegions(c.lat, c.lng); };
  const dansVue = () => { if (carte.getZoom() < 7.5) return () => false; const b = carte.getBounds(), h = (b.getNorth() - b.getSouth()) / 3, l = (b.getEast() - b.getWest()) / 3, s = b.getSouth() - h, n = b.getNorth() + h, o = b.getWest() - l, e = b.getEast() + l;
    return (la, lo) => la > s && la < n && lo > o && lo < e; };
  const enObjet = x => ({nom: x[0], reseau: (reseauxMonde[x[1]] || '').replace('aéroport', 'aérodrome'), lat: x[2], lon: x[3], altitude: x[4], vent: x[5], rafales: x[6], direction: x[7], date: new Date(x[8] * 60000).toISOString()});
  const reunirAvant = reunirBalises;
  reunirBalises = listes => { const ici = reunirAvant(listes), vue = dansVue(), vus = new Set(ici.map(b => b.lat.toFixed(2) + b.lon.toFixed(2))), limite = Date.now() - 5400e3;
    for (const b of [...listes.flat(), ...monde.map(enObjet)]) { const t = Date.parse(b.date), cle = Number.isFinite(b.lat) && Number.isFinite(b.lon) ? b.lat.toFixed(2) + b.lon.toFixed(2) : '';
      if (!cle || vus.has(cle) || !Number.isFinite(+b.vent) || !(t > limite) || t > Date.now() + 600e3 || dansRegions(b.lat, b.lon) || !vue(b.lat, b.lon)) continue;
      vus.add(cle); ici.push({...b, vent: Math.round(b.vent), rafales: Math.round(Math.max(b.rafales ?? 0, b.vent)), direction: b.direction == null ? null : Math.round(b.direction) % 360}); }
    return ici; };
  Object.assign(RESEAUX, {'geosphere.at': 'GeoSphere Autriche', 'slf.ch': 'SLF (neige, Suisse)', 'zamg.ac.at': 'GeoSphere Autriche', 'borntofly.info': 'Born to Fly', 'meteo.st': 'Météo', 'kachelmannwetter.com': 'Kachelmann', 'metar.noaa.gov': 'aéroport'});
  const winds = lireWindsMobi;
  lireWindsMobi = async () => {                        // les deux zones françaises, plus la vue quand on regarde ailleurs
    const l = [winds()];
    if (loinDeFrance() && carte.getZoom() >= 7.5) { const b = carte.getBounds();
      l.push(lireJSON(`https://winds.mobi/api/2.3/stations/?limit=500&within-pt1-lat=${b.getNorth().toFixed(3)}&within-pt1-lon=${b.getEast().toFixed(3)}&within-pt2-lat=${b.getSouth().toFixed(3)}&within-pt2-lon=${b.getWest().toFixed(3)}`)
        .then(s => s.filter(s => s.status !== 'red' && s.last && s.last['w-avg'] != null && s.last._id && s.loc).map(s => ({nom: String(s.short || s.name || 'balise'), reseau: RESEAUX[s['pv-name']] || String(s['pv-name'] || ''),
          lat: s.loc.coordinates[1], lon: s.loc.coordinates[0], altitude: s.alt ?? null, vent: s.last['w-avg'], rafales: s.last['w-max'], direction: s.last['w-dir'], date: new Date(s.last._id * 1000).toISOString()})))); }
    const r = await Promise.allSettled(l), ok = r.filter(x => x.status === 'fulfilled'); if (!ok.length) throw r[0].reason; return ok.flatMap(x => x.value); };
  async function lireMonde() {
    if (document.hidden && monde.length) return;
    try { const d = await obtenir('balises-monde.json?' + Math.floor(Date.now() / 300000)); reseauxMonde = d.reseaux; monde = d.b; dessinerMonde(); if (loinDeFrance()) balises(); compter(); } catch (e) { console.log('balises du monde :', e.message); }
  }
  function dessinerMonde() { const src = carte.getSource('balises-monde'); if (!src) return; const limite = Date.now() / 60000 - 90;
    src.setData({type: 'FeatureCollection', features: monde.filter(x => x[8] > limite && !dansRegions(x[2], x[3])).map(x => ({type: 'Feature', geometry: {type: 'Point', coordinates: [x[3], x[2]]}, properties: {c: couleurVent(x[5]), v: x[5],
      t: `📡 <b>${sur(x[0])}</b> <small>${sur(reseauxMonde[x[1]] || '')}${x[4] != null ? ', ' + x[4] + ' m' : ''}</small><br>${x[5]} km/h${x[7] == null ? '' : ' du ' + dir8(x[7])}, rafales ${x[6]}`}}))}); }
  let vueLue = 0; carte.on('moveend', () => { clearTimeout(vueLue); if (loinDeFrance() && carte.getZoom() >= 7.5) vueLue = setTimeout(balises, 1500); });
  const compterAvant = compter;
  compter = () => { const ailleurs = CAT.reduce((n, s, i) => n + (s.monde && !promus.has(i) ? 1 : 0), 0); nbAffiches -= ailleurs; compterAvant(); nbAffiches += ailleurs; if (nbMonde) $('compte').innerHTML += `<br>🌍 ${nbMonde.toLocaleString('fr-FR')} décos dans le monde (${nbPays} pays)${monde.length ? ` · ${monde.length.toLocaleString('fr-FR')} stations de vent hors de France` : ''}`; };
  const prochesBalises = p => { const l = [...toutesBalises, ...monde.filter(x => Math.abs(x[2] - p.lat) < .8).map(enObjet)], vus = new Set();
    return l.map(b => ({b, d: distance([p.lon, p.lat], [b.lon, b.lat])})).filter(x => x.d < 60000 && Date.now() - Date.parse(x.b.date) < 5400e3).sort((a, b) => a.d - b.d)
      .filter(x => { const c = x.b.lat.toFixed(2) + x.b.lon.toFixed(2); if (vus.has(c)) return false; vus.add(c); return true; }).slice(0, 3); };

  // ============================================================ 🌍 spots du monde
  let nbMonde = 0, nbPays = 0; const pays = {};
  async function chargerMonde() {
    let d; try { d = await obtenir('monde/index.json?' + new Date().toISOString().slice(0, 10), {}, 60000); } catch (e) { console.log('spots du monde :', e.message); return; }
    const noms = new Set([...CAT, ...POINTS].map(s => s.nom)), debut = CAT.length, compte = {};
    for (const [id, nom, lat, lon, altitude, o, deduite, pente, denivele, cite, officiel, k] of d.spots) {
      const [code, zone] = d.pays[k]; let n = nom; if (noms.has(n)) n = `${nom} (${zone})`; for (let i = 2; noms.has(n); i++) n = `${nom} (${zone}, ${i})`; noms.add(n);
      const z = code === 'fr' ? 'France, autres massifs' : zone; compte[z] = (compte[z] || 0) + 1;
      CAT.push({monde: id, pays: code, nom: n, lat, lon, altitude, zone: z, commune: '', orientations: DIRS8M.filter((x, i) => o >> i & 1), deduite: !!deduite, pente, denivele, cite: !!cite, speed: true, officiel: !!officiel, notes: '', site: '',
        atterrissages: [], score: null, vent: null, direction: null, rafales: null, source: '', raisons: [], jours: []}); }
    nbMonde = CAT.length - debut; nbPays = Object.keys(compte).length;
    const groupe = document.createElement('optgroup'); groupe.label = '🌍 Monde';
    Object.entries(compte).sort((a, b) => a[0].localeCompare(b[0], 'fr')).forEach(([z, n]) => groupe.appendChild(new Option(`${z} (${n})`, z))); $('massif').appendChild(groupe);
    dessinerCatalogue();
    for (let i = debut; i < CAT.length; i += 400) { await new Promise(r => setTimeout(r, 20)); for (let j = i; j < Math.min(CAT.length, i + 400); j++) if (CAT[j].monde) window.rechercheAjouter(j); }
    ouvrirLien();
  }
  const detailPays = c => pays[c] = pays[c] || obtenir(`monde/${c}.json`).catch(e => { delete pays[c]; throw e; });
  async function completer(s) {
    if (s.complet) return; const d = (await detailPays(s.pays))[s.monde] || {}; s.complet = true;
    Object.assign(s, {commune: sur(d.c || ''), notes: sur(d.n || ''), aller: sur(d.a || ''), site: d.s || '', lien: d.l || '', pk: d.k || null, origine: d.r || '',
      atterrissages: (d.p || []).map(([nom, lat, lon, altitude, source]) => ({nom: sur(nom), lat, lon, altitude, source}))});
  }
  const choisirCatalogueAvant = choisirCatalogue;
  choisirCatalogue = async i => { const s = CAT[i]; if (s && s.monde && !s.complet) { fiche.textContent = 'Chargement de ' + s.nom + '…'; try { await completer(s); } catch (e) { console.log('détails du spot :', e.message); } }
    choisirCatalogueAvant(i); if (s && s.monde) history.replaceState(null, '', '#spot=' + encodeURIComponent(s.monde)); };
  function ouvrirLien() { const m = location.hash.match(/^#spot=([\w%-]+)$/), i = m ? CAT.findIndex(s => s.monde === decodeURIComponent(m[1])) : -1; if (i >= 0) return choisirCatalogue(i);
    const n = location.hash.match(/^#nom=(.+)$/); if (!n) return; let nom = ''; try { nom = decodeURIComponent(n[1]); } catch (e) { return; } const k = POINTS.findIndex(p => p.nom === nom), j = CAT.findIndex(s => s.nom === nom); if (k >= 0) choisir(k); else if (j >= 0) choisirCatalogue(j); }
  const choisirAvant = choisir;
  choisir = (i, ...a) => { choisirAvant(i, ...a); const p = POINTS[i]; fondAdapte(p); if (p.monde) chargerMeteo(p); chargerTerrain(p); };

  // Le plan IGN s'arrête aux frontières : ailleurs, la carte passe seule sur le fond topographique, et y revient en France
  let modeFrance = null;
  const FRANCE = [[2.5, 51.15], [4.3, 50.05], [6.2, 49.6], [8.3, 49.1], [7.65, 47.55], [7, 47.3], [6.1, 46.4], [6.85, 46.45], [7.1, 45.9], [7.2, 45.4], [6.7, 45.05], [7.1, 44.3], [7.75, 44.2], [7.55, 43.7], [6, 42.8], [3.3, 42.38], [1.7, 42.4], [.7, 42.65], [-1.5, 42.95], [-2, 43.4], [-1.5, 44.6], [-5.3, 47.7], [-5.3, 48.9], [-1.9, 49.9], [1.4, 50.4]];
  const enFrance = (la, lo) => { if (lo > 8.4 && lo < 9.7 && la > 41.2 && la < 43.2) return true; let d = false; for (let i = 0, j = FRANCE.length - 1; i < FRANCE.length; j = i++) { const [x, y] = FRANCE[i], [u, v] = FRANCE[j]; if (y > la !== v > la && lo < (u - x) * (la - y) / (v - y) + x) d = !d; } return d; };
  function fondAdapte(p) { const c = p || {lat: carte.getCenter().lat, lon: carte.getCenter().lng}, dehors = p && p.pays ? p.pays !== 'fr' : !enFrance(c.lat, c.lon), garde = localStorage.getItem('sfl_mode');
    if (dehors && ['relief', 'plan', 'estompage'].includes(mode)) { modeFrance = mode; choisirMode(mode === 'plan' ? 'gps' : 'topo', false); }
    else if (!dehors && modeFrance && !(p === undefined && decoActif !== null && POINTS[decoActif].pays && POINTS[decoActif].pays !== 'fr' && carte.getBounds().contains([POINTS[decoActif].lon, POINTS[decoActif].lat]))) { const m = modeFrance; modeFrance = null; choisirMode(m, false); return; }
    else return; if (garde) localStorage.setItem('sfl_mode', garde); }
  carte.on('moveend', () => { if (carte.getZoom() > 8) fondAdapte(); });

  // ============================================================ 🌬 météo de chaque spot du monde (Open-Meteo) et note expliquée
  // Note sur 100, règle volontairement simple : vent, rafales, sens du vent par rapport au déco, pluie, orage, plafond, jour ou nuit.
  function noter(o, h) {
    if (!h.jour) return [0, ['nuit']]; let n = 100; const r = [], v = h.vent, g = Math.max(h.rafales, v);
    if (v > 15) { n -= (v - 15) * 4; if (v > 20) r.push(`vent fort (${Math.round(v)} km/h)`); }
    if (g > 25) { n -= (g - 25) * 4; r.push(`rafales à ${Math.round(g)} km/h`); } else if (g - v > 15) { n -= 15; r.push('vent irrégulier'); }
    if (o.length && v > 5) { const e = Math.min(...o.map(x => Math.abs((h.dir - deg(x) + 540) % 360 - 180)));
      if (e > 100) { n -= 25 + v * 3; r.push('vent arrière au déco'); } else if (e > 55) { n -= 10 + v * 1.5; r.push('vent de travers au déco'); } }
    if (h.pluie > .1) { n = Math.min(n, 10); r.push('pluie ou neige'); }
    if (h.cape > 800) { n -= 25; r.push('risque d\'orage'); }
    if (h.nuages > 80) { n -= 15; r.push('nuages bas'); }
    return [Math.round(borne(n, 0, 100)), r];
  }
  window.noteMonde = p => { if (!p.meteoA || Date.now() - p.meteoA > 3 * 3600e3) return null; if (!jourNotes) return p.score; const j = (p.jours || []).find(x => x[0] === jourNotes); return j ? j[1] : null; };
  const HEURES = 'wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,cape,cloud_cover_low,is_day,temperature_2m,snowfall,snow_depth,freezing_level_height,shortwave_radiation,boundary_layer_height';
  function appliquer(p, d) {
    const h = d.hourly, lire = i => ({vent: h.wind_speed_10m[i], dir: h.wind_direction_10m[i], rafales: h.wind_gusts_10m[i] ?? 0, pluie: h.precipitation[i] ?? 0, cape: h.cape ? h.cape[i] ?? 0 : 0, nuages: h.cloud_cover_low ? h.cloud_cover_low[i] ?? 0 : 0, jour: h.is_day[i]});
    const c = d.current; if (!c || c.wind_speed_10m == null) return; const ici = Math.max(0, h.time.findIndex(t => t.slice(0, 13) === c.time.slice(0, 13))), parJour = {};
    h.time.forEach((t, i) => { if (h.wind_speed_10m[i] == null) return; const x = lire(i); if (x.jour) (parJour[t.slice(0, 10)] = parJour[t.slice(0, 10)] || []).push([+t.slice(11, 13), noter(p.orientations, x)[0], Math.round(x.vent)]); });
    const jours = Object.entries(parJour).map(([j, l]) => { let k = 0; l.forEach((x, i) => { if (x[1] > l[k][1]) k = i; }); const top = l[k][1]; let a = k, b = k;
      while (a > 0 && l[a - 1][1] >= top - 10) a--; while (b < l.length - 1 && l[b + 1][1] >= top - 10) b++; return [j, top, top >= 30 ? `${l[a][0]}h-${l[b][0] + 1}h` : '', l[k][2]]; });
    const x = {...lire(ici), vent: c.wind_speed_10m, dir: c.wind_direction_10m, rafales: c.wind_gusts_10m ?? 0, pluie: c.precipitation ?? 0, jour: c.is_day}, brut = {vent: Math.round(x.vent), direction: Math.round(x.dir), rafales: Math.round(Math.max(x.rafales, x.vent)), source: 'meilleur modèle local, Open-Meteo'};
    const m = fusionBalises(p, brut) || brut, [score, raisons] = noter(p.orientations, {...x, vent: m.vent, dir: m.direction, rafales: m.rafales});
    const heures = {t0: Math.round((Date.parse(h.time[0] + 'Z') / 1000 - d.utc_offset_seconds) / 3600), alt: d.elevation, v: h.wind_speed_10m, d: h.wind_direction_10m, neige: h.snow_depth, chute: h.snowfall, iso0: h.freezing_level_height, soleil: h.shortwave_radiation, couche: h.boundary_layer_height, temp: h.temperature_2m};
    return {...m, score, raisons, jours, heures, meteoA: Date.now(), heureLocale: c.time.slice(11), fuseau: d.timezone_abbreviation, ciel: {temp: c.temperature_2m, pluie: c.precipitation, cape: x.cape, nuages: x.nuages}};
  }
  const jumeau = p => p.monde && CAT.find(s => s.monde === p.monde);
  const demander = (l, plus = '') => obtenir(`https://api.open-meteo.com/v1/forecast?timezone=auto&latitude=${l.map(p => p.lat).join(',')}&longitude=${l.map(p => p.lon).join(',')}&elevation=${l.map(p => p.altitude ?? 'nan').join(',')}${plus}`).then(d => [].concat(d));
  const enCoursMeteo = new Set();
  async function chargerMeteo(p) {
    if (p.meteoA && Date.now() - p.meteoA < 900e3 && p.modeles || enCoursMeteo.has(p.monde)) return; enCoursMeteo.add(p.monde);
    try {
      const [[d], m, haut] = await Promise.all([demander([p], `&forecast_days=12&hourly=${HEURES}&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,temperature_2m,is_day`),
        demander([p], '&models=ecmwf_ifs025,icon_seamless,gfs_seamless&forecast_hours=1&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m').catch(() => null),
        demander([p], '&forecast_days=12&hourly=' + [850, 800, 700].map(n => `wind_speed_${n}hPa,wind_direction_${n}hPa`).join(',')).catch(() => null)]);
      const r = appliquer(p, d); if (!r) throw new Error('prévision vide'); if (haut) r.heures.haut = haut[0].hourly;
      if (m) { r.modeles = {}; [['ecmwf_ifs025', 'ECMWF'], ['icon_seamless', 'ICON'], ['gfs_seamless', 'GFS']].forEach(([c, n]) => { const h = m[0].hourly, v = h['wind_speed_10m_' + c]; if (v && v[0] != null) r.modeles[n] = [v[0], h['wind_direction_10m_' + c][0], h['wind_gusts_10m_' + c]?.[0] ?? v[0]]; }); }
      Object.assign(p, r); const s = jumeau(p); if (s) Object.assign(s, r); p.explication = expliquer(p);
      const k = POINTS.indexOf(p); if (k >= 0) majMarqueurDeco(k); if (actif(p)) { ecrireFiche(); portee(p); } rafraichirVents();
    } catch (e) { p.meteoErreur = e.message; if (actif(p)) ecrireFiche(); } finally { enCoursMeteo.delete(p.monde); }
  }
  let lots = 0, attenteLot = 0;                        // les spots visibles reçoivent leur note, par paquets, sans dépasser le quota gratuit
  async function meteoVue() {
    if (!nbMonde || document.hidden || carte.getZoom() < 8.4 || lots > 25) return; const b = carte.getBounds(), c = carte.getCenter();
    const l = CAT.filter((s, i) => s.monde && !promus.has(i) && b.contains([s.lon, s.lat]) && !(s.meteoA && Date.now() - s.meteoA < 3600e3)).sort((x, y) => Math.hypot(x.lon - c.lng, x.lat - c.lat) - Math.hypot(y.lon - c.lng, y.lat - c.lat)).slice(0, 25);
    if (!l.length) return; lots++;
    try { (await demander(l, `&forecast_days=5&hourly=${HEURES}&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,temperature_2m,is_day`)).forEach((d, i) => { const r = appliquer(l[i], d); if (r) Object.assign(l[i], r); });
      dessinerCatalogue(); majFinesseVue(); rafraichirVents(); clearTimeout(attenteLot); attenteLot = setTimeout(meteoVue, 2500); } catch (e) { console.log('météo des spots de la vue :', e.message); }
  }
  carte.on('moveend', () => { clearTimeout(attenteLot); attenteLot = setTimeout(meteoVue, 1800); });
  setInterval(() => { if (decoActif !== null && POINTS[decoActif].monde && !document.hidden) chargerMeteo(POINTS[decoActif]); }, 300000);

  // ============================================================ 🅿 terrain : parkings, sentiers, remontées, câbles, refuges (OpenStreetMap)
  const terrains = new Map(); let fileTerrain = Promise.resolve();
  const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
  async function overpass(q) { let e; for (const u of OVERPASS) try { return (await obtenir(u, {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: 'data=' + encodeURIComponent(q)}, 45000)).elements; } catch (x) { e = x; } throw e; }
  function chargerTerrain(p) {
    const cle = p.lat.toFixed(4) + ',' + p.lon.toFixed(4); p.cleTerrain = cle; if (terrains.has(cle)) { const t = terrains.get(cle); if (t.pret) { p.terrain = t; if (actif(p)) ecrireFiche(); } return; }
    const t = {pret: false}; terrains.set(cle, t);
    fileTerrain = fileTerrain.then(async () => { if (!actif(p)) { terrains.delete(cle); return; } try { await lireTerrain(p, t); t.pret = true; p.terrain = t; tracesSentiers(p, t); } catch (e) { terrains.delete(cle); p.terrainErreur = true; console.log('terrain :', e.message); } if (actif(p)) { ecrireFiche(); surligner(decoActif); } });
  }
  // Accès préparé chaque semaine par le site (outils/acces_monde.py) : fiche immédiate, sans dépendre des serveurs Overpass
  const accesFichiers = {};
  async function accesPrepare(p) {
    const f = p.monde ? p.pays : 'ici', cle = p.monde || p.lat.toFixed(4) + ',' + p.lon.toFixed(4);
    try { const d = (await (accesFichiers[f] = accesFichiers[f] || obtenir(`monde/acces-${f}.json?${new Date().toISOString().slice(0, 10)}`)))[cle]; if (!d) return null;
      const pt = ([lat, lon], tags) => ({type: 'node', lat, lon, tags}), tr = ([id, , , c], tags) => ({type: 'way', id, tags, geometry: c.map(([lon, lat]) => ({lat, lon}))});
      return [...(d.p || []).map(x => pt(x, {amenity: 'parking', name: x[2], fee: ['no', 'yes', ''][x[3]], capacity: x[4]})), ...(d.a || []).map(x => pt(x, x[2] === 'shelter' ? {amenity: 'shelter', name: x[3]} : {tourism: x[2], name: x[3]})),
        ...Array.from({length: d.s || 0}, () => ({type: 'node', tags: {natural: 'spring'}})), ...(d.r || []).map(x => ({type: 'relation', tags: {ref: x[0], name: x[1], network: x[2] ? 'nwn' : 'lwn'}})), ...(d.l || []).map(x => tr(x, {aerialway: x[1], name: x[2]})),
        ...(d.o || []).map(x => tr(x, x[1] === 'cable' ? {aerialway: 'goods'} : {power: x[1] === 'ht' ? 'line' : 'minor_line', voltage: x[2]})), ...(d.m || []).map(x => pt(x, x[2] === 'eolienne' ? {'generator:source': 'wind', height: x[3]} : {man_made: 'mast', height: x[3]}))];
    } catch (e) { delete accesFichiers[f]; return null; }
  }
  async function tracesSentiers(p, t) {                // le dessin des sentiers balisés arrive ensuite, quand Overpass répond
    if (!p.monde || !t.sentiers.length || t.sentiers.some(s => s.lignes.length)) return; const d = .02;
    try { const e = await overpass(`[out:json][timeout:30];relation[route~"^(hiking|foot)$"](around:1200,${p.lat},${p.lon});out geom(${p.lat - d},${p.lon - d * 1.4},${p.lat + d},${p.lon + d * 1.4});`);
      await poserSentiers(e.map(x => ({ref: sur(x.tags.ref || ''), nom: sur(x.tags.name || x.tags.ref || 'sentier'), type: /^[in]wn$/.test(x.tags.network) ? 'GR' : 'PR', lignes: (x.members || []).filter(m => m.geometry).map(m => m.geometry.filter(Boolean).map(q => [q.lon, q.lat])).filter(l => l.length > 1)})));
    } catch (e) { console.log('dessin des sentiers :', e.message); } }
  async function lireTerrain(p, t) {
    const a = r => `(around:${r},${p.lat},${p.lon})`, d = .02, bb = `${p.lat - d},${p.lon - d * 1.4},${p.lat + d},${p.lon + d * 1.4}`;
    const pret = await accesPrepare(p), e = pret || await overpass(`[out:json][timeout:40];(nwr[amenity=parking][access!~"^(private|no|customers)$"]${a(5000)};nwr[tourism~"^(alpine_hut|wilderness_hut|camp_site)$"]${a(5000)};nwr[amenity=shelter][shelter_type!~"public_transport|picnic_shelter|sun_shelter"]${a(5000)};node[natural=spring]${a(1500)};);out center tags qt 260;`
      + (p.monde ? `way[aerialway~"^(cable_car|gondola|mixed_lift|chair_lift|drag_lift|t-bar|platter|j-bar)$"]${a(3500)}->.l;.l out geom tags;(way[power~"^(line|minor_line|cable)$"][location!~"underground"]${a(1500)};way[aerialway~"^(goods|zip_line)$"]${a(1500)};way[communication=line]${a(1500)};)->.o;.o out geom tags 150;node[man_made~"^(mast|tower|communications_tower)$"]${a(1500)};out tags center 40;node["generator:source"=wind]${a(1500)};out tags center 40;relation[route~"^(hiking|foot)$"]${a(1200)}->.r;.r out geom(${bb});` : ''));
    const lieu = x => ({lat: x.lat ?? x.center?.lat, lon: x.lon ?? x.center?.lon}), D = x => distance([p.lon, p.lat], [x.lon, x.lat]);
    t.parkings = []; t.abris = []; t.sources = 0; const lignes = []; t.sentiers = [];
    for (const x of e) { const g = x.tags || {}, l = lieu(x), nom = sur(g.name || '');
      if (g.amenity === 'parking' && l.lat) t.parkings.push({...l, nom, prix: g.fee === 'yes' ? 'payant' : g.fee === 'no' ? 'gratuit' : '', places: sur(g.capacity || ''), d: D(l)});
      else if ((g.tourism || g.amenity === 'shelter') && l.lat) t.abris.push({...l, genre: {alpine_hut: 'refuge', wilderness_hut: 'cabane', camp_site: 'camping'}[g.tourism] || 'abri', nom, d: D(l)});
      else if (g.natural === 'spring') t.sources++;
      else if (x.type === 'relation') { t.sentiers.push({ref: sur(g.ref || ''), nom: nom || sur(g.ref || 'sentier'), type: /^[in]wn$/.test(g.network) ? 'GR' : 'PR', lignes: (x.members || []).filter(m => m.geometry).map(m => m.geometry.filter(Boolean).map(q => [q.lon, q.lat])).filter(l => l.length > 1)}); }
      else if (x.geometry) lignes.push([x, x.geometry.filter(Boolean).map(q => [q.lon, q.lat])]);
      else if (l.lat && p.monde) OBST.points.push({t: g['generator:source'] ? 'eolienne' : 'mat', h: g.height ? sur(g.height) : null, ...l}); }
    t.parkings.sort((x, y) => x.d - y.d); t.abris.sort((x, y) => x.d - y.d);
    const altAbris = await altitudes(t.abris.slice(0, 5).map(x => [x.lon, x.lat])); altAbris.forEach((z, i) => { t.abris[i].alt = z == null ? null : Math.round(z); });
    if (p.monde) { await poserLignes(p, lignes); await poserSentiers(t.sentiers.filter(s => s.lignes.length)); }
    if (!p.acces) await trouverAcces(p, t);
  }
  const LIFTS = {cable_car: 'téléphérique', gondola: 'télécabine', mixed_lift: 'télémix', chair_lift: 'télésiège'};
  async function poserLignes(p, lignes) {
    let change = false;
    for (const [x, c] of lignes) { const g = x.tags; if (c.length < 2 || OBST.lignes.some(l => l.id === x.id) || CATALOGUE.remontees.some(r => r.id === x.id && r.decos.some(d => d[0] === p.nom))) continue;
      const lift = g.aerialway && !/goods|zip_line/.test(g.aerialway); change = true;
      if (lift) { const [a, b] = await altitudes([c[0], c[c.length - 1]]), haut = b >= a ? c[c.length - 1] : c[0], dz = Math.round(p.altitude - Math.max(a, b)), d = distance([p.lon, p.lat], haut) / 1000, ligneD = [p.nom, Math.round(d * 10) / 10, dz], deja = CATALOGUE.remontees.find(r => r.id === x.id);
        if (deja) deja.decos.push(ligneD); else CATALOGUE.remontees.push({id: x.id, nom: sur(g.name || g.ref || 'Remontée'), type: LIFTS[g.aerialway] || 'téléski', station: '', bas: Math.round(Math.min(a, b)), haut: Math.round(Math.max(a, b)), trace: c, decos: [ligneD], site: ''}); }
      if (g.power || g.communication || /goods|zip_line/.test(g.aerialway || '') || lift) OBST.lignes.push({id: x.id, t: g.power === 'line' ? 'ht' : g.power ? 'bt' : g.communication ? 'tel' : 'cable', v: sur(g.voltage || ''), nom: sur(g.name || (lift ? 'Câble de remontée' : '')), h: null, c}); }
    if (!OBST.cases) OBST.cases = 1; if (!change) return; const F = (geometry, properties) => ({type: 'Feature', properties, geometry});
    carte.getSource('lifts')?.setData({type: 'FeatureCollection', features: CATALOGUE.remontees.map((r, i) => F({type: 'LineString', coordinates: r.trace}, {i, nom: `lift|🚡 ${barre(r.nom)}|${r.haut} m`}))});
    carte.getSource('obstacles')?.setData({type: 'FeatureCollection', features: OBST.lignes.filter(l => l.c.length > 1).map(l => F({type: 'LineString', coordinates: l.c}, {t: l.t, v: l.v, nom: l.nom, h: l.h ?? ''}))});
    carte.getSource('obstacles-points')?.setData({type: 'FeatureCollection', features: OBST.points.map(q => F({type: 'Point', coordinates: [q.lon, q.lat]}, {t: q.t, h: q.h ?? ''}))});
  }
  async function poserSentiers(l) { if (!l.length) return; l.forEach(s => { if (!CATALOGUE.sentiers.some(x => x.nom === s.nom && x.ref === s.ref && x.lignes[0]?.[0]?.[0] === s.lignes[0]?.[0]?.[0])) CATALOGUE.sentiers.push(s); });
    carte.getSource('gr')?.setData({type: 'FeatureCollection', features: CATALOGUE.sentiers.flatMap(s => s.lignes.map(c => ({type: 'Feature', properties: {type: s.type, ref: 'gr|' + barre(s.ref || s.nom.slice(0, 22)), nom: s.nom || s.ref}, geometry: {type: 'LineString', coordinates: c}})))}); }

  // ============================================================ 🥾 montée à pied depuis le parking, par les chemins (Valhalla)
  let dernierItineraire = 0;
  async function aPied(a, b) {
    const attente = dernierItineraire + 1100 - Date.now(); dernierItineraire = Date.now() + Math.max(0, attente); if (attente > 0) await new Promise(r => setTimeout(r, attente));
    const t = (await obtenir('https://valhalla1.openstreetmap.de/route', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({locations: [a, b].map(x => ({lat: x.lat, lon: x.lon})), costing: 'pedestrian', units: 'kilometers',
      costing_options: {pedestrian: {max_hiking_difficulty: 4, use_hills: 1, walking_speed: 4}}})})).trip;
    let c = t.legs.flatMap(l => decoder6(l.shape)); if (c.length < 2) c = [[a.lon, a.lat], c[0] || [b.lon, b.lat]];
    const reste = Math.round(distance(c[c.length - 1], [b.lon, b.lat])), hors = reste > 40 ? reste : 0; if (hors) c.push([b.lon, b.lat]);
    let longueur = 0; const cumul = [0]; for (let i = 1; i < c.length; i++) cumul.push(longueur += distance(c[i - 1], c[i]));
    const n = Math.max(3, Math.min(160, Math.round(longueur / 60))), pts = []; let j = 1;
    for (let i = 0; i <= n; i++) { const d = longueur * i / n; while (j < c.length - 1 && cumul[j] < d) j++; const k = (d - cumul[j - 1]) / Math.max(.01, cumul[j] - cumul[j - 1]); pts.push([c[j - 1][0] + (c[j][0] - c[j - 1][0]) * borne(k, 0, 1), c[j - 1][1] + (c[j][1] - c[j - 1][1]) * borne(k, 0, 1)]); }
    const alt = await altitudes(pts), profilA = []; let plus = 0, moins = 0, ref = alt[0];
    alt.forEach((z, i) => { if (z == null) return; profilA.push([longueur * i / n / 1000, z]); if (z > ref + 8) { plus += z - ref; ref = z; } else if (z < ref - 8) { moins += ref - z; ref = z; } });
    const plat = longueur / 4000 * 60, pente = plus / 300 * 60 + moins / 500 * 60;                 // règle des randonneurs : 4 km/h, 300 m/h en montée, 500 m/h en descente
    return {distance_km: Math.round(longueur / 100) / 10, denivele_plus: Math.round(plus), denivele_moins: Math.round(moins), duree_min: Math.round(Math.max(plat, pente) + Math.min(plat, pente) / 2 + hors / 1500 * 60), hors_sentier_m: hors, trace: c, profil: profilA};
  }
  async function trouverAcces(p, t) {
    const l = t.parkings.slice(0, 30).map(x => ({...x})); if (p.pk) l.unshift({lat: p.pk[0], lon: p.pk[1], nom: 'indiqué pour ce site', d: distance([p.lon, p.lat], [p.pk[1], p.pk[0]]), donne: true}); if (!l.length) return;
    const z = await altitudes(l.map(x => [x.lon, x.lat]), 12); l.forEach((x, i) => { x.cout = x.d + 8 * Math.abs((z[i] ?? p.altitude) - p.altitude) - (x.donne ? 4000 : 0); }); l.sort((a, b) => a.cout - b.cout);
    let mieux = null; for (const k of l.slice(0, 2)) try { const m = await aPied(k, p); if (!mieux || m.duree_min < mieux[1].duree_min) mieux = [k, m]; if (k.donne) break; } catch (e) { console.log('montée à pied :', e.message); }
    const [k, m] = mieux || [l[0], null]; if (m && (m.distance_km > 25 || m.hors_sentier_m > 2500)) { t.tropLoin = true; return; }
    const nom = [k.nom || 'Parking', k.prix, k.places ? k.places + ' places' : ''].filter(Boolean).join(' · ');
    p.acces = {parking: {nom, lat: k.lat, lon: k.lon}, marche: m && m.distance_km > .1 ? m : null, sentiers: [], calcule: true}; poserAcces(p);
  }
  const traces = f => ({type: 'FeatureCollection', features: POINTS.flatMap(f)});
  function dessinerAcces() { const L = (p, c) => ({type: 'Feature', properties: {nom: p.nom}, geometry: {type: 'LineString', coordinates: c}}), m = p => p.acces && p.acces.marche, coupe = x => x.hors_sentier_m && x.trace.length > 2 ? x.trace.length - 1 : x.trace.length;
    carte.getSource('marches')?.setData(traces(p => m(p) ? [L(p, m(p).trace.slice(0, coupe(m(p))))] : [])); carte.getSource('hors-sentier')?.setData(traces(p => m(p) && coupe(m(p)) < m(p).trace.length ? [L(p, m(p).trace.slice(coupe(m(p)) - 1))] : [])); }
  function poserAcces(p) { const i = POINTS.indexOf(p), pk = p.acces.parking, m = p.acces.marche, e = document.createElement('div'); e.className = 'parking choisi'; e.dataset.spot = i; e.innerHTML = svgPicto('parking', 24); e.title = `Parking ${p.court} : ${pk.nom}`;
    new maplibregl.Marker({element: e}).setLngLat([pk.lon, pk.lat]).addTo(carte);
    if (m && m.trace.length > 4) { const t = document.createElement('div'); t.className = 'balise marche-etiquette choisi'; t.dataset.spot = i; t.style.cssText = 'background:rgba(0,38,46,.9);border:1px solid #00e5ff;color:#bff8ff'; t.textContent = `🥾 ${hm(m.duree_min)} · +${m.denivele_plus} m`;
      new maplibregl.Marker({element: t}).setLngLat(m.trace[Math.floor(m.trace.length / 2)]).addTo(carte); }
    dessinerAcces(); }

  // ============================================================ 🥾🪂 marche et vol, ⛺ bivouac : circuit complet, dessiné et à emporter en GPX
  window.marcheEtVol = async () => {
    const p = POINTS[decoActif]; if (!p || !p.acces || p.circuitEnCours) return; p.circuitEnCours = true; ecrireFiche();
    try { const poses = LIGNES.filter(l => Math.abs(l.de[0] - p.lon) < 1e-6 && Math.abs(l.de[1] - p.lat) < 1e-6).map(l => ({...l, d: distance(l.de, l.a), dz: p.altitude - (l.altitude || 0)})).filter(l => l.dz > 50).sort((a, b) => a.d / a.dz - b.d / b.dz);
      if (!poses.length) throw new Error('aucun posé connu : place le tien avec « 📍 Mes posés », puis recommence');
      const q = poses[0], fe = finesseSol(polaireMienne() || [['', 40, 4.5]], p.vent, p.direction, p.altitude)(capVers(q.de, q.a)), besoin = q.d / q.dz, retour = distance(q.a, [p.acces.parking.lon, p.acces.parking.lat]) > 80 ? await aPied({lat: q.lat, lon: q.lon}, p.acces.parking) : null, m = p.acces.marche;
      const abri = ((p.terrain || {}).abris || []).filter(a => a.genre !== 'camping' && a.d < 3500)[0], vol = Math.max(1, Math.round(q.d / ((voile ? voile.vitesse : 40) / 3.6) / 60));
      p.circuit = {pose: q, besoin, passe: fe > besoin * 1.15, vol, retour, abri, total: (m ? m.duree_min : 0) + 30 + vol + (retour ? retour.duree_min : 0)};
      p.trace = {coords: [q.de, q.a], faisable: p.circuit.passe};
      carte.getSource('vols')?.setData(traces(x => x.trace ? [{type: 'Feature', properties: {nom: x.nom, couleur: x.trace.faisable ? '#3dff8a' : '#ff5a5a'}, geometry: {type: 'LineString', coordinates: x.trace.coords}}] : []));
      const b = new maplibregl.LngLatBounds(); [...(m ? m.trace : []), q.a, q.de, ...(retour ? retour.trace : [])].forEach(c => b.extend(c)); const tel = document.body.classList.contains('mobile');
      carte.getSource('retour-pied')?.setData({type: 'Feature', properties: {}, geometry: {type: 'LineString', coordinates: retour ? retour.trace : []}});
      carte.fitBounds(b, {padding: tel ? 60 : {left: 380, top: 80, right: 60, bottom: 60}, duration: 1500}); surligner(decoActif);
    } catch (e) { p.circuit = {erreur: e.message}; } p.circuitEnCours = false; if (actif(p)) ecrireFiche(); };
  window.gpxCircuit = () => { const p = POINTS[decoActif], c = p && p.circuit; if (!c || c.erreur) return; const x = t => String(t).replace(/[<>&"]/g, ''), seg = (n, l) => `<trk><name>${n}</name><trkseg>${l.map(q => `<trkpt lat="${q[1].toFixed(6)}" lon="${q[0].toFixed(6)}"/>`).join('')}</trkseg></trk>`, pt = (n, o) => `<wpt lat="${o.lat}" lon="${o.lon}"><name>${x(n)}</name></wpt>`;
    const g = `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="speed4life" xmlns="http://www.topografix.com/GPX/1/1">${pt('Parking', p.acces.parking)}${pt('Déco ' + p.nom, p)}${pt(c.pose.nom, c.pose)}${c.abri ? pt('Abri ' + (c.abri.nom || c.abri.genre), c.abri) : ''}${p.acces.marche ? seg('Montée', p.acces.marche.trace) : ''}${seg('Vol prévu', p.trace.coords)}${c.retour ? seg('Retour à pied', c.retour.trace) : ''}</gpx>`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([g], {type: 'application/gpx+xml'})); a.download = 'marche-et-vol-' + p.nom.normalize('NFD').replace(/[^\w]+/g, '-').toLowerCase() + '.gpx'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  window.bivouacIci = () => { const b = $('blocBivouac'); if (window.panneauMoitie && document.body.classList.contains('mobile')) window.panneauMoitie('blocBivouac'); else b.scrollIntoView({behavior: 'smooth'}); $('poserBiv').click(); };

  function ficheCircuit(p) {
    const t = p.terrain, c = p.circuit, B = 'style="margin:5px 4px 0 0;padding:7px 10px"'; if (!t) return `<div class="ligne petit">🅿 ${p.terrainErreur ? 'Parkings et sentiers : serveur OpenStreetMap occupé, rouvre la fiche dans une minute.' : 'Recherche des parkings, sentiers et refuges…'}</div>`;
    let h = '';
    if (!p.acces) h += `<div class="ligne">🅿 ${t.tropLoin ? 'Trop loin d\'un parking pour monter à pied : accès par remontée ou navette.' : 'Aucun parking recensé à moins de 5 km dans OpenStreetMap.'}</div>`;
    else if (t.parkings.length) h += `<div class="ligne petit">🅿 ${t.parkings.length} parking${t.parkings.length > 1 ? 's' : ''} à moins de 5 km${p.acces.calcule ? ', montée calculée par les chemins : itinéraire à vérifier sur carte' : ''}</div>`;
    if (t.sentiers.length) h += `<div class="ligne">🥾 Sentiers balisés : ${[...new Set(t.sentiers.map(s => s.ref && s.nom !== s.ref ? s.ref + ' ' + s.nom : s.nom))].slice(0, 4).join(', ')}</div>`;
    if (p.acces) h += `<div class="ligne" style="border-left:3px solid #00e5ff;padding-left:7px"><b>🥾🪂 Marche et vol</b>` + (!c ? '<br><span class="petit">Montée à pied, vol jusqu\'au posé et retour à la voiture.</span>'
      : c.erreur ? `<br><span class="juste">${sur(c.erreur)}</span>` : `<br>Montée <b>${p.acces.marche ? hm(p.acces.marche.duree_min) : 'au bord de la route'}</b> · vol ≈ <b>${c.vol} min</b> vers ${sur(c.pose.nom)} · retour <b>${c.retour ? hm(c.retour.duree_min) : 'sur place'}</b><br>Au total ≈ <b>${hm(c.total)}</b> <span class="petit">(30 min de préparation comprises)</span><br><span class="${c.passe ? 'ok' : 'non'}">${c.passe ? '✔' : '✘'} finesse nécessaire ${c.besoin.toFixed(1).replace('.', ',')}${c.passe ? ' : ta voile y arrive' : ' : trop juste pour ta voile avec ce vent'}</span>`)
      + `<br><button ${B} onclick="marcheEtVol()">${p.circuitEnCours ? 'Calcul…' : c && !c.erreur ? '↻ Recalculer' : '🥾🪂 Tracer le circuit'}</button>${c && !c.erreur ? `<button ${B} onclick="gpxCircuit()">⬇ Trace GPX</button>` : ''}</div>`;
    h += `<div class="ligne" style="border-left:3px solid #ffd166;padding-left:7px"><b>⛺ Bivouac</b><br>` + (t.abris.length ? t.abris.slice(0, 4).map(a => `${a.genre[0].toUpperCase() + a.genre.slice(1)}${a.nom ? ' <b>' + a.nom + '</b>' : ''} à ${kmTxt(a.d)}${a.alt ? ` <span class="petit">(${a.alt} m)</span>` : ''}`).join('<br>') : 'Aucun refuge ni abri recensé à moins de 5 km.')
      + (t.sources ? `<br>💧 ${t.sources} source${t.sources > 1 ? 's' : ''} à moins de 1,5 km` : '') + `<br><span class="petit">Bivouac : règles propres à chaque pays, parc et commune, à vérifier.</span><br><button ${B} onclick="bivouacIci()">⛺ Poser un bivouac</button></div>`;
    return h;
  }
  function ficheBalises(p) { const l = prochesBalises(p); return `<div class="ligne">📡 ${l.length ? 'Balises proches :<br>' + l.map(({b, d}) => `<b style="color:${couleurVent(b.vent)}">${b.vent} km/h</b>${b.direction == null ? '' : ' ' + dir8(b.direction)}, raf. ${b.rafales} · ${sur(b.nom)} <span class="petit">(${sur(b.reseau)}, ${kmTxt(d)}${b.altitude != null ? ', ' + b.altitude + ' m' : ''}, ${ilYA(minutes(b.date))})</span>`).join('<br>') : 'Aucune balise récente à moins de 60 km.'}</div>`; }
  function ficheMonde(p) {
    const n = note(p), m = p.acces && p.acces.marche, lien = (u, t) => /^https?:\/\/[^\s"'<>`]+$/.test(u || '') ? `<a href="${u.replace(/&/g, '&amp;')}" target="_blank" rel="noopener noreferrer" style="color:#5be0ff">${t}</a>` : '';
    let h = `<div class="titre">${sur(p.nom)} <span style="color:${couleurNote(n)}">${n == null ? '?' : n + '/100'}</span></div><div class="ligne">🌍 ${sur(p.zone)}${p.commune ? ' · ' + p.commune : ''} · ${p.cite ? '<span class="ok">✔ speed flying cité par la source</span>' : '<span class="juste">relief adapté au speed, pratique à confirmer sur place</span>'}</div>
      <div class="ligne">⛰ <b>${metres(p.altitude)}</b> · déco ${p.orientations.join('/') || '?'}${p.deduite ? ' <span class="petit">(déduit de la pente)</span>' : ''} · pente ${p.pente} %${p.denivele ? ` · ${p.denivele} m de dénivelé` : ''}</div>`
      + (p.vent == null ? `<div class="ligne petit">${p.meteoErreur ? 'Météo indisponible pour le moment.' : 'Lecture de la météo…'}</div>` : `<div class="ligne">🌬 <b>${p.vent} km/h</b> ${flecheVent(p.direction, couleurVent(p.vent))} du <b>${dir8(p.direction)}</b> · rafales ${p.rafales} <span class="petit">(${p.source}, ${p.heureLocale} heure du spot)</span></div>`);
    if (p.jours && p.jours.length) h += '<div class="bande">' + p.jours.map(([j, k, creneau, vent]) => { const d = new Date(j + 'T12:00'); return `<span style="background:${couleurNote(k)}" onclick="choisirJour('${j}')" title="${d.toLocaleDateString('fr-FR', {weekday: 'long', day: 'numeric', month: 'long'})} : ${k}/100${creneau ? ', créneau ' + creneau : ''}, vent ${vent} km/h"><small>${NOMS_COURTS[d.getDay()]}</small>${k}</span>`; }).join('') + '</div>';
    if (p.modeles) h += '<table>' + Object.entries(p.modeles).map(([k, v]) => `<tr><td class="petit">${k}</td><td>${Math.round(v[0])} km/h ${dir8(v[1])}</td><td class="petit">raf. ${Math.round(v[2])}</td></tr>`).join('') + '</table>';
    h += ficheAir(p) + ficheBalises(p);
    if (p.acces) h += `<div class="ligne">🅿 ${p.acces.parking.nom}</div>` + (m ? `<div class="ligne">🥾 <b>${hm(m.duree_min)}</b> · ${m.distance_km} km · +${m.denivele_plus} m</div>${m.hors_sentier_m ? `<div class="ligne petit">dont ${m.hors_sentier_m} m hors sentier à la fin</div>` : ''}${profilSVG(m.profil)}` : '<div class="ligne petit">déco au bord de la route</div>');
    if (p.aller) h += `<div class="ligne petit">🚗 ${p.aller}</div>`;
    remonteesDe(p).slice(0, 3).forEach(([r, d]) => { h += `<div class="ligne">🚡 <b>${r.nom}</b> <span class="petit">${r.type}</span><br>${r.bas} → <b>${r.haut} m</b>, arrivée à ${d[1]} km du déco${d[2] > 30 ? ` et ${d[2]} m plus bas` : d[2] < -30 ? ` et ${-d[2]} m plus haut` : ''}</div>`; });
    h += ficheCircuit(p) + `<div class="ligne">◎ ${p.atterrissages.length ? 'Posés : ' + p.atterrissages.map(a => `${a.nom} <span class="petit">(${metres(a.altitude)}, à ${kmTxt(distance([p.lon, p.lat], [a.lon, a.lat]))})</span>`).join(', ') : 'Aucun posé recensé : repère le tien avant de voler.'}</div>`;
    if (p.terrain) h += ficheObstacles(p);
    if (p.ciel) h += `<div class="ligne petit">Maintenant : ${p.ciel.temp ?? '?'} °C · pluie ${p.ciel.pluie ?? 0} mm · CAPE ${p.ciel.cape ?? '?'} · nuages bas ${p.ciel.nuages ?? '?'} %</div>`;
    const N = p.lat < 0 ? `${-p.lat.toFixed(3)}S` : `${p.lat.toFixed(3)}N`, E = p.lon < 0 ? `${-p.lon.toFixed(3)}W` : `${p.lon.toFixed(3)}E`;
    h += `<div class="ligne petit">🔎 Comparer : ${lien(`https://www.windy.com/?${p.lat.toFixed(3)},${p.lon.toFixed(3)},13`, 'Windy')} · ${lien(`https://www.meteoblue.com/fr/meteo/semaine/${N}${E}`, 'meteoblue')}${p.lien ? ' · ' + lien(p.lien, 'fiche d\'origine') : ''}${p.site ? ' · ' + lien(p.site, 'site') : ''}</div>`;
    return h + `<details><summary>Explication complète</summary>${p.raisons && p.raisons.length ? 'Points de vigilance : ' + p.raisons.join(', ') + '.<br>' : ''}${p.notes ? p.notes + '<br>' : ''}${p.officiel ? 'Site déclaré officiel dans OpenStreetMap.' : 'Statut officiel non confirmé.'} Règles de l'espace aérien, autorisation du terrain et pratique du speed flying : à demander au club local. La note regarde le vent, les rafales, le sens du vent, la pluie, l'orage et le plafond.<br>
      <span class="petit">Source du site : ${sur(p.origine || 'OpenStreetMap')} (OpenStreetMap © contributeurs, ODbL ; ParaglidingEarth, CC BY-SA 3.0). Météo Open-Meteo.</span></details>`;
  }
  const ficheAvantMonde = ficheHTML;
  const sansNote = p => p.inconnu ? '<div class="ligne" style="border-left:3px solid #ffb83c;padding-left:6px">❔ <b>Pas de note ici</b><br><span class="petit">L\'emplacement exact ou l\'orientation de ce déco n\'est pas confirmé. Le vent affiché est juste, mais vérifie le déco sur place. Tu le connais ? Touche ➕ Ajouter pour le placer.</span></div>' : '';
  // clavier de l'iPhone : en se fermant il peut laisser la page décalée
  $('rChamp').addEventListener('blur', () => setTimeout(() => { scrollTo(0, 0); document.documentElement.scrollTop = document.body.scrollTop = 0; }, 120));
  if (window.plantage) { const a = document.createElement('div'); a.style.cssText = 'position:fixed;z-index:60;left:12px;right:12px;top:30%;background:#06203a;color:#fff;border:2px solid #ffb83c;border-radius:14px;padding:14px;font-size:15px;line-height:1.4';
    a.innerHTML = '<b>La carte s\'était fermée toute seule.</b><br>Je l\'ai rouverte en version légère, sans le vent animé. Les flèches et les notes sont toujours là.<br><button style="margin-top:9px;padding:9px 14px">D\'accord</button> <button style="margin-top:9px;padding:9px 14px">Remettre le vent animé</button>';
    const [ok, remettre] = a.querySelectorAll('button'); ok.onclick = () => a.remove(); remettre.onclick = () => { try { sessionStorage.removeItem('sfl_secours'); } catch (e) {} voirParticules = true; a.remove(); }; document.body.append(a); }
  ficheHTML = p => p.monde ? ficheMonde(p) : ficheAvantMonde(p).replace(/(<details>)(?![\s\S]*<details>)/, () => ficheBalises(p) + ficheCircuit(p) + '<details>').replace(/(<div class="titre">[\s\S]*?<\/div>)/, x => x + sansNote(p));

  // ============================================================ 🌬 l'air du monde entier : flèches, force, courant animé, rose des vents, thermiques
  // Là où la carte n'a pas de vent (elle couvre le Sud et l'est de la France), une grille de prévisions Open-Meteo suit la vue : maille
  // plus fine quand on s'approche, points gardés en mémoire. Aux décos et aux balises, leur propre vent l'emporte sur la grille.
  const PAS_AIR = [.05, .07, .1, .15, .2, .3, .4, .6, .8, 1.2, 2, 3, 4, 5, 7.5, 10, 15, 30], NIVEAUX = {sol: '10m', 1500: '850hPa', 2000: '800hPa', 3000: '700hPa'}, FUSEAU = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris';
  const VARS_AIR = [...Object.values(NIVEAUX).map(n => `wind_speed_${n},wind_direction_${n}`), 'shortwave_radiation', 'boundary_layer_height'].join(',');
  const airLu = new Map(); let air = null, attenteAir = 0, tourAir = 0, connusFrance = null;
  const cleAir = (pas, i, j, jour) => `${pas}|${i}|${j}|${jour}`, tourLon = x => ((x + 180) % 360 + 360) % 360 - 180;
  const instant = () => Math.floor(new Date(`${jourSel.value}T${String(heureSel.value).padStart(2, '0')}:00`).getTime() / 3600e3);
  function vueAir() {                                  // la vue, sans l'horizon lointain d'une carte très inclinée
    const b = carte.getBounds(), c = carte.getCenter(), l = 360 / Math.pow(2, carte.getZoom()) * toile.clientWidth / 512, k = Math.max(.2, Math.cos(c.lat * RAD)), h = l * k * toile.clientHeight / toile.clientWidth;
    return [Math.max(b.getWest(), c.lng - l), Math.min(b.getEast(), c.lng + l), Math.max(b.getSouth(), c.lat - h, -80), Math.min(b.getNorth(), c.lat + h, 82)];
  }
  function dejaCouvert([o, e, s, n]) {                 // la carte d'origine connaît-elle déjà le vent de cette vue ?
    connusFrance = connusFrance || [...VENTS, ...(VC ? VC.rangs.map(k => CAT[k]) : [])].filter(Boolean); let oui = 0;
    for (let a = 0; a < 5; a++) for (let b = 0; b < 4; b++) { const lo = o + (e - o) * (a + .5) / 5, la = s + (n - s) * (b + .5) / 4; if (connusFrance.some(p => Math.abs(p.lon - lo) * .73 < .25 && Math.abs(p.lat - la) < .25)) oui++; }
    return oui >= 13;
  }
  function quotaAir(n) { let q = {h: 0, n: 0}; const h = Math.floor(Date.now() / 3600e3); try { q = JSON.parse(localStorage.getItem('sfl_air') || '{}'); } catch (e) {} if (q.h !== h) q = {h, n: 0}; if (q.n + n > 3000) return false; q.n += n; try { localStorage.setItem('sfl_air', JSON.stringify(q)); } catch (e) {} return true; }
  function planifierAir(delai = 700) { clearTimeout(attenteAir); attenteAir = setTimeout(chargerAir, delai); }
  async function chargerAir() {
    if (document.hidden || !carte.getSource('vents')) return; const v = vueAir(), z = carte.getZoom(), jour = jourSel.value;
    if (dejaCouvert(v)) { if (air) { air = null; tourAir++; bornesHeures(); majVents(); majThermSud(); majCiel(); preparerColonnes(); } else if (nbMonde && z >= 7) rafraichirVents(); return; }
    let pas, i0, i1, j0, j1; for (pas of PAS_AIR) { i0 = Math.floor(v[0] / pas); i1 = Math.ceil(v[1] / pas); j0 = Math.floor(v[2] / pas); j1 = Math.ceil(v[3] / pas); if ((i1 - i0 + 1) * (j1 - j0 + 1) <= (z < 3.5 ? 420 : 90)) break; }
    const manque = [], vus = new Set(), limite = Date.now() - 2 * 3600e3;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const lat = j * pas, lon = tourLon(i * pas), ii = Math.round(lon / pas), c = cleAir(pas, ii, j, jour); if (Math.abs(lat) > 85 || vus.has(c)) continue; vus.add(c); const x = airLu.get(c); if (!x || x.t < limite) manque.push({lat, lon, c}); }
    const tour = ++tourAir;
    if (manque.length) { if (!quotaAir(manque.length)) { console.log('vent du monde : quota horaire atteint'); return; }
      const lots = []; for (let k = 0; k < manque.length; k += 100) lots.push(manque.slice(k, k + 100));
      const rep = await Promise.allSettled(lots.map(async l => { const d = [].concat(await obtenir(`https://api.open-meteo.com/v1/forecast?timezone=${encodeURIComponent(FUSEAU)}&start_date=${jour}&end_date=${jour}&latitude=${l.map(p => +p.lat.toFixed(3)).join(',')}&longitude=${l.map(p => +p.lon.toFixed(3)).join(',')}&hourly=${VARS_AIR}`, {}, 45000));
        d.forEach((x, k) => airLu.set(l[k].c, {t: Date.now(), alt: x.elevation, h: x.hourly})); }));
      const rate = rep.find(x => x.status === 'rejected'); if (rate) { console.log('vent du monde :', rate.reason.message); if (rep.every(x => x.status === 'rejected')) { planifierAir(20000); return; } planifierAir(8000); }
      if (airLu.size > 6000) [...airLu.keys()].slice(0, 2000).forEach(c => airLu.delete(c)); }
    if (tour !== tourAir) return;                      // la vue ou le jour a changé pendant la lecture
    const neuf = !air; air = {pas, i0, i1, j0, j1, jour}; if (neuf) { bornesHeures(); if (jour === aujourdhui && !lecture) heureSel.value = new Date().getHours(); }
    majVents(); majThermSud(); majCiel(); preparerColonnes();
  }
  const bornesAvant = bornesHeures;                    // ailleurs, il peut faire jour quand il fait nuit ici : les 24 heures sont proposées
  bornesHeures = () => { if (!air) return bornesAvant(); heureSel.min = 0; heureSel.max = 23; };
  const pointAir = (i, j) => { const x = airLu.get(cleAir(air.pas, Math.round(tourLon(i * air.pas) / air.pas), j, jourSel.value)); return x || null; };
  function valeurAir(x) { const n = NIVEAUX[niveauSel.value], h = +heureSel.value, v = x.h['wind_speed_' + n][h], d = x.h['wind_direction_' + n][h]; return v == null || d == null || (niveauSel.value !== 'sol' && x.alt > +niveauSel.value + 300) ? null : [v, d]; }
  let grilleUV = new Map();
  function heureSpot(s) { const h = s.heures; if (!h) return -1; const k = instant() - h.t0; return k >= 0 && k < h.v.length ? k : -1; }
  function ventSpot(s, niveau) { const k = heureSpot(s), h = s.heures; if (k < 0) return null; if (niveau === 'sol') return h.v[k] == null ? null : [Math.round(h.v[k]), Math.round(h.d[k])];
    const n = NIVEAUX[niveau]; if (!h.haut || (s.altitude || 0) > +niveau + 300 || h.haut['wind_speed_' + n][k] == null) return null; return [Math.round(h.haut['wind_speed_' + n][k]), Math.round(h.haut['wind_direction_' + n][k])]; }
  const ventsAvant = ventsCatalogue;
  ventsCatalogue = () => { const l = ventsAvant(); grilleUV = new Map();
    if (air) { const pres = VENTS.filter(v => valeurVent(v)); for (let i = air.i0; i <= air.i1; i++) for (let j = air.j0; j <= air.j1; j++) { const x = pointAir(i, j), w = x && valeurAir(x); if (!w) continue; const a = (w[1] + 180) * RAD, lon = i * air.pas, lat = j * air.pas;
      grilleUV.set(i + ',' + j, [w[0] * Math.sin(a), w[0] * Math.cos(a)]);
      if (!pres.some(v => Math.abs(v.lon - lon) < air.pas * .5 && Math.abs(v.lat - lat) < air.pas * .5)) l.push([{nom: '', lon, lat, grille: true}, Math.round(w[0]), Math.round(w[1])]); } }
    if (nbMonde && carte.getZoom() >= 7) { const b = carte.getBounds(); for (const s of CAT) if (s.monde && s.heures && b.contains([s.lon, s.lat])) { const w = ventSpot(s, niveauSel.value); if (w) l.push([s, ...w]); } }
    return l; };
  let ventsBientot = 0; function rafraichirVents() { clearTimeout(ventsBientot); ventsBientot = setTimeout(() => { majVents(); majCiel(); preparerColonnes(); }, 150); }
  const zoneAvant = zone; zone = () => { if (!air) return zoneAvant(); return vueAir(); };
  const reinitAvant = reinitialiserParticules;         // l'animation lit la grille directement ; il ne reste ici que les décos et les balises
  reinitialiserParticules = () => { reinitAvant(); if (!air) return; const [o, e, s, n] = zone(), m = Math.min(1, air.pas * 2);
    champVu = champ.filter(p => p.lon > o - m && p.lon < e + m && p.lat > s - m && p.lat < n + m && !(Math.abs(p.lon / air.pas - Math.round(p.lon / air.pas)) < 1e-6 && grilleUV.has(Math.round(p.lon / air.pas) + ',' + Math.round(p.lat / air.pas))));
    if (champVu.length > 160) { const k = Math.ceil(champVu.length / 160); champVu = champVu.filter((_, i) => i % k === 0); } majRose(); };
  const nouvelleAvant = nouvelle;                      // vu de loin, des filets plus courts : l'air ne s'entasse pas dans les zones calmes
  nouvelle = p => { nouvelleAvant(p); const z = carte.getZoom(); if (air && z < 6) p.vie *= borne(.3 + (z - 1.5) * .15, .3, 1);
    if (carte.getPitch() > 15 && z > 6) { const T = carte.transform, haut = Math.max(0, T.height / 2 - (T.getHorizon ? T.getHorizon() : T.height)) + 30, c = carte.getCenter(), l = 360 / Math.pow(2, z) * 1.6;   // carte inclinée : répartis sur l'écran, pas entassés à l'horizon
      for (let k = 0; k < 4; k++) { const g = T.pointLocation(new maplibregl.Point(Math.random() * T.width, haut + Math.random() * (T.height * 1.12 - haut))); if (Math.abs(g.lng - c.lng) < l * 3 && Math.abs(g.lat - c.lat) < l * 3) { p.lon = g.lng; p.lat = g.lat; break; } } }
    return p; };
  projeter = p => { const T = carte.transform, ll = new maplibregl.LngLat(p.lon, p.lat), relief = carte.terrain; if (!relief) return T.coordinatePoint(T.locationCoordinate(ll));
    if (p.z === null || p.age % 5 === 0) p.zSol = relief.getElevationForLngLatZoom(ll, T.tileZoom); p.z = p.z === null ? p.zSol : p.z + (p.zSol - p.z) * .25; return T.coordinatePoint(T.locationCoordinate(ll), p.z, T.pixelMatrix3D); };   // suit le relief en douceur, sans marches
  // MapLibre laisse l'altitude de la caméra figée après un vol (souvent à 0 m) : en haute montagne le déco sortait de l'écran
  let tourAlt = 0;
  function reposerCamera() { const n = ++tourAlt; if (!carte.terrain || !carte._elevationFreeze) return; const T = carte.transform, a = T.elevation || 0, d = performance.now();
    const pas = () => { if (n !== tourAlt || carte.isMoving() || !carte.terrain) return; const b = carte.terrain.getElevationForLngLatZoom(T.center, T.tileZoom), k = Math.min(1, (performance.now() - d) / 450);
      if (Math.abs(b - a) > 15 && k < 1) { T.elevation = a + (b - a) * k * (2 - k); carte.triggerRepaint(); requestAnimationFrame(pas); return; }
      carte._elevationFreeze = false; T.elevation = b; carte.triggerRepaint(); caler(); reinitialiserParticules(); preparerColonnes(); };
    pas(); }
  carte.on('moveend', () => setTimeout(reposerCamera, 0)); carte.on('movestart', () => { tourAlt++; });
  const ventAvant = ventEn;
  ventEn = (lon, lat) => { if (!air) return ventAvant(lon, lat);
    const x = lon / air.pas, y = lat / air.pas, i = Math.floor(x), j = Math.floor(y); let su = 0, sv = 0, sp = 0;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const g = grilleUV.get((i + a) + ',' + (j + b)), w = (a ? x - i : 1 - x + i) * (b ? y - j : 1 - y + j); if (g && w > 0) { su += w * g[0]; sv += w * g[1]; sp += w; } }
    if (sp) { su /= sp; sv /= sp; sp = 1; }
    const L2 = Math.pow(Math.min(.12, air.pas * .3), 2), c = Math.cos(lat * RAD); let pres = !!sp;
    for (const p of champVu) { const dx = (p.lon - lon) * c, dy = p.lat - lat, d2 = dx * dx + dy * dy + 1e-6; if (d2 > .06) continue; pres = true; const w = (p.w || 1) * Math.pow(L2 / d2, 2); su += w * p.u; sv += w * p.v; sp += w; }
    return pres && sp ? [su / sp, sv / sp] : null; };
  carte.on('moveend', () => planifierAir()); jourSel.addEventListener('change', () => planifierAir(50));

  // Soleil, neige et thermiques au bon endroit du globe (heure solaire du lieu, soleil au nord dans l'hémisphère sud)
  window.azimutSoleil = (lon, lat) => { const d = new Date(instant() * 3600e3), n = (d - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5, dec = -23.44 * Math.cos(2 * Math.PI * (n + 10) / 365) * RAD, H = ((d.getUTCHours() + lon / 15 - 12) * 15) * RAD;
    return (Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(lat * RAD) - Math.tan(dec) * Math.cos(lat * RAD)) / RAD + 540) % 360; };
  const forceAvant = forceThermique;
  forceThermique = (s, c, vent) => { if (!s.monde) return forceAvant(s, c, vent); if (!c || c.soleil < 120) return 0; const az = azimutSoleil(s.lon, s.lat), face = s.orientations.length ? Math.max(...s.orientations.map(o => .5 + .5 * Math.cos((deg(o) - az) * RAD))) : .7;
    return Math.min(1, c.soleil / 650) * (.25 + .75 * (c.couche == null ? .4 : borne((c.couche - 80) / 1000, 0, 1))) * face * (vent == null ? 1 : borne(1 - (vent - 15) / 25, .15, 1)) * (c.neige > 5 ? .6 : 1); };
  function cielSpot(s) { const k = heureSpot(s), h = s.heures; if (k < 0 || !h.soleil || h.soleil[k] == null) return null; const v = (t, m = 1) => t && t[k] != null ? t[k] * m : null; return {neige: Math.round(v(h.neige, 100) || 0), chute: v(h.chute) || 0, iso0: v(h.iso0) == null ? null : Math.round(v(h.iso0) / 50) * 50, couche: v(h.couche), soleil: h.soleil[k], temp: v(h.temp) == null ? null : Math.round(v(h.temp))}; }
  const cielAvant = majCiel;
  majCiel = () => { cielAvant(); if (!nbMonde) return; const b = carte.getBounds(), vus = CAT.filter(s => s.monde && s.heures && b.contains([s.lon, s.lat])).map(s => ({s, c: cielSpot(s)})).filter(x => x.c); if (!vus.length) return;
    vus.forEach(x => { const w = ventSpot(x.s, 'sol'); x.t = forceThermique(x.s, x.c, w && w[0]); sitesCiel.push({lon: x.s.lon, lat: x.s.lat, alt: x.s.altitude || 0, t: x.t, chute: x.c.chute, neige: x.c.neige, nom: x.s.nom, direct: false}); });
    carte.getSource('neige-sol')?.setData({type: 'FeatureCollection', features: sitesCiel.filter(x => x.neige >= 3).map(x => ({type: 'Feature', properties: {cm: Math.min(150, x.neige)}, geometry: {type: 'Point', coordinates: [x.lon, x.lat]}}))});
    if (!air) return; const iso = vus.map(x => x.c.iso0).filter(x => x != null).sort((a, b) => a - b), blancs = vus.filter(x => x.c.neige >= 3), tombe = vus.filter(x => x.c.chute >= .2), forts = vus.filter(x => x.t >= .45).sort((a, b) => b.t - a.t);
    $('cielTxt').innerHTML = `❄️ Iso 0 °C ≈ <b>${iso.length ? Math.round(iso[Math.floor(iso.length / 2)] / 100) * 100 + ' m' : '?'}</b>` + (blancs.length ? ` · ${blancs.length} décos sous la neige` : ' · pas de neige au sol sur les décos de la vue') + (tombe.length ? `<br>🌨 Il neige sur ${tombe.length} déco${tombe.length > 1 ? 's' : ''}` : '')
      + `<br>🔥 Thermiques : ${forts.length ? forts.length + ' décos actifs, le meilleur ' + sur(forts[0].s.nom) + ' (≈ +' + (.5 + 3 * forts[0].t).toFixed(1) + ' m/s)' : 'faibles ou absents à cette heure'}`; };
  // ascendance convective w* = (g/T · épaisseur · flux de chaleur)^(1/3), avec le soleil et la couche limite prévus
  function thermAir(x) { const h = +heureSel.value, s = x.h.shortwave_radiation?.[h], z = x.h.boundary_layer_height?.[h]; if (s == null || z == null) return null; const w = s < 100 ? 0 : Math.cbrt(9.81 / 285 * z * .35 * s / 1105) - .3; return {w: Math.max(0, w), plafond: x.alt + z, orage: 0}; }
  const thermPointAvant = thermPoint, thermIdxAvant = thermIdx, thermEnAvant = thermEn, SANS = 1e6;
  thermIdx = () => { const k = thermIdxAvant(); return k < 0 && air ? SANS : k; };
  thermPoint = (k, idx) => idx === SANS ? null : thermPointAvant(k, idx);
  thermEn = (lon, lat, idx) => { const p = idx === SANS ? null : thermEnAvant(lon, lat, idx); if (p || !air) return p; const x = lon / air.pas, y = lat / air.pas, i = Math.floor(x), j = Math.floor(y); let w = 0, pl = 0, sp = 0;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const q = pointAir(i + a, j + b), g = q && thermAir(q), k = (a ? x - i : 1 - x + i) * (b ? y - j : 1 - y + j); if (g && k > 0) { w += k * g.w; pl += k * g.plafond; sp += k; } } return sp ? {w: w / sp, plafond: pl / sp} : null; };
  const thermSudAvant = majThermSud;
  majThermSud = () => { thermSudAvant(); if (!air) return; for (let i = air.i0; i <= air.i1; i++) for (let j = air.j0; j <= air.j1; j++) { const x = pointAir(i, j), g = x && thermAir(x); if (g) grilleTherm.push({lon: i * air.pas, lat: j * air.pas, ...g}); }
    const l = grilleTherm.filter(p => p.lon >= air.i0 * air.pas && p.lon <= air.i1 * air.pas && p.lat >= air.j0 * air.pas && p.lat <= air.j1 * air.pas), m = l.reduce((a, p) => !a || p.w > a.w ? p : a, null);
    if (air.pas <= .8) carte.getSource('thermiques-sud')?.setData({type: 'FeatureCollection', features: grilleTherm.filter(p => p.w >= .3).map(p => ({type: 'Feature', properties: {w: p.w}, geometry: {type: 'Point', coordinates: [p.lon, p.lat]}}))});
    $('thermSudTxt').innerHTML = !m || m.w < .6 ? '🔥 Pas de thermique exploitable à cette heure dans la vue.' : `🔥 Dans la vue : le plus fort <b style="color:${couleurTherm(m.w)}">≈ +${m.w.toFixed(1)} m/s</b>, plafond ≈ ${Math.round(m.plafond / 100) * 100} m`; };
  function ficheAir(p) { const s = jumeau(p) || p; if (heureSpot(s) < 0) return ''; const f = w => w ? `<b style="color:${couleurVent(w[0])}">${w[0]} km/h</b> ${flecheVent(w[1], couleurVent(w[0]))} du ${dir8(w[1])}` : null, l = [['Déco', 'sol'], ['1 500 m', '1500'], ['2 000 m', '2000'], ['3 000 m', '3000']].map(([n, k]) => [n, f(ventSpot(s, k))]).filter(x => x[1]);
    let h = `<div class="ligne">🧭 Vent prévu ${jourSel.value === aujourdhui ? 'à' : 'le ' + jourSel.options[jourSel.selectedIndex].textContent + ' à'} ${heureSel.value} h <span class="petit">(ton heure)</span><br>` + l.map(([n, x]) => `<span class="petit">${n}</span> ${x}`).join('<br>') + '</div>';
    const c = cielSpot(s); if (c) { const w = ventSpot(s, 'sol'), t = forceThermique(s, c, w && w[0]); h += `<div class="ligne">❄️ Neige au sol ${c.neige ? c.neige + ' cm' : 'non'}${c.chute >= .2 ? ' · il neige (' + c.chute.toFixed(1) + ' cm/h)' : ''} · iso 0 °C ${c.iso0 != null ? c.iso0 + ' m' : '?'}${c.temp != null ? ' · ' + c.temp + ' °C' : ''}<br>🔥 Thermique ${t >= .45 ? '<span class="ok">bon</span>' : t >= .15 ? '<span class="juste">faible</span>' : '<span class="non">absent</span>'}${t >= .15 ? ' (≈ +' + (.5 + 3 * t).toFixed(1) + ' m/s, plafond ≈ ' + Math.round(((p.altitude || 0) + (c.couche || 0)) / 50) * 50 + ' m)' : ''}</div>`; }
    return h; }
  [niveauSel, heureSel, jourSel].forEach(e => e.addEventListener(e === heureSel ? 'input' : 'change', () => { if (decoActif !== null && POINTS[decoActif].monde) ecrireFiche(); }));

  // ============================================================ mise en place
  function installer() {
    carte.addSource('balises-monde', {type: 'geojson', data: {type: 'FeatureCollection', features: []}, attribution: 'vent : NOAA, services météo nationaux, winds.mobi, Pioupiou · sites : ParaglidingEarth CC BY-SA 3.0, © OpenStreetMap ODbL'});
    carte.addLayer({id: 'balises-monde', type: 'circle', source: 'balises-monde', maxzoom: 7.5, paint: {'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 1.2, 7, 3.2], 'circle-color': ['get', 'c'], 'circle-stroke-color': '#021018', 'circle-stroke-width': .6}}, 'cat-points');
    carte.on('click', 'balises-monde', e => { if (carte.queryRenderedFeatures(e.point, {layers: ['cat-points']}).length) return; new maplibregl.Popup({maxWidth: '290px'}).setLngLat(e.lngLat).setHTML(e.features[0].properties.t).addTo(carte); });
    carte.addSource('retour-pied', {type: 'geojson', data: {type: 'FeatureCollection', features: []}});
    carte.addLayer({id: 'retour-pied', type: 'line', source: 'retour-pied', layout: {'line-cap': 'round', 'line-join': 'round'}, paint: {'line-color': '#ffd166', 'line-width': 4, 'line-dasharray': [1.5, 1.5]}}, 'cat-points');
    carte.setPaintProperty('cat-points', 'circle-radius', ['interpolate', ['linear'], ['zoom'], 1, 2, 5, 3.6, 8, 5]); carte.setPaintProperty('cat-points', 'circle-stroke-width', ['interpolate', ['linear'], ['zoom'], 1, .3, 8, 1.2]); carte.setPaintProperty('cat-points', 'circle-color', ['case', ['==', ['get', 'n'], -1], '#ffb83c', ['get', 'c']]);
    const css = document.createElement('style'); css.textContent = '.deco.maplibregl-marker{position:absolute}body.monde-loin #carte .maplibregl-marker{display:none}'; document.head.appendChild(css);
    const loin = () => document.body.classList.toggle('monde-loin', carte.getZoom() < 6.5); carte.on('zoom', loin); loin();
    COUCHES_CARTE.balises.push('balises-monde'); majCouches(); dessinerPuces(); majFinesseVue();
    const b = document.createElement('button'); b.id = 'vueMonde'; b.textContent = '🌍 Monde'; b.title = 'Tous les spots du monde'; b.onclick = () => { if (window.panneauBaisser) window.panneauBaisser(); carte.flyTo({center: [12, 30], zoom: 1.7, pitch: 0, bearing: 0, duration: 2500}); }; $('vue').after(b);
    carte.on('styleimagemissing', e => { const m = /^kmh\|(\d+)$/.exec(e.id); if (m && !carte.hasImage(e.id)) carte.addImage(e.id, imageTexte(m[1], 'km/h'), {pixelRatio: 2}); });
    carte.addLayer({id: 'vents-force', type: 'symbol', source: 'vents', layout: {'icon-image': ['concat', 'kmh|', ['to-string', ['get', 'vitesse']]], 'icon-anchor': 'top', 'icon-offset': [0, 22], 'icon-size': ['interpolate', ['linear'], ['zoom'], 2, .8, 10, 1], 'icon-padding': 6}});
    if (carte.getLayer('neige-sol')) carte.setLayerZoomRange('neige-sol', 5, 24);
    planifierAir(0); setInterval(() => planifierAir(0), 1800000);
    lireMonde(); setInterval(lireMonde, 300000); setTimeout(chargerMonde, 1200);
  }
  if (carte.getLayer('cat-points')) installer(); else carte.once('style.load', () => setTimeout(installer, 0));
})();
