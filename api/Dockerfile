# syntax=docker/dockerfile:1.6

FROM php:8.3-fpm-alpine AS base

ARG USER_ID=1000
ARG GROUP_ID=1000

ENV PHP_OPCACHE_VALIDATE_TIMESTAMPS=1 \
    PHP_OPCACHE_MAX_ACCELERATED_FILES=20000 \
    PHP_OPCACHE_MEMORY_CONSUMPTION=256 \
    PHP_OPCACHE_INTERNED_STRINGS_BUFFER=16 \
    PHP_ERROR_REPORTING=E_ALL \
    PHP_DISPLAY_ERRORS=On \
    PHP_DISPLAY_STARTUP_ERRORS=On \
    COMPOSER_ALLOW_SUPERUSER=1

RUN apk add --no-cache \
        bash \
        git \
        icu-data-full \
        icu-dev \
        libpq \
        libzip \
        libzip-dev \
        oniguruma-dev \
        openssl \
        shadow \
        tzdata \
    && apk add --no-cache --virtual .build-deps \
        $PHPIZE_DEPS \
        linux-headers \
        postgresql-dev \
        zlib-dev \
    && docker-php-ext-install \
        bcmath \
        intl \
        mbstring \
        opcache \
        pcntl \
        pdo \
        pdo_pgsql \
        zip \
    && pecl install redis \
    && docker-php-ext-enable redis \
    && apk del .build-deps

COPY --from=composer:2.7 /usr/bin/composer /usr/local/bin/composer

RUN set -eux; \
    addgroup -g "${GROUP_ID}" appuser; \
    adduser -D -G appuser -u "${USER_ID}" appuser; \
    mkdir -p /var/www/html /tmp/composer-cache /usr/local/var/run; \
    chown -R appuser:appuser /var/www/html /tmp/composer-cache /usr/local/var/run

WORKDIR /var/www/html

USER appuser

CMD ["php-fpm", "-R"]

FROM base AS app

WORKDIR /var/www/html

COPY --chown=appuser:appuser . /var/www/html

RUN if [ -f composer.json ]; then \
        composer install --no-interaction --prefer-dist --optimize-autoloader; \
    fi
