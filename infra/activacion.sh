#!/usr/bin/env bash
# Genera una liga de activación (un solo uso, 7 días) para que la persona cree su propio usuario y contraseña.
#   AWS_PROFILE=didi-tamez bash infra/activacion.sh admin "Nombre"     # administrador del aliado
#   AWS_PROFILE=didi-tamez bash infra/activacion.sh dev                # cuenta técnica de ITIA
set -euo pipefail
export AWS_PAGER="" MSYS_NO_PATHCONV=1
HERE="$(cd "$(dirname "$0")" && pwd)"; source "$HERE/outputs.env"; mkdir -p "$HERE/.build"; cd "$HERE/.build"
PAY=$(node -p 'JSON.stringify({tarea:"crear_activacion",rol:process.argv[1],nombre:process.argv[2]||""})' "${1:?admin o dev}" "${2:-}")
aws lambda invoke --function-name "$FUNCTION" --region "$REGION" --cli-binary-format raw-in-base64-out --payload "$PAY" act.json >/dev/null
cat act.json; echo; rm -f act.json
