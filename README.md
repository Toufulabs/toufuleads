# ToufuLeads

Hybrid B2B Lead Generation platform combining a **Laravel 12 + Inertia.js + React** web dashboard (`apps/web`) with a **Chrome Extension (Manifest V3)** companion (`apps/extension`) for extracting and syncing Google Maps business leads.

## Monorepo Structure

```text
toufuleads/
├── apps/
│   ├── web/          # Laravel 12 + Inertia.js (React) + Tailwind CSS + Sanctum
│   └── extension/    # Chrome Extension (Manifest V3) for Google Maps
├── docs/
│   └── ARCHITECTURE.md
└── README.md
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the complete system specification, MySQL schema, `/api/v1` contract, and extension design.

## Prerequisites

- **PHP** >= 8.2 with required Laravel extensions (`pdo_mysql`, `mbstring`, `openssl`, etc.)
- **Composer** >= 2.x
- **Node.js** >= 20.x & **npm**
- **MySQL** 8.x (or compatible MariaDB)
- **Google Chrome** (for loading the unpacked MV3 extension)

## Running Locally

### 1. Web App (`apps/web`)

```bash
cd apps/web

# Install PHP & JS dependencies
composer install
npm install

# Configure environment
cp .env.example .env
php artisan key:generate

# Update .env with your local MySQL credentials, then run migrations
php artisan migrate

# Start Laravel API/Web server & Vite dev server
php artisan serve
npm run dev
```

The web dashboard will be available at `http://localhost:8000`.

### 2. Chrome Extension (`apps/extension`)

1. Open Google Chrome and navigate to `chrome://extensions`.
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select the `apps/extension` directory.
4. Copy the generated Extension ID shown on the extension card.
5. Sign in to `http://localhost:8000`, click the **Extension** pill in the navbar, paste the Extension ID, and click **Connect Extension** to sync your Sanctum API token.
6. Open `https://www.google.com/maps`, run a search, and use the floating **ToufuLeads** HUD. See [apps/extension/README.md](apps/extension/README.md) for details.
