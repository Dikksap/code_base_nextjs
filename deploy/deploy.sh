#!/usr/bin/env bash
# Dijalankan systemd timer: pasang image baru bila ada. Gagal di langkah mana
# pun berarti aplikasi lama tetap jalan; lihat `journalctl -u mes-deploy`.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

exec 9>.deploy.lock
flock -n 9 || exit 0

compose=(docker compose -f docker-compose.prod.yml)

"${compose[@]}" up -d --wait db
"${compose[@]}" pull --quiet app

image=$("${compose[@]}" config --images app | grep code_base_nextjs)
wanted=$(docker image inspect -f '{{.Id}}' "$image")
container=$("${compose[@]}" ps -q app)
current=""
[ -z "$container" ] || current=$(docker inspect -f '{{.Image}}' "$container")

# .deployed = image terakhir yang migrasi dan healthcheck-nya sukses. Tanpa ini,
# `up -d` manual dengan image baru membuat migrasinya tidak pernah dijalankan.
deployed=$(cat .deployed 2>/dev/null || true)
[ "$wanted" != "$current" ] || [ "$wanted" != "$deployed" ] || exit 0

echo "memasang $image ($wanted)"
"${compose[@]}" run --rm migrate
"${compose[@]}" up -d --wait app
echo "$wanted" > .deployed
# Hanya image lama milik aplikasi ini; image aplikasi lain tidak disentuh.
docker image prune -f --filter label=org.opencontainers.image.source=https://github.com/Dikksap/code_base_nextjs
