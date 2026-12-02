#!/bin/sh
set -eu
cd /var/www/html
# Utility commands (for example key:generate --show) do not initialize the service.
if [ "$#" -gt 0 ] && [ "$1" != "apache2-foreground" ]; then
    exec "$@"
fi
# Never expose exception details on Render or in production.
if [ "${RENDER:-}" = true ] || [ "${APP_ENV:-production}" = production ]; then
    export APP_DEBUG=false
fi
: "${APP_KEY:?Set a stable Laravel APP_KEY in the service environment.}"
php -r '$key = getenv("APP_KEY"); if (!str_starts_with($key, "base64:") || strlen(base64_decode(substr($key, 7), true) ?: "") !== 32) { fwrite(STDERR, "APP_KEY must be a valid Laravel base64 key.\n"); exit(1); }'
export APP_URL="${APP_URL:-${RENDER_EXTERNAL_URL:-http://localhost:8080}}"
export PORT="${PORT:-10000}"
export PUBLIC_STORAGE_PATH="${PUBLIC_STORAGE_PATH:-/var/data/uploads}"
case "$PORT" in ''|*[!0-9]*) echo 'PORT must be numeric.' >&2; exit 1;; esac
if [ "$PORT" -lt 1 ] || [ "$PORT" -gt 65535 ]; then echo 'Invalid PORT.' >&2; exit 1; fi
case "${DB_CONNECTION:-sqlite}" in
    sqlite)
        export DB_DATABASE="${DB_DATABASE:-/var/data/database.sqlite}"
        case "$DB_DATABASE" in /*) ;; *) echo 'DB_DATABASE must be an absolute path.' >&2; exit 1;; esac
        mkdir -p "$(dirname "$DB_DATABASE")" /var/data/backups
        touch "$DB_DATABASE"
        chown www-data:www-data "$(dirname "$DB_DATABASE")" "$DB_DATABASE" /var/data/backups
        chmod 660 "$DB_DATABASE"
        ;;
    pgsql)
        export DB_URL="${DB_URL:-${DATABASE_URL:-}}"
        export DB_MIGRATION_URL="${DB_MIGRATION_URL:-${DATABASE_URL_UNPOOLED:-}}"
        : "${DB_URL:?Set DB_URL or DATABASE_URL to your Neon PostgreSQL connection string.}"
        ;;
    *) echo 'Supported database drivers: sqlite and pgsql.' >&2; exit 1;;
esac
mkdir -p "$PUBLIC_STORAGE_PATH" storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache
chown -R www-data:www-data "$PUBLIC_STORAGE_PATH" storage bootstrap/cache
php artisan config:clear --no-interaction
# Use a direct Neon connection for migrations when the application uses pooling.
if [ "${DB_CONNECTION:-sqlite}" = pgsql ] && [ -n "${DB_MIGRATION_URL:-}" ]; then
    DB_URL="$DB_MIGRATION_URL" gosu www-data php artisan migrate --force --no-interaction
else
    gosu www-data php artisan migrate --force --no-interaction
fi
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
