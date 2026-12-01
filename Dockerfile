# syntax=docker/dockerfile:1
FROM php:8.3-apache-bookworm AS php-base
RUN apt-get update && apt-get install -y --no-install-recommends \
    gosu unzip ca-certificates libpq-dev libzip-dev libpng-dev libjpeg62-turbo-dev libfreetype6-dev \
    libicu-dev libonig-dev libsqlite3-dev \
    && docker-php-ext-configure gd --with-freetype --with-jpeg \
    && docker-php-ext-install -j"$(nproc)" pdo_sqlite pdo_pgsql mbstring bcmath intl zip gd opcache \
    && a2enmod rewrite headers \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /var/www/html

FROM php-base AS dependencies
COPY --from=composer:2 /usr/bin/composer /usr/local/bin/composer
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --prefer-dist --no-interaction --no-progress
COPY . .
RUN mkdir -p storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
    && composer dump-autoload --no-dev --optimize --no-interaction \
    && composer check-platform-reqs --no-dev

FROM node:22-bookworm-slim AS assets
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY resources ./resources
COPY public ./public
COPY vite.config.js tailwind.config.js postcss.config.js jsconfig.json ./
ENV VITE_APP_NAME=FLUX
RUN npm run build

FROM php-base AS production
ENV APP_ENV=production APP_DEBUG=false APP_NAME=FLUX \
    PORT=10000 DB_CONNECTION=sqlite DB_DATABASE=/var/data/database.sqlite \
    PUBLIC_STORAGE_PATH=/var/data/uploads \
    SESSION_DRIVER=database CACHE_STORE=database QUEUE_CONNECTION=sync \
    LOG_CHANNEL=stderr LOG_LEVEL=info MAIL_MAILER=log
COPY --from=dependencies /var/www/html /var/www/html
COPY --from=assets /app/public/build /var/www/html/public/build
COPY docker/apache.conf /etc/apache2/sites-available/000-default.conf
COPY docker/ports.conf /etc/apache2/ports.conf
COPY docker/php.ini /usr/local/etc/php/conf.d/flux.ini
COPY docker/entrypoint.sh /usr/local/bin/flux-entrypoint
RUN chmod +x /usr/local/bin/flux-entrypoint \
    && mkdir -p storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
    && chown -R www-data:www-data storage bootstrap/cache
EXPOSE 10000
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
    CMD php -r '$r = @file_get_contents("http://127.0.0.1:".getenv("PORT")."/up"); exit($r === false ? 1 : 0);'
ENTRYPOINT ["flux-entrypoint"]
CMD ["apache2-foreground"]
