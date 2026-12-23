import { useEffect, useRef, useState } from 'react';
import { Link } from '@inertiajs/react';
import { ArrowRight, Check, Download, Laptop, Loader2, PlugZap, Unplug } from 'lucide-react';
import { LiquidGlassButton } from './LiquidGlassButton';
import useAnimatedPresence from '../hooks/useAnimatedPresence';
import useExtensionSync from '../hooks/useExtensionSync';
import useMobileDevice from '../hooks/useMobileDevice';
import { useLocale } from '../i18n/LocaleContext';

export default function ExtensionSyncButton({
    placement = 'down',
    fullWidth = false,
    compactPill = false,
    compactRow = false,
    iconOnly = false,
}) {
    const { t } = useLocale();
    const isMobileDevice = useMobileDevice();
    const [open, setOpen] = useState(false);
    const containerRef = useRef(null);
    const { mounted: popoverMounted, closing: popoverClosing } = useAnimatedPresence(open, 150);

    const {
        extensionId,
        connected,
        syncing,
        feedback,
        confirmDisconnect,
        setConfirmDisconnect,
        handleExtensionIdChange,
        handleConnect,
        handleDisconnect,
    } = useExtensionSync();

    useEffect(() => {
        if (!open) {
            setConfirmDisconnect(false);
            return undefined;
        }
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
    }, [open, setConfirmDisconnect]);

    const popoverPosition = iconOnly
        ? 'left-full bottom-0 ml-2.5'
        : placement === 'up'
          ? 'left-0 bottom-full mb-2.5'
          : 'right-0 top-full mt-2.5';

    return (
        <div
            className={`relative ${fullWidth || compactRow ? 'w-full' : ''} ${
                iconOnly ? 'flex justify-center' : ''
            }`}
            ref={containerRef}
        >
            {iconOnly ? (
                <button
                    type="button"
                    onClick={() => setOpen((prev) => !prev)}
                    title={connected ? t.extension.syncedPill : t.extension.connectPill}
                    aria-label={connected ? t.extension.syncedPill : t.extension.connectPill}
                    className="relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#5B5B5B] shadow-[0_6px_18px_rgba(0,0,0,0.05)] hover:border-black/20 hover:text-[#191919] dark:border-white/[0.1] dark:bg-[#1A1B1E] dark:text-[#A1A1AA] dark:hover:border-white/20 dark:hover:text-[#F4F4F2] transition-all cursor-pointer"
                >
                    <PlugZap className="h-4 w-4" />
                    <span
                        className={`absolute right-2 top-2 h-2 w-2 rounded-full ring-2 ring-white dark:ring-[#1A1B1E] ${
                            connected ? 'bg-emerald-500' : 'bg-zinc-400'
                        }`}
                    />
                </button>
            ) : compactRow ? (
                <button
                    type="button"
                    onClick={() => setOpen((prev) => !prev)}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-xs text-[#6B6B66] hover:bg-black/[0.03] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F4F2] transition-colors cursor-pointer"
                >
                    <span>Chrome Extension</span>
                    <span className="font-mono text-[11px] text-[#8D8D8D] dark:text-[#71717A]">
                        {connected ? t.extension.connected : 'Setup'}
                    </span>
                </button>
            ) : compactPill ? (
                <button
                    type="button"
                    onClick={() => setOpen((prev) => !prev)}
                    className="inline-flex w-full items-center justify-start gap-2.5 rounded-full border border-black/[0.08] bg-white px-3.5 py-2 text-xs text-[#6B6B66] shadow-[0_6px_20px_rgba(0,0,0,0.05)] hover:text-[#191919] dark:border-white/[0.1] dark:bg-[#1A1B1E] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2] dark:shadow-[0_6px_20px_rgba(0,0,0,0.35)] transition-all cursor-pointer"
                >
                    <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            connected
                                ? 'bg-emerald-500'
                                : isMobileDevice
                                  ? 'bg-amber-400'
                                  : 'bg-zinc-400'
                        }`}
                    />
                    <span className="truncate">
                        {connected
                            ? t.extension.syncedPill
                            : isMobileDevice
                              ? t.extension.mobilePill
                              : t.extension.connectPill}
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

            {popoverMounted && (
                <div
                    className={`absolute ${popoverPosition} ${
                        placement === 'up' && !iconOnly
                            ? 'w-[min(228px,calc(100vw-2rem))] sm:w-[min(320px,calc(100vw-2rem))]'
                            : 'w-[min(320px,calc(100vw-2rem))]'
                    } rounded-[24px] border border-black/[0.07] bg-white p-5 shadow-[0_24px_60px_rgba(0,0,0,0.12)] dark:border-white/[0.1] dark:bg-[#18191C] dark:shadow-[0_24px_60px_rgba(0,0,0,0.65)] z-50 will-change-transform ${
                        iconOnly || placement === 'up' ? 'origin-bottom-left' : 'origin-top-right'
                    } ${
                        popoverClosing
                            ? 'animate-popover-out pointer-events-none'
                            : 'animate-popover-in pointer-events-auto'
                    }`}
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-[#191919] dark:text-[#F4F4F2]">
                            {t.extension.title}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-[#6B6B66] dark:text-[#A1A1AA]">
                            <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                    connected ? 'bg-emerald-500' : 'bg-zinc-400'
                                }`}
                            />
                            {connected ? t.extension.connected : t.extension.disconnected}
                        </span>
                    </div>

                    {isMobileDevice ? (
                        <div className="mt-3 space-y-3">
                            <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200/80 bg-amber-50/60 p-3 dark:border-amber-500/25 dark:bg-amber-950/35">
                                <Laptop className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                                <p className="text-[11.5px] leading-relaxed text-[#5B5B5B] dark:text-[#A1A1AA]">
                                    {t.extension.mobileShortHint}
                                </p>
                            </div>
                        </div>
                    ) : (
                        <form onSubmit={handleConnect} className="mt-3.5 space-y-3">
                            <div>
                                <label
                                    htmlFor="extension-id-input"
                                    className="block text-[11px] font-medium text-[#6B6B66] dark:text-[#A1A1AA] mb-1.5"
                                >
                                    {t.extension.idLabel}
                                </label>
                                <input
                                    id="extension-id-input"
                                    type="text"
                                    value={extensionId}
                                    onChange={(e) => handleExtensionIdChange(e.target.value)}
                                    placeholder="e.g. abcdefghijklmnop..."
                                    className="w-full rounded-2xl border border-black/[0.08] bg-[#F8F8F8] px-3.5 py-2 font-mono text-base sm:text-xs text-[#191919] placeholder:text-[#8D8D8D] focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:placeholder:text-[#71717A] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]"
                                />
                            </div>

                            {feedback && (
                                <p
                                    className={`text-xs ${
                                        feedback.type === 'success'
                                            ? 'text-emerald-700 dark:text-emerald-400'
                                            : feedback.type === 'error'
                                              ? 'text-rose-600 dark:text-rose-400'
                                              : 'text-zinc-500 dark:text-zinc-400'
                                    }`}
                                >
                                    {feedback.message}
                                </p>
                            )}

                            <div className="flex items-center justify-between gap-2 pt-1">
                                <button
                                    type="submit"
                                    disabled={syncing}
                                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#191919] px-4 py-2 text-xs font-medium text-white shadow-[0_8px_20px_rgba(0,0,0,0.14)] transition-all duration-200 hover:bg-[#262626] hover:scale-[0.985] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white disabled:opacity-50 cursor-pointer"
                                >
                                    {syncing ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : connected ? (
                                        <Check className="h-3.5 w-3.5 text-emerald-500" />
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
                                        className={`inline-flex items-center gap-1 rounded-full border transition-all cursor-pointer ${
                                            confirmDisconnect
                                                ? 'border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-700 dark:border-rose-500/35 dark:bg-rose-950/50 dark:text-rose-300'
                                                : 'border-black/[0.08] p-2 text-zinc-400 hover:bg-zinc-50 hover:text-zinc-700 dark:border-white/[0.1] dark:hover:bg-white/[0.06] dark:hover:text-zinc-200'
                                        }`}
                                    >
                                        <Unplug className="h-3.5 w-3.5" />
                                        {confirmDisconnect && (
                                            <span>{t.extension.disconnectConfirm}</span>
                                        )}
                                    </button>
                                )}
                            </div>
                        </form>
                    )}

                    <div className="mt-3.5 flex items-center justify-between border-t border-black/[0.06] dark:border-white/[0.08] pt-3 text-[11px]">
                        <a
                            href="/dashboard/extension/download"
                            className="inline-flex items-center gap-1 text-[#5B5B5B] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2] transition-colors"
                        >
                            <Download className="h-3 w-3" />
                            <span>{t.extension.downloadBtn}</span>
                        </a>

                        <Link
                            href="/extension"
                            onClick={() => setOpen(false)}
                            className="inline-flex items-center gap-1 font-medium text-[#191919] hover:opacity-75 dark:text-[#F4F4F2] transition-opacity"
                        >
                            <span>{t.extension.setupGuideLink}</span>
                            <ArrowRight className="h-3 w-3" />
                        </Link>
                    </div>
                </div>
            )}
        </div>
    );
}
