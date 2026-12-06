#!/usr/bin/env bash
# Запуск админ-модуля в облаке без деплоя:  tools/admin.sh addTasks '{ tasks: [...] }'
# Нужен TGCLOUD_TOKEN. Модуль временно кладётся в tgcloud/endpoints/ и сразу удаляется.
set -euo pipefail
cd "$(dirname "$0")/.."
name="$1"; args="${2:-{\}}"
src="tools/admin/$name.js"; tmp="tgcloud/endpoints/zzadmin_$name.js"
[ -f "$src" ] || { echo "нет модуля $src" >&2; exit 2; }
cp "$src" "$tmp"; trap 'rm -f "$tmp"' EXIT
mkdir -p .tgcloud
npx tgcloud run "endpoints/zzadmin_$name" "$args" --ctx '{ initData: { user: { id: 0 } } }'
