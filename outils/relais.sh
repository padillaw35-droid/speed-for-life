#!/bin/bash
# GitHub ne déclenche les tâches programmées qu'environ une fois par heure. Chaque déclenchement reste donc en veille jusqu'à
# 5 h 30 et republie toutes les 10 minutes ; il s'arrête dès que l'ordinateur reprend la main.
fin=$(( $(date +%s) + 19800 ))
mkdir -p /tmp/neuf
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"

publier() {
  [ -n "$(git status --porcelain)" ] || { echo "Rien de nouveau."; return 0; }
  fichiers=$(ls carte.html direct.json vents.json ciel.json thermiques.json relais.json balises-monde.json 2>/dev/null)
  cp $fichiers /tmp/neuf/
  for essai in 1 2 3; do
    git fetch -q --depth 2 origin main && git reset -q --hard FETCH_HEAD
    base=$(git rev-parse HEAD)
    python3 outils/autonome.py --ordinateur-actif && return 0
    (cd /tmp/neuf && cp $fichiers "$OLDPWD")
    git add $fichiers
    amende=""; [ "$(git log -1 --format=%s)" = "$MESSAGE" ] && amende="--amend"
    if git commit -q $amende -m "$MESSAGE" && git push -q --force-with-lease=main:$base origin HEAD:main; then
      gh api -X POST "repos/$GITHUB_REPOSITORY/pages/builds" > /dev/null && echo "$(date +%H:%M) publié"
      return 0
    fi
    sleep 5
  done
  echo "Publication refusée, nouvel essai au prochain tour."
}

while :; do
  debut=$(date +%s)
  git fetch -q --depth 2 origin main && git reset -q --hard FETCH_HEAD
  if python3 outils/autonome.py --ordinateur-actif; then echo "L'ordinateur publie : fin du relais."; exit 0; fi
  if [ -n "$RELAIS_CLE" ] && python3 -u outils/autonome.py; then
    python3 outils/complement.py
    timeout 150 python3 -u outils/balises_monde.py || true
    publier
  else
    git checkout -q . ; python3 -u outils/secours.py && publier
  fi
  [ -n "$RELAIS_CLE" ] || exit 0                      # sans la clé : un seul passage suffit (neige et thermiques, toutes les 3 h)
  [ "$(date +%s)" -lt "$fin" ] || exit 0
  attente=$(( 600 - $(date +%s) + debut )); [ "$attente" -gt 60 ] || attente=60
  sleep "$attente"
done
