# MannyTransfer Mini-Binance Simulator

This repository scaffolds a secure, classroom-safe crypto exchange simulator built with **Laravel 12**, **React + Vite**, and **Docker Compose**. The initial setup focuses on infrastructure: container orchestration, HTTPS termination with `mkcert`, and project structure aligned with the course requirements.

## Project Layout

```
.
├── api/                # Laravel application (PHP-FPM) – run composer here
├── client/             # React + Vite frontend (TailwindCSS)
├── certs/              # Local development TLS certificates (generated via mkcert)
├── deploy/nginx/       # Nginx Dockerfile + config (serves API + built SPA)
├── docker-compose.yml  # Orchestrates services: web, api, client, db, redis, worker, mailhog
└── .env.example        # Root environment defaults shared by compose
```

## Prerequisites

- Docker Desktop 4.29+
- `mkcert` installed and trusted locally (<https://github.com/FiloSottile/mkcert>)
- (Optional) GNU Make for convenience shortcuts

## 1. Generate Dev TLS Certificates with mkcert

```bash
cd certs
mkcert -install
mkcert -key-file localhost-key.pem -cert-file localhost.pem localhost 127.0.0.1 ::1
```

These files are mounted into the Nginx container at runtime. Never commit real certificates.

## 2. Configure Environment Variables

```bash
cp .env.example .env
cp api/.env.example api/.env
cp client/.env.example client/.env
```

Adjust secrets (database password, APP_KEY, etc.) before starting the stack. The Laravel `.env` will be populated after `composer create-project`.

## 3. Bootstrap the Laravel Application

```bash
docker compose run --rm api composer create-project laravel/laravel . "^12.0"
docker compose run --rm api php artisan key:generate
```

Install required PHP extensions / packages inside `api` (queues, TOTP, etc.) as you flesh out the backend. The container already ships with PostgreSQL, Redis, and Argon2id support.

## 4. Install Frontend Dependencies

```bash
docker compose run --rm client npm install
```

Run the Vite dev server (hot reload) alongside the Docker stack:

```bash
docker compose up client
```

For production-style builds, execute `npm run build` to emit files into `client/dist` (served by Nginx).

## 5. Start the Full Stack

```bash
docker compose up -d --build
```

Available endpoints once services are healthy:

- Nginx reverse proxy (HTTPS): <https://localhost>
- React dev server (HTTPs proxied): <https://localhost:5173> (uses mkcert certs if provided)
- Mailhog UI: <http://localhost:8025>
- PostgreSQL: `localhost:5432`
- Redis: `localhost:6379`

> **Tip:** The `worker` service idles until `artisan` exists, so it won’t crash during early scaffolding.

## Next Steps

1. **Backend domain modeling**: use Laravel migrations/seeders for users, assets, wallets, KYC docs, orders, trades, transactions, and audit logs.
2. **Security hardening**: lock down sessions, CSRF, rate limiting, and Argon2id hashing per specification.
3. **Matching engine**: implement queued job with DB transactions and `SELECT ... FOR UPDATE` locking for deterministic fills.
4. **Frontend UX**: build the React SPA (inspired by <https://zutomayo.net/>) that consumes the secure API, with authenticated flows and admin console.
5. **Automation**: wire up PHPUnit/Pest, Vitest/RTL, PHPStan, ESLint, and CI scripts.

## Troubleshooting

- If Nginx fails to start, ensure `certs/localhost.pem` and `certs/localhost-key.pem` exist and have readable permissions.
- On Windows, run Docker Desktop with WSL2 backend for better filesystem performance.
- When developing with Vite over HTTPS, confirm the mkcert CA is trusted in your browser/OS.

Feel free to iterate on this scaffold—the infrastructure is in place so you can focus on implementing the secure exchange features mandated by your professor.
