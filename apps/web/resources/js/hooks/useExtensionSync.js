import { useCallback, useEffect, useState } from 'react';
import { useLocale } from '../i18n/LocaleContext';

export const EXTENSION_ID_KEY = 'toufuleads_extension_id';
export const EXTENSION_SYNC_KEY = 'toufuleads_extension_sync';
const SYNC_EVENT = 'toufuleads-extension-sync-changed';

function readExtensionStorage() {
    if (typeof window === 'undefined') {
        return { extensionId: '', connected: false };
    }

    const savedId = window.localStorage.getItem(EXTENSION_ID_KEY) || '';
    const savedSync = window.localStorage.getItem(EXTENSION_SYNC_KEY);
    let connected = false;

    if (savedSync && savedId) {
        try {
            const parsed = JSON.parse(savedSync);
            connected = Boolean(parsed?.connected);
        } catch {
            connected = false;
        }
    }

    return { extensionId: savedId, connected };
}

function broadcastChange() {
    window.dispatchEvent(new Event(SYNC_EVENT));
}

export default function useExtensionSync() {
    const { t } = useLocale();
    const [extensionId, setExtensionId] = useState(() => readExtensionStorage().extensionId);
    const [connected, setConnected] = useState(() => readExtensionStorage().connected);
    const [syncing, setSyncing] = useState(false);
    const [feedback, setFeedback] = useState(null);
    const [confirmDisconnect, setConfirmDisconnect] = useState(false);

    useEffect(() => {
        const refreshFromStorage = () => {
            const state = readExtensionStorage();
            setExtensionId(state.extensionId);
            setConnected(state.connected);
        };

        window.addEventListener(SYNC_EVENT, refreshFromStorage);
        window.addEventListener('storage', refreshFromStorage);
        return () => {
            window.removeEventListener(SYNC_EVENT, refreshFromStorage);
            window.removeEventListener('storage', refreshFromStorage);
        };
    }, []);

    const handleExtensionIdChange = useCallback((value) => {
        setExtensionId(value);
        window.localStorage.setItem(EXTENSION_ID_KEY, value.trim());
        broadcastChange();
    }, []);

    const handleConnect = useCallback(
        async (e) => {
            if (e?.preventDefault) e.preventDefault();
            const trimmedId = extensionId.trim();
            if (!trimmedId) {
                setFeedback({ type: 'error', message: t.extension.errMissingId });
                return;
            }

            window.localStorage.setItem(EXTENSION_ID_KEY, trimmedId);
            setSyncing(true);
            setFeedback(null);
            setConfirmDisconnect(false);

            try {
                const { data } = await window.axios.post('/dashboard/extension-token');
                const payload = {
                    type: 'SYNC_SANCTUM_TOKEN',
                    token: data.token,
                    apiBaseUrl: data.apiBaseUrl,
                    user: data.user,
                };

                const sendMessage = window.chrome?.runtime?.sendMessage;
                if (typeof sendMessage !== 'function') {
                    setConnected(false);
                    setFeedback({ type: 'error', message: t.extension.errNoRuntime });
                    setSyncing(false);
                    return;
                }

                window.chrome.runtime.sendMessage(trimmedId, payload, (response) => {
                    const runtimeError = window.chrome?.runtime?.lastError;
                    if (runtimeError || !response?.success) {
                        setConnected(false);
                        window.localStorage.removeItem(EXTENSION_SYNC_KEY);
                        broadcastChange();
                        setFeedback({
                            type: 'error',
                            message:
                                runtimeError?.message ||
                                response?.error ||
                                t.extension.errNoResponse,
                        });
                        setSyncing(false);
                        return;
                    }

                    setConnected(true);
                    window.localStorage.setItem(
                        EXTENSION_SYNC_KEY,
                        JSON.stringify({ connected: true, syncedAt: new Date().toISOString() }),
                    );
                    broadcastChange();
                    setFeedback({ type: 'success', message: t.extension.msgSynced });
                    setSyncing(false);
                });
            } catch (error) {
                setConnected(false);
                setFeedback({
                    type: 'error',
                    message: error?.response?.data?.message || t.extension.errMint,
                });
                setSyncing(false);
            }
        },
        [extensionId, t],
    );

    const handleDisconnect = useCallback(() => {
        if (!confirmDisconnect) {
            setConfirmDisconnect(true);
            return;
        }
        window.localStorage.removeItem(EXTENSION_SYNC_KEY);
        setConnected(false);
        setConfirmDisconnect(false);
        broadcastChange();
        setFeedback({ type: 'neutral', message: t.extension.msgCleared });
    }, [confirmDisconnect, t]);

    return {
        extensionId,
        connected,
        syncing,
        feedback,
        confirmDisconnect,
        setConfirmDisconnect,
        handleExtensionIdChange,
        handleConnect,
        handleDisconnect,
    };
}
