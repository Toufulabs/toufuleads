import { useState } from 'react';
import { Head } from '@inertiajs/react';
import { Check, Copy, Download, Loader2, PlugZap, Unplug } from 'lucide-react';
import AppLayout from '../../Layouts/AppLayout';
import { LiquidGlassLink } from '../../Components/LiquidGlassButton';
import useExtensionSync from '../../hooks/useExtensionSync';
import { useLocale } from '../../i18n/LocaleContext';

export default function ExtensionIndex({ extensionVersion = '0.1.1' }) {
    const { t } = useLocale();
    const [copiedUrl, setCopiedUrl] = useState(false);

    const {
        extensionId,
        connected,
        syncing,
        feedback,
        confirmDisconnect,
        handleExtensionIdChange,
        handleConnect,
        handleDisconnect,
    } = useExtensionSync();

    const handleCopyChromeExtensionsUrl = async () => {
        try {
            await navigator.clipboard.writeText('chrome://extensions');
            setCopiedUrl(true);
            setTimeout(() => setCopiedUrl(false), 1800);
        } catch {
            // Clipboard permission may be restricted
        }
    };

    return (
        <AppLayout>
            <Head title={t.extensionPage.title} />

            <header className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-baseline gap-3">
                    <h1 className="font-serif font-normal text-3xl sm:text-[36px] leading-[1.08] tracking-[-0.02em] text-[#191919]">
                        {t.extensionPage.heading}
                    </h1>
                    <span className="font-mono text-xs text-[#8D8D8D]">v{extensionVersion}</span>
                </div>

                <LiquidGlassLink href="/dashboard/extension/download" external size="compact">
                    <Download className="h-3.5 w-3.5 text-[#5B5B5B]" />
                    <span>{t.extensionPage.downloadZip}</span>
                </LiquidGlassLink>
            </header>

            <div className="mt-6 space-y-5">
                {/* Connection Card */}
                <section className="rounded-[24px] sm:rounded-[28px] border border-black/[0.06] bg-white p-6 shadow-[0_12px_40px_rgba(0,0,0,0.035)]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-sm font-medium text-[#191919]">
                            {t.extensionPage.connectionTitle}
                        </h2>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.07] bg-[#FAFAFA] px-3 py-1 text-[11px] text-[#5B5B5B]">
                            <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                    connected ? 'bg-emerald-500' : 'bg-zinc-400'
                                }`}
                            />
                            <span>
                                {connected ? t.extension.connected : t.extension.disconnected}
                            </span>
                        </span>
                    </div>

                    <form onSubmit={handleConnect} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
                        <div className="flex-1">
                            <label
                                htmlFor="page-extension-id"
                                className="mb-1.5 block text-xs font-medium text-[#5B5B5B]"
                            >
                                {t.extension.idLabel}
                            </label>
                            <input
                                id="page-extension-id"
                                type="text"
                                value={extensionId}
                                onChange={(e) => handleExtensionIdChange(e.target.value)}
                                placeholder="e.g. abcdefghijklmnopqrstuvwxyzabcdef"
                                className="w-full rounded-2xl border border-black/[0.08] bg-[#F8F8F8] px-4 py-2.5 font-mono text-xs text-[#191919] placeholder:text-[#8D8D8D] focus:border-black/25 focus:bg-white focus:outline-none"
                            />
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                type="submit"
                                disabled={syncing}
                                className="inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#191919] px-5 text-xs font-medium text-white shadow-[0_8px_20px_rgba(0,0,0,0.14)] transition-all hover:bg-[#262626] disabled:opacity-50 cursor-pointer"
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
                                    className={`inline-flex h-10 items-center gap-1.5 rounded-full border transition-all cursor-pointer ${
                                        confirmDisconnect
                                            ? 'border-rose-200 bg-rose-50 px-4 text-xs font-medium text-rose-700'
                                            : 'border-black/[0.08] px-3 text-zinc-400 hover:bg-zinc-50 hover:text-zinc-700'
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

                    {feedback && (
                        <p
                            className={`mt-3 text-xs ${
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
                </section>

                {/* Installation Guide */}
                <section className="rounded-[24px] sm:rounded-[28px] border border-black/[0.06] bg-white p-6 shadow-[0_12px_40px_rgba(0,0,0,0.035)]">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-black/[0.05]">
                        <h2 className="text-sm font-medium text-[#191919]">
                            {t.extensionPage.guideTitle}
                        </h2>

                        <button
                            type="button"
                            onClick={handleCopyChromeExtensionsUrl}
                            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#FAFAFA] px-3 py-1 font-mono text-[11px] text-[#5B5B5B] hover:border-black/20 hover:text-[#191919] transition-colors cursor-pointer"
                        >
                            {copiedUrl ? (
                                <>
                                    <Check className="h-3 w-3 text-emerald-600" />
                                    <span className="text-emerald-700">
                                        {t.extensionPage.copiedChromeUrl}
                                    </span>
                                </>
                            ) : (
                                <>
                                    <Copy className="h-3 w-3" />
                                    <span>chrome://extensions</span>
                                </>
                            )}
                        </button>
                    </div>

                    <ol className="divide-y divide-black/[0.045]">
                        {t.extensionPage.steps.map((step) => (
                            <li key={step.num} className="flex items-start gap-4 py-4 first:pt-4 last:pb-1">
                                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-black/[0.08] bg-[#FAFAFA] font-mono text-[11px] font-medium text-[#191919]">
                                    {step.num}
                                </span>
                                <div className="min-w-0">
                                    <div className="text-[13.5px] font-medium text-[#191919]">
                                        {step.title}
                                    </div>
                                    <p className="mt-1 text-xs leading-relaxed text-[#6B6B66]">
                                        {step.desc}
                                    </p>
                                </div>
                            </li>
                        ))}
                    </ol>
                </section>
            </div>
        </AppLayout>
    );
}
