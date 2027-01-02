#!/bin/sh
set -e

DEFAULT_UID="$(id -u nextjs)"
DEFAULT_GID="$(id -g nextjs)"
PUID="${PUID:-$DEFAULT_UID}"
PGID="${PGID:-$DEFAULT_GID}"

case "$PUID" in
  ''|*[!0-9]*)
    echo "PUID must be a numeric user id." >&2
    exit 1
    ;;
esac
case "$PGID" in
  ''|*[!0-9]*)
    echo "PGID must be a numeric group id." >&2
    exit 1
    ;;
esac

# Drop from the temporary root entrypoint to the requested runtime identity.
# An explicit Compose `user:` is left alone because it is already non-root.
if [ "$(id -u)" = "0" ]; then
  mkdir -p /app/backups /app/cover-cache
  for dir in /app/backups /app/cover-cache; do
    if [ "$(stat -c '%u:%g' "$dir")" != "$PUID:$PGID" ]; then
      chown -R "$PUID:$PGID" "$dir"
    fi
  done
  exec su-exec "$PUID:$PGID" "$0" "$@"
fi

# Migrations run before the server on the normal start command. Operators can
# set AUTO_MIGRATE=false to run them separately, or run `node migrate.mjs`.
if [ "${AUTO_MIGRATE:-true}" != "false" ] && [ "$1" = "node" ] && [ "$2" = "server.js" ]; then
  echo "Running database migrations before startup..."
  node /app/migrate.mjs
fi

exec "$@"
