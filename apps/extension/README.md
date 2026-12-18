# ToufuLeads Chrome Extension (Manifest V3)

Companion Google Maps extractor that syncs business leads directly into your ToufuLeads dashboard.

## Setup & Local Testing

1. Start the Laravel web app (`apps/web`):
   ```bash
   cd apps/web
   php artisan serve
   ```
2. Open Google Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select this folder: `apps/extension`.
5. Copy the **ID** shown under **ToufuLeads — Google Maps Lead Extractor** (for example, `abcdefghijklmnopabcdefghijklmnop`).
6. Open `http://localhost:8000` in Chrome and sign in (or create an account).
7. Click the **Extension** pill button in the top-right navbar, paste your **Extension ID**, and click **Connect Extension** (status dot turns emerald).
8. Open `https://www.google.com/maps`, search for a business niche and city (for example, `klinik gigi jakarta selatan`), pick or create a campaign in the floating **ToufuLeads** HUD, and click **Start Scraping**.
