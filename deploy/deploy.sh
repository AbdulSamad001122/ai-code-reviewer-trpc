#!/usr/bin/env bash
# TheShip API — build & deploy on lab-01
#   ./deploy/deploy.sh            build + restart
#   ./deploy/deploy.sh --pull     git pull first
set -euo pipefail

cd "$(dirname "$0")/.."
COMPOSE="docker compose -f docker-compose.prod.yml"
KEEPALIVE=oracle-keepalive
URL="https://theship-api.140.245.5.238.sslip.io"

PULL=0
for arg in "$@"; do
  case "$arg" in
    --pull) PULL=1 ;;
    *) echo "unknown flag: $arg" >&2; exit 1 ;;
  esac
done

# Free the 2 vCPUs while we build (keepalive burns ~1 core).
if docker inspect "$KEEPALIVE" >/dev/null 2>&1; then
  docker stop "$KEEPALIVE" >/dev/null && echo "keepalive: paused for build"
  trap 'docker start "$KEEPALIVE" >/dev/null 2>&1 && echo "keepalive: resumed"' EXIT
fi

[ "$PULL" = 1 ] && git pull --ff-only

$COMPOSE build
$COMPOSE up -d api --wait || $COMPOSE up -d api

echo -n "waiting for $URL/health ... "
for i in $(seq 1 30); do
  if curl -sf -o /dev/null "$URL/health"; then echo "ok"; break; fi
  sleep 2
  [ "$i" = 30 ] && { echo "FAILED"; docker logs --tail 40 theship-api; exit 1; }
done

docker image prune -f >/dev/null 2>&1 || true
echo "theship deployed."
