# MannyTransfer - Classroom Exchange Simulation

A complete, production-grade cryptocurrency exchange simulation designed for educational environments. Students can experience real trading mechanics in a safe, controlled setting with no actual money or crypto involved.

## 🎯 Project Overview

MannyTransfer provides a full-featured exchange platform including:

- **Authentication & Security**: Email verification, TOTP 2FA, password reset, rate limiting
- **User Management**: KYC document upload/review, account freezing, role-based access control
- **Wallet System**: Simulated balances for BTC, ETH, USDT with deposit/withdrawal workflows
- **Order Book Trading**: Real-time limit and market orders with proper matching engine
- **Portfolio Management**: Balance tracking, order history, trade visualization
- **Admin Controls**: System settings (trading pause, rate limits), transaction management, audit logs
- **Instructor Tools**: Kill-switch for trading, KYC approval, manual balance adjustments

## 💼 Recruiter Snapshot

If you're reviewing this project as part of my portfolio (GitHub: **[@KennethSan](https://github.com/KennethSan)**), here are the takeaways:

- **Production realism** – Dockerized Laravel + React stack with queues, Redis, TLS-terminating Nginx, and seeded data flows.
- **Operational tooling** – Full instructor/admin control plane, KYC workflows, audit logging, and system toggles suitable for classroom scenarios.
- **User experience polish** – Dark glassmorphism UI with consistent typography, responsive layouts, and custom iconography.
- **Market integrations** – Live CoinGecko pricing with fallbacks, synthetic order flow, and normalized ticker data to resist stale prints.
- **Security focus** – Argon2id hashing, Sanctum token hygiene, 2FA + backup codes, and comprehensive throttling.

## 🎨 UI Showcase

Below are direct screenshots from the running application. Each screen highlights a distinct workflow—from onboarding to live trading and admin oversight.

<table>
   <tr>
      <td><img src="docs/screenshots/screenshot-2025-11-17-222932.jpg" alt="Landing hero" width="360" /></td>
      <td><img src="docs/screenshots/screenshot-2025-11-17-223027.jpg" alt="Auth screens" width="360" /></td>
      <td><img src="docs/screenshots/screenshot-2025-11-17-223045.jpg" alt="Trading dashboard" width="360" /></td>
   </tr>
   <tr>
      <td><img src="docs/screenshots/screenshot-2025-11-17-223102.jpg" alt="Market depth" width="360" /></td>
      <td><img src="docs/screenshots/screenshot-2025-11-17-223117.jpg" alt="Order placement" width="360" /></td>
      <td><img src="docs/screenshots/screenshot-2025-11-17-223129.jpg" alt="Portfolio view" width="360" /></td>
   </tr>
   <tr>
      <td><img src="docs/screenshots/screenshot-2025-11-17-223141.jpg" alt="Transactions feed" width="360" /></td>
      <td><img src="docs/screenshots/screenshot-2025-11-17-223251.jpg" alt="KYC review" width="360" /></td>
      <td><img src="docs/screenshots/screenshot-2025-11-17-223307.jpg" alt="Audit logs" width="360" /></td>
   </tr>
   <tr>
      <td><img src="docs/screenshots/screenshot-2025-11-17-223329.jpg" alt="System metrics" width="360" /></td>
      <td><img src="docs/screenshots/screenshot-2025-11-17-223342.jpg" alt="Admin system controls" width="360" /></td>
      <td></td>
   </tr>
</table>

> Full-resolution JPEGs live under `docs/screenshots/` so recruiters can inspect every screen directly in the repository.

## 🏗️ Architecture

### Tech Stack

**Backend**:
- Laravel 12 (PHP 8.2+)
- PostgreSQL 15+ (primary database)
- Redis (caching, queues, rate limiting)
- Laravel Sanctum (API authentication)

**Frontend**:
- React 18 with TypeScript
- Vite (build tool)
- TailwindCSS (styling)
- React Router (routing)

**Infrastructure**:
- Docker Compose orchestration
- Nginx (web server & reverse proxy)
- MailHog (email testing)
- Laravel queue workers (order matching, notifications)

### Service Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Docker Network                        │
├─────────────────────────────────────────────────────────────┤
│                                                               │
│  ┌─────────┐    ┌──────────┐    ┌──────────┐    ┌────────┐ │
│  │  Nginx  │───>│ Laravel  │───>│  Postgres │    │ Redis  │ │
│  │  (web)  │    │   (api)  │    │    (db)   │    │(cache) │ │
│  └─────────┘    └──────────┘    └──────────┘    └────────┘ │
│       │              │                                        │
│       │         ┌────────────┐                                │
│       │         │   Queue    │                                │
│       │         │  Worker    │                                │
│       │         └────────────┘                                │
│       │                                                        │
│  ┌──────────┐                        ┌──────────┐            │
│  │  React   │                        │ MailHog  │            │
│  │ (client) │                        │  (mail)  │            │
│  └──────────┘                        └──────────┘            │
│                                                               │
└─────────────────────────────────────────────────────────────┘
```

## 📁 Directory Structure

```
mannytransfer/
├── api/                         # Laravel backend
│   ├── app/
│   │   ├── Http/Controllers/Api/
│   │   │   ├── Admin/           # Admin-only endpoints
│   │   │   ├── AuthController.php
│   │   │   ├── MarketController.php
│   │   │   ├── OrderController.php
│   │   │   └── ...
│   │   ├── Jobs/
│   │   │   └── MatchOrderJob.php  # Asynchronous order matching
│   │   ├── Models/              # Eloquent models
│   │   ├── Providers/
│   │   │   └── AppServiceProvider.php  # Rate limiters, gates
│   │   └── Support/
│   │       ├── SystemSettings.php
│   │       └── Totp.php
│   ├── database/
│   │   ├── migrations/          # Database schema
│   │   └── seeders/             # Test data
│   ├── routes/
│   │   └── api.php              # API routes
│   └── tests/
│       └── Feature/             # Integration tests
├── client/                      # React frontend
│   ├── src/
│   │   ├── components/
│   │   ├── contexts/
│   │   │   └── AuthContext.tsx
│   │   ├── layouts/
│   │   │   ├── ProtectedLayout.tsx
│   │   │   └── AdminLayout.tsx
│   │   ├── pages/
│   │   │   ├── auth/            # Login, register, 2FA
│   │   │   ├── dashboard/       # Portfolio, trading, orders
│   │   │   └── admin/           # Admin pages
│   │   ├── routes/
│   │   │   └── AppRouter.tsx
│   │   └── types.ts             # TypeScript interfaces
│   └── package.json
├── docker-compose.yml           # Service orchestration
├── deploy/
│   └── nginx/
│       └── nginx.conf           # Nginx configuration
└── README.md
```

## 🚀 Getting Started

### Prerequisites

- Docker & Docker Compose
- Node.js 18+ (for local development)
- Git

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd mannytransfer
   ```

2. **Set up environment files**
   ```bash
   cp api/.env.example api/.env
   cp client/.env.example client/.env
   ```

3. **Configure API environment** (`api/.env`)
   ```env
   APP_ENV=local
   APP_DEBUG=true
   APP_KEY=                         # Generate with: php artisan key:generate

   DB_CONNECTION=pgsql
   DB_HOST=db
   DB_PORT=5432
   DB_DATABASE=mannytransfer
   DB_USERNAME=mannytransfer
   DB_PASSWORD=mannytransfer_secret

   REDIS_HOST=redis
   REDIS_PORT=6379

   QUEUE_CONNECTION=redis
   CACHE_STORE=redis
   SESSION_DRIVER=redis

   MAIL_MAILER=smtp
   MAIL_HOST=mailhog
   MAIL_PORT=1025
   ```

4. **Configure client environment** (`client/.env`)
   ```env
   VITE_API_URL=http://localhost:8080/api
   ```

5. **Start services**
   ```bash
   docker-compose up -d
   ```

   The compose stack now includes a `scheduler` container that runs `php artisan schedule:run` every minute. This keeps external market prices in sync so market orders always have a live reference.

6. **Install dependencies & migrate**
   ```bash
   docker-compose exec api composer install
   docker-compose exec api php artisan key:generate
   docker-compose exec api php artisan migrate:fresh --seed
   docker-compose exec client npm install
   ```

7. **Access the application**
   - Frontend: http://localhost:5173
   - Backend API: http://localhost:8080/api
   - MailHog: http://localhost:8025

### Live Market Data

- Prices for `BTC/USDT` and `ETH/USDT` are pulled from CoinGecko via `php artisan market:prices` and cached for quick access.
- The scheduler container refreshes prices every minute automatically. To refresh manually (useful during development), run:
   ```bash
   docker-compose exec api php artisan market:prices
   ```

### Default Admin Account

After seeding:
- Email: `admin@mannytransfer.test`
- Password: `ChangeMeNow!23`
- TOTP secret: `JBSWY3DPEHPK3PXP` (scan or enter manually in your authenticator app)
- Backup codes: `ADMIN-1A2B`, `ADMIN-3C4D`, `ADMIN-5E6F`, `ADMIN-7G8H`, `ADMIN-9J0K`, `ADMIN-L1M2`, `ADMIN-N3P4`, `ADMIN-Q5R6`

> **Tip:** The admin account requires a 6-digit code from your authenticator on every login. Use the secret above to set up Google Authenticator (or similar) and keep the backup codes in a safe place.

## 🔒 Security Features

### Authentication
- **Argon2id password hashing** (Laravel default)
- **Email verification** required for sensitive operations
- **TOTP Two-Factor Authentication** (Google Authenticator compatible)
- **Backup codes** for 2FA recovery
- **Password reset** via token-based flow
- **Session management** with Sanctum tokens

### Rate Limiting
- Login attempts: 5 per minute
- Email verification: 6 per minute
- Password reset requests: 3 per hour
- Order placement: Dynamic (configurable per-minute limit)

### Access Control
- Role-based authorization (user/admin)
- Gate-based admin access (`can:access-admin`)
- User-specific resource ownership checks
- Frozen account blocking

### Input Validation
- Laravel Form Requests for all endpoints
- Type-safe validation rules
- SQL injection prevention (Eloquent ORM)
- XSS protection (React auto-escaping)

### Audit Logging
All critical actions logged with:
- Actor user ID
- Action type
- Target resource
- IP address & user agent
- Metadata (amounts, status changes, etc.)

### System Controls
- **Trading pause** (instructor kill-switch)
- **Order rate limiting** (per-user throttling)
- **Account freezing** (block all operations)
- **KYC requirements** (configurable)

## 📊 Database Schema

### Core Tables

**users**
- id, name, email, password_hash
- mfa_secret, mfa_backup_codes
- role (user/admin), kyc_status, is_frozen
- email_verified_at, last_login_at, last_login_ip

**kyc_documents**
- id, user_id, doc_type, file_path, storage_disk
- status (pending/approved/rejected)
- reviewer_id, reviewed_at, notes

**assets**
- id, symbol (BTC, ETH, USDT), name, precision
- withdrawal_fee, is_tradable, is_withdrawable

**wallets**
- id, user_id, asset_id
- balance_available, balance_locked
- is_primary

**orders**
- id, user_id, market (BTC/USDT)
- side (buy/sell), type (limit/market)
- price, quantity, quantity_filled, quote_quantity_filled
- status (open/partially_filled/filled/cancelled)
- created_at, cancelled_at

**trades**
- id, market, buy_order_id, sell_order_id
- taker_user_id, maker_user_id
- price, quantity, quote_quantity
- taker_side, created_at

**transactions**
- id, user_id, asset_id
- type (deposit/withdraw), amount
- status (pending/approved/rejected)
- approved_at, reviewer_id, notes

**audit_logs**
- id, actor_user_id, action
- target_type, target_id
- ip, user_agent, metadata_json
- created_at

**system_settings**
- key (trading_paused, order_rate_limit_per_minute)
- value, type (boolean/integer/string)
- updated_at

## 🔧 API Endpoints

### Public Routes

```
POST   /api/auth/register          # Create account
POST   /api/auth/login             # Login (returns token)
POST   /api/auth/email/verify      # Verify email with code
POST   /api/auth/password/forgot   # Request reset token
POST   /api/auth/password/reset    # Reset password
```

### Authenticated Routes

```
POST   /api/auth/logout
GET    /api/auth/me                # Get profile
POST   /api/auth/email/resend      # Resend verification email
GET    /api/auth/totp/setup        # Get QR code for 2FA
POST   /api/auth/totp/enable       # Enable 2FA
POST   /api/auth/totp/disable      # Disable 2FA

GET    /api/assets                 # List tradeable assets
GET    /api/wallets                # User wallet balances

GET    /api/market/orderbook       # Order book snapshot
GET    /api/market/trades          # Recent trades
GET    /api/market/ticker          # 24h stats
GET    /api/market/markets         # Available markets

GET    /api/orders                 # User order history
POST   /api/orders                 # Place order
POST   /api/orders/{id}/cancel     # Cancel order

GET    /api/transactions           # Transaction history
POST   /api/transactions/deposit   # Request deposit
POST   /api/transactions/withdraw  # Request withdrawal

GET    /api/kyc/documents          # KYC submissions
POST   /api/kyc/documents          # Upload KYC document
```

### Admin Routes

```
GET    /api/admin/users            # List all users
PATCH  /api/admin/users/{id}       # Update user (freeze, role)

GET    /api/admin/kyc/documents    # All KYC submissions
GET    /api/admin/kyc/documents/{id}/download
POST   /api/admin/kyc/documents/{id}/review

GET    /api/admin/transactions     # All transactions
POST   /api/admin/transactions/{id}/approve
POST   /api/admin/transactions/{id}/reject
POST   /api/admin/transactions/credit   # Credit user balance
POST   /api/admin/transactions/debit    # Debit user balance

GET    /api/admin/audit-logs       # Full audit trail

GET    /api/admin/system/settings  # Get system flags
PUT    /api/admin/system/settings  # Update trading pause/limits
```

## 🎮 Trading System

### Order Matching Engine

**Architecture**:
- Orders placed via API immediately lock required funds
- `MatchOrderJob` dispatched to queue for asynchronous processing
- Matching follows **price-time priority**:
  - Buy orders: match against best asks (lowest price first)
  - Sell orders: match against best bids (highest price first)
  - Same price → earliest order wins (FIFO)

**Order Lifecycle**:
1. User submits order → API validates balance
2. Funds locked in wallet (`balance_locked` increased)
3. Order saved with status `open`
4. Job queued for matching
5. Matching engine finds counterparties, creates trades
6. Orders marked `filled` or `partially_filled`
7. Funds released/transferred atomically

**Atomicity**:
- All matching within DB transactions
- Row-level locking (`lockForUpdate()`)
- Prevents race conditions and double-spending

### Market Data

- **Order Book**: Cached for 1 second to reduce load
- **Recent Trades**: Last 50-200 trades per market
- **Ticker**: 24h high/low/volume/change (cached 10s)

## 👨‍🏫 Instructor Features

### System Control Panel (`/admin/system`)

**Trading Pause**:
- Instantly blocks all new order placement
- Existing orders remain open
- Students see "Trading paused by instructor" message
- Use case: Freeze market during lecture/discussion

**Order Rate Limiting**:
- Set max orders per user per minute (1-100)
- Prevents spam and simulates realistic constraints
- Dynamically adjustable without restart

### Admin Dashboard (`/admin`)

**KYC Queue** (`/admin/kyc`):
- Review uploaded documents
- Approve/reject with notes
- Download original files

**User Management** (`/admin/users`):
- View all accounts
- Freeze/unfreeze users
- Change roles (promote to admin)

**Transaction Control** (`/admin/transactions`):
- Approve/reject deposit/withdrawal requests
- Manually credit/debit balances (for simulations)
- Audit all balance changes

**Audit Logs** (`/admin/audit`):
- Full trail of all actions
- Filter by user, action type, date
- IP addresses & user agents logged

## 🧪 Testing

### Backend (PHPUnit)

```bash
docker-compose exec api php artisan test
```

**Test Coverage**:
- Email verification flow
- TOTP 2FA enable/disable
- Password reset workflow
- Order placement validation
- Admin authorization checks

### Frontend (Vitest - TODO)

```bash
cd client
npm run test
```

## 🔨 Development Workflow

### Running Locally

**Backend** (hot reload):
```bash
docker-compose exec api php artisan serve --host=0.0.0.0 --port=8000
```

**Frontend** (Vite dev server):
```bash
cd client
npm run dev
```

### Code Quality

**Backend**:
```bash
# PHPStan static analysis
docker-compose exec api ./vendor/bin/phpstan analyse

# Code style (PSR-12)
docker-compose exec api ./vendor/bin/php-cs-fixer fix
```

**Frontend**:
```bash
# ESLint
npm run lint

# Type check
npm run typecheck

# Format
npm run format
```

### Database Management

**Reset & seed**:
```bash
docker-compose exec api php artisan migrate:fresh --seed
```

**Create migration**:
```bash
docker-compose exec api php artisan make:migration create_example_table
```

**Rollback**:
```bash
docker-compose exec api php artisan migrate:rollback
```

### Queue Management

**Run worker** (development):
```bash
docker-compose exec api php artisan queue:work --verbose
```

**Monitor jobs**:
```bash
docker-compose exec api php artisan queue:listen
```

## 🌐 Design Inspiration

UI design inspired by: https://zutomayo.net/

**Key Design Elements**:
- Dark mode with gradient backgrounds
- Glassmorphism surfaces (backdrop-blur)
- Rounded corners (border-radius: 1.5rem+)
- Soft shadows with color tints
- Subtle borders (white/10 opacity)
- Smooth transitions on interactive elements

## 📝 Classroom Setup Guide

### Pre-Session Preparation

1. **Start services**: `docker-compose up -d`
2. **Reset database**: `php artisan migrate:fresh --seed`
3. **Verify admin access**: Login as `admin@mannytransfer.local`
4. **Seed demo balances**: Use admin credit feature to fund student accounts
5. **Configure rate limits**: Set appropriate order throttles via `/admin/system`

### During Session

1. **Student Onboarding**:
   - Register accounts
   - Submit mock KYC documents
   - Instructor approves KYC
   - Students enable 2FA (optional but recommended)

2. **Funding**:
   - Students request deposits
   - Instructor approves via `/admin/transactions`
   - Or instructor directly credits balances

3. **Trading Exercise**:
   - Students place limit/market orders
   - Observe real-time order matching
   - Monitor order book dynamics
   - Review trade history

4. **Emergency Controls**:
   - Use trading pause to freeze market
   - Adjust rate limits if spam occurs
   - Freeze individual users if needed

### Post-Session

1. **Review audit logs** (`/admin/audit`) for student activity
2. **Export data** (custom SQL queries on `trades`, `orders`)
3. **Reset for next class**: `php artisan migrate:fresh --seed`

## 🚧 Known Limitations & Future Work

**Current Limitations**:
- No real-time WebSocket updates (polling only)
- Market orders require price estimation
- Single market liquidity (no multi-market routing)
- KYC documents stored locally (no S3 integration)
- Email via MailHog (no production mailer)

**Planned Enhancements**:
- [ ] WebSocket order book updates (Laravel Broadcasting)
- [ ] Price charts (TradingView/Chart.js)
- [ ] Advanced order types (stop-loss, trailing stop)
- [ ] Margin trading simulation
- [ ] Portfolio performance analytics
- [ ] Export reports (PDF/CSV)
- [ ] SMS notifications (Twilio integration)
- [ ] S3-compatible storage for uploads
- [ ] Multi-tenancy (multiple classes)

## 📚 Learning Objectives

Students will gain hands-on experience with:

1. **Exchange Mechanics**:
   - Order book structure
   - Bid/ask spreads
   - Market vs. limit orders
   - Order matching algorithms
   - Trade execution

2. **Security Practices**:
   - Two-factor authentication
   - Secure password management
   - Email verification
   - Session management
   - Audit trails

3. **API Integration**:
   - RESTful API consumption
   - Authentication tokens
   - Error handling
   - Rate limiting

4. **Financial Concepts**:
   - Wallet management
   - Transaction lifecycle
   - KYC/AML procedures (simulated)
   - Balance reconciliation

## 🤝 Contributing

This is an educational project. Contributions welcome:

1. Fork repository
2. Create feature branch
3. Write tests
4. Submit pull request

## 📄 License

MIT License - See LICENSE file

## 🙏 Acknowledgments

- Laravel Framework
- React & Vite
- TailwindCSS
- ZUTOMAYO (design inspiration)

---

**Built with ❤️ for education by the MannyTransfer Team**
