#!/usr/bin/env bash
# Inverse camconsult.com.tn et application.camconsult.com.tn (20/12/2026) :
#   camconsult.com.tn / www        → application, nouvelle interface (127.0.0.1:5183)
#   application.camconsult.com.tn  → site vitrine (127.0.0.1:3000)
#
# Ni les noms de serveur, ni les certificats ne bougent : seule la cible (proxy_pass) de chaque bloc change, dans les blocs
# 80 ET 443 écrits par Certbot. cabinet.camconsult.com.tn (5181), test (5182) et monitor ne sont pas touchés.
# Sauvegarde avant, « nginx -t » après ; en cas d'échec, les fichiers d'origine sont remis et nginx n'est pas rechargé.
#
#   sudo bash inverser-domaines.sh            # inverse
#   sudo bash inverser-domaines.sh --annuler  # remet la dernière sauvegarde
set -euo pipefail

DISPO=${DISPO:-/etc/nginx/sites-enabled}
SNIP=${SNIP:-/etc/nginx/snippets/camconsult-application-api.conf}
SAUV_RACINE=${SAUV_RACINE:-/root/nginx-sauvegardes}

if [[ "${1:-}" == "--annuler" ]]; then
  derniere=$(ls -1d "$SAUV_RACINE"/inversion-* 2>/dev/null | tail -n 1)
  [[ -n "$derniere" ]] || { echo "Aucune sauvegarde dans $SAUV_RACINE."; exit 1; }
  while IFS='|' read -r cible copie; do cp -a "$copie" "$cible"; done < "$derniere/index"
  nginx -t && systemctl reload nginx
  echo "Remis à l'état de $derniere."
  exit 0
fi

# Les deux fichiers, trouvés par leur contenu (liens de sites-enabled résolus).
un_seul() { # $1 = motif ; affiche le seul fichier qui le contient
  local liste
  liste=$(grep -lE "$1" "$DISPO"/* 2>/dev/null | xargs -r -n1 readlink -f | sort -u)
  [[ $(printf '%s\n' "$liste" | grep -c .) -eq 1 ]] || { echo "Attendu un seul fichier pour « $1 », trouvé : ${liste:-aucun}"; exit 1; }
  printf '%s\n' "$liste"
}
VITRINE=$(un_seul 'proxy_pass http://127\.0\.0\.1:3000;')
APPLI=$(un_seul 'proxy_pass http://127\.0\.0\.1:5183;')
[[ "$VITRINE" != "$APPLI" ]] || { echo "Les deux sites sont dans le même fichier ($VITRINE) : inversion manuelle."; exit 1; }
grep -q 'server_name camconsult\.com\.tn' "$VITRINE" || { echo "$VITRINE ne sert pas camconsult.com.tn : arrêt."; exit 1; }
grep -q 'server_name application\.camconsult\.com\.tn' "$APPLI" || { echo "$APPLI ne sert pas application.camconsult.com.tn : arrêt."; exit 1; }
echo "Site vitrine : $VITRINE"
echo "Application  : $APPLI"

SAUV="$SAUV_RACINE/inversion-$(date +%F-%H%M%S)"
mkdir -p "$SAUV"
: > "$SAUV/index"
for f in "$VITRINE" "$APPLI"; do
  copie="$SAUV/$(basename "$f")"
  cp -a "$f" "$copie"
  echo "$f|$copie" >> "$SAUV/index"
done
[[ -f "$SNIP" ]] && echo "$SNIP|$SAUV/snippet.conf" >> "$SAUV/index" && cp -a "$SNIP" "$SAUV/snippet.conf"
echo "Sauvegarde : $SAUV"

annuler() {
  echo "nginx -t a échoué : remise des fichiers d'origine, nginx non rechargé."
  while IFS='|' read -r cible copie; do cp -a "$copie" "$cible"; done < "$SAUV/index"
  grep -q "$SNIP" "$SAUV/index" || rm -f "$SNIP"
  exit 1
}

# Routes propres à l'application (OCR long, messagerie en direct), ajoutées aux blocs de camconsult.com.tn.
mkdir -p "$(dirname "$SNIP")"
cat > "$SNIP" <<'NGINX'
# Inclus dans les blocs camconsult.com.tn (application, 127.0.0.1:5183). Voir deploy/inverser-domaines.sh.
location ~ ^/api/stock/(extract|extract-pages)$ {
    proxy_pass http://127.0.0.1:5183;
    proxy_http_version 1.1;
    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 300s;
    proxy_send_timeout 300s;
}
location = /api/events {
    proxy_pass http://127.0.0.1:5183;
    proxy_http_version 1.1;
    proxy_set_header Host              $host;
    proxy_set_header X-Real-IP         $remote_addr;
    proxy_set_header X-Forwarded-For   $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
    proxy_read_timeout 1h;
}
NGINX

# camconsult.com.tn : include des routes de l'application avant chaque « location / » du site, fichiers jusqu'à 15 Mo, puis 3000 → 5183.
perl -0pi -e 's{^([ \t]*)(location / \{\s*\n\s*proxy_pass http://127\.0\.0\.1:3000;)}{$1include snippets/camconsult-application-api.conf;\n$1$2}mg' "$VITRINE"
sed -i 's/client_max_body_size 6M;/client_max_body_size 15M;/' "$VITRINE"
grep -q 'client_max_body_size 15M;' "$VITRINE" || echo "Attention : client_max_body_size absent de $VITRINE (imports limités à 1 Mo) ; à ajouter à la main."
sed -i 's#proxy_pass http://127\.0\.0\.1:3000;#proxy_pass http://127.0.0.1:5183;#g' "$VITRINE"

# application.camconsult.com.tn : toutes ses routes vont au site vitrine.
sed -i 's#proxy_pass http://127\.0\.0\.1:5183;#proxy_pass http://127.0.0.1:3000;#g' "$APPLI"

nginx -t || annuler
systemctl reload nginx
echo "Inversion faite."
echo "  camconsult.com.tn             → application (5183) : $(grep -c 'include snippets/camconsult-application-api.conf' "$VITRINE") bloc(s) modifié(s)"
echo "  application.camconsult.com.tn → site vitrine (3000)"
echo "Annuler : sudo bash $0 --annuler"
