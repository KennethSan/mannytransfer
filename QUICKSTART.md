# 🚀 Quick Start Guide - MannyTransfer

Get the exchange simulator running in under 10 minutes!

## Prerequisites Check

```bash
# Verify Docker is installed
docker --version
docker-compose --version

# Should show Docker version 20.10+ and Compose 2.0+
```

## Step 1: Clone & Setup (2 minutes)

```bash
# Clone repository
git clone <your-repo-url>
cd mannytransfer

# Copy environment files
cp api/.env.example api/.env
cp client/.env.example client/.env

# api/.env is pre-configured for Docker
# client/.env should have:
# VITE_API_URL=http://localhost:8080/api
```

## Step 2: Start Services (3 minutes)

```bash
# Start all containers
docker-compose up -d

# Check status (all should be "Up")
docker-compose ps

# Expected output:
# NAME                STATUS              PORTS
# mannytransfer-api   Up                  9000
# mannytransfer-db    Up                  5432
# mannytransfer-redis Up                  6379
# mannytransfer-web   Up                  0.0.0.0:8080->80
# mannytransfer-client Up                 0.0.0.0:5173->5173
# mannytransfer-worker Up                 (no ports)
# mannytransfer-mailhog Up                0.0.0.0:8025->8025
```

## Step 3: Initialize Database (2 minutes)

```bash
# Install PHP dependencies
docker-compose exec api composer install

# Generate app key
docker-compose exec api php artisan key:generate

# Run migrations & seed data
docker-compose exec api php artisan migrate:fresh --seed

# Install frontend dependencies
docker-compose exec client npm install
```

## Step 4: Access Application (1 minute)

Open your browser:

- **Frontend**: http://localhost:5173
- **Backend API**: http://localhost:8080/api
- **MailHog** (email testing): http://localhost:8025

## Step 5: Test Login

### Admin Account
- Email: `admin@mannytransfer.test`
- Password: `ChangeMeNow!23`
- TOTP secret: `JBSWY3DPEHPK3PXP`
- Backup codes: `ADMIN-1A2B`, `ADMIN-3C4D`, `ADMIN-5E6F`, `ADMIN-7G8H`, `ADMIN-9J0K`, `ADMIN-L1M2`, `ADMIN-N3P4`, `ADMIN-Q5R6`

### Test Student Accounts (created by seeder)
- Email: `student1@mannytransfer.local` through `student5@mannytransfer.local`
- Password: `Student123!@#`

## Common Commands

### Restart Services
```bash
docker-compose restart
```

### View Logs
```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f api
docker-compose logs -f worker
```

### Reset Database
```bash
docker-compose exec api php artisan migrate:fresh --seed
```

### Run Backend Tests
```bash
docker-compose exec api php artisan test
```

### Run Frontend Linting
```bash
docker-compose exec client npm run lint
```

### Stop Services
```bash
docker-compose down
```

### Stop & Remove Volumes (complete reset)
```bash
docker-compose down -v
```

## Troubleshooting

### Problem: "Connection refused" errors

**Solution**: Wait 30 seconds for PostgreSQL to fully start, then run migrations again:
```bash
docker-compose exec api php artisan migrate:fresh --seed
```

### Problem: Frontend can't reach API

**Solution**: Check `client/.env` has correct API URL:
```env
VITE_API_URL=http://localhost:8080/api
```

Then restart client:
```bash
docker-compose restart client
```

### Problem: Queue jobs not processing

**Solution**: Check worker logs and restart:
```bash
docker-compose logs worker
docker-compose restart worker
```

### Problem: Permission errors in Laravel

**Solution**: Fix storage permissions:
```bash
docker-compose exec api chmod -R 777 storage bootstrap/cache
```

## Quick Testing Workflow

### 1. Register New Student
- Navigate to http://localhost:5173
- Click "Get Started" → "Register"
- Fill form with test email
- Submit

### 2. Verify Email
- Check MailHog at http://localhost:8025
- Copy 6-digit code from email
- Paste in verification form

### 3. Enable 2FA (Optional)
- Go to Security page
- Click "Enable Two-Factor Authentication"
- Scan QR code with Google Authenticator
- Enter 6-digit TOTP code
- Save backup codes

### 4. Fund Account (as Admin)
- Login as admin
- Go to Admin → Transactions
- Click "Credit User Balance"
- Select user, asset (USDT), amount (10000)
- Submit

### 5. Place Order (as Student)
- Login as student
- Go to Trading page
- Select side (Buy/Sell)
- Enter price & quantity
- Submit order

### 6. View Trade Execution
- Check Orders page for fills
- View Recent Trades section on Trading page
- Check Portfolio for updated balances

### 7. Test Instructor Controls
- Login as admin
- Go to Admin → System
- Enable "Pause All Trading"
- Try placing order as student → blocked
- Disable pause to resume trading

## Development Workflow

### Backend Development
```bash
# Watch for changes (if you modify code inside container)
docker-compose exec api php artisan serve --host=0.0.0.0 --port=8000

# Run specific test
docker-compose exec api php artisan test --filter=EmailVerificationTest

# Generate new migration
docker-compose exec api php artisan make:migration add_column_to_users
```

### Frontend Development
```bash
# Frontend auto-reloads via Vite (already running)
# Just edit files in client/src/ and save

# Type check
docker-compose exec client npm run typecheck

# Build for production
docker-compose exec client npm run build
```

## Next Steps After Setup

1. **Explore Admin Features**:
   - KYC review workflow
   - User management (freeze/unfreeze)
   - Transaction approvals
   - Audit log monitoring

2. **Test Trading Flow**:
   - Place limit orders at different prices
   - Watch order book update
   - Place market order to match existing orders
   - Cancel open orders

3. **Test Security Features**:
   - Enable/disable 2FA
   - Test password reset flow
   - Check rate limiting (try 6+ rapid login attempts)

4. **Customize Settings**:
   - Adjust order rate limits
   - Test trading pause
   - Modify asset configurations

## Need Help?

- **Check logs**: `docker-compose logs -f <service>`
- **Review README**: See `README.md` for full documentation
- **Implementation status**: See `IMPLEMENTATION_STATUS.md`
- **Database schema**: Check `api/database/migrations/`
- **API routes**: See `api/routes/api.php`

---

**You're ready to go!** 🎉

Start at http://localhost:5173 and begin exploring MannyTransfer.
