const ALLOWED_ORIGINS = new Set([
    'http://localhost:8000',
    'http://127.0.0.1:8000',
    'https://toufuleads.vercel.app',
]);

const STORAGE_KEYS = {
    TOKEN: 'sanctumToken',
    API_BASE_URL: 'apiBaseUrl',
    USER: 'user',
    HUD_PREFS: 'toufuleads_hud_prefs',
    DISCOVER_CONTEXT: 'toufuleads_discover_context',
};

function normalizeOrigin(rawUrl) {
    try {
        return new URL(rawUrl).origin;
    } catch {
        return '';
    }
}

async function getStoredAuth() {
    const result = await chrome.storage.local.get([
        STORAGE_KEYS.TOKEN,
        STORAGE_KEYS.API_BASE_URL,
        STORAGE_KEYS.USER,
    ]);

    return {
        sanctumToken: result[STORAGE_KEYS.TOKEN] || '',
        apiBaseUrl: (result[STORAGE_KEYS.API_BASE_URL] || '').replace(/\/+$/, ''),
        user: result[STORAGE_KEYS.USER] || null,
    };
}

async function apiRequest(apiBaseUrl, token, path, options = {}) {
    const url = `${apiBaseUrl.replace(/\/+$/, '')}${path}`;
    const response = await fetch(url, {
        ...options,
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            ...(options.headers || {}),
        },
    });

    const data = await response.json().catch(() => ({}));

    if (response.status === 401 && options.clearOnUnauthorized !== false) {
        await chrome.storage.local.remove([STORAGE_KEYS.TOKEN, STORAGE_KEYS.USER]);
    }

    if (!response.ok) {
        const error = new Error(data.message || `Request failed with status ${response.status}`);
        error.status = response.status;
        error.errors = data.errors || null;
        throw error;
    }

    return data;
}

async function handleExternalMessage(message, sender) {
    const senderOrigin = sender.origin || normalizeOrigin(sender.url || '');
    if (!ALLOWED_ORIGINS.has(senderOrigin)) {
        return { success: false, error: 'Unauthorized origin.' };
    }

    if (message?.type === 'SELECT_CAMPAIGN') {
        const campaignId = message.campaignId ? String(message.campaignId).trim() : '';
        if (!campaignId) {
            return { success: false, error: 'Missing campaignId.' };
        }

        const existing = await chrome.storage.local.get([STORAGE_KEYS.HUD_PREFS]);
        const prevPrefs =
            existing?.[STORAGE_KEYS.HUD_PREFS] && typeof existing[STORAGE_KEYS.HUD_PREFS] === 'object'
                ? existing[STORAGE_KEYS.HUD_PREFS]
                : {};

        await chrome.storage.local.set({
            [STORAGE_KEYS.HUD_PREFS]: {
                ...prevPrefs,
                selectedCampaignId: campaignId,
            },
        });

        return { success: true, selectedCampaignId: campaignId };
    }

    if (message?.type === 'SET_DISCOVER_CONTEXT') {
        const prompt = typeof message.prompt === 'string' ? message.prompt.trim() : '';
        const entityType = typeof message.entityType === 'string' ? message.entityType.trim() : 'auto';
        const campaignId = message.campaignId ? String(message.campaignId).trim() : '';

        if (campaignId) {
            const existing = await chrome.storage.local.get([STORAGE_KEYS.HUD_PREFS]);
            const prevPrefs =
                existing?.[STORAGE_KEYS.HUD_PREFS] && typeof existing[STORAGE_KEYS.HUD_PREFS] === 'object'
                    ? existing[STORAGE_KEYS.HUD_PREFS]
                    : {};
            await chrome.storage.local.set({
                [STORAGE_KEYS.HUD_PREFS]: {
                    ...prevPrefs,
                    selectedCampaignId: campaignId,
                },
            });
        }

        await chrome.storage.local.set({
            [STORAGE_KEYS.DISCOVER_CONTEXT]: {
                prompt,
                entityType,
                campaignId,
                savedAt: Date.now(),
            },
        });

        return { success: true };
    }

    if (!message || message.type !== 'SYNC_SANCTUM_TOKEN') {
        return { success: false, error: 'Unsupported message type.' };
    }

    const token = typeof message.token === 'string' ? message.token.trim() : '';
    if (!token) {
        return { success: false, error: 'Missing Sanctum token.' };
    }

    const candidateBaseUrl =
        typeof message.apiBaseUrl === 'string' && message.apiBaseUrl.trim()
            ? message.apiBaseUrl.trim().replace(/\/+$/, '')
            : senderOrigin;

    if (!ALLOWED_ORIGINS.has(normalizeOrigin(candidateBaseUrl))) {
        return { success: false, error: 'Disallowed API base URL.' };
    }

    const verification = await apiRequest(candidateBaseUrl, token, '/api/v1/user/verify', {
        method: 'GET',
        clearOnUnauthorized: false,
    });

    if (!verification?.authenticated) {
        return { success: false, error: 'Token verification returned unauthenticated.' };
    }

    const user = verification.user || message.user || null;

    await chrome.storage.local.set({
        [STORAGE_KEYS.TOKEN]: token,
        [STORAGE_KEYS.API_BASE_URL]: candidateBaseUrl,
        [STORAGE_KEYS.USER]: user,
    });

    return {
        success: true,
        user,
        campaigns: verification.campaigns || [],
    };
}

async function handleInternalMessage(message) {
    const { sanctumToken, apiBaseUrl } = await getStoredAuth();

    if (!sanctumToken || !apiBaseUrl) {
        return {
            success: false,
            unauthenticated: true,
            error: 'Not connected. Sync from the ToufuLeads dashboard.',
        };
    }

    switch (message?.type) {
        case 'VERIFY_AUTH': {
            const data = await apiRequest(apiBaseUrl, sanctumToken, '/api/v1/user/verify', {
                method: 'GET',
            });

            if (data.user) {
                await chrome.storage.local.set({ [STORAGE_KEYS.USER]: data.user });
            }

            return {
                success: true,
                authenticated: Boolean(data.authenticated),
                apiBaseUrl,
                user: data.user || null,
                campaigns: data.campaigns || [],
            };
        }

        case 'CREATE_CAMPAIGN': {
            const payload = message.payload || {};
            const name = typeof payload.name === 'string' ? payload.name.trim() : '';
            if (!name) {
                return { success: false, error: 'Campaign name is required.' };
            }

            const data = await apiRequest(apiBaseUrl, sanctumToken, '/api/v1/campaigns', {
                method: 'POST',
                body: JSON.stringify({
                    name,
                    keyword: payload.keyword ? String(payload.keyword).trim() : null,
                    location: payload.location ? String(payload.location).trim() : null,
                }),
            });

            return {
                success: true,
                campaign: data.data,
            };
        }

        case 'FETCH_EXISTING_PLACE_IDS': {
            const payload = message.payload || {};
            const campaignId = payload.campaign_id ? Number(payload.campaign_id) : '';
            const qs = campaignId ? `?campaign_id=${encodeURIComponent(campaignId)}` : '';
            const data = await apiRequest(apiBaseUrl, sanctumToken, `/api/v1/leads/place-ids${qs}`, {
                method: 'GET',
            });

            return {
                success: true,
                user_place_ids: Array.isArray(data.user_place_ids) ? data.user_place_ids : [],
                campaign_place_ids: Array.isArray(data.campaign_place_ids)
                    ? data.campaign_place_ids
                    : [],
            };
        }

        case 'SYNC_LEADS_BATCH': {
            const payload = message.payload || {};
            const campaignId = Number(payload.campaign_id);
            const leads = Array.isArray(payload.leads) ? payload.leads : [];
            const mode = payload.mode === 'update_existing_only' ? 'update_existing_only' : 'insert_new';

            if (!campaignId || leads.length === 0) {
                return { success: false, error: 'Campaign and non-empty leads batch required.' };
            }

            const data = await apiRequest(apiBaseUrl, sanctumToken, '/api/v1/leads/batch', {
                method: 'POST',
                body: JSON.stringify({
                    campaign_id: campaignId,
                    mode,
                    leads,
                }),
            });

            return {
                success: true,
                campaign_id: data.campaign_id,
                mode: data.mode || mode,
                summary: data.summary,
            };
        }

        case 'DISCOVER_EXTRACT_FROM_SERP': {
            const payload = message.payload || {};
            const campaignId = Number(payload.campaign_id);
            const prompt = typeof payload.prompt === 'string' ? payload.prompt.trim() : '';
            const entityType = typeof payload.entity_type === 'string' ? payload.entity_type : 'auto';
            const results = Array.isArray(payload.results) ? payload.results.slice(0, 50) : [];

            if (!campaignId || !prompt || results.length === 0) {
                return {
                    success: false,
                    error: 'Campaign, prompt, and SERP results are required.',
                };
            }

            const data = await apiRequest(apiBaseUrl, sanctumToken, '/api/v1/discover/extract', {
                method: 'POST',
                body: JSON.stringify({
                    campaign_id: campaignId,
                    prompt,
                    entity_type: entityType,
                    results,
                }),
            });

            return {
                success: true,
                campaign_id: data.campaign_id,
                used_ai_fallback: Boolean(data.used_ai_fallback),
                count: Number(data.count || 0),
                extracted_count: Number(data.extracted_count || 0),
                campaign_leads_count: Number(data.campaign_leads_count || 0),
                items: Array.isArray(data.items) ? data.items : [],
            };
        }

        default:
            return { success: false, error: 'Unknown internal message type.' };
    }
}

chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
    handleExternalMessage(message, sender)
        .then(sendResponse)
        .catch((err) => {
            sendResponse({
                success: false,
                error: err?.message || 'Failed to handle external extension message.',
            });
        });

    return true;
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (sender.id !== chrome.runtime.id) {
        sendResponse({ success: false, error: 'Unauthorized sender.' });
        return false;
    }

    handleInternalMessage(message)
        .then(sendResponse)
        .catch((err) => {
            sendResponse({
                success: false,
                unauthenticated: err?.status === 401,
                error: err?.message || 'Extension API request failed.',
            });
        });

    return true;
});
