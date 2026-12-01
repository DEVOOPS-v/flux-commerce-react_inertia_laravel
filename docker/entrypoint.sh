#!/bin/sh
set -eu
cd /var/www/html
# Utility commands (for example key:generate --show) do not initialize the service.
if [ "$#" -gt 0 ] && [ "$1" != "apache2-foreground" ]; then
    exec "$@"
fi
: "${APP_KEY:?Set a stable Laravel APP_KEY in the service environment.}"
php -r '$key = getenv("APP_KEY"); if (!str_starts_with($key, "base64:") || strlen(base64_decode(substr($key, 7), true) ?: "") !== 32) { fwrite(STDERR, "APP_KEY must be a valid Laravel base64 key.\n"); exit(1); }'
export APP_URL="${APP_URL:-${RENDER_EXTERNAL_URL:-http://localhost:8080}}"
export PORT="${PORT:-10000}"
export DB_DATABASE="${DB_DATABASE:-/var/data/database.sqlite}"
export PUBLIC_STORAGE_PATH="${PUBLIC_STORAGE_PATH:-/var/data/uploads}"
case "$PORT" in ''|*[!0-9]*) echo 'PORT must be numeric.' >&2; exit 1;; esac
if [ "$PORT" -lt 1 ] || [ "$PORT" -gt 65535 ]; then echo 'Invalid PORT.' >&2; exit 1; fi
if [ "${DB_CONNECTION:-sqlite}" != sqlite ]; then echo 'This image is configured for SQLite.' >&2; exit 1; fi
case "$DB_DATABASE" in /*) ;; *) echo 'DB_DATABASE must be an absolute path.' >&2; exit 1;; esac
mkdir -p "$(dirname "$DB_DATABASE")" "$PUBLIC_STORAGE_PATH" /var/data/backups \
    storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache
touch "$DB_DATABASE"
chown www-data:www-data "$(dirname "$DB_DATABASE")" "$DB_DATABASE" /var/data/backups
chown -R www-data:www-data "$PUBLIC_STORAGE_PATH" storage bootstrap/cache
chmod 660 "$DB_DATABASE"
php artisan config:clear --no-interaction
# The disk is mounted only at runtime, so migrations belong here, not in the build.
gosu www-data php artisan migrate --force --no-interaction
if [ "${SEED_DEMO_DATA:-false}" = true ]; then
    gosu www-data php artisan db:seed --class=RenderCatalogSeeder --force --no-interaction
fi
if [ -n "${ADMIN_EMAIL:-}${ADMIN_PASSWORD:-}" ]; then
    gosu www-data php artisan app:bootstrap-admin --no-interaction
fi
php artisan storage:link --no-interaction
gosu www-data php artisan config:cache --no-interaction
gosu www-data php artisan route:cache --no-interaction
gosu www-data php artisan view:cache --no-interaction
exec "$@"
