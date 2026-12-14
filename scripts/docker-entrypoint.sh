#!/bin/sh
set -e

# Migrations run before the server on the normal start command. Operators can
# set AUTO_MIGRATE=false to run them separately, or run `node migrate.mjs`.
if [ "${AUTO_MIGRATE:-true}" != "false" ] && [ "$1" = "node" ] && [ "$2" = "server.js" ]; then
  echo "Running database migrations before startup..."
  node /app/migrate.mjs
fi

exec "$@"
