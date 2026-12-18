import { useEffect, useRef, useState } from 'react';
import { Check, Loader2, PlugZap, Unplug } from 'lucide-react';
import { LiquidGlassButton } from './LiquidGlassButton';
import { useLocale } from '../i18n/LocaleContext';

const STORAGE_ID_KEY = 'toufuleads_extension_id';
const STORAGE_SYNC_KEY = 'toufuleads_extension_sync';

export default function ExtensionSyncButton({
    placement = 'down',
    fullWidth = false,
    compactPill = false,
    compactRow = false,
}) {
    const { t } = useLocale();
    const [open, setOpen] = useState(false);
    const [extensionId, setExtensionId] = useState('');
    const [connected, setConnected] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [feedback, setFeedback] = useState(null);
    const containerRef = useRef(null);

    useEffect(() => {
        const savedId = window.localStorage.getItem(STORAGE_ID_KEY) || '';
        const savedSync = window.localStorage.getItem(STORAGE_SYNC_KEY);
        setExtensionId(savedId);
        if (savedSync) {
            try {
                const parsed = JSON.parse(savedSync);
                setConnected(Boolean(parsed?.connected && savedId));
            } catch {
                setConnected(false);
            }
        }
    }, []);

    useEffect(() => {
        if (!open) return;
        const handleClickOutside = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setOpen(false);
            }
        };
        const handleEscape = (event) => {
            if (event.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleEscape);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleEscape);
        };
    }, [open]);

    const handleExtensionIdChange = (value) => {
        setExtensionId(value);
        window.localStorage.setItem(STORAGE_ID_KEY, value.trim());
    };

    const handleConnect = async (e) => {
        e.preventDefault();
        const trimmedId = extensionId.trim();
        if (!trimmedId) {
            setFeedback({ type: 'error', message: t.extension.errMissingId });
            return;
        }

        window.localStorage.setItem(STORAGE_ID_KEY, trimmedId);
        setSyncing(true);
        setFeedback(null);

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
                setFeedback({
                    type: 'error',
                    message: t.extension.errNoRuntime,
                });
                setSyncing(false);
                return;
            }

            window.chrome.runtime.sendMessage(trimmedId, payload, (response) => {
                const runtimeError = window.chrome?.runtime?.lastError;
                if (runtimeError || !response?.success) {
                    setConnected(false);
                    window.localStorage.removeItem(STORAGE_SYNC_KEY);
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
                    STORAGE_SYNC_KEY,
                    JSON.stringify({ connected: true, syncedAt: new Date().toISOString() }),
                );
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
    };

    const handleDisconnect = () => {
        window.localStorage.removeItem(STORAGE_SYNC_KEY);
        setConnected(false);
        setFeedback({ type: 'neutral', message: t.extension.msgCleared });
    };

    const popoverPosition =
        placement === 'up'
            ? 'left-0 bottom-full mb-2.5'
            : 'right-0 top-full mt-2.5';

    return (
        <div
            className={`relative ${fullWidth || compactRow ? 'w-full' : ''}`}
            ref={containerRef}
        >
            {compactRow ? (
                <button
                    type="button"
                    onClick={() => setOpen((prev) => !prev)}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-xs text-[#6B6B66] hover:bg-black/[0.03] hover:text-[#191919] transition-colors cursor-pointer"
                >
                    <span>Chrome Extension</span>
                    <span className="font-mono text-[11px] text-[#8D8D8D]">
                        {connected ? t.extension.connected : 'Setup'}
                    </span>
                </button>
            ) : compactPill ? (
                <button
                    type="button"
                    onClick={() => setOpen((prev) => !prev)}
                    className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white px-3.5 py-2 text-xs text-[#6B6B66] shadow-[0_6px_20px_rgba(0,0,0,0.05)] hover:text-[#191919] transition-all cursor-pointer"
                >
                    <span>
                        {connected ? t.extension.syncedPill : t.extension.connectPill}
                    </span>
                </button>
            ) : (
                <LiquidGlassButton
                    type="button"
                    size="compact"
                    className={fullWidth ? '!w-full justify-between' : ''}
                    onClick={() => setOpen((prev) => !prev)}
                >
                    <span
                        className={`h-2 w-2 rounded-full ${
                            connected ? 'bg-emerald-500' : 'bg-zinc-400'
                        }`}
                    />
                    <span>
                        {connected ? t.extension.syncedPill : t.extension.connectPill}
                    </span>
                </LiquidGlassButton>
            )}

            {open && (
                <div
                    className={`absolute ${popoverPosition} w-[min(320px,calc(100vw-2rem))] rounded-[24px] border border-black/[0.07] bg-white p-5 shadow-[0_24px_60px_rgba(0,0,0,0.12)] z-50`}
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-[#191919]">
                            {t.extension.title}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-[#6B6B66]">
                            <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                    connected ? 'bg-emerald-500' : 'bg-zinc-400'
                                }`}
                            />
                            {connected ? t.extension.connected : t.extension.disconnected}
                        </span>
                    </div>

                    <form onSubmit={handleConnect} className="mt-3.5 space-y-3">
                        <div>
                            <label
                                htmlFor="extension-id-input"
                                className="block text-[11px] font-medium text-[#6B6B66] mb-1.5"
                            >
                                {t.extension.idLabel}
                            </label>
                            <input
                                id="extension-id-input"
                                type="text"
                                value={extensionId}
                                onChange={(e) => handleExtensionIdChange(e.target.value)}
                                placeholder="e.g. abcdefghijklmnop..."
                                className="w-full rounded-2xl border border-black/[0.08] bg-[#F8F8F8] px-3.5 py-2 font-mono text-xs text-[#191919] placeholder:text-[#8D8D8D] focus:border-black/25 focus:bg-white focus:outline-none"
                            />
                        </div>

                        {feedback && (
                            <p
                                className={`text-xs ${
                                    feedback.type === 'success'
                                        ? 'text-emerald-700'
                                        : feedback.type === 'error'
                                          ? 'text-rose-600'
                                          : 'text-zinc-500'
                                }`}
                            >
                                {feedback.message}
                            </p>
                        )}

                        <div className="flex items-center justify-between gap-2 pt-1">
                            <button
                                type="submit"
                                disabled={syncing}
                                className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#191919] px-4 py-2 text-xs font-medium text-white shadow-[0_8px_20px_rgba(0,0,0,0.14)] transition-all duration-200 hover:bg-[#262626] hover:scale-[0.985] disabled:opacity-50 cursor-pointer"
                            >
                                {syncing ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : connected ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                                ) : (
                                    <PlugZap className="h-3.5 w-3.5" />
                                )}
                                <span>
                                    {syncing ? t.extension.syncingBtn : t.extension.connectBtn}
                                </span>
                            </button>

                            {connected && (
                                <button
                                    type="button"
                                    onClick={handleDisconnect}
                                    title={t.extension.disconnectTitle}
                                    className="rounded-full border border-black/[0.08] p-2 text-zinc-400 hover:bg-zinc-50 hover:text-zinc-700 transition-colors cursor-pointer"
                                >
                                    <Unplug className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
