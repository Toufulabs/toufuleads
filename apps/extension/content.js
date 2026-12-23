(() => {
    const ROOT_ID = 'toufuleads-hud-root';
    if (document.getElementById(ROOT_ID)) {
        return;
    }

    const BATCH_SIZE = 15;
    const MAX_STAGNANT_TICKS = 8;
    const PREFS_STORAGE_KEY = 'toufuleads_hud_prefs';

    const state = {
        connected: false,
        apiBaseUrl: '',
        user: null,
        campaigns: [],
        selectedCampaignId: '',
        dropdownOpen: false,
        showOptions: false,
        collapsed: false,
        showNewCampaign: false,
        running: false,
        statusText: 'Ready on Google Maps.',
        statusTone: 'neutral', // 'neutral' | 'success' | 'error'
        lastCaptured: null,
        filters: {
            mode: 'insert_new', // 'insert_new' | 'update_existing_only'
            waOnly: false,
            minRating: 0,
            limit: 0,
            skipAds: true,
        },
        stats: {
            scraped: 0,
            queued: 0,
            synced: 0,
            duplicates: 0,
            skipped: 0,
        },
        position: { left: null, top: null },
    };

    const queue = [];
    const seenPlaceIds = new Set();
    const seenCardKeys = new Set();
    let flushing = false;

    function sendBgMessage(message) {
        return new Promise((resolve) => {
            try {
                chrome.runtime.sendMessage(message, (response) => {
                    if (chrome.runtime.lastError) {
                        resolve({
                            success: false,
                            error: chrome.runtime.lastError.message || 'Extension communication error.',
                        });
                        return;
                    }
                    resolve(response || { success: false, error: 'Empty response from extension.' });
                });
            } catch (err) {
                resolve({ success: false, error: err?.message || 'Runtime unavailable.' });
            }
        });
    }

    function sleep(ms) {
        return new Promise((resolve) => setTimeout(resolve, ms));
    }

    function normalizeIndonesianMobile(raw) {
        if (!raw) return null;
        const digits = String(raw).replace(/\D+/g, '');
        if (!digits) return null;

        let normalized = null;
        if (digits.startsWith('6208')) {
            normalized = `62${digits.slice(3)}`;
        } else if (digits.startsWith('08')) {
            normalized = `62${digits.slice(1)}`;
        } else if (digits.startsWith('8')) {
            normalized = `62${digits}`;
        } else if (digits.startsWith('628')) {
            normalized = digits;
        }

        if (!normalized || !/^628\d{7,12}$/.test(normalized)) {
            return null;
        }
        return normalized;
    }

    function unwrapWebsiteUrl(rawUrl) {
        if (!rawUrl) return null;
        let out = String(rawUrl).trim();
        if (!out) return null;
        try {
            if (out.includes('/url?')) {
                const parsed = new URL(out, 'https://www.google.com');
                const target = parsed.searchParams.get('q') || parsed.searchParams.get('url');
                if (target) out = target;
            }
        } catch {
            // Keep raw value if URL parsing fails
        }
        return out.slice(0, 512);
    }

    function getActiveMapsQuery() {
        const input = document.querySelector('input#searchboxinput, input[name="q"]');
        return cleanText(input?.value) || '';
    }

    function savePrefs() {
        try {
            chrome.storage?.local?.get([PREFS_STORAGE_KEY], (res) => {
                const prev = res?.[PREFS_STORAGE_KEY] && typeof res[PREFS_STORAGE_KEY] === 'object'
                    ? res[PREFS_STORAGE_KEY]
                    : {};
                chrome.storage?.local?.set({
                    [PREFS_STORAGE_KEY]: {
                        ...prev,
                        selectedCampaignId: state.selectedCampaignId,
                        filters: state.filters,
                        position: state.position,
                    },
                });
            });
        } catch {
            // Ignore storage issues
        }
    }

    async function loadPrefs() {
        try {
            const res = await chrome.storage?.local?.get([PREFS_STORAGE_KEY]);
            const prefs = res?.[PREFS_STORAGE_KEY];
            if (!prefs) return;
            if (prefs.selectedCampaignId) {
                state.selectedCampaignId = String(prefs.selectedCampaignId);
            }
            if (prefs.filters && typeof prefs.filters === 'object') {
                state.filters = {
                    mode:
                        prefs.filters.mode === 'update_existing_only'
                            ? 'update_existing_only'
                            : 'insert_new',
                    waOnly: Boolean(prefs.filters.waOnly),
                    minRating: Number(prefs.filters.minRating) || 0,
                    limit: Number(prefs.filters.limit) || 0,
                    skipAds: prefs.filters.skipAds !== false,
                };
            }
            if (
                prefs.position &&
                typeof prefs.position.left === 'number' &&
                typeof prefs.position.top === 'number'
            ) {
                state.position = prefs.position;
                host.style.left = `${Math.min(Math.max(8, prefs.position.left), Math.max(8, window.innerWidth - 320))}px`;
                host.style.top = `${Math.min(Math.max(8, prefs.position.top), Math.max(8, window.innerHeight - 120))}px`;
                host.style.right = 'auto';
            }
        } catch {
            // Ignore storage errors
        }
    }

    function isSponsoredCard(card) {
        if (!card) return false;
        const text = (card.innerText || '').toLowerCase();
        return (
            /(?:^|\n)\s*(sponsored|bersponsor|iklan)\s*(?:\n|$)/i.test(text) ||
            Boolean(card.querySelector('[aria-label*="Sponsored" i], [aria-label*="Bersponsor" i]'))
        );
    }

    function randomBetween(min, max) {
        return Math.floor(min + Math.random() * (max - min));
    }

    function cleanText(value) {
        if (!value) return null;
        const normalized = String(value).replace(/\s+/g, ' ').trim();
        return normalized || null;
    }

    function simpleHash(input) {
        let hash = 0;
        for (let i = 0; i < input.length; i += 1) {
            hash = (hash << 5) - hash + input.charCodeAt(i);
            hash |= 0;
        }
        return Math.abs(hash).toString(36);
    }

    function extractPlaceId(url, fallbackName = '') {
        const raw = String(url || '');

        const chijMatch =
            raw.match(/!19s(ChIJ[A-Za-z0-9_-]+)/) ||
            raw.match(/(?:place_id|query_place_id)[:=](ChIJ[A-Za-z0-9_-]+)/);
        if (chijMatch?.[1]) {
            return chijMatch[1];
        }

        const cidMatch = raw.match(/!1s(0x[0-9a-fA-F]+:0x[0-9a-fA-F]+)/);
        if (cidMatch?.[1]) {
            return cidMatch[1];
        }

        const placeSlug = raw.match(/\/maps\/place\/([^/?]+)/)?.[1] || '';
        const coords = raw.match(/@(-?\d+\.\d+,-?\d+\.\d+)/)?.[1] || '';
        const composite = `${placeSlug}|${coords}|${fallbackName}`.trim();

        return `gm_${simpleHash(composite || raw || String(Date.now()))}`;
    }

    function getCardKey(anchor) {
        const href = anchor.getAttribute('href') || '';
        return href.split('?')[0] || anchor.getAttribute('aria-label') || '';
    }

    const INVALID_HEADINGS = new Set([
        'results',
        'hasil',
        'google maps',
        'explore',
        'jelajahi',
        'ask maps',
    ]);

    function isValidPlaceHeading(text) {
        if (!text) return false;
        return !INVALID_HEADINGS.has(text.toLowerCase().trim());
    }

    function getCardElement(anchor) {
        if (!anchor || typeof anchor.closest !== 'function') return null;
        return anchor.closest('div.Nv2PK') || anchor.closest('div[jsaction]') || anchor.parentElement;
    }

    function getDetailTitleEl() {
        const candidates = [
            ...Array.from(document.querySelectorAll('h1.DUwDvf')),
            ...Array.from(document.querySelectorAll('h1')),
        ];

        for (const el of candidates) {
            if (el.closest('div[role="feed"]')) continue;
            const text = cleanText(el.textContent);
            if (!isValidPlaceHeading(text)) continue;
            return el;
        }
        return null;
    }

    function getDetailPanelRoot() {
        const titleEl = getDetailTitleEl();
        if (!titleEl) {
            return null;
        }

        const roleMain = titleEl.closest('div[role="main"]');
        if (roleMain && !roleMain.querySelector('div[role="feed"]')) {
            return roleMain;
        }

        let current = titleEl.parentElement;
        while (current && current !== document.body) {
            if (
                current.hasAttribute('aria-label') &&
                !current.querySelector('div[role="feed"]') &&
                !current.getAttribute('aria-label').toLowerCase().startsWith('results') &&
                !current.getAttribute('aria-label').toLowerCase().startsWith('hasil')
            ) {
                return current;
            }
            if (current.classList.contains('bJzME') && !current.querySelector('div[role="feed"]')) {
                return current;
            }
            current = current.parentElement;
        }

        return titleEl.closest('div.m6QErb')?.parentElement || titleEl.parentElement?.parentElement || null;
    }

    function getPanelHeading(panel) {
        if (!panel) return null;
        const primary = cleanText(panel.querySelector('h1.DUwDvf')?.textContent);
        if (isValidPlaceHeading(primary)) return primary;

        for (const h1 of panel.querySelectorAll('h1')) {
            const text = cleanText(h1.textContent);
            if (isValidPlaceHeading(text)) return text;
        }
        return null;
    }

    function getCurrentDetailTitle() {
        const titleEl = getDetailTitleEl();
        return cleanText(titleEl?.textContent) || '';
    }

    function namesRoughlyMatch(a, b) {
        const left = (a || '').toLowerCase().trim();
        const right = (b || '').toLowerCase().trim();
        if (!left || !right) return false;
        const leftHead = left.slice(0, 10);
        const rightHead = right.slice(0, 10);
        return left.includes(rightHead) || right.includes(leftHead);
    }

    async function waitForDetailPanel(expectedName, previousTitle, timeoutMs = 4500) {
        const deadline = Date.now() + timeoutMs;

        while (Date.now() < deadline && state.running) {
            const panel = getDetailPanelRoot();
            if (panel) {
                const heading = getPanelHeading(panel);
                if (heading) {
                    const matchedExpected = expectedName && namesRoughlyMatch(heading, expectedName);
                    const switchedPanel = previousTitle && heading !== previousTitle;

                    if (matchedExpected || switchedPanel || !expectedName) {
                        const detailDeadline = Date.now() + 1200;
                        await sleep(300);

                        while (Date.now() < detailDeadline && state.running) {
                            const activePanel = getDetailPanelRoot() || panel;
                            const hasPhone = activePanel.querySelector(
                                'button[data-item-id^="phone:tel:"], a[data-item-id^="phone:tel:"], a[href^="tel:"], button[aria-label^="Phone:" i], button[aria-label^="Telepon:" i]',
                            );
                            const hasAddress = activePanel.querySelector(
                                'button[data-item-id="address"], button[aria-label^="Address:" i], button[aria-label^="Alamat:" i]',
                            );
                            if (hasPhone) {
                                return activePanel;
                            }
                            if (hasAddress && Date.now() + 500 >= detailDeadline) {
                                return activePanel;
                            }
                            await sleep(150);
                        }

                        return getDetailPanelRoot() || panel;
                    }
                }
            }
            await sleep(150);
        }

        const fallbackPanel = getDetailPanelRoot();
        if (fallbackPanel) {
            const heading = getPanelHeading(fallbackPanel);
            if (expectedName && !namesRoughlyMatch(heading, expectedName)) {
                return null;
            }
        }
        return fallbackPanel;
    }

    function parseRatingAndReviews(panel) {
        let rating = null;
        let reviewsCount = 0;

        const ratingContainer = panel.querySelector('div.F7nice');
        if (ratingContainer) {
            const ratingRaw = cleanText(
                ratingContainer.querySelector('span[aria-hidden="true"]')?.textContent,
            );
            if (ratingRaw) {
                const parsed = parseFloat(ratingRaw.replace(',', '.'));
                if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 5) {
                    rating = Math.round(parsed * 100) / 100;
                }
            }

            const reviewEl =
                ratingContainer.querySelector('span[aria-label*="review" i]') ||
                ratingContainer.querySelector('span[aria-label*="ulasan" i]') ||
                ratingContainer.querySelectorAll('span[aria-label]')?.[1];
            const reviewSource =
                reviewEl?.getAttribute('aria-label') ||
                cleanText(ratingContainer.textContent) ||
                '';

            const countMatch = reviewSource.match(/\(([\d.,]+)\)/) || reviewSource.match(/([\d.,]+)\s*(?:reviews|ulasan)/i);
            if (countMatch?.[1]) {
                const digitsOnly = countMatch[1].replace(/[.,\s]/g, '');
                const parsedCount = parseInt(digitsOnly, 10);
                if (!Number.isNaN(parsedCount)) {
                    reviewsCount = parsedCount;
                }
            }
        }

        if (rating === null) {
            const starLabel = panel
                .querySelector('[role="img"][aria-label*="star" i], [role="img"][aria-label*="bintang" i]')
                ?.getAttribute('aria-label');
            if (starLabel) {
                const match = starLabel.match(/([0-5](?:[.,]\d+)?)/);
                if (match?.[1]) {
                    const parsed = parseFloat(match[1].replace(',', '.'));
                    if (!Number.isNaN(parsed)) {
                        rating = Math.round(parsed * 100) / 100;
                    }
                }
            }
        }

        return { rating, reviewsCount };
    }

    function stripLabelPrefix(text, prefixes) {
        if (!text) return null;
        let out = text.trim();
        for (const prefix of prefixes) {
            if (out.toLowerCase().startsWith(prefix.toLowerCase())) {
                out = out.slice(prefix.length).trim();
            }
        }
        return out || null;
    }

    function extractFromCard(card, anchor) {
        const name =
            cleanText(anchor?.getAttribute?.('aria-label')) ||
            cleanText(card?.querySelector('.qBF1Pd')?.textContent);

        let rating = null;
        let reviewsCount = 0;

        if (card) {
            const ratingText = cleanText(card.querySelector('.MW4etd')?.textContent);
            if (ratingText) {
                const parsed = parseFloat(ratingText.replace(',', '.'));
                if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 5) {
                    rating = Math.round(parsed * 100) / 100;
                }
            }

            const reviewText = cleanText(card.querySelector('.UY7F9')?.textContent);
            if (reviewText) {
                const digits = reviewText.replace(/[^\d]/g, '');
                if (digits) {
                    reviewsCount = parseInt(digits, 10) || 0;
                }
            }
        }

        const website = card?.querySelector('a[data-value="Website"]')?.getAttribute('href') || null;
        const phoneText = cleanText(card?.querySelector('.UsdlK')?.textContent) || null;

        return {
            name: isValidPlaceHeading(name) ? name : null,
            rating,
            reviewsCount,
            website,
            phoneRaw: phoneText,
        };
    }

    function normalizePhotoUrl(rawUrl) {
        if (!rawUrl || typeof rawUrl !== 'string') return null;
        const trimmed = rawUrl.trim();
        if (!trimmed.startsWith('https://')) return null;

        try {
            const parsed = new URL(trimmed);
            const host = parsed.hostname.toLowerCase();

            if (host.includes('googleusercontent.com')) {
                if (parsed.pathname.includes('/a/') || parsed.pathname.includes('avatar')) {
                    return null;
                }
                const hasSizeSuffix = /=(?:w\d+|h\d+|s\d+)[^/]*$/i.test(parsed.pathname);
                const sizedPath = hasSizeSuffix
                    ? parsed.pathname.replace(/=(?:w\d+|h\d+|s\d+)[^/]*$/i, '=w480-h320-k-no')
                    : parsed.pathname.includes('/p/') || parsed.pathname.includes('/gps-')
                      ? `${parsed.pathname}=w480-h320-k-no`
                      : parsed.pathname;
                return `${parsed.origin}${sizedPath}${parsed.search}`.slice(0, 1024);
            }

            if (host.includes('streetviewpixels-pa.googleapis.com')) {
                parsed.searchParams.set('w', '480');
                parsed.searchParams.set('h', '320');
                return parsed.toString().slice(0, 1024);
            }
        } catch {
            return null;
        }

        return null;
    }

    function extractPhotoUrl(panel, card) {
        const candidates = [];

        if (panel) {
            candidates.push(
                ...panel.querySelectorAll(
                    'button.aoRNLd img, div[role="img"] img, img[src*="googleusercontent.com"], img[src*="streetviewpixels-pa.googleapis.com"]',
                ),
            );
        }

        if (card) {
            candidates.push(
                ...card.querySelectorAll(
                    'img[src*="googleusercontent.com"], img[src*="streetviewpixels-pa.googleapis.com"]',
                ),
            );
        }

        for (const img of candidates) {
            const rawSrc = img.getAttribute('src') || img.currentSrc || '';
            const normalized = normalizePhotoUrl(rawSrc);
            if (normalized) {
                return normalized;
            }
        }

        return null;
    }

    function extractLeadFromPanel(panel, anchor) {
        const anchorHref = anchor?.href || anchor?.getAttribute?.('href') || '';
        const card = getCardElement(anchor);
        const cardData = extractFromCard(card, anchor);

        const panelHeading = getPanelHeading(panel);
        const name = panelHeading || cardData.name;
        if (!name) {
            return null;
        }

        const sourceUrl = anchorHref || (window.location.href.includes('/maps/place/') ? window.location.href : '');
        const placeId = extractPlaceId(sourceUrl, name);

        const category = panel
            ? cleanText(panel.querySelector('button[jsaction*="category"], button.DkEaL')?.textContent)
            : null;

        const addressBtn = panel
            ? panel.querySelector(
                  'button[data-item-id="address"], button[aria-label^="Address:" i], button[aria-label^="Alamat:" i]',
              )
            : null;
        const address =
            cleanText(addressBtn?.querySelector('.Io6YTe')?.textContent) ||
            stripLabelPrefix(addressBtn?.getAttribute('aria-label'), ['Address:', 'Alamat:']);

        const phoneBtn = panel
            ? panel.querySelector(
                  'button[data-item-id^="phone:tel:"], a[data-item-id^="phone:tel:"], a[href^="tel:"], button[aria-label^="Phone:" i], button[aria-label^="Telepon:" i]',
              )
            : null;
        let phoneRaw =
            cleanText(phoneBtn?.querySelector('.Io6YTe')?.textContent) ||
            stripLabelPrefix(phoneBtn?.getAttribute('aria-label'), ['Phone:', 'Telepon:']);

        if (!phoneRaw && phoneBtn) {
            const dataId = phoneBtn.getAttribute('data-item-id') || '';
            const telHref = phoneBtn.getAttribute('href') || '';
            if (dataId.startsWith('phone:tel:')) {
                phoneRaw = cleanText(dataId.slice('phone:tel:'.length));
            } else if (telHref.startsWith('tel:')) {
                phoneRaw = cleanText(telHref.slice('tel:'.length));
            }
        }
        if (!phoneRaw) {
            phoneRaw = cardData.phoneRaw;
        }

        const websiteEl = panel
            ? panel.querySelector(
                  'a[data-item-id="authority"], a[aria-label^="Website:" i], a[aria-label^="Situs web:" i]',
              )
            : null;
        const rawWebsite = websiteEl?.getAttribute('href') || cardData.website;
        const website = unwrapWebsiteUrl(rawWebsite);

        if (!phoneRaw && panel) {
            const waLink = panel.querySelector(
                'a[href*="wa.me/"], a[href*="api.whatsapp.com/send"]',
            );
            const waCandidate = waLink?.getAttribute('href') || website || '';
            const waMatch = waCandidate.match(/(?:wa\.me\/|phone=)(\+?62\d{7,13}|08\d{7,12})/i);
            if (waMatch?.[1]) {
                phoneRaw = waMatch[1];
            }
        }

        const panelMetrics = panel
            ? parseRatingAndReviews(panel)
            : { rating: null, reviewsCount: 0 };
        const rating = panelMetrics.rating ?? cardData.rating;
        const reviewsCount = panelMetrics.reviewsCount || cardData.reviewsCount || 0;
        const mapsUrl = sourceUrl ? sourceUrl.slice(0, 1024) : null;
        const photoUrl = extractPhotoUrl(panel, card);

        return {
            place_id: placeId.slice(0, 255),
            name: name.slice(0, 255),
            category: category ? category.slice(0, 255) : null,
            address: address ? address.slice(0, 2000) : null,
            phone_raw: phoneRaw ? phoneRaw.slice(0, 64) : null,
            website,
            google_maps_url: mapsUrl,
            photo_url: photoUrl,
            rating,
            reviews_count: reviewsCount,
            scraped_at: new Date().toISOString(),
        };
    }

    async function syncExistingPlaceIds() {
        const res = await sendBgMessage({
            type: 'FETCH_EXISTING_PLACE_IDS',
            payload: {
                campaign_id: state.selectedCampaignId ? Number(state.selectedCampaignId) : null,
            },
        });

        if (!res?.success) {
            return {
                ok: false,
                userPlaceIds: new Set(),
                campaignPlaceIds: new Set(),
            };
        }

        return {
            ok: true,
            userPlaceIds: new Set((res.user_place_ids || []).map((id) => String(id))),
            campaignPlaceIds: new Set((res.campaign_place_ids || []).map((id) => String(id))),
        };
    }

    async function flushQueue(forceAll = false) {
        if (flushing || queue.length === 0) return true;
        if (!state.selectedCampaignId) {
            setStatus('Select a campaign before syncing.', 'error');
            return false;
        }

        const mode = state.filters.mode === 'update_existing_only' ? 'update_existing_only' : 'insert_new';

        flushing = true;
        try {
            while (queue.length > 0 && (forceAll || queue.length >= BATCH_SIZE)) {
                const chunkSize = Math.min(BATCH_SIZE, queue.length);
                const batch = queue.slice(0, chunkSize);

                const res = await sendBgMessage({
                    type: 'SYNC_LEADS_BATCH',
                    payload: {
                        campaign_id: Number(state.selectedCampaignId),
                        mode,
                        leads: batch,
                    },
                });

                if (!res?.success) {
                    if (res?.unauthenticated) {
                        state.connected = false;
                        state.user = null;
                    }
                    setStatus(res?.error || 'Batch sync failed.', 'error');
                    render();
                    return false;
                }

                queue.splice(0, chunkSize);
                const summary = res.summary || {};
                if (mode === 'update_existing_only') {
                    state.stats.synced += Number(summary.updated || 0);
                    state.stats.skipped += Number(summary.new_skipped || 0);
                } else {
                    state.stats.synced += Number(summary.inserted || 0);
                    state.stats.duplicates += Number(summary.duplicates_skipped || 0);
                }
                state.stats.queued = queue.length;
                render();

                if (!forceAll && queue.length < BATCH_SIZE) {
                    break;
                }
            }
            return true;
        } finally {
            flushing = false;
            state.stats.queued = queue.length;
            render();
        }
    }

    function hasEndOfListBanner(feed) {
        const text = (feed.innerText || '').toLowerCase();
        return (
            text.includes("you've reached the end of the list") ||
            text.includes('anda telah mencapai akhir daftar')
        );
    }

    function isFeedLoading(feed) {
        return Boolean(feed.querySelector('[role="progressbar"], .lXJj5c, .qjESne'));
    }

    async function runScrapeLoop() {
        if (!state.connected) {
            setStatus('Connect extension from ToufuLeads first.', 'error');
            render();
            return;
        }
        if (!state.selectedCampaignId) {
            setStatus('Select or create a campaign first.', 'error');
            render();
            return;
        }

        const mode = state.filters.mode === 'update_existing_only' ? 'update_existing_only' : 'insert_new';

        setStatus('Checking existing leads in database...', 'neutral');
        render();
        const existingSync = await syncExistingPlaceIds();
        const serverUserPlaceIds = existingSync.userPlaceIds;
        const serverCampaignPlaceIds = existingSync.campaignPlaceIds;

        const feed = document.querySelector('div[role="feed"]');
        if (!feed) {
            if (window.location.href.includes('/maps/place/')) {
                const panel = getDetailPanelRoot();
                const fakeAnchor = {
                    href: window.location.href,
                    getAttribute: (attr) =>
                        attr === 'href'
                            ? window.location.href
                            : cleanText(panel.querySelector('h1.DUwDvf, h1')?.textContent) || '',
                };
                const singleLead = extractLeadFromPanel(panel, fakeAnchor);
                if (!singleLead) {
                    setStatus('Place unreadable.', 'neutral');
                    render();
                    return;
                }

                if (mode === 'insert_new' && serverUserPlaceIds.has(singleLead.place_id)) {
                    state.stats.duplicates += 1;
                    setStatus(`Skipped duplicate: ${singleLead.name}`, 'neutral');
                    render();
                    return;
                }

                if (mode === 'update_existing_only' && !serverCampaignPlaceIds.has(singleLead.place_id)) {
                    state.stats.skipped += 1;
                    setStatus(`Skipped new place (update mode): ${singleLead.name}`, 'neutral');
                    render();
                    return;
                }

                if (!seenPlaceIds.has(singleLead.place_id)) {
                    seenPlaceIds.add(singleLead.place_id);
                    queue.push(singleLead);
                    state.stats.scraped += 1;
                    state.stats.queued = queue.length;
                    setStatus(`Captured: ${singleLead.name}`, 'neutral');
                    render();
                    await flushQueue(true);
                    if (state.statusTone !== 'error') {
                        setStatus(
                            mode === 'update_existing_only'
                                ? `Updated ${state.stats.synced} lead.`
                                : `Synced ${state.stats.synced} lead.`,
                            'success',
                        );
                    }
                } else {
                    setStatus('Place already captured in this session.', 'neutral');
                }
                render();
                return;
            }

            setStatus('Search Google Maps first to open a results list.', 'error');
            render();
            return;
        }

        seenCardKeys.clear();
        seenPlaceIds.clear();
        state.stats = {
            scraped: 0,
            queued: queue.length,
            synced: 0,
            duplicates: 0,
            skipped: 0,
        };
        state.running = true;
        setStatus(
            mode === 'update_existing_only'
                ? 'Refreshing existing leads on Google Maps...'
                : 'Scraping new leads from Google Maps...',
            'neutral',
        );
        render();

        let stagnantTicks = 0;
        let runCaptured = 0;
        let stopReason = 'user';
        let lastScrollHeight = feed.scrollHeight;

        try {
            while (state.running) {
                const anchors = Array.from(feed.querySelectorAll('a[href*="/maps/place/"]'));
                let processedInPass = 0;

                for (const anchor of anchors) {
                    if (!state.running) break;

                    const cardKey = getCardKey(anchor);
                    const prePlaceId = extractPlaceId(anchor.href, anchor.getAttribute('aria-label') || '');

                    if ((cardKey && seenCardKeys.has(cardKey)) || seenPlaceIds.has(prePlaceId)) {
                        continue;
                    }

                    const card = getCardElement(anchor);
                    if (state.filters.skipAds && isSponsoredCard(card)) {
                        if (cardKey) seenCardKeys.add(cardKey);
                        state.stats.skipped += 1;
                        continue;
                    }

                    if (mode === 'insert_new' && serverUserPlaceIds.has(prePlaceId)) {
                        if (cardKey) seenCardKeys.add(cardKey);
                        seenPlaceIds.add(prePlaceId);
                        state.stats.duplicates += 1;
                        setStatus(`Skipping existing (${state.stats.duplicates} dupes)...`, 'neutral');
                        render();
                        continue;
                    }

                    if (
                        mode === 'update_existing_only' &&
                        !prePlaceId.startsWith('gm_') &&
                        !serverCampaignPlaceIds.has(prePlaceId)
                    ) {
                        if (cardKey) seenCardKeys.add(cardKey);
                        seenPlaceIds.add(prePlaceId);
                        state.stats.skipped += 1;
                        setStatus('Skipping new business (update only)...', 'neutral');
                        render();
                        continue;
                    }

                    if (cardKey) seenCardKeys.add(cardKey);

                    const expectedName =
                        cleanText(anchor.getAttribute('aria-label')) ||
                        cleanText(card?.querySelector('.qBF1Pd')?.textContent) ||
                        '';
                    const previousTitle = getCurrentDetailTitle();

                    anchor.scrollIntoView({ block: 'center', behavior: 'smooth' });
                    anchor.click();

                    const panel = await waitForDetailPanel(expectedName, previousTitle);
                    if (!state.running) break;

                    const lead = extractLeadFromPanel(panel, anchor);
                    if (!lead) {
                        continue;
                    }

                    if (mode === 'insert_new' && serverUserPlaceIds.has(lead.place_id)) {
                        seenPlaceIds.add(lead.place_id);
                        seenPlaceIds.add(prePlaceId);
                        state.stats.duplicates += 1;
                        setStatus(`Skipping existing: ${lead.name}`, 'neutral');
                        render();
                        continue;
                    }

                    if (mode === 'update_existing_only' && !serverCampaignPlaceIds.has(lead.place_id)) {
                        seenPlaceIds.add(lead.place_id);
                        seenPlaceIds.add(prePlaceId);
                        state.stats.skipped += 1;
                        setStatus(`Skipped new: ${lead.name}`, 'neutral');
                        render();
                        continue;
                    }

                    if (!seenPlaceIds.has(lead.place_id)) {
                        seenPlaceIds.add(lead.place_id);
                        seenPlaceIds.add(prePlaceId);

                        const waNumber = normalizeIndonesianMobile(lead.phone_raw);
                        if (state.filters.waOnly && !waNumber) {
                            state.stats.skipped += 1;
                            setStatus(`Skipped (no WA): ${lead.name}`, 'neutral');
                            render();
                            await sleep(randomBetween(260, 480));
                            continue;
                        }

                        if (
                            state.filters.minRating > 0 &&
                            (lead.rating === null || lead.rating < state.filters.minRating)
                        ) {
                            state.stats.skipped += 1;
                            setStatus(`Skipped (< ${state.filters.minRating}★): ${lead.name}`, 'neutral');
                            render();
                            await sleep(randomBetween(260, 480));
                            continue;
                        }

                        queue.push(lead);
                        runCaptured += 1;
                        state.stats.scraped += 1;
                        state.stats.queued = queue.length;
                        state.lastCaptured = {
                            name: lead.name,
                            wa: waNumber,
                            rating: lead.rating,
                        };
                        processedInPass += 1;
                        setStatus(
                            mode === 'update_existing_only'
                                ? `Refreshing: ${lead.name}`
                                : `Captured: ${lead.name}`,
                            'neutral',
                        );
                        render();

                        if (queue.length >= BATCH_SIZE) {
                            const ok = await flushQueue(false);
                            if (!ok) {
                                stopReason = 'error';
                                state.running = false;
                                break;
                            }
                        }

                        if (
                            state.filters.limit > 0 &&
                            runCaptured >= state.filters.limit
                        ) {
                            stopReason = 'limit';
                            state.running = false;
                            break;
                        }
                    }

                    await sleep(randomBetween(380, 720));
                }

                if (!state.running) break;

                if (hasEndOfListBanner(feed) && processedInPass === 0) {
                    const remaining = Array.from(feed.querySelectorAll('a[href*="/maps/place/"]')).some(
                        (a) => !seenCardKeys.has(getCardKey(a)),
                    );
                    if (!remaining) {
                        stopReason = 'end';
                        break;
                    }
                }

                if (processedInPass === 0) {
                    feed.scrollTop = Math.max(0, feed.scrollHeight - 240);
                    await sleep(220);
                    feed.scrollTop = feed.scrollHeight;
                } else {
                    const step = Math.max(Math.floor(feed.clientHeight * 0.9), 500);
                    feed.scrollTop = Math.min(feed.scrollHeight, feed.scrollTop + step);
                }

                await sleep(randomBetween(1300, 2100));

                const currentHeight = feed.scrollHeight;
                const loadingNow = isFeedLoading(feed);

                if (currentHeight > lastScrollHeight) {
                    stagnantTicks = 0;
                    lastScrollHeight = currentHeight;
                } else if (loadingNow) {
                    setStatus('Waiting for Google Maps results...', 'neutral');
                    render();
                } else if (processedInPass === 0) {
                    stagnantTicks += 1;
                }

                if (hasEndOfListBanner(feed)) {
                    const remaining = Array.from(feed.querySelectorAll('a[href*="/maps/place/"]')).some(
                        (a) => !seenCardKeys.has(getCardKey(a)),
                    );
                    if (!remaining) {
                        stopReason = 'end';
                        break;
                    }
                }

                if (stagnantTicks >= MAX_STAGNANT_TICKS) {
                    stopReason = 'stagnant';
                    break;
                }
            }
        } finally {
            state.running = false;
            if (queue.length > 0) {
                setStatus('Syncing remaining leads...', 'neutral');
                render();
                const ok = await flushQueue(true);
                if (!ok) {
                    stopReason = 'error';
                }
            }

            if (stopReason !== 'error') {
                const verb = mode === 'update_existing_only' ? 'Updated' : 'Synced';
                const reasonLabel =
                    stopReason === 'limit'
                        ? `limit ${state.filters.limit}`
                        : stopReason === 'end'
                          ? 'end of list'
                          : stopReason === 'stagnant'
                            ? 'no more results'
                            : 'stopped';
                const skipNote = state.stats.skipped > 0 ? `, ${state.stats.skipped} skipped` : '';
                setStatus(
                    `${verb} ${state.stats.synced} (${reasonLabel}${skipNote}).`,
                    'success',
                );
            }
            render();
        }
    }

    function setStatus(text, tone = 'neutral') {
        state.statusText = text;
        state.statusTone = tone;
    }

    async function refreshAuth() {
        const res = await sendBgMessage({ type: 'VERIFY_AUTH' });
        if (res?.success && res.authenticated) {
            state.connected = true;
            state.apiBaseUrl = res.apiBaseUrl || state.apiBaseUrl || '';
            state.user = res.user || null;
            state.campaigns = Array.isArray(res.campaigns) ? res.campaigns : [];

            const stillExists = state.campaigns.some(
                (c) => String(c.id) === String(state.selectedCampaignId),
            );
            if (!stillExists) {
                const active = state.campaigns.find((c) => c.status === 'active') || state.campaigns[0];
                state.selectedCampaignId = active ? String(active.id) : '';
            }
            if (state.statusText === 'Not connected.' || state.statusText === 'Ready on Google Maps.') {
                setStatus('Connected and ready.', 'neutral');
            }
        } else {
            state.connected = false;
            state.apiBaseUrl = '';
            state.user = null;
            state.campaigns = [];
            state.selectedCampaignId = '';
            setStatus(res?.error || 'Not connected.', 'neutral');
        }
        render();
    }

    // --- Shadow DOM HUD (Wabi Studio Design System) ---
    const host = document.createElement('div');
    host.id = ROOT_ID;
    const shadow = host.attachShadow({ mode: 'open' });

    const styleEl = document.createElement('style');
    styleEl.textContent = `
        :host {
            all: initial;
            position: fixed;
            z-index: 2147483647;
            top: 20px;
            right: 20px;
            font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            color: #191919;
            -webkit-font-smoothing: antialiased;
        }
        * {
            box-sizing: border-box;
        }
        .hud {
            width: 304px;
            background: rgba(255, 255, 255, 0.96);
            backdrop-filter: blur(18px);
            -webkit-backdrop-filter: blur(18px);
            border: 1px solid rgba(0, 0, 0, 0.06);
            border-radius: 28px;
            box-shadow:
                0 26px 68px rgba(0, 0, 0, 0.13),
                0 4px 16px rgba(0, 0, 0, 0.04);
            overflow: visible;
            transition: width 220ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 220ms ease;
        }
        .hud.collapsed {
            width: auto;
            border-radius: 9999px;
        }
        .header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding: 15px 16px 10px;
            cursor: grab;
            user-select: none;
        }
        .hud.collapsed .header {
            padding: 8px 10px 8px 16px;
        }
        .header:active {
            cursor: grabbing;
        }
        .brand {
            display: inline-flex;
            align-items: center;
            font-family: 'Newsreader', Georgia, 'Times New Roman', serif;
            font-size: 20px;
            font-weight: 400;
            letter-spacing: -0.025em;
            line-height: 1;
            color: #191919;
        }
        .brand-logo {
            height: 22px;
            width: auto;
            display: block;
            object-fit: contain;
        }
        .hud.collapsed .brand {
            font-size: 16px;
        }
        .hud.collapsed .brand-logo {
            height: 19px;
        }
        @keyframes hudReveal {
            from {
                opacity: 0;
                transform: translateY(-5px) scale(0.975);
            }
            to {
                opacity: 1;
                transform: translateY(0) scale(1);
            }
        }
        .animate-reveal {
            animation: hudReveal 220ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .header-actions {
            display: flex;
            align-items: center;
            gap: 4px;
        }
        .icon-btn {
            width: 28px;
            height: 28px;
            border-radius: 9999px;
            border: 1px solid transparent;
            background: transparent;
            color: #8d8d8d;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            cursor: pointer;
            transition: background-color 150ms ease, color 150ms ease, transform 150ms ease;
        }
        .icon-btn:hover {
            background: rgba(0, 0, 0, 0.045);
            color: #191919;
        }
        .icon-btn:active {
            transform: scale(0.94);
        }
        .icon-btn.active {
            background: #191919;
            color: #ffffff;
        }
        .options-panel {
            border-top: 1px solid rgba(0, 0, 0, 0.055);
            padding-top: 10px;
            display: flex;
            flex-direction: column;
            gap: 9px;
        }
        .opt-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }
        .opt-label {
            font-size: 11px;
            color: #6b6b66;
        }
        .opt-pills {
            display: inline-flex;
            align-items: center;
            gap: 3px;
        }
        .opt-pill {
            border: 1px solid rgba(0, 0, 0, 0.07);
            background: #f8f8f8;
            color: #6b6b66;
            border-radius: 9999px;
            padding: 3px 8px;
            font-family: inherit;
            font-size: 10.5px;
            cursor: pointer;
            transition: all 140ms ease;
        }
        .opt-pill:hover {
            color: #191919;
            background: #ffffff;
        }
        .opt-pill.on {
            border-color: #191919;
            background: #191919;
            color: #ffffff;
            font-weight: 500;
        }
        .last-capture {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            font-size: 11px;
            color: #5b5b5b;
            padding: 0 2px;
        }
        .last-name {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            font-weight: 500;
            color: #191919;
        }
        .last-meta {
            flex-shrink: 0;
            font-family: 'JetBrains Mono', ui-monospace, monospace;
            font-size: 10.5px;
            color: #047857;
        }
        .body {
            padding: 4px 16px 16px;
            display: flex;
            flex-direction: column;
            gap: 14px;
        }
        .body.hidden {
            display: none;
        }
        .section-head {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 6px;
        }
        .label {
            font-size: 11px;
            font-weight: 500;
            color: #8d8d8d;
        }
        .text-link {
            border: none;
            background: transparent;
            padding: 0;
            font-family: inherit;
            font-size: 11px;
            font-weight: 500;
            color: #6b6b66;
            cursor: pointer;
            transition: color 150ms ease;
        }
        .text-link:hover:not(:disabled) {
            color: #191919;
        }
        .text-link:disabled {
            opacity: 0.4;
            cursor: not-allowed;
        }
        /* Custom Floating Glass Database Picker */
        .picker {
            position: relative;
        }
        .picker-trigger {
            width: 100%;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            border-radius: 9999px;
            border: 1px solid rgba(0, 0, 0, 0.08);
            background: #f9f9f8;
            padding: 8px 13px;
            font-family: inherit;
            font-size: 12.5px;
            font-weight: 500;
            color: #191919;
            cursor: pointer;
            transition: background-color 150ms ease, border-color 150ms ease;
        }
        .picker-trigger:hover:not(:disabled) {
            background: #ffffff;
            border-color: rgba(0, 0, 0, 0.14);
        }
        .picker-trigger:disabled {
            opacity: 0.55;
            cursor: not-allowed;
        }
        .picker-label {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .picker-chevron {
            flex-shrink: 0;
            color: #8d8d8d;
            transition: transform 180ms ease;
        }
        .picker.open .picker-chevron {
            transform: rotate(180deg);
        }
        .picker-menu {
            position: absolute;
            top: calc(100% + 6px);
            left: 0;
            right: 0;
            z-index: 30;
            border-radius: 20px;
            border: 1px solid rgba(0, 0, 0, 0.08);
            background: rgba(255, 255, 255, 0.98);
            backdrop-filter: blur(18px);
            padding: 6px;
            max-height: 196px;
            overflow-y: auto;
            box-shadow: 0 20px 48px rgba(0, 0, 0, 0.14);
        }
        .picker-menu::-webkit-scrollbar {
            width: 5px;
        }
        .picker-menu::-webkit-scrollbar-track,
        .picker-menu::-webkit-scrollbar-corner {
            background: transparent;
        }
        .picker-menu::-webkit-scrollbar-button {
            display: none;
            width: 0;
            height: 0;
        }
        .picker-menu::-webkit-scrollbar-thumb {
            background: rgba(25, 25, 25, 0.14);
            border-radius: 9999px;
        }
        .picker-menu::-webkit-scrollbar-thumb:hover {
            background: rgba(25, 25, 25, 0.28);
        }
        .picker-item {
            width: 100%;
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            border: none;
            background: transparent;
            border-radius: 12px;
            padding: 7px 10px;
            font-family: inherit;
            font-size: 12px;
            color: #5b5b5b;
            text-align: left;
            cursor: pointer;
            transition: background-color 120ms ease, color 120ms ease;
        }
        .picker-item:hover {
            background: rgba(0, 0, 0, 0.04);
            color: #191919;
        }
        .picker-item.active {
            background: rgba(0, 0, 0, 0.055);
            font-weight: 500;
            color: #191919;
        }
        .picker-item-name {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        /* Inline New Database Sheet */
        .new-campaign-box {
            display: flex;
            flex-direction: column;
            gap: 7px;
            padding-top: 2px;
        }
        .input {
            width: 100%;
            border-radius: 14px;
            border: 1px solid rgba(0, 0, 0, 0.08);
            background: #f8f8f8;
            padding: 8px 12px;
            font-size: 12px;
            color: #191919;
            outline: none;
            font-family: inherit;
            transition: border-color 150ms ease, background-color 150ms ease;
        }
        .input::placeholder {
            color: #9a9a9a;
        }
        .input:focus {
            border-color: rgba(0, 0, 0, 0.25);
            background: #ffffff;
        }
        .new-campaign-actions {
            display: flex;
            justify-content: flex-end;
            gap: 6px;
            margin-top: 2px;
        }
        .dark-pill-sm {
            border: none;
            border-radius: 9999px;
            background: #191919;
            color: #ffffff;
            padding: 6px 14px;
            font-family: inherit;
            font-size: 11.5px;
            font-weight: 500;
            cursor: pointer;
            transition: background-color 150ms ease, transform 150ms ease;
        }
        .dark-pill-sm:hover:not(:disabled) {
            background: #2b2b2b;
        }
        .dark-pill-sm:disabled {
            opacity: 0.5;
            cursor: not-allowed;
        }
        /* Flat Hairline Counters (Zero Nested Grey Box) */
        .counters {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 4px;
            border-top: 1px solid rgba(0, 0, 0, 0.055);
            border-bottom: 1px solid rgba(0, 0, 0, 0.055);
            padding: 11px 0;
        }
        .counter {
            text-align: center;
        }
        .counter-val {
            font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            font-size: 14px;
            font-weight: 500;
            color: #191919;
            line-height: 1.2;
        }
        .counter-lbl {
            font-size: 10px;
            color: #8d8d8d;
            margin-top: 2px;
        }
        /* Wabi Liquid-Glass .mgb CTA + Dark Active Stop Pill */
        .actions-row {
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .mgb {
            position: relative;
            z-index: 2;
            flex: 1;
            display: flex;
            border-radius: 9999px;
        }
        .mgb-btn {
            position: relative;
            z-index: 3;
            width: 100%;
            height: 44px;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 7px;
            border-radius: 9999px;
            border: 1px solid rgba(255, 255, 255, 0.92);
            background-color: rgba(255, 255, 255, 0.68);
            background-image: linear-gradient(-75deg, rgba(255, 255, 255, 0.15), rgba(255, 255, 255, 0.45), rgba(255, 255, 255, 0.15));
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
            font-family: inherit;
            font-size: 13px;
            font-weight: 500;
            letter-spacing: -0.01em;
            color: #191919;
            cursor: pointer;
            box-shadow:
                inset 0 1px 4px rgba(255, 255, 255, 0.75),
                inset 0 -3px 4px rgba(255, 255, 255, 0.9),
                inset 0 0 14px rgba(229, 229, 229, 0.45),
                0 10px 26px rgba(0, 0, 0, 0.07),
                0 3px 10px rgba(0, 0, 0, 0.04);
            transition: transform 220ms cubic-bezier(0.25, 1, 0.5, 1), box-shadow 260ms ease;
        }
        .mgb-btn:hover:not(:disabled) {
            transform: scale(0.982);
            box-shadow:
                inset 0 1px 4px rgba(255, 255, 255, 0.8),
                inset 0 -3px 4px rgba(255, 255, 255, 0.92),
                inset 0 0 14px rgba(229, 229, 229, 0.5),
                0 6px 16px rgba(0, 0, 0, 0.07),
                0 2px 6px rgba(0, 0, 0, 0.04);
        }
        .mgb-btn:active:not(:disabled) {
            transform: scale(0.968);
        }
        .mgb-btn:disabled {
            opacity: 0.45;
            cursor: not-allowed;
        }
        .mgb-ring {
            position: absolute;
            z-index: 1;
            pointer-events: none;
            inset: -1px;
            padding: 1.25px;
            border-radius: 9999px;
            background-image:
                conic-gradient(
                    from -75deg at 50% 50%,
                    rgba(0, 0, 0, 0.36) 0%,
                    transparent 8% 42%,
                    rgba(0, 0, 0, 0.36) 50%,
                    transparent 58% 92%,
                    rgba(0, 0, 0, 0.36) 100%
                ),
                linear-gradient(180deg, rgba(255, 255, 255, 0.6), rgba(255, 255, 255, 0.6));
            -webkit-mask-image: linear-gradient(#000 0 0), linear-gradient(#000 0 0);
            mask-image: linear-gradient(#000 0 0), linear-gradient(#000 0 0);
            -webkit-mask-clip: content-box, border-box;
            mask-clip: content-box, border-box;
            -webkit-mask-origin: content-box, border-box;
            mask-origin: content-box, border-box;
            -webkit-mask-composite: xor;
            mask-composite: exclude;
        }
        .lg-frost {
            position: absolute;
            inset: 0;
            z-index: 0;
            border-radius: inherit;
            pointer-events: none;
            opacity: 0;
            transition: opacity 200ms ease;
        }
        .mgb-btn:hover .lg-frost {
            opacity: 1;
        }
        .stop-btn {
            flex: 1;
            height: 44px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            border-radius: 9999px;
            border: none;
            background: #191919;
            color: #ffffff;
            font-family: inherit;
            font-size: 13px;
            font-weight: 500;
            cursor: pointer;
            box-shadow: 0 10px 24px rgba(0, 0, 0, 0.16);
            transition: transform 180ms ease, background-color 150ms ease;
        }
        .stop-btn:hover {
            background: #2b2b2b;
            transform: scale(0.985);
        }
        @keyframes pulseDot {
            0%, 100% { opacity: 1; transform: scale(1); }
            50% { opacity: 0.45; transform: scale(0.8); }
        }
        .pulse-dot {
            width: 6px;
            height: 6px;
            border-radius: 9999px;
            background: #34d399;
            animation: pulseDot 1.3s ease-in-out infinite;
        }
        .flush-btn {
            height: 44px;
            border-radius: 9999px;
            border: 1px solid rgba(0, 0, 0, 0.08);
            background: #ffffff;
            color: #191919;
            padding: 0 14px;
            font-family: inherit;
            font-size: 12px;
            font-weight: 500;
            cursor: pointer;
            transition: background-color 150ms ease;
        }
        .flush-btn:hover {
            background: #f8f8f8;
        }
        .footer-status {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            font-size: 11px;
            color: #8d8d8d;
        }
        .status-text {
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
        .status-text.success {
            color: #047857;
        }
        .status-text.error {
            color: #be123c;
        }
        .user-tag {
            flex-shrink: 0;
            max-width: 110px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            color: #a0a0a0;
        }
    `;

    const container = document.createElement('div');
    container.className = 'hud';
    shadow.appendChild(styleEl);
    shadow.appendChild(container);
    document.documentElement.appendChild(host);

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function render() {
        container.className = `hud ${state.collapsed ? 'collapsed' : ''}`;

        const selectedCampaign = state.campaigns.find(
            (c) => String(c.id) === String(state.selectedCampaignId),
        );
        const triggerLabel = selectedCampaign
            ? selectedCampaign.name
            : state.campaigns.length === 0
              ? 'No databases'
              : 'Select database';

        const campaignItems = state.campaigns
            .map((c) => {
                const active = String(c.id) === String(state.selectedCampaignId);
                return `
                    <button type="button" class="picker-item ${
                        active ? 'active' : ''
                    }" data-campaign-id="${escapeHtml(c.id)}">
                        <span class="picker-item-name">${escapeHtml(c.name)}</span>
                        ${
                            active
                                ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>'
                                : ''
                        }
                    </button>
                `;
            })
            .join('');

        const mainActionButton = state.running
            ? `
                <button type="button" class="stop-btn" id="btn-toggle-scrape">
                    <span class="pulse-dot"></span>
                    <span>Stop Scraping</span>
                </button>
            `
            : `
                <div class="mgb">
                    <button type="button" class="mgb-btn" id="btn-toggle-scrape" ${
                        !state.connected ? 'disabled' : ''
                    }>
                        <span class="lg-frost" id="mgb-frost"></span>
                        <span style="position:relative;z-index:2;">Start Scraping</span>
                        <span class="mgb-ring" aria-hidden="true"></span>
                    </button>
                </div>
            `;

        const mapsQuery = getActiveMapsQuery();
        const activeFilterBadges = [];
        if (state.filters.mode === 'update_existing_only') activeFilterBadges.push('Update only');
        if (state.filters.waOnly) activeFilterBadges.push('WA only');
        if (state.filters.minRating > 0) activeFilterBadges.push(`${state.filters.minRating}★+`);
        if (state.filters.limit > 0) activeFilterBadges.push(`Max ${state.filters.limit}`);
        const filterSummary = activeFilterBadges.join(' · ');

        const dashboardUrl = state.apiBaseUrl
            ? `${state.apiBaseUrl}/dashboard${
                  state.selectedCampaignId
                      ? `?campaign_id=${encodeURIComponent(state.selectedCampaignId)}`
                      : ''
              }`
            : '';

        const hudLogoUrl =
            typeof chrome?.runtime?.getURL === 'function'
                ? chrome.runtime.getURL('icons/toufuleads-horizontal.png')
                : '';

        const prevFlags = state._prevPanels || {
            dropdownOpen: false,
            showOptions: false,
            showNewCampaign: false,
        };
        const animatePicker = state.dropdownOpen && !prevFlags.dropdownOpen;
        const animateOptions = state.showOptions && !prevFlags.showOptions;
        const animateNewBox = state.showNewCampaign && !prevFlags.showNewCampaign;
        state._prevPanels = {
            dropdownOpen: state.dropdownOpen,
            showOptions: state.showOptions,
            showNewCampaign: state.showNewCampaign,
        };

        container.innerHTML = `
            <div class="header" id="hud-drag-handle">
                <div class="brand">${
                    hudLogoUrl
                        ? `<img class="brand-logo" src="${escapeHtml(hudLogoUrl)}" alt="ToufuLeads" />`
                        : 'ToufuLeads'
                }</div>
                <div class="header-actions">
                    ${
                        !state.collapsed
                            ? `
                        ${
                            state.connected && dashboardUrl
                                ? `<a class="icon-btn" href="${escapeHtml(
                                      dashboardUrl,
                                  )}" target="_blank" rel="noopener noreferrer" title="Open in ToufuLeads" style="text-decoration:none;">
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                                        <path d="M7 17 17 7" />
                                        <path d="M7 7h10v10" />
                                    </svg>
                                  </a>`
                                : ''
                        }
                        <button type="button" class="icon-btn ${
                            state.showOptions || activeFilterBadges.length > 0 ? 'active' : ''
                        }" id="btn-options" title="Scrape filters">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                                <line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" />
                                <line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" />
                                <line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" />
                                <line x1="1" y1="14" x2="7" y2="14" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="17" y1="16" x2="23" y2="16" />
                            </svg>
                        </button>
                        <button type="button" class="icon-btn" id="btn-refresh" title="Refresh sync">
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                                <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                                <polyline points="21 3 21 9 15 9" />
                            </svg>
                        </button>
                    `
                            : ''
                    }
                    <button type="button" class="icon-btn" id="btn-collapse" title="${
                        state.collapsed ? 'Expand' : 'Minimize'
                    }">
                        ${
                            state.collapsed
                                ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>'
                                : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line></svg>'
                        }
                    </button>
                </div>
            </div>

            <div class="body ${state.collapsed ? 'hidden' : ''}">
                <div>
                    <div class="section-head">
                        <span class="label">Database${
                            filterSummary ? ` · ${escapeHtml(filterSummary)}` : ''
                        }</span>
                        <button type="button" class="text-link" id="btn-toggle-new" ${
                            !state.connected || state.running ? 'disabled' : ''
                        }>${state.showNewCampaign ? 'Cancel' : '+ New'}</button>
                    </div>

                    <div class="picker ${state.dropdownOpen ? 'open' : ''}" id="db-picker">
                        <button type="button" class="picker-trigger" id="btn-picker" ${
                            !state.connected || state.running || state.campaigns.length === 0
                                ? 'disabled'
                                : ''
                        }>
                            <span class="picker-label">${escapeHtml(triggerLabel)}</span>
                            <svg class="picker-chevron" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                                <polyline points="6 9 12 15 18 9"></polyline>
                            </svg>
                        </button>

                        ${
                            state.dropdownOpen && state.campaigns.length > 0
                                ? `<div class="picker-menu ${animatePicker ? 'animate-reveal' : ''}">${campaignItems}</div>`
                                : ''
                        }
                    </div>
                </div>

                ${
                    state.showNewCampaign
                        ? `
                    <form class="new-campaign-box ${animateNewBox ? 'animate-reveal' : ''}" id="form-new-campaign">
                        <input class="input" id="new-camp-name" type="text" value="${escapeHtml(
                            mapsQuery,
                        )}" placeholder="Database name *" required />
                        <input class="input" id="new-camp-keyword" type="text" value="${escapeHtml(
                            mapsQuery,
                        )}" placeholder="Business type (optional)" />
                        <input class="input" id="new-camp-location" type="text" placeholder="City (optional)" />
                        <div class="new-campaign-actions">
                            <button type="submit" class="dark-pill-sm" id="btn-create-campaign">Create</button>
                        </div>
                    </form>
                `
                        : ''
                }

                ${
                    state.showOptions
                        ? `
                    <div class="options-panel ${animateOptions ? 'animate-reveal' : ''}">
                        <div class="opt-row">
                            <span class="opt-label">Mode</span>
                            <div class="opt-pills">
                                <button type="button" class="opt-pill ${
                                    state.filters.mode !== 'update_existing_only' ? 'on' : ''
                                }" data-opt-mode="insert_new">Add New</button>
                                <button type="button" class="opt-pill ${
                                    state.filters.mode === 'update_existing_only' ? 'on' : ''
                                }" data-opt-mode="update_existing_only">Update Only</button>
                            </div>
                        </div>
                        <div class="opt-row">
                            <span class="opt-label">Mobile / WA only</span>
                            <div class="opt-pills">
                                <button type="button" class="opt-pill ${
                                    state.filters.waOnly ? 'on' : ''
                                }" id="opt-wa-only">${state.filters.waOnly ? 'On' : 'Off'}</button>
                            </div>
                        </div>
                        <div class="opt-row">
                            <span class="opt-label">Skip ads</span>
                            <div class="opt-pills">
                                <button type="button" class="opt-pill ${
                                    state.filters.skipAds ? 'on' : ''
                                }" id="opt-skip-ads">${state.filters.skipAds ? 'On' : 'Off'}</button>
                            </div>
                        </div>
                        <div class="opt-row">
                            <span class="opt-label">Min rating</span>
                            <div class="opt-pills">
                                ${[0, 4, 4.5]
                                    .map(
                                        (val) =>
                                            `<button type="button" class="opt-pill ${
                                                state.filters.minRating === val ? 'on' : ''
                                            }" data-opt-rating="${val}">${
                                                val === 0 ? 'Any' : `${val}+`
                                            }</button>`,
                                    )
                                    .join('')}
                            </div>
                        </div>
                        <div class="opt-row">
                            <span class="opt-label">Limit</span>
                            <div class="opt-pills">
                                ${[0, 25, 50, 100]
                                    .map(
                                        (val) =>
                                            `<button type="button" class="opt-pill ${
                                                state.filters.limit === val ? 'on' : ''
                                            }" data-opt-limit="${val}">${
                                                val === 0 ? 'All' : val
                                            }</button>`,
                                    )
                                    .join('')}
                            </div>
                        </div>
                    </div>
                `
                        : ''
                }

                <div class="counters">
                    <div class="counter">
                        <div class="counter-val">${state.stats.scraped}</div>
                        <div class="counter-lbl">Scraped</div>
                    </div>
                    <div class="counter">
                        <div class="counter-val">${state.stats.queued}</div>
                        <div class="counter-lbl">Queued</div>
                    </div>
                    <div class="counter">
                        <div class="counter-val">${state.stats.synced}</div>
                        <div class="counter-lbl">${
                            state.filters.mode === 'update_existing_only' ? 'Updated' : 'Synced'
                        }</div>
                    </div>
                    <div class="counter">
                        <div class="counter-val">${state.stats.duplicates}</div>
                        <div class="counter-lbl">Dupes</div>
                    </div>
                </div>

                <div class="actions-row">
                    ${mainActionButton}
                    ${
                        !state.running && state.stats.queued > 0
                            ? '<button type="button" class="flush-btn" id="btn-flush">Sync</button>'
                            : ''
                    }
                </div>

                ${
                    state.lastCaptured
                        ? `
                    <div class="last-capture">
                        <span class="last-name">${escapeHtml(state.lastCaptured.name)}</span>
                        <span class="last-meta">${
                            state.lastCaptured.wa
                                ? escapeHtml(state.lastCaptured.wa)
                                : state.lastCaptured.rating
                                  ? `★ ${state.lastCaptured.rating}`
                                  : 'Saved'
                        }</span>
                    </div>
                `
                        : ''
                }

                <div class="footer-status">
                    <span class="status-text ${escapeHtml(state.statusTone)}" title="${escapeHtml(
            state.statusText,
        )}">${escapeHtml(state.statusText)}</span>
                    ${
                        state.connected && state.user?.email
                            ? `<span class="user-tag" title="${escapeHtml(
                                  state.user.email,
                              )}">${escapeHtml(state.user.email.split('@')[0])}</span>`
                            : ''
                    }
                </div>
            </div>
        `;

        bindEvents();
    }

    let globalListenersBound = false;
    function bindEvents() {
        if (!globalListenersBound) {
            globalListenersBound = true;

            shadow.addEventListener('mousedown', (event) => {
                const handle = event.target.closest('#hud-drag-handle');
                if (!handle || event.target.closest('button')) return;

                event.preventDefault();
                const rect = host.getBoundingClientRect();
                const offsetX = event.clientX - rect.left;
                const offsetY = event.clientY - rect.top;

                const onMouseMove = (moveEvent) => {
                    const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
                    const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
                    const nextLeft = Math.min(Math.max(8, moveEvent.clientX - offsetX), maxLeft);
                    const nextTop = Math.min(Math.max(8, moveEvent.clientY - offsetY), maxTop);

                    host.style.left = `${nextLeft}px`;
                    host.style.top = `${nextTop}px`;
                    host.style.right = 'auto';
                };

                const onMouseUp = () => {
                    window.removeEventListener('mousemove', onMouseMove);
                    window.removeEventListener('mouseup', onMouseUp);
                    const finalRect = host.getBoundingClientRect();
                    state.position = { left: Math.round(finalRect.left), top: Math.round(finalRect.top) };
                    savePrefs();
                };

                window.addEventListener('mousemove', onMouseMove);
                window.addEventListener('mouseup', onMouseUp);
            });

            document.addEventListener('mousedown', (event) => {
                if (state.dropdownOpen && !host.contains(event.target)) {
                    state.dropdownOpen = false;
                    render();
                }
            });
        }

        shadow.getElementById('btn-options')?.addEventListener('click', () => {
            state.showOptions = !state.showOptions;
            state.dropdownOpen = false;
            render();
        });

        shadow.querySelectorAll('[data-opt-mode]').forEach((btn) => {
            btn.addEventListener('click', () => {
                if (state.running) return;
                const nextMode = btn.getAttribute('data-opt-mode');
                state.filters.mode =
                    nextMode === 'update_existing_only' ? 'update_existing_only' : 'insert_new';
                savePrefs();
                render();
            });
        });

        shadow.getElementById('opt-wa-only')?.addEventListener('click', () => {
            if (state.running) return;
            state.filters.waOnly = !state.filters.waOnly;
            savePrefs();
            render();
        });

        shadow.getElementById('opt-skip-ads')?.addEventListener('click', () => {
            if (state.running) return;
            state.filters.skipAds = !state.filters.skipAds;
            savePrefs();
            render();
        });

        shadow.querySelectorAll('[data-opt-rating]').forEach((btn) => {
            btn.addEventListener('click', () => {
                if (state.running) return;
                state.filters.minRating = Number(btn.getAttribute('data-opt-rating')) || 0;
                savePrefs();
                render();
            });
        });

        shadow.querySelectorAll('[data-opt-limit]').forEach((btn) => {
            btn.addEventListener('click', () => {
                if (state.running) return;
                state.filters.limit = Number(btn.getAttribute('data-opt-limit')) || 0;
                savePrefs();
                render();
            });
        });

        shadow.getElementById('btn-refresh')?.addEventListener('click', () => {
            refreshAuth();
        });

        shadow.getElementById('btn-collapse')?.addEventListener('click', () => {
            state.collapsed = !state.collapsed;
            state.dropdownOpen = false;
            render();
        });

        shadow.getElementById('btn-picker')?.addEventListener('click', () => {
            state.dropdownOpen = !state.dropdownOpen;
            render();
        });

        shadow.querySelectorAll('.picker-item').forEach((btn) => {
            btn.addEventListener('click', () => {
                const nextId = btn.getAttribute('data-campaign-id') || '';
                state.selectedCampaignId = nextId;
                state.dropdownOpen = false;
                savePrefs();
                render();
            });
        });

        shadow.getElementById('btn-toggle-new')?.addEventListener('click', () => {
            state.showNewCampaign = !state.showNewCampaign;
            state.dropdownOpen = false;
            render();
        });

        shadow.getElementById('form-new-campaign')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const name = shadow.getElementById('new-camp-name')?.value?.trim() || '';
            const keyword = shadow.getElementById('new-camp-keyword')?.value?.trim() || '';
            const location = shadow.getElementById('new-camp-location')?.value?.trim() || '';

            if (!name) return;

            const createBtn = shadow.getElementById('btn-create-campaign');
            if (createBtn) createBtn.disabled = true;

            const res = await sendBgMessage({
                type: 'CREATE_CAMPAIGN',
                payload: { name, keyword, location },
            });

            if (res?.success && res.campaign) {
                state.campaigns = [res.campaign, ...state.campaigns];
                state.selectedCampaignId = String(res.campaign.id);
                state.showNewCampaign = false;
                savePrefs();
                setStatus(`Created "${res.campaign.name}".`, 'success');
            } else {
                setStatus(res?.error || 'Could not create database.', 'error');
            }
            render();
        });

        const scrapeBtn = shadow.getElementById('btn-toggle-scrape');
        scrapeBtn?.addEventListener('mousemove', (e) => {
            const frost = shadow.getElementById('mgb-frost');
            if (!frost) return;
            const rect = scrapeBtn.getBoundingClientRect();
            const x = ((e.clientX - rect.left) / rect.width) * 100;
            const y = ((e.clientY - rect.top) / rect.height) * 100;
            frost.style.background = `radial-gradient(circle at ${x}% ${y}%, rgba(255,255,255,0.65) 0%, rgba(255,255,255,0) 68%)`;
        });

        scrapeBtn?.addEventListener('click', () => {
            state.dropdownOpen = false;
            if (state.running) {
                state.running = false;
                setStatus('Stopping...', 'neutral');
                render();
            } else {
                runScrapeLoop();
            }
        });

        shadow.getElementById('btn-flush')?.addEventListener('click', async () => {
            setStatus('Syncing queued leads...', 'neutral');
            render();
            const ok = await flushQueue(true);
            if (ok) {
                setStatus(`Synced ${state.stats.synced} leads.`, 'success');
            }
            render();
        });
    }

    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local') return;

        if (changes.sanctumToken || changes.apiBaseUrl) {
            refreshAuth();
            return;
        }

        const prefsChange = changes[PREFS_STORAGE_KEY];
        if (prefsChange?.newValue && !state.running) {
            const nextId = prefsChange.newValue.selectedCampaignId
                ? String(prefsChange.newValue.selectedCampaignId)
                : '';
            if (nextId && nextId !== String(state.selectedCampaignId)) {
                state.selectedCampaignId = nextId;
                refreshAuth();
            }
        }
    });

    loadPrefs().then(() => {
        render();
        refreshAuth();
    });
})();
