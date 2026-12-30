#!/usr/bin/env bash
# Despliega el portal (web/ → S3 + invalidación de CloudFront) y, con "api", también el código de la Lambda.
#   AWS_PROFILE=didi-tamez bash infra/deploy.sh          # solo portal
#   AWS_PROFILE=didi-tamez bash infra/deploy.sh api      # portal + Lambda
set -euo pipefail
export AWS_PAGER="" MSYS_NO_PATHCONV=1
HERE="$(cd "$(dirname "$0")" && pwd)"
if [ "${1:-}" = "api" ]; then bash "$HERE/setup.sh" >/dev/null; echo "Lambda actualizada"; fi
source "$HERE/outputs.env"
# Seguro: lo que se publica y a dónde se publica deben ser del mismo aliado (cliente/cliente.json)
[ "$FUNCTION" = "$(cd "$HERE/.." && node -p "require('./cliente/cliente.json').prefijo")_API" ] || { echo "ALTO: outputs.env es de otro aliado" >&2; exit 1; }

V=$(date +%Y%m%d%H%M%S)
VER_ANTERIOR=$( (curl -s "$PORTAL_URL/version.json" || true) | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{process.stdout.write(JSON.parse(d).version||"")}catch{}})')
OUT="$HERE/.build/web"; rm -rf "$OUT"; mkdir -p "$OUT"; cp -r "$HERE/../web/." "$OUT/"
sed -i "s/__V__/$V/g" "$OUT/index.html" "$OUT/sw.js"
(cd "$HERE" && node marca.mjs .build/web "$PORTAL_URL")   # nombre, contactos, QR y novedades de este aliado
# Versión visible (la más reciente de web/novedades.json): se muestra en el portal con lo que se agregó
VER=$(node -e 'process.stdout.write(require(process.argv[1])[0].version)' "$(command -v cygpath >/dev/null && cygpath -w "$OUT/novedades.json" || echo "$OUT/novedades.json")")
# version.json: el portal abierto la consulta cada 20 s y se recarga solo cuando cambia (nadie se queda con código viejo)
printf '{"v":"%s","version":"%s"}' "$V" "$VER" > "$OUT/version.json"
echo "Versión $VER (build $V)"
W="$OUT"; command -v cygpath >/dev/null && W="$(cygpath -w "$OUT")"

# html/js/css: no-cache (el navegador revalida con ETag en cada carga → siempre la versión nueva)
# docs/ lo escribe la Lambda (Anexo D subido desde Administración): nunca se toca aquí.
aws s3 sync "$W" "s3://$BUCKET" --delete --exclude "assets/*" --exclude "docs/*" --cache-control "no-cache" --region "$REGION"
# imágenes: caché de 7 días
aws s3 sync "$W/assets" "s3://$BUCKET/assets" --delete --cache-control "public, max-age=604800" --region "$REGION"
aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION_ID" --paths "/*" --query Invalidation.Id --output text
echo "Portal publicado: $PORTAL_URL"

# Aviso push a los dispositivos suscritos, solo si cambió el número de versión (no en cada publicación)
if [ "$VER" != "$VER_ANTERIOR" ] && [ "${SIN_AVISO:-}" != "1" ]; then
  TIT=$(node -e 'process.stdout.write(require(process.argv[1])[0].titulo||"")' "$(command -v cygpath >/dev/null && cygpath -w "$OUT/novedades.json" || echo "$OUT/novedades.json")")
  PAY=$(node -e 'process.stdout.write(JSON.stringify({tarea:"push_version",version:process.argv[1],titulo:process.argv[2]}))' "$VER" "$TIT")
  RES="$OUT/../push-res.json"; command -v cygpath >/dev/null && RES="$(cygpath -w "$OUT/../push-res.json")"
  aws lambda invoke --function-name "$FUNCTION" --region "$REGION" --cli-binary-format raw-in-base64-out --payload "$PAY" "$RES" >/dev/null \
    && echo "Aviso de versión $VER enviado: $(cat "$OUT/../push-res.json")"
fi
