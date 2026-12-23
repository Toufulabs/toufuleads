(() => {
    const ROOT_ID = 'toufuleads-serp-hud-root';
    if (document.getElementById(ROOT_ID)) {
        return;
    }

    const PREFS_STORAGE_KEY = 'toufuleads_hud_prefs';
    const DISCOVER_CONTEXT_KEY = 'toufuleads_discover_context';
    const JOB_SESSION_KEY = 'toufuleads_serp_multipage_job';

    const state = {
        connected: false,
        apiBaseUrl: '',
        user: null,
        campaigns: [],
        selectedCampaignId: '',
        dropdownOpen: false,
        showOptions: false,
        showNewCampaign: false,
        collapsed: false,
        busy: false,
        entityType: 'auto', // 'auto' | 'creator' | 'person' | 'organization'
        prompt: '',
        detectedCount: 0,
        lastExtractedCount: 0,
        lastSavedCount: 0,
        dbTotalCount: 0,
        statusText: 'Ready on Google Search.',
        statusTone: 'neutral', // 'neutral' | 'success' | 'error'
        position: { left: null, top: null },
        _prevPanels: {
            dropdownOpen: false,
            showOptions: false,
            showNewCampaign: false,
        },
    };

    function sendBgMessage(message) {
        return new Promise((resolve) => {
            try {
                chrome.runtime.sendMessage(message, (response) => {
                    if (chrome.runtime.lastError) {
                        resolve({ success: false, error: chrome.runtime.lastError.message });
                        return;
                    }
                    resolve(response || { success: false, error: 'Empty extension response.' });
                });
            } catch (err) {
                resolve({ success: false, error: err?.message || 'Extension runtime error.' });
            }
        });
    }

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function hasCaptchaGate() {
        if (window.location.pathname.includes('/sorry')) {
            return true;
        }
        return Boolean(
            document.querySelector(
                '#captcha-form, form[action*="sorry"], iframe[src*="recaptcha"]',
            ),
        );
    }

    function getGoogleQuery() {
        const params = new URLSearchParams(window.location.search);
        const input = document.querySelector('textarea[name="q"], input[name="q"]');
        return (params.get('q') || input?.value || '').trim();
    }

    function unwrapGoogleLink(rawHref) {
        if (!rawHref) return '';
        try {
            const parsed = new URL(rawHref, window.location.origin);
            if (parsed.pathname === '/url') {
                const target = parsed.searchParams.get('q') || parsed.searchParams.get('url');
                if (target) return target;
            }
            return parsed.href;
        } catch {
            return '';
        }
    }

    function isIgnoredGoogleHost(url) {
        try {
            const host = new URL(url).hostname.toLowerCase();
            return (
                host === 'google.com' ||
                host.endsWith('.google.com') ||
                host === 'gstatic.com' ||
                host.endsWith('.gstatic.com') ||
                host === 'googleusercontent.com'
            );
        } catch {
            return true;
        }
    }

    function extractSerpResults() {
        const root = document.querySelector('#rso') || document.querySelector('#search') || document.body;
        if (!root) return [];

        const headings = Array.from(root.querySelectorAll('h3'));
        const seenLinks = new Set();
        const items = [];

        for (const h3 of headings) {
            if (h3.closest('#tads, #tadsb, [data-text-ad]')) {
                continue;
            }

            const anchor = h3.closest('a[href]') || h3.parentElement?.closest('a[href]');
            if (!anchor) {
                continue;
            }

            const link = unwrapGoogleLink(anchor.getAttribute('href'));
            if (!link || !/^https?:\/\//i.test(link) || isIgnoredGoogleHost(link)) {
                continue;
            }

            const dedupeKey = link.replace(/\/+$/, '').toLowerCase();
            if (seenLinks.has(dedupeKey)) {
                continue;
            }
            seenLinks.add(dedupeKey);

            const title = (h3.textContent || '').replace(/\s+/g, ' ').trim();
            if (!title) {
                continue;
            }

            const block =
                h3.closest('[data-snc], .MjjYud, .g, .N54PNb') ||
                anchor.closest('div')?.parentElement;

            let snippet = '';
            if (block) {
                const snippetEl = block.querySelector(
                    '.VwiC3b, [data-sncf], .yXK7lf, .MUxGbd, .IsZvec',
                );
                if (snippetEl) {
                    snippet = (snippetEl.textContent || '').replace(/\s+/g, ' ').trim();
                } else {
                    snippet = (block.innerText || '')
                        .replace(title, '')
                        .replace(/\s+/g, ' ')
                        .trim()
                        .slice(0, 450);
                }
            }

            items.push({
                title: title.slice(0, 380),
                link: link.slice(0, 980),
                snippet: snippet.slice(0, 1100),
            });

            if (items.length >= 30) {
                break;
            }
        }

        return items;
    }

    function setStatus(text, tone = 'neutral') {
        state.statusText = text;
        state.statusTone = tone;
    }

    async function persistPrefs(patch) {
        try {
            const existing = await chrome.storage.local.get([PREFS_STORAGE_KEY]);
            const prev =
                existing?.[PREFS_STORAGE_KEY] && typeof existing[PREFS_STORAGE_KEY] === 'object'
                    ? existing[PREFS_STORAGE_KEY]
                    : {};
            await chrome.storage.local.set({
                [PREFS_STORAGE_KEY]: { ...prev, ...patch },
            });
        } catch {
            // Ignore storage restrictions
        }
    }

    function applyHostPosition(pos) {
        if (!pos || pos.left === null || pos.top === null) return;
        host.style.left = `${Math.min(Math.max(8, pos.left), Math.max(8, window.innerWidth - 320))}px`;
        host.style.top = `${Math.min(Math.max(8, pos.top), Math.max(8, window.innerHeight - 120))}px`;
        host.style.right = 'auto';
    }

    // --- Shadow DOM HUD (Wabi Studio Design System — matches content.js) ---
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
        /* Options Panel */
        .options-panel {
            border-top: 1px solid rgba(0, 0, 0, 0.055);
            padding-top: 10px;
            display: flex;
            flex-direction: column;
            gap: 8px;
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
            display: flex;
            flex-wrap: wrap;
            justify-content: flex-end;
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
            transition: background-color 150ms ease;
        }
        .dark-pill-sm:hover:not(:disabled) {
            background: #2b2b2b;
        }
        .dark-pill-sm:disabled {
            opacity: 0.5;
            cursor: not-allowed;
        }
        /* Flat Hairline Counters */
        .counters {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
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
        /* Wabi Liquid-Glass .mgb CTA + Secondary Pill */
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
            height: 42px;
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
            font-size: 12.5px;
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
        .flush-btn {
            height: 42px;
            border-radius: 9999px;
            border: 1px solid rgba(0, 0, 0, 0.08);
            background: #ffffff;
            color: #191919;
            padding: 0 13px;
            font-family: inherit;
            font-size: 12px;
            font-weight: 500;
            cursor: pointer;
            white-space: nowrap;
            transition: background-color 150ms ease, border-color 150ms ease;
        }
        .flush-btn:hover:not(:disabled) {
            background: #f8f8f8;
            border-color: rgba(0, 0, 0, 0.16);
        }
        .flush-btn:disabled {
            opacity: 0.45;
            cursor: not-allowed;
        }
        @keyframes pulseDot {
            0%, 100% { opacity: 1; transform: scale(1); }
            50% { opacity: 0.45; transform: scale(0.8); }
        }
        .pulse-dot {
            width: 6px;
            height: 6px;
            border-radius: 9999px;
            background: #0ea874;
            animation: pulseDot 1.3s ease-in-out infinite;
        }
        .footer-status {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
        }
        .status-pill {
            flex: 1;
            min-width: 0;
            display: flex;
            align-items: center;
            gap: 7px;
            font-size: 11px;
            line-height: 1.35;
            color: #6b6b66;
        }
        .status-pill.success {
            color: #047857;
        }
        .status-pill.error {
            color: #be123c;
        }
        .status-dot {
            width: 6px;
            height: 6px;
            border-radius: 9999px;
            flex-shrink: 0;
            background: #10b981;
        }
        .status-dot.off {
            background: #d4d4d4;
        }
        .status-dot.error {
            background: #e11d48;
        }
        .status-text {
            overflow: hidden;
            text-overflow: ellipsis;
            display: -webkit-box;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
        }
        .dash-link {
            flex-shrink: 0;
            font-size: 11px;
            font-weight: 500;
            color: #047857;
            text-decoration: none;
            border-bottom: 1px solid rgba(4, 120, 87, 0.35);
        }
        .dash-link:hover {
            color: #065f46;
            border-bottom-color: #065f46;
        }
    `;

    const container = document.createElement('div');
    container.className = 'hud';
    shadow.appendChild(styleEl);
    shadow.appendChild(container);
    document.documentElement.appendChild(host);

    async function refreshAuth() {
        const res = await sendBgMessage({ type: 'VERIFY_AUTH' });
        if (res?.success && res.authenticated) {
            state.connected = true;
            state.apiBaseUrl = res.apiBaseUrl || '';
            state.user = res.user || null;
            state.campaigns = Array.isArray(res.campaigns) ? res.campaigns : [];

            const activeCamp = state.campaigns.find(
                (c) => String(c.id) === String(state.selectedCampaignId),
            );
            if (!activeCamp) {
                const fallback = state.campaigns.find((c) => c.status === 'active') || state.campaigns[0];
                state.selectedCampaignId = fallback ? String(fallback.id) : '';
                state.dbTotalCount = fallback ? Number(fallback.leads_count || 0) : 0;
            } else {
                state.dbTotalCount = Number(activeCamp.leads_count || 0);
            }

            if (state.statusText === 'Not connected.' || state.statusText === 'Ready on Google Search.') {
                setStatus(`${state.detectedCount} results ready on Google Search.`, 'neutral');
            }
        } else {
            state.connected = false;
            state.apiBaseUrl = '';
            state.campaigns = [];
            setStatus('Not connected. Sync from ToufuLeads.', 'error');
        }
        render();
    }

    async function submitResultsToBackend(results, overridePrompt = null) {
        if (!state.connected) {
            setStatus('Not connected. Sync from ToufuLeads.', 'error');
            render();
            return;
        }
        if (!state.selectedCampaignId) {
            setStatus('Select a target database first.', 'error');
            render();
            return;
        }
        if (!results || results.length === 0) {
            setStatus('No organic results found on this page.', 'error');
            render();
            return;
        }

        state.busy = true;
        setStatus(`Extracting ${results.length} results with AI & crawler...`, 'neutral');
        render();

        const resp = await sendBgMessage({
            type: 'DISCOVER_EXTRACT_FROM_SERP',
            payload: {
                campaign_id: Number(state.selectedCampaignId),
                prompt: overridePrompt || state.prompt || getGoogleQuery() || 'web leads',
                entity_type: state.entityType || 'auto',
                results: results.slice(0, 50),
            },
        });

        state.busy = false;

        if (!resp?.success) {
            setStatus(resp?.error || 'Extraction failed.', 'error');
            render();
            return;
        }

        state.lastExtractedCount = Number(resp.extracted_count ?? resp.count ?? 0);
        state.lastSavedCount = Number(resp.count ?? 0);
        state.dbTotalCount = Number(resp.campaign_leads_count ?? state.dbTotalCount);

        const msg = resp.used_ai_fallback
            ? `Fallback mode: saved ${state.lastSavedCount} leads from SERP.`
            : `Synced ${state.lastSavedCount} leads to database.`;
        setStatus(msg, 'success');
        render();
    }

    async function handleExtractSinglePage() {
        if (hasCaptchaGate()) {
            setStatus('Google asks for CAPTCHA. Solve manually first.', 'error');
            render();
            return;
        }
        const items = extractSerpResults();
        state.detectedCount = items.length;
        await submitResultsToBackend(items);
    }

    async function handleScanTwoPages() {
        if (hasCaptchaGate()) {
            setStatus('Google asks for CAPTCHA. Solve manually first.', 'error');
            render();
            return;
        }

        const page1Items = extractSerpResults();
        const nextBtn = document.querySelector('#pnnext, a[aria-label="Next page"], a[aria-label="Halaman berikutnya"]');

        if (!nextBtn || page1Items.length === 0) {
            await submitResultsToBackend(page1Items);
            return;
        }

        try {
            sessionStorage.setItem(
                JOB_SESSION_KEY,
                JSON.stringify({
                    campaignId: state.selectedCampaignId,
                    prompt: state.prompt || getGoogleQuery(),
                    entityType: state.entityType,
                    items: page1Items,
                    createdAt: Date.now(),
                }),
            );
        } catch {
            await submitResultsToBackend(page1Items);
            return;
        }

        state.busy = true;
        setStatus(`Page 1 (${page1Items.length}) captured. Moving to Page 2...`, 'neutral');
        render();

        setTimeout(() => {
            nextBtn.click();
        }, 1200);

        setTimeout(() => {
            if (state.busy) {
                state.busy = false;
                setStatus('Page 2 did not load automatically. Click Extract Page instead.', 'error');
                render();
            }
        }, 9000);
    }

    function render() {
        container.className = `hud ${state.collapsed ? 'collapsed' : ''}`;

        const selectedCampaign = state.campaigns.find(
            (c) => String(c.id) === String(state.selectedCampaignId),
        );
        const triggerLabel = selectedCampaign
            ? selectedCampaign.name
            : state.campaigns.length > 0
              ? 'Select database'
              : state.connected
                ? 'Create first database'
                : 'Not connected';

        const campaignItems = state.campaigns
            .map((c) => {
                const active = String(c.id) === String(state.selectedCampaignId);
                return `
                    <button type="button" class="picker-item ${active ? 'active' : ''}" data-campaign-id="${escapeHtml(c.id)}">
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

        const hudLogoUrl =
            typeof chrome?.runtime?.getURL === 'function'
                ? chrome.runtime.getURL('icons/toufuleads-horizontal.png')
                : '';

        const dashboardUrl = state.apiBaseUrl
            ? `${state.apiBaseUrl}/dashboard${
                  state.selectedCampaignId
                      ? `?campaign_id=${encodeURIComponent(state.selectedCampaignId)}`
                      : ''
              }`
            : '';

        const entityLabels = {
            auto: 'Auto',
            creator: 'Creator',
            person: 'B2B / Dosen',
            organization: 'Org',
        };
        const activeEntityLabel = entityLabels[state.entityType] || 'Auto';

        const prevFlags = state._prevPanels;
        const animatePicker = state.dropdownOpen && !prevFlags.dropdownOpen;
        const animateOptions = state.showOptions && !prevFlags.showOptions;
        const animateNewBox = state.showNewCampaign && !prevFlags.showNewCampaign;
        state._prevPanels = {
            dropdownOpen: state.dropdownOpen,
            showOptions: state.showOptions,
            showNewCampaign: state.showNewCampaign,
        };

        const searchQuery = getGoogleQuery();
        const statusDotClass = !state.connected
            ? 'off'
            : state.statusTone === 'error'
              ? 'error'
              : '';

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
                                ? `<a class="icon-btn" href="${escapeHtml(dashboardUrl)}" target="_blank" rel="noopener noreferrer" title="Open in ToufuLeads" style="text-decoration:none;">
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                                        <path d="M7 17 17 7" />
                                        <path d="M7 7h10v10" />
                                    </svg>
                                  </a>`
                                : ''
                        }
                        <button type="button" class="icon-btn ${state.showOptions || state.entityType !== 'auto' ? 'active' : ''}" id="btn-options" title="Prospect type">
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
                    <button type="button" class="icon-btn" id="btn-collapse" title="${state.collapsed ? 'Expand' : 'Minimize'}">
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
                        <span class="label">Database${state.entityType !== 'auto' ? ` · ${escapeHtml(activeEntityLabel)}` : ''}</span>
                        <button type="button" class="text-link" id="btn-toggle-new" ${
                            !state.connected || state.busy ? 'disabled' : ''
                        }>${state.showNewCampaign ? 'Cancel' : '+ New'}</button>
                    </div>

                    <div class="picker ${state.dropdownOpen ? 'open' : ''}" id="db-picker">
                        <button type="button" class="picker-trigger" id="btn-picker" ${
                            !state.connected || state.busy || state.campaigns.length === 0 ? 'disabled' : ''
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
                        <input class="input" id="new-camp-name" type="text" value="${escapeHtml(searchQuery)}" placeholder="Database name *" required />
                        <input class="input" id="new-camp-keyword" type="text" value="${escapeHtml(searchQuery)}" placeholder="Topic / niche (optional)" />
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
                            <span class="opt-label">Target</span>
                            <div class="opt-pills">
                                ${Object.entries(entityLabels)
                                    .map(
                                        ([val, lbl]) =>
                                            `<button type="button" class="opt-pill ${
                                                state.entityType === val ? 'on' : ''
                                            }" data-opt-entity="${val}">${lbl}</button>`,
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
                        <div class="counter-val">${state.detectedCount}</div>
                        <div class="counter-lbl">SERP</div>
                    </div>
                    <div class="counter">
                        <div class="counter-val">${state.lastSavedCount}</div>
                        <div class="counter-lbl">Saved</div>
                    </div>
                    <div class="counter">
                        <div class="counter-val">${state.dbTotalCount}</div>
                        <div class="counter-lbl">In DB</div>
                    </div>
                </div>

                <div class="actions-row">
                    <div class="mgb">
                        <button type="button" class="mgb-btn" id="btn-extract-1" ${
                            !state.connected || state.busy || state.detectedCount === 0 ? 'disabled' : ''
                        }>
                            <span class="lg-frost" id="mgb-frost"></span>
                            ${state.busy ? '<span class="pulse-dot"></span>' : ''}
                            <span style="position:relative;z-index:2;">${state.busy ? 'Extracting...' : 'Extract Page'}</span>
                            <span class="mgb-ring" aria-hidden="true"></span>
                        </button>
                    </div>
                    <button type="button" class="flush-btn" id="btn-extract-2" ${
                        !state.connected || state.busy || state.detectedCount === 0 ? 'disabled' : ''
                    }>2 Pages</button>
                </div>

                <div class="footer-status">
                    <div class="status-pill ${escapeHtml(state.statusTone)}">
                        <span class="status-dot ${statusDotClass}"></span>
                        <span class="status-text" title="${escapeHtml(state.statusText)}">${escapeHtml(state.statusText)}</span>
                    </div>
                    ${
                        state.statusTone === 'success' && dashboardUrl
                            ? `<a class="dash-link" href="${escapeHtml(dashboardUrl)}" target="_blank" rel="noopener noreferrer">Open →</a>`
                            : ''
                    }
                </div>
            </div>
        `;

        // Dragging via header handle
        const dragHandle = shadow.getElementById('hud-drag-handle');
        if (dragHandle) {
            dragHandle.addEventListener('mousedown', (e) => {
                if (e.target.closest('button') || e.target.closest('a')) return;
                const rect = host.getBoundingClientRect();
                const offsetX = e.clientX - rect.left;
                const offsetY = e.clientY - rect.top;

                const onMouseMove = (moveEvt) => {
                    const nextLeft = Math.min(
                        Math.max(8, moveEvt.clientX - offsetX),
                        Math.max(8, window.innerWidth - rect.width - 8),
                    );
                    const nextTop = Math.min(
                        Math.max(8, moveEvt.clientY - offsetY),
                        Math.max(8, window.innerHeight - 60),
                    );
                    state.position = { left: nextLeft, top: nextTop };
                    host.style.left = `${nextLeft}px`;
                    host.style.top = `${nextTop}px`;
                    host.style.right = 'auto';
                };

                const onMouseUp = () => {
                    document.removeEventListener('mousemove', onMouseMove);
                    document.removeEventListener('mouseup', onMouseUp);
                    persistPrefs({ searchPosition: state.position });
                };

                document.addEventListener('mousemove', onMouseMove);
                document.addEventListener('mouseup', onMouseUp);
            });
        }

        shadow.getElementById('btn-collapse')?.addEventListener('click', () => {
            state.collapsed = !state.collapsed;
            state.dropdownOpen = false;
            persistPrefs({ searchCollapsed: state.collapsed });
            render();
        });

        shadow.getElementById('btn-options')?.addEventListener('click', () => {
            state.showOptions = !state.showOptions;
            state.dropdownOpen = false;
            render();
        });

        shadow.getElementById('btn-refresh')?.addEventListener('click', () => {
            state.detectedCount = extractSerpResults().length;
            refreshAuth();
        });

        shadow.querySelectorAll('[data-opt-entity]').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.entityType = btn.getAttribute('data-opt-entity') || 'auto';
                render();
            });
        });

        shadow.getElementById('btn-toggle-new')?.addEventListener('click', () => {
            state.showNewCampaign = !state.showNewCampaign;
            state.dropdownOpen = false;
            render();
        });

        shadow.getElementById('btn-picker')?.addEventListener('click', () => {
            state.dropdownOpen = !state.dropdownOpen;
            render();
        });

        shadow.querySelectorAll('.picker-item').forEach((btn) => {
            btn.addEventListener('click', () => {
                const pickedId = btn.getAttribute('data-campaign-id') || '';
                const camp = state.campaigns.find((c) => String(c.id) === pickedId);
                state.selectedCampaignId = pickedId;
                state.dbTotalCount = camp ? Number(camp.leads_count || 0) : 0;
                state.dropdownOpen = false;
                persistPrefs({ selectedCampaignId: pickedId });
                render();
            });
        });

        shadow.getElementById('form-new-campaign')?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const name = shadow.getElementById('new-camp-name')?.value?.trim() || '';
            const keyword = shadow.getElementById('new-camp-keyword')?.value?.trim() || '';
            if (!name) return;

            const submitBtn = shadow.getElementById('btn-create-campaign');
            if (submitBtn) submitBtn.disabled = true;

            const res = await sendBgMessage({
                type: 'CREATE_CAMPAIGN',
                payload: { name, keyword: keyword || null },
            });

            if (res?.success && res.campaign) {
                state.campaigns = [res.campaign, ...state.campaigns];
                state.selectedCampaignId = String(res.campaign.id);
                state.dbTotalCount = 0;
                state.showNewCampaign = false;
                persistPrefs({ selectedCampaignId: state.selectedCampaignId });
                setStatus(`Created "${res.campaign.name}".`, 'success');
            } else {
                setStatus(res?.error || 'Could not create database.', 'error');
            }
            render();
        });

        const extractBtn = shadow.getElementById('btn-extract-1');
        const frost = shadow.getElementById('mgb-frost');
        extractBtn?.addEventListener('mousemove', (e) => {
            if (!frost) return;
            const rect = extractBtn.getBoundingClientRect();
            const x = ((e.clientX - rect.left) / rect.width) * 100;
            const y = ((e.clientY - rect.top) / rect.height) * 100;
            frost.style.background = `radial-gradient(circle at ${x}% ${y}%, rgba(255,255,255,0.65) 0%, rgba(255,255,255,0) 68%)`;
        });

        extractBtn?.addEventListener('click', handleExtractSinglePage);
        shadow.getElementById('btn-extract-2')?.addEventListener('click', handleScanTwoPages);
    }

    document.addEventListener('mousedown', (e) => {
        if (state.dropdownOpen && !host.contains(e.target)) {
            state.dropdownOpen = false;
            render();
        }
    });

    async function init() {
        state.prompt = getGoogleQuery();
        state.detectedCount = extractSerpResults().length;

        try {
            const stored = await chrome.storage.local.get([PREFS_STORAGE_KEY, DISCOVER_CONTEXT_KEY]);
            const prefs = stored?.[PREFS_STORAGE_KEY] || {};
            if (prefs.selectedCampaignId) {
                state.selectedCampaignId = String(prefs.selectedCampaignId);
            }
            if (typeof prefs.searchCollapsed === 'boolean') {
                state.collapsed = prefs.searchCollapsed;
            }
            if (prefs.searchPosition) {
                state.position = prefs.searchPosition;
                applyHostPosition(prefs.searchPosition);
            }

            const ctx = stored?.[DISCOVER_CONTEXT_KEY];
            if (ctx && Date.now() - Number(ctx.savedAt || 0) < 120000) {
                const currentGoogleQuery = getGoogleQuery().toLowerCase();
                const ctxWords = String(ctx.prompt || '')
                    .toLowerCase()
                    .split(/\s+/)
                    .filter((w) => w.length >= 3);
                const matchesSearch =
                    ctxWords.length === 0 ||
                    ctxWords.some((w) => currentGoogleQuery.includes(w));

                if (matchesSearch) {
                    if (ctx.prompt) state.prompt = ctx.prompt;
                    if (ctx.entityType) state.entityType = ctx.entityType;
                    if (ctx.campaignId) state.selectedCampaignId = String(ctx.campaignId);
                    state.collapsed = false;
                }
            }
        } catch {
            // Ignore storage errors
        }

        render();
        await refreshAuth();

        // Continue multi-page SERP scan if triggered from Page 1
        try {
            const rawJob = sessionStorage.getItem(JOB_SESSION_KEY);
            if (rawJob) {
                sessionStorage.removeItem(JOB_SESSION_KEY);
                const job = JSON.parse(rawJob);
                if (job && Date.now() - Number(job.createdAt || 0) < 90000 && !hasCaptchaGate()) {
                    state.collapsed = false;
                    if (job.campaignId) state.selectedCampaignId = String(job.campaignId);
                    if (job.entityType) state.entityType = job.entityType;

                    const page2Items = extractSerpResults();
                    const seen = new Set();
                    const merged = [];

                    for (const item of [...(job.items || []), ...page2Items]) {
                        const key = String(item.link || '').replace(/\/+$/, '').toLowerCase();
                        if (!key || seen.has(key)) continue;
                        seen.add(key);
                        merged.push(item);
                    }

                    state.detectedCount = merged.length;
                    await submitResultsToBackend(merged, job.prompt || state.prompt);
                }
            }
        } catch {
            sessionStorage.removeItem(JOB_SESSION_KEY);
        }
    }

    init();
})();
