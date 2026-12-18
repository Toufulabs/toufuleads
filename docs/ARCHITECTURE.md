# ToufuLeads — Technical Architecture Specification

## 1. System Overview

**ToufuLeads** is a hybrid B2B Lead Generation platform designed for discovering, enriching, and managing local business leads (with a primary focus on Indonesian SMBs and WhatsApp outreach).

The platform operates as two tightly integrated applications inside a single monorepo:

1. **Web Dashboard & REST API (`apps/web`)**
   - Built with **Laravel 12**, **Inertia.js**, **React**, **Tailwind CSS**, and **Laravel Sanctum**, backed by **MySQL**.
   - Provides user authentication, campaign management, a lead CRM pipeline (`cold`, `warm`, `hot`), WhatsApp-ready contact normalization (`628...`), deduplication, and Sanctum Personal Access Token (PAT) management.
2. **Companion Chrome Extension (`apps/extension`)**
   - Built on **Chrome Extension Manifest V3 (MV3)**.
   - Runs directly on `https://www.google.com/maps/*` with an isolated floating HUD and automated results scroller.
   - Authenticates seamlessly via **One-Click Sanctum Token Sync** from the web dashboard without manual API key copy-pasting, then streams scraped leads in batches to the Laravel API.

### High-Level Architecture & Data Flow

```text
+-----------------------------------+          +------------------------------------+
|       apps/web (Dashboard)        |          |     apps/extension (MV3)           |
|  Laravel 12 + Inertia + React     |          |                                    |
|                                   |          |  +------------------------------+  |
|  [One-Click Connect Button] ------+---(1)----+->| background.js (SW)           |  |
|  chrome.runtime.sendMessage()     |  extern. |  | - onMessageExternal listener |  |
|  (mints Sanctum PAT)              |  connect |  | - stores token in storage    |  |
|                                   |          |  | - proxies /api/v1/* fetch    |  |
+-----------------+-----------------+          |  +--------------+---------------+  |
                  ^                            |                 ^                  |
                  |                            |                 | chrome.runtime   |
                  | (3) HTTPS + Bearer Token   |                 | .sendMessage     |
                  |     POST /api/v1/leads/batch                 v                  |
                  |     POST /api/v1/campaigns |  +--------------+---------------+  |
                  |     GET  /api/v1/user/verify  | content.js (Google Maps)     |  |
                  +----------------------------+--+ - Floating HUD (Shadow DOM)  |  |
                                               |  | - Auto-scroller (role="feed")|  |
                                               |  | - Place extractor & batcher  |  |
                                               |  +------------------------------+  |
                                               +------------------------------------+
                                                                 ^
                                                                 | (2) Scrapes DOM
                                               +-----------------+------------------+
                                               |   https://www.google.com/maps/*    |
                                               +------------------------------------+
```

### One-Click Sanctum Token Sync Flow

1. User signs into the ToufuLeads Web Dashboard (`apps/web`).
2. User clicks **"Connect Chrome Extension"** in the dashboard settings/header.
3. The Laravel backend generates a scoped **Sanctum Personal Access Token** (e.g., `toufuleads-extension`) and passes the plaintext token + API base URL to the React frontend via Inertia props or an authenticated XHR response.
4. The React frontend invokes `chrome.runtime.sendMessage(EXTENSION_ID, { type: 'SYNC_SANCTUM_TOKEN', token, apiBaseUrl, user })`.
5. Chrome permits this cross-origin message because the dashboard origin is declared under `externally_connectable.matches` in `apps/extension/manifest.json`.
6. `background.js` validates `sender.origin`, stores `{ token, apiBaseUrl, user }` in `chrome.storage.local`, verifies connectivity via `GET /api/v1/user/verify`, and replies `{ success: true }` to the web page.

---

## 2. Database Schema (MySQL)

In addition to Laravel's standard authentication and Sanctum tables (`users`, `personal_access_tokens`, `sessions`, `cache`, `jobs`), ToufuLeads introduces two core domain tables: `campaigns` and `leads`.

### Entity Relationship Summary

- `users` **1 : N** `campaigns`
- `users` **1 : N** `leads`
- `campaigns` **1 : N** `leads`

### Table: `campaigns`

Groups scraped business leads by niche, search query, and target geography.

| Column       | Type                                     | Constraints / Attributes                       | Description                                      |
| ------------ | ---------------------------------------- | ---------------------------------------------- | ------------------------------------------------ |
| `id`         | `BIGINT UNSIGNED`                        | `PRIMARY KEY`, `AUTO_INCREMENT`                | Campaign identifier                              |
| `user_id`    | `BIGINT UNSIGNED`                        | `NOT NULL`, `FK -> users.id ON DELETE CASCADE` | Owner of the campaign                            |
| `name`       | `VARCHAR(255)`                           | `NOT NULL`                                     | Display name (e.g., `Klinik Gigi Jakarta`)       |
| `keyword`    | `VARCHAR(255)`                           | `NULL`                                         | Search keyword used on Google Maps               |
| `location`   | `VARCHAR(255)`                           | `NULL`                                         | Target city/area                                 |
| `status`     | `ENUM('active', 'paused', 'archived')`   | `NOT NULL`, `DEFAULT 'active'`                 | Campaign lifecycle status                        |
| `created_at` | `TIMESTAMP`                              | `NULL`                                         | Creation timestamp                               |
| `updated_at` | `TIMESTAMP`                              | `NULL`                                         | Last update timestamp                            |

**Indexes:**
- `INDEX campaigns_user_id_status_index (user_id, status)`

### Table: `leads`

Stores extracted Google Maps business records, normalized WhatsApp numbers, and outreach pipeline state.

| Column            | Type                              | Constraints / Attributes                          | Description                                                    |
| ----------------- | --------------------------------- | ------------------------------------------------- | -------------------------------------------------------------- |
| `id`              | `BIGINT UNSIGNED`                 | `PRIMARY KEY`, `AUTO_INCREMENT`                   | Lead identifier                                                |
| `user_id`         | `BIGINT UNSIGNED`                 | `NOT NULL`, `FK -> users.id ON DELETE CASCADE`    | Owner user (denormalized for per-user deduplication)           |
| `campaign_id`     | `BIGINT UNSIGNED`                 | `NOT NULL`, `FK -> campaigns.id ON DELETE CASCADE`| Parent campaign                                                |
| `place_id`        | `VARCHAR(255)`                    | `NOT NULL`                                        | Google Maps Place ID / canonical identifier                    |
| `name`            | `VARCHAR(255)`                    | `NOT NULL`                                        | Business name                                                  |
| `category`        | `VARCHAR(255)`                    | `NULL`                                            | Primary Google Maps business category                          |
| `address`         | `TEXT`                            | `NULL`                                            | Full street address                                            |
| `phone_raw`       | `VARCHAR(64)`                     | `NULL`                                            | Raw phone string as scraped (e.g., `(021) 555-1234`, `0812...`) |
| `phone_wa`        | `VARCHAR(32)`                     | `NULL`                                            | Normalized Indonesian WhatsApp digits (`628...`)               |
| `website`         | `VARCHAR(512)`                    | `NULL`                                            | Business website URL                                           |
| `google_maps_url` | `VARCHAR(1024)`                   | `NULL`                                            | Direct Google Maps place URL                                   |
| `rating`          | `DECIMAL(3, 2)`                   | `NULL`                                            | Average rating (`0.00` – `5.00`)                               |
| `reviews_count`   | `INT UNSIGNED`                    | `NOT NULL`, `DEFAULT 0`                           | Total review count                                             |
| `status`          | `ENUM('cold', 'warm', 'hot')`     | `NOT NULL`, `DEFAULT 'cold'`                      | B2B outreach qualification stage                               |
| `notes`           | `TEXT`                            | `NULL`                                            | Sales/outreach notes                                           |
| `scraped_at`      | `TIMESTAMP`                       | `NULL`                                            | Client-side extraction timestamp                               |
| `created_at`      | `TIMESTAMP`                       | `NULL`                                            | Creation timestamp                                             |
| `updated_at`      | `TIMESTAMP`                       | `NULL`                                            | Last update timestamp                                          |

**Constraints & Indexes:**
- `UNIQUE KEY leads_user_id_place_id_unique (user_id, place_id)` — enforces `place_id` uniqueness per user so duplicate places across searches or campaigns are safely skipped/deduplicated.
- `INDEX leads_campaign_id_status_index (campaign_id, status)`
- `INDEX leads_phone_wa_index (phone_wa)`

### Phone Number Normalization Rules (`phone_raw` → `phone_wa`)

The backend normalizes `phone_raw` into `phone_wa` during ingestion:
1. Strip all non-numeric characters (`+`, `-`, spaces, parentheses).
2. Convert Indonesian mobile prefixes to international WhatsApp format (`628...`):
   - `08xxxxxxxxxx` → `628xxxxxxxxxx`
   - `8xxxxxxxxxx` → `628xxxxxxxxxx`
   - `6208xxxxxxxxxx` → `628xxxxxxxxxx`
   - `628xxxxxxxxxx` → `628xxxxxxxxxx`
3. Validate that the resulting string starts with `628` and has a valid mobile length (10–15 digits total).
4. If the number is a landline (e.g., `021...`) or invalid/empty, store `phone_raw` as-is and set `phone_wa = NULL`.

---

## 3. REST API Contract (`/api/v1`)

All `/api/v1/*` endpoints require:
- Header `Accept: application/json`
- Header `Authorization: Bearer <sanctum_token>` (`auth:sanctum` middleware)

### 3.1 `GET /api/v1/user/verify`

Verifies that the extension's stored Sanctum token is valid and returns the authenticated user profile along with active campaigns for the HUD selector.

**Response `200 OK`:**
```json
{
  "authenticated": true,
  "user": {
    "id": 1,
    "name": "Budi Santoso",
    "email": "budi@example.com"
  },
  "campaigns": [
    {
      "id": 12,
      "name": "Klinik Gigi Jakarta Selatan",
      "keyword": "klinik gigi",
      "location": "Jakarta Selatan",
      "status": "active",
      "leads_count": 48
    }
  ]
}
```

**Response `401 Unauthorized`:**
```json
{
  "message": "Unauthenticated."
}
```

### 3.2 `POST /api/v1/campaigns`

Creates a new campaign from the extension HUD or API client.

**Request Body:**
```json
{
  "name": "Coffee Shop Bandung",
  "keyword": "coffee shop",
  "location": "Bandung"
}
```

**Validation Rules:**
- `name`: `required|string|max:255`
- `keyword`: `nullable|string|max:255`
- `location`: `nullable|string|max:255`

**Response `201 Created`:**
```json
{
  "data": {
    "id": 15,
    "name": "Coffee Shop Bandung",
    "keyword": "coffee shop",
    "location": "Bandung",
    "status": "active",
    "created_at": "2026-12-16T13:10:00Z"
  }
}
```

**Response `422 Unprocessable Entity`:**
```json
{
  "message": "The name field is required.",
  "errors": {
    "name": ["The name field is required."]
  }
}
```

### 3.3 `POST /api/v1/leads/batch`

Ingests a batch of scraped leads into a user-owned campaign, normalizing `phone_raw` → `phone_wa`, defaulting `status` to `'cold'`, and deduplicating on `(user_id, place_id)`.

**Request Body:**
```json
{
  "campaign_id": 15,
  "leads": [
    {
      "place_id": "ChIJN1t_tDeuEmsRUsoyG83frY4",
      "name": "Kopi Kenangan Dago",
      "category": "Coffee shop",
      "address": "Jl. Ir. H. Juanda No. 10, Bandung",
      "phone_raw": "0812-3456-7890",
      "website": "https://example.com",
      "google_maps_url": "https://www.google.com/maps/place/?q=place_id:ChIJN1t_tDeuEmsRUsoyG83frY4",
      "rating": 4.7,
      "reviews_count": 320,
      "scraped_at": "2026-12-16T13:12:00Z"
    }
  ]
}
```

**Validation Rules:**
- `campaign_id`: `required|integer|exists:campaigns,id` (must belong to authenticated user)
- `leads`: `required|array|min:1|max:100`
- `leads.*.place_id`: `required|string|max:255`
- `leads.*.name`: `required|string|max:255`
- `leads.*.category`: `nullable|string|max:255`
- `leads.*.address`: `nullable|string|max:2000`
- `leads.*.phone_raw`: `nullable|string|max:64`
- `leads.*.website`: `nullable|string|max:512`
- `leads.*.google_maps_url`: `nullable|string|max:1024`
- `leads.*.rating`: `nullable|numeric|min:0|max:5`
- `leads.*.reviews_count`: `nullable|integer|min:0`
- `leads.*.scraped_at`: `nullable|date`

**Response `200 OK`:**
```json
{
  "campaign_id": 15,
  "summary": {
    "received": 25,
    "inserted": 21,
    "duplicates_skipped": 4
  }
}
```

**Error Responses:**
- `403 Forbidden`: Campaign does not belong to the authenticated user.
- `422 Unprocessable Entity`: Invalid payload or batch exceeds limit.

---

## 4. Chrome Extension Architecture (`apps/extension`)

### 4.1 `manifest.json` (Manifest V3)

Key configuration elements:

```json
{
  "manifest_version": 3,
  "name": "ToufuLeads — Google Maps Lead Extractor",
  "version": "0.1.0",
  "permissions": ["storage"],
  "host_permissions": [
    "https://www.google.com/maps/*",
    "http://localhost:8000/*",
    "http://127.0.0.1:8000/*"
  ],
  "externally_connectable": {
    "matches": [
      "http://localhost:8000/*",
      "http://127.0.0.1:8000/*"
    ]
  },
  "background": {
    "service_worker": "background.js"
  },
  "content_scripts": [
    {
      "matches": ["https://www.google.com/maps/*"],
      "js": ["content.js"],
      "run_at": "document_idle"
    }
  ]
}
```

### 4.2 `background.js` (Service Worker)

Responsibilities:
1. **External Token Listener (`chrome.runtime.onMessageExternal`)**:
   - Accepts `SYNC_SANCTUM_TOKEN` messages only from allowlisted `externally_connectable` dashboard origins.
   - Saves `sanctumToken`, `apiBaseUrl`, and `user` profile into `chrome.storage.local`.
   - Calls `GET /api/v1/user/verify` immediately to confirm token validity and returns status to the web dashboard.
2. **Authenticated API Proxy (`chrome.runtime.onMessage`)**:
   - Receives internal requests from `content.js` (`VERIFY_AUTH`, `CREATE_CAMPAIGN`, `SYNC_LEADS_BATCH`).
   - Attaches `Authorization: Bearer <token>` and performs `fetch()` from the extension service worker context, isolating credentials from the `google.com` page context and avoiding page CORS restrictions.

### 4.3 `content.js` (Google Maps HUD & Auto-Scroller)

Responsibilities:
1. **Floating HUD (Shadow DOM)**:
   - Mounts a draggable/collapsible Shadow DOM widget in the corner of `https://www.google.com/maps/*` so host CSS never leaks into the HUD.
   - Displays connection status (Synced user email or "Not Connected"), active campaign selector, inline "New Campaign" quick form, Start/Stop scraping toggle, and live counters (`Scraped`, `Queued`, `Synced`, `Duplicates`).
2. **Auto-Scroller**:
   - Locates the Google Maps scrollable results list container (`div[role="feed"]`).
   - Scrolls incrementally with human-like randomized delays (`800ms–1600ms`) to trigger lazy loading of search result cards.
   - Detects end-of-list indicators (`"You've reached the end of the list"` / stagnant scroll height across consecutive ticks) or user-triggered stop.
3. **DOM Extraction & Batch Sync**:
   - Inspects result entries and/or clicks cards to read full details (`place_id`, `name`, `category`, `address`, `phone_raw`, `website`, `rating`, `reviews_count`, `google_maps_url`).
   - Deduplicates in-memory by `place_id` before queuing.
   - Flushes leads in chunks (e.g., 10–25 leads per batch) to `background.js` → `POST /api/v1/leads/batch`.
