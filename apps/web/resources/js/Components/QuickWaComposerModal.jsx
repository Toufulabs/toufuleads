import { useEffect } from 'react';
import { BookmarkPlus, Loader2, MessageCircle, Sparkles, X } from 'lucide-react';
import useAnimatedPresence from '../hooks/useAnimatedPresence';
import useLeadPitchComposer from '../hooks/useLeadPitchComposer';
import { useLocale } from '../i18n/LocaleContext';

export default function QuickWaComposerModal({
    lead,
    onClose,
    waTemplates = [],
    selectedTemplateId = null,
    activeCampaign = null,
    onSelectTemplate = null,
}) {
    const { t } = useLocale();
    const { mounted, closing } = useAnimatedPresence(Boolean(lead), 170);

    const {
        activeTemplate,
        messageDraft,
        setMessageDraft,
        generatingPitch,
        pitchStatus,
        savingTemplate,
        sendingWa,
        handlePickTemplate,
        handlePersonalizeAi,
        handleSaveAsTemplate,
        handleSendWhatsApp,
    } = useLeadPitchComposer({
        lead,
        waTemplates,
        selectedTemplateId,
        activeCampaign,
        onSelectTemplate,
        onAfterSend: () => onClose(),
    });

    useEffect(() => {
        if (!lead) return undefined;
        const onKeyDown = (event) => {
            if (event.key === 'Escape') {
                onClose();
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [lead, onClose]);

    if (!mounted || !lead) return null;

    const offerBadge = lead.campaign?.offer_niche || activeCampaign?.offer_niche;

    return (
        <div
            className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${
                closing ? 'pointer-events-none' : 'pointer-events-auto'
            }`}
        >
            <div
                className={`fixed inset-0 bg-zinc-950/20 dark:bg-black/60 backdrop-blur-[2px] ${
                    closing ? 'animate-backdrop-out' : 'animate-backdrop-in'
                }`}
                onClick={onClose}
            />

            <div
                className={`relative z-10 max-h-[90vh] w-full max-w-[460px] overflow-y-auto rounded-[28px] border border-black/[0.06] bg-white p-5 sm:p-6 shadow-[0_30px_90px_rgba(0,0,0,0.16)] dark:border-white/[0.1] dark:bg-[#18191C] dark:shadow-[0_30px_90px_rgba(0,0,0,0.65)] will-change-transform ${
                    closing ? 'animate-modal-out' : 'animate-modal-in'
                }`}
            >
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                        <span className="text-[10.5px] font-medium uppercase tracking-[0.1em] text-[#8D8D8D] dark:text-[#71717A]">
                            {t.inspector.quickModalTitle}
                        </span>
                        <h2 className="mt-0.5 truncate font-serif text-[24px] leading-tight text-[#191919] dark:text-[#F4F4F2]">
                            {lead.name}
                        </h2>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                                {lead.phone_wa}
                            </span>
                            {offerBadge && (
                                <span className="rounded-full border border-black/[0.07] bg-[#FAFAFA] px-2 py-0.5 text-[10px] text-[#5B5B5B] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#A1A1AA]">
                                    {offerBadge}
                                </span>
                            )}
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t.common.close}
                        className="rounded-full p-1.5 text-[#8D8D8D] hover:bg-[#F4F5F4] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:bg-white/[0.07] dark:hover:text-[#F4F4F2] transition-colors cursor-pointer"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {waTemplates.length > 0 && (
                    <div className="mt-4 flex flex-wrap gap-1.5">
                        {waTemplates.map((tpl) => {
                            const active = activeTemplate.id === tpl.id;
                            return (
                                <button
                                    key={tpl.id}
                                    type="button"
                                    onClick={() => handlePickTemplate(tpl)}
                                    className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors cursor-pointer ${
                                        active
                                            ? 'border-[#191919] bg-[#191919] font-medium text-white dark:border-[#F4F4F2] dark:bg-[#F4F4F2] dark:text-[#111214]'
                                            : 'border-black/[0.07] bg-[#FAFAFA] text-[#6B6B66] hover:text-[#191919] dark:border-white/[0.09] dark:bg-[#111214] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2]'
                                    }`}
                                >
                                    {tpl.name}
                                </button>
                            );
                        })}
                    </div>
                )}

                <div className="mt-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-[11px] font-medium text-[#5B5B5B] dark:text-[#A1A1AA]">
                            {t.inspector.composerLabel}
                        </label>
                        <button
                            type="button"
                            onClick={() => handlePersonalizeAi()}
                            disabled={generatingPitch}
                            className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-white px-2.5 py-1 text-[11px] font-medium text-[#191919] transition-colors hover:bg-black/[0.03] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] dark:hover:bg-white/[0.08] disabled:opacity-50 cursor-pointer"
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
                        value={messageDraft}
                        onChange={(e) => setMessageDraft(e.target.value)}
                        className="wabi-scroll w-full rounded-2xl border border-black/[0.08] bg-[#F8F8F8] px-3.5 py-2.5 text-base sm:text-xs leading-relaxed text-[#191919] transition-colors focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div>
                            {pitchStatus === 'ai' && (
                                <span className="text-emerald-700 dark:text-emerald-400">
                                    {t.inspector.aiPitchBadge}
                                </span>
                            )}
                            {pitchStatus === 'fallback' && (
                                <span className="text-[#8D8D8D] dark:text-[#8E8E93]">
                                    {t.inspector.aiFallbackNotice}
                                </span>
                            )}
                            {pitchStatus === 'saved_tpl' && (
                                <span className="text-emerald-700 dark:text-emerald-400">
                                    {t.inspector.savedTemplateNote}
                                </span>
                            )}
                        </div>

                        <button
                            type="button"
                            onClick={handleSaveAsTemplate}
                            disabled={savingTemplate || !messageDraft.trim()}
                            className="inline-flex items-center gap-1 text-[#6B6B66] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2] disabled:opacity-40 cursor-pointer"
                        >
                            <BookmarkPlus className="h-3 w-3" />
                            <span>{t.inspector.saveAsTemplate}</span>
                        </button>
                    </div>
                </div>

                <div className="mt-4">
                    <button
                        type="button"
                        onClick={handleSendWhatsApp}
                        disabled={sendingWa || !messageDraft.trim()}
                        className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#191919] px-5 text-xs font-medium text-white shadow-[0_10px_24px_rgba(0,0,0,0.14)] transition-all hover:bg-[#262626] active:scale-[0.985] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white disabled:opacity-50 cursor-pointer"
                    >
                        <MessageCircle className="h-3.5 w-3.5 text-emerald-500" />
                        <span>
                            {lead.status === 'cold'
                                ? t.inspector.sendWaAndWarm
                                : t.inspector.sendWa}
                        </span>
                    </button>
                </div>
            </div>
        </div>
    );
}
