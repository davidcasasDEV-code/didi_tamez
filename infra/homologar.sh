#!/usr/bin/env bash
# Copia el sistema de este repositorio al de otro aliado, sin tocar lo propio de aquel (cliente/ e infra/outputs.env).
#   bash infra/homologar.sh ../didi-torres-coeh      → después: revisar, commit y deploy desde ese repositorio
set -euo pipefail
AQUI="$(cd "$(dirname "$0")/.." && pwd)"; DEST="$(cd "${1:?Falta la carpeta del otro aliado}" && pwd)"
[ "$AQUI" != "$DEST" ] || { echo "ALTO: es la misma carpeta" >&2; exit 1; }
[ -f "$DEST/cliente/cliente.json" ] || { echo "ALTO: $DEST no tiene cliente/cliente.json" >&2; exit 1; }
if [ -d "$DEST/.git" ] && [ -n "$(git -C "$DEST" status --porcelain)" ]; then echo "ALTO: $DEST tiene cambios sin guardar" >&2; exit 1; fi
for d in backend web demo infra pruebas; do
  mkdir -p "$DEST/$d"
  (cd "$DEST/$d" && find . -mindepth 1 -maxdepth 1 ! -name outputs.env ! -name .build -exec rm -rf {} +)
  (cd "$AQUI/$d" && tar cf - --exclude=outputs.env --exclude=.build .) | (cd "$DEST/$d" && tar xf -)
done
cp "$AQUI/.gitignore" "$DEST/.gitignore"
echo "Homologado: $DEST"
