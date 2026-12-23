import { useEffect, useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import {
    Check,
    ChevronLeft,
    Copy,
    ExternalLink,
    Loader2,
    MessageCircle,
    SkipForward,
    Sparkles,
    Star,
} from 'lucide-react';
import StagePill from './StagePill';
import useLeadPitchComposer from '../hooks/useLeadPitchComposer';
import { useLocale } from '../i18n/LocaleContext';
import { normalizeExternalUrl } from '../utils/url';

export default function FocusQueueWorkspace({
    queueLeads = [],
    waTemplates = [],
    selectedTemplateId,
    activeCampaign = null,
    onSelectTemplate,
    onStageChange,
}) {
    const { t } = useLocale();
    const [queueIndex, setQueueIndex] = useState(0);
    const pendingAdvanceLeadIdRef = useRef(null);
    const [photoFailed, setPhotoFailed] = useState(false);
    const [copiedWa, setCopiedWa] = useState(false);
    const [noteDraft, setNoteDraft] = useState('');
    const [savingNote, setSavingNote] = useState(false);
    const [savedNoteFlash, setSavedNoteFlash] = useState(false);

    const safeIndex = queueLeads.length > 0 ? Math.min(queueIndex, queueLeads.length - 1) : 0;
    const currentLead = queueLeads[safeIndex] || null;
    const safeMapsUrl = normalizeExternalUrl(currentLead?.google_maps_url);
    const safeWebsiteUrl = normalizeExternalUrl(currentLead?.website);

    useEffect(() => {
        const sentLeadId = pendingAdvanceLeadIdRef.current;
        if (!sentLeadId) return;
        pendingAdvanceLeadIdRef.current = null;
        const stillIndex = queueLeads.findIndex((item) => item.id === sentLeadId);
        if (stillIndex !== -1) {
            setQueueIndex((prev) => (prev + 1 < queueLeads.length ? prev + 1 : prev));
        }
    }, [queueLeads]);

    const {
        activeTemplate,
        messageDraft: queueMessage,
        setMessageDraft: setQueueMessage,
        generatingPitch,
        pitchStatus,
        sendingWa,
        handlePickTemplate,
        handlePersonalizeAi,
        handleSendWhatsApp: handleSendAndNext,
    } = useLeadPitchComposer({
        lead: currentLead,
        waTemplates,
        selectedTemplateId,
        activeCampaign,
        onSelectTemplate,
        onAfterSend: (sentLead) => {
            if (sentLead?.id) {
                pendingAdvanceLeadIdRef.current = sentLead.id;
            }
        },
    });

    useEffect(() => {
        setPhotoFailed(false);
        setCopiedWa(false);
        setSavedNoteFlash(false);

        if (!currentLead) {
            setNoteDraft('');
            return;
        }

        setNoteDraft(currentLead.notes ?? '');
    }, [currentLead?.id, currentLead?.notes]);

    if (!currentLead) {
        return (
            <section className="mt-5 rounded-[24px] sm:rounded-[28px] border border-black/[0.06] bg-white px-6 py-20 text-center shadow-[0_12px_40px_rgba(0,0,0,0.035)] dark:border-white/[0.08] dark:bg-[#161719]">
                <p className="text-xs text-[#8D8D8D] dark:text-[#71717A]">{t.dashboard.emptyQueue}</p>
            </section>
        );
    }

    const handleCopyWa = async () => {
        if (!currentLead.phone_wa) return;
        try {
            await navigator.clipboard.writeText(currentLead.phone_wa);
            setCopiedWa(true);
            setTimeout(() => setCopiedWa(false), 1600);
        } catch {
            // Clipboard permission may be restricted
        }
    };

    const handleSaveNote = (e) => {
        e.preventDefault();
        setSavingNote(true);
        router.patch(
            `/leads/${currentLead.id}`,
            { notes: noteDraft },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => {
                    setSavingNote(false);
                    setSavedNoteFlash(true);
                    setTimeout(() => setSavedNoteFlash(false), 1800);
                },
                onError: () => setSavingNote(false),
            },
        );
    };

    const noteDirty = noteDraft !== (currentLead.notes ?? '');

    return (
        <section className="mt-5 grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
            {/* Main Active Focus Card */}
            <div
                key={currentLead.id}
                className="min-w-0 rounded-[24px] sm:rounded-[28px] border border-black/[0.06] bg-white p-5 sm:p-7 shadow-[0_14px_44px_rgba(0,0,0,0.04)] dark:border-white/[0.08] dark:bg-[#161719] dark:shadow-[0_14px_44px_rgba(0,0,0,0.45)] animate-popover-in"
            >
                {currentLead.photo_url && !photoFailed && (
                    <div className="mb-5 h-44 sm:h-52 w-full overflow-hidden rounded-[20px] border border-black/[0.05] bg-zinc-100 dark:border-white/[0.08] dark:bg-[#111214]">
                        <img
                            src={currentLead.photo_url}
                            alt={currentLead.name}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() => setPhotoFailed(true)}
                            className="h-full w-full object-cover"
                        />
                    </div>
                )}

                {/* Top Meta & Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border border-black/[0.07] bg-[#FAFAFA] px-2.5 py-0.5 font-mono text-[11px] text-[#5B5B5B] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#A1A1AA]">
                            {safeIndex + 1} / {queueLeads.length}
                        </span>
                        {currentLead.campaign?.name && (
                            <span className="text-xs text-[#8D8D8D] dark:text-[#A1A1AA]">
                                {currentLead.campaign.name}
                            </span>
                        )}
                        {currentLead.last_contacted_at && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                <Check className="h-2.5 w-2.5" />
                                <span>{t.dashboard.queueContacted}</span>
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            disabled={safeIndex <= 0}
                            onClick={() => setQueueIndex((prev) => Math.max(prev - 1, 0))}
                            title={t.common.prev}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.07] text-[#5B5B5B] hover:bg-[#F7F7F6] hover:text-[#191919] dark:border-white/[0.1] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F4F2] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                        >
                            <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                            type="button"
                            disabled={safeIndex >= queueLeads.length - 1}
                            onClick={() =>
                                setQueueIndex((prev) => Math.min(prev + 1, queueLeads.length - 1))
                            }
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-black/[0.07] px-3 text-xs text-[#5B5B5B] hover:bg-[#F7F7F6] hover:text-[#191919] dark:border-white/[0.1] dark:text-[#A1A1AA] dark:hover:bg-white/[0.06] dark:hover:text-[#F4F4F2] disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                        >
                            <span>{t.dashboard.skip}</span>
                            <SkipForward className="h-3 w-3" />
                        </button>
                    </div>
                </div>

                {/* Title + Stage + Quick Info */}
                <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                        <h2 className="font-serif text-[26px] sm:text-[32px] leading-[1.08] tracking-[-0.02em] text-[#191919] dark:text-[#F4F4F2]">
                            {currentLead.name}
                        </h2>

                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#7D7D7D] dark:text-[#A1A1AA]">
                            <button
                                type="button"
                                onClick={handleCopyWa}
                                title={t.common.copy}
                                className="inline-flex items-center gap-1.5 font-mono text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300 cursor-pointer"
                            >
                                <span>{currentLead.phone_wa}</span>
                                {copiedWa ? (
                                    <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                    <Copy className="h-3 w-3 opacity-60" />
                                )}
                            </button>

                            {currentLead.category && <span>· {currentLead.category}</span>}

                            {currentLead.rating !== null && currentLead.rating !== undefined && (
                                <span className="inline-flex items-center gap-1 text-[#5B5B5B] dark:text-[#D4D4D8]">
                                    <span>·</span>
                                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                    <span className="font-medium">
                                        {Number(currentLead.rating).toFixed(1)}
                                    </span>
                                    {currentLead.reviews_count !== null && (
                                        <span className="text-[#9A9A9A] dark:text-[#71717A]">
                                            ({currentLead.reviews_count})
                                        </span>
                                    )}
                                </span>
                            )}
                        </div>

                        {currentLead.address && (
                            <p className="mt-1.5 text-xs leading-relaxed text-[#8D8D8D] dark:text-[#8E8E93]">
                                {currentLead.address}
                            </p>
                        )}
                    </div>

                    <StagePill
                        value={currentLead.status}
                        onChange={(status) => onStageChange(currentLead.id, status)}
                    />
                </div>

                {/* External Links */}
                {(safeMapsUrl || safeWebsiteUrl) && (
                    <div className="mt-3.5 flex flex-wrap items-center gap-2">
                        {safeMapsUrl && (
                            <a
                                href={safeMapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 py-1 text-[11px] font-medium text-[#191919] hover:border-black/20 dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] dark:hover:border-white/25 transition-colors"
                            >
                                <span>{t.inspector.mapsLink}</span>
                                <ExternalLink className="h-2.5 w-2.5 text-[#8D8D8D]" />
                            </a>
                        )}
                        {safeWebsiteUrl && (
                            <a
                                href={safeWebsiteUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 py-1 text-[11px] font-medium text-[#191919] hover:border-black/20 dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] dark:hover:border-white/25 transition-colors"
                            >
                                <span>
                                    {currentLead.website_type === 'social'
                                        ? t.inspector.socialLink
                                        : t.inspector.websiteLink}
                                </span>
                                <ExternalLink className="h-2.5 w-2.5 text-[#8D8D8D]" />
                            </a>
                        )}
                    </div>
                )}

                {/* WhatsApp Composer */}
                <div className="mt-5 space-y-2.5 border-t border-black/[0.05] dark:border-white/[0.08] pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        {waTemplates.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                                {waTemplates.map((tpl) => {
                                    const active = activeTemplate.id === tpl.id;
                                    return (
                                        <button
                                            key={tpl.id}
                                            type="button"
                                            onClick={() => handlePickTemplate(tpl)}
                                            className={`rounded-full px-3 py-1 text-[11px] transition-colors cursor-pointer ${
                                                active
                                                    ? 'bg-[#F2F3F2] font-medium text-[#191919] dark:bg-white/[0.12] dark:text-[#F4F4F2]'
                                                    : 'text-[#8D8D8D] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2]'
                                            }`}
                                        >
                                            {tpl.name}
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
                            <span />
                        )}

                        <button
                            type="button"
                            onClick={() => handlePersonalizeAi()}
                            disabled={generatingPitch}
                            className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 py-1 text-[11px] font-medium text-[#191919] transition-colors hover:bg-black/[0.03] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] dark:hover:bg-white/[0.08] disabled:opacity-50 cursor-pointer"
                        >
                            {generatingPitch ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                                <Sparkles className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                            )}
                            <span>
                                {generatingPitch
                                    ? t.inspector.personalizingAi
                                    : t.inspector.personalizeAiBtn}
                            </span>
                        </button>
                    </div>

                    <textarea
                        rows={4}
                        value={queueMessage}
                        onChange={(e) => setQueueMessage(e.target.value)}
                        className="w-full rounded-2xl border border-black/[0.07] bg-[#FBFBFB] px-4 py-3 text-base sm:text-sm leading-relaxed text-[#191919] focus:border-black/20 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:focus:border-white/25 dark:focus:bg-[#1E1F23] transition-colors"
                    />

                    {pitchStatus && (
                        <p
                            className={`text-[11px] ${
                                pitchStatus === 'ai'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-[#8D8D8D] dark:text-[#8E8E93]'
                            }`}
                        >
                            {pitchStatus === 'ai'
                                ? t.inspector.aiPitchBadge
                                : t.inspector.aiFallbackNotice}
                        </p>
                    )}
                </div>

                {/* Quick Inline Note */}
                <form onSubmit={handleSaveNote} className="mt-3 flex items-center gap-2">
                    <input
                        type="text"
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        placeholder={t.inspector.notePlaceholder}
                        className="flex-1 rounded-full border border-black/[0.07] bg-[#FAFAFA] px-3.5 py-2 text-base sm:text-xs text-[#191919] placeholder:text-[#A0A0A0] focus:border-black/20 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:placeholder:text-[#71717A] dark:focus:border-white/25 dark:focus:bg-[#1E1F23] transition-colors"
                    />
                    {(noteDirty || savedNoteFlash) && (
                        <button
                            type="submit"
                            disabled={savingNote || !noteDirty}
                            className="shrink-0 rounded-full border border-black/[0.08] bg-white px-3.5 py-2 text-[11px] font-medium text-[#191919] hover:border-black/20 dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] disabled:opacity-60 transition-colors cursor-pointer"
                        >
                            {savedNoteFlash ? t.common.saved : t.common.save}
                        </button>
                    )}
                </form>

                {/* Primary CTA */}
                <div className="mt-5">
                    <button
                        type="button"
                        onClick={handleSendAndNext}
                        disabled={sendingWa || !queueMessage.trim()}
                        className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#191919] px-6 text-sm font-medium text-white shadow-[0_10px_24px_rgba(0,0,0,0.15)] transition-all hover:bg-[#262626] active:scale-[0.985] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white disabled:opacity-50 cursor-pointer"
                    >
                        <MessageCircle className="h-4 w-4 text-emerald-500" />
                        <span>
                            {safeIndex + 1 < queueLeads.length
                                ? t.dashboard.sendWaAndNext
                                : t.dashboard.sendWa}
                        </span>
                    </button>
                </div>
            </div>

            {/* Right Queue Rail: Up Next */}
            <aside className="min-w-0 rounded-[24px] sm:rounded-[28px] border border-black/[0.06] bg-white p-4 sm:p-5 shadow-[0_12px_40px_rgba(0,0,0,0.035)] dark:border-white/[0.08] dark:bg-[#161719] dark:shadow-[0_12px_40px_rgba(0,0,0,0.35)] xl:sticky xl:top-6">
                <div className="mb-3 flex items-center justify-between px-1">
                    <span className="text-xs font-medium text-[#191919] dark:text-[#F4F4F2]">
                        {t.dashboard.queueListTitle}
                    </span>
                    <span className="font-mono text-[11px] text-[#9A9A9A] dark:text-[#71717A]">
                        {queueLeads.length}
                    </span>
                </div>

                <div className="wabi-scroll max-h-[360px] xl:max-h-[540px] divide-y divide-black/[0.045] dark:divide-white/[0.06] overflow-y-auto pr-1">
                    {queueLeads.map((item, idx) => {
                        const isCurrent = idx === safeIndex;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => setQueueIndex(idx)}
                                className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2.5 text-left transition-colors cursor-pointer ${
                                    isCurrent
                                        ? 'bg-zinc-100/80 dark:bg-white/[0.09]'
                                        : 'hover:bg-zinc-50 dark:hover:bg-white/[0.04]'
                                }`}
                            >
                                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                    <span className="w-5 shrink-0 font-mono text-[10.5px] text-[#A0A0A0] dark:text-[#71717A]">
                                        {String(idx + 1).padStart(2, '0')}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <div
                                            className={`truncate text-xs ${
                                                isCurrent
                                                    ? 'font-medium text-[#191919] dark:text-[#F4F4F2]'
                                                    : 'text-[#5B5B5B] dark:text-[#A1A1AA]'
                                            }`}
                                        >
                                            {item.name}
                                        </div>
                                        <div className="truncate font-mono text-[10.5px] text-emerald-700/85 dark:text-emerald-400/90">
                                            {item.phone_wa}
                                        </div>
                                    </div>
                                </div>

                                {item.last_contacted_at && (
                                    <Check className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                )}
                            </button>
                        );
                    })}
                </div>
            </aside>
        </section>
    );
}
