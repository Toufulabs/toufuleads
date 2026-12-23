import { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import {
    BookmarkPlus,
    Check,
    ChevronLeft,
    ChevronRight,
    Copy,
    ExternalLink,
    Loader2,
    MessageCircle,
    Sparkles,
    Star,
    Trash2,
    Wand2,
    X,
} from 'lucide-react';
import useLeadPitchComposer from '../hooks/useLeadPitchComposer';
import { useLocale } from '../i18n/LocaleContext';
import { normalizeExternalUrl } from '../utils/url';

function formatShortDate(iso, locale = 'id') {
    if (!iso) return null;
    try {
        return new Date(iso).toLocaleDateString(locale === 'en' ? 'en-US' : 'id-ID', {
            day: 'numeric',
            month: 'short',
        });
    } catch {
        return null;
    }
}

function addDaysIsoDate(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
}

/**
 * Quiet studio inspector panel without nested card boxes or filler copy.
 */
export function LeadInspectorPanel({
    lead,
    onClose = null,
    onDeleted = null,
    onPrev,
    onNext,
    hasPrev = false,
    hasNext = false,
    waTemplates = [],
    selectedTemplateId = null,
    activeCampaign = null,
    onSelectTemplate = null,
    showCloseButton = false,
}) {
    const { locale, t } = useLocale();
    const [notes, setNotes] = useState('');
    const [savingNotes, setSavingNotes] = useState(false);
    const [savedNotes, setSavedNotes] = useState(false);
    const [copiedWa, setCopiedWa] = useState(false);

    const [editingContact, setEditingContact] = useState(false);
    const [nameDraft, setNameDraft] = useState('');
    const [phoneDraft, setPhoneDraft] = useState('');
    const [emailDraft, setEmailDraft] = useState('');
    const [enrichingSingle, setEnrichingSingle] = useState(false);
    const [cleaningSingle, setCleaningSingle] = useState(false);
    const [singleActionNote, setSingleActionNote] = useState(null);
    const [websiteDraft, setWebsiteDraft] = useState('');
    const [categoryDraft, setCategoryDraft] = useState('');
    const [orgDraft, setOrgDraft] = useState('');
    const [platformDraft, setPlatformDraft] = useState('');
    const [handleDraft, setHandleDraft] = useState('');
    const [addressDraft, setAddressDraft] = useState('');
    const [savingContact, setSavingContact] = useState(false);
    const [editingFollowUp, setEditingFollowUp] = useState(false);
    const [photoFailed, setPhotoFailed] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);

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
    });

    useEffect(() => {
        setSingleActionNote(null);
    }, [lead?.id]);

    useEffect(() => {
        const currentMeta = lead?.meta && typeof lead.meta === 'object' ? lead.meta : {};
        setNotes(lead?.notes ?? '');
        setSavedNotes(false);
        setCopiedWa(false);
        setEditingContact(false);
        setEditingFollowUp(false);
        setPhotoFailed(false);
        setConfirmDelete(false);
        setNameDraft(lead?.name ?? '');
        setPhoneDraft(lead?.phone_raw ?? lead?.phone_wa ?? '');
        setEmailDraft(typeof currentMeta.email === 'string' ? currentMeta.email : '');
        setWebsiteDraft(lead?.website ?? '');
        setCategoryDraft(lead?.category ?? '');
        setOrgDraft(typeof currentMeta.company_or_org === 'string' ? currentMeta.company_or_org : '');
        setPlatformDraft(typeof currentMeta.platform === 'string' ? currentMeta.platform : '');
        setHandleDraft(typeof currentMeta.handle === 'string' ? currentMeta.handle.replace(/^@/, '') : '');
        setAddressDraft(lead?.address ?? '');
    }, [lead?.id, lead?.name, lead?.notes, lead?.phone_raw, lead?.phone_wa, lead?.website, lead?.category, lead?.address, lead?.photo_url, lead?.meta]);

    if (!lead) {
        return (
            <div className="py-20 text-center text-xs text-[#9A9A9A]">
                {t.inspector.emptyPrompt}
            </div>
        );
    }

    const handleSaveContact = (e) => {
        e.preventDefault();
        setSavingContact(true);
        router.patch(
            `/leads/${lead.id}`,
            {
                name: nameDraft,
                phone_raw: phoneDraft,
                email: emailDraft,
                website: websiteDraft,
                category: categoryDraft,
                company_or_org: orgDraft,
                platform: platformDraft,
                handle: handleDraft,
                address: addressDraft,
            },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => {
                    setSavingContact(false);
                    setEditingContact(false);
                },
                onError: () => setSavingContact(false),
            },
        );
    };

    const handleFollowUpChange = (dateStr) => {
        router.patch(
            `/leads/${lead.id}`,
            { next_follow_up_at: dateStr },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => setEditingFollowUp(false),
            },
        );
    };

    const handleSaveNotes = (e) => {
        e.preventDefault();
        setSavingNotes(true);
        router.patch(
            `/leads/${lead.id}`,
            { notes },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => {
                    setSavingNotes(false);
                    setSavedNotes(true);
                    setTimeout(() => setSavedNotes(false), 2000);
                },
                onError: () => setSavingNotes(false),
            },
        );
    };

    const handleDelete = () => {
        if (!confirmDelete) {
            setConfirmDelete(true);
            return;
        }
        router.delete(`/leads/${lead.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                setConfirmDelete(false);
                if (onDeleted) onDeleted(lead.id);
                else if (onClose) onClose();
            },
        });
    };

    const handleCopyWa = async () => {
        if (!lead.phone_wa) return;
        try {
            await navigator.clipboard.writeText(lead.phone_wa);
            setCopiedWa(true);
            setTimeout(() => setCopiedWa(false), 1800);
        } catch {
            // Clipboard permission denied silently ignored
        }
    };

    const followUpDateInput = lead.next_follow_up_at
        ? String(lead.next_follow_up_at).slice(0, 10)
        : '';
    const followUpLabel = formatShortDate(lead.next_follow_up_at, locale);
    const lastContactedLabel = formatShortDate(lead.last_contacted_at, locale);

    const meta = lead.meta && typeof lead.meta === 'object' ? lead.meta : {};
    const metaEmail = typeof meta.email === 'string' ? meta.email.trim() : '';
    const metaHandle = typeof meta.handle === 'string' ? meta.handle.trim().replace(/^@/, '') : '';
    const metaPlatform = typeof meta.platform === 'string' ? meta.platform.trim() : '';
    const metaFollowers = typeof meta.followers_est === 'string' ? meta.followers_est.trim() : '';
    const metaRole = typeof meta.role_or_type === 'string' ? meta.role_or_type.trim() : '';
    const metaOrg = typeof meta.company_or_org === 'string' ? meta.company_or_org.trim() : '';
    const metaAiReason = typeof meta.ai_reason === 'string' ? meta.ai_reason.trim() : '';
    const enrichmentStatus = typeof meta.enrichment_status === 'string' ? meta.enrichment_status : '';
    const metaSourceUrl =
        (typeof meta.source_url === 'string' && meta.source_url.trim() !== ''
            ? meta.source_url.trim()
            : null) ||
        (typeof meta.contact_url === 'string' && meta.contact_url.trim() !== ''
            ? meta.contact_url.trim()
            : null);
    const distinctSourceUrl =
        metaSourceUrl &&
        metaSourceUrl !== lead.website &&
        metaSourceUrl !== lead.google_maps_url
            ? metaSourceUrl
            : null;

    const safeWebsiteUrl = normalizeExternalUrl(lead.website);
    const safeSourceUrl = normalizeExternalUrl(distinctSourceUrl);
    const safeMapsUrl = normalizeExternalUrl(lead.google_maps_url);

    const handleEnrichSingle = async () => {
        if (!lead?.id || enrichingSingle || cleaningSingle) return;
        setEnrichingSingle(true);
        setSingleActionNote(null);

        try {
            const { data } = await window.axios.post('/leads/enrich', { ids: [lead.id] });
            const found = Number(data?.found_count ?? 0) > 0;
            setSingleActionNote(
                found
                    ? locale === 'id'
                        ? 'Kontak ditemukan'
                        : 'Contact found'
                    : locale === 'id'
                      ? 'Belum ditemukan kontak publik'
                      : 'No public contact found',
            );
            router.reload({
                only: ['leads', 'pipelineLeads', 'workspace'],
                preserveScroll: true,
                preserveState: true,
            });
        } catch (error) {
            setSingleActionNote(
                error?.response?.data?.message ||
                    (locale === 'id' ? 'Gagal mencari kontak' : 'Enrichment failed'),
            );
        } finally {
            setEnrichingSingle(false);
        }
    };

    const handleAiCleanSingle = async () => {
        if (!lead?.id || cleaningSingle || enrichingSingle) return;
        setCleaningSingle(true);
        setSingleActionNote(null);

        try {
            const { data } = await window.axios.post('/leads/ai-clean', {
                ids: [lead.id],
                keyword:
                    (typeof meta.search_keyword === 'string' && meta.search_keyword.trim()) ||
                    lead.campaign?.keyword ||
                    null,
            });
            setSingleActionNote(
                data?.used_ai
                    ? t.inspector?.aiCleanDone || 'Tidied with AI'
                    : t.inspector?.aiCleanFallbackDone || 'Data tidied',
            );
            router.reload({
                only: ['leads', 'pipelineLeads', 'workspace'],
                preserveScroll: true,
                preserveState: true,
            });
        } catch (error) {
            setSingleActionNote(
                error?.response?.data?.message ||
                    t.inspector?.aiCleanError ||
                    'Failed to tidy lead',
            );
        } finally {
            setCleaningSingle(false);
        }
    };

    const needsEnrichAction = !lead.phone_wa && !metaEmail;
    const hasUtilityActions = true;

    return (
        <div className="flex flex-col">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h2 className="font-serif text-[22px] leading-[1.18] tracking-[-0.015em] text-[#191919] dark:text-[#F4F4F2]">
                        {lead.name}
                    </h2>
                    {(lead.category || lead.campaign?.name) && (
                        <p className="mt-1 text-xs leading-snug text-[#8D8D8D] dark:text-[#A1A1AA]">
                            {[lead.category, lead.campaign?.name].filter(Boolean).join(' · ')}
                        </p>
                    )}
                </div>

                <div className="flex shrink-0 items-center gap-0.5 pt-0.5">
                    <button
                        type="button"
                        disabled={!hasPrev}
                        onClick={onPrev}
                        title={t.common.prev}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#6B6B66] hover:bg-[#F4F5F4] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:bg-white/[0.07] dark:hover:text-[#F4F4F2] disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                    >
                        <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        disabled={!hasNext}
                        onClick={onNext}
                        title={t.common.next}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#6B6B66] hover:bg-[#F4F5F4] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:bg-white/[0.07] dark:hover:text-[#F4F4F2] disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                    >
                        <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                    {showCloseButton && onClose && (
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label={t.common.close}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#6B6B66] hover:bg-[#F4F5F4] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:bg-white/[0.07] dark:hover:text-[#F4F4F2] transition-colors cursor-pointer"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    )}
                </div>
            </div>

            {lead.photo_url && !photoFailed && (
                <div className="mt-3.5 h-36 w-full overflow-hidden rounded-2xl border border-black/[0.05] bg-zinc-100 dark:border-white/[0.08] dark:bg-[#111214]">
                    <img
                        src={lead.photo_url}
                        alt={lead.name}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => setPhotoFailed(true)}
                        className="h-full w-full object-cover"
                    />
                </div>
            )}

            {(lead.phone_wa || hasUtilityActions) && (
                <div className="mt-4 space-y-2.5">
                    {lead.phone_wa && (
                        <div className="space-y-2.5 rounded-2xl border border-black/[0.06] bg-[#FAFAFA]/80 p-3 dark:border-white/[0.08] dark:bg-[#111214]/90">
                            {waTemplates.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                    {waTemplates.map((tpl) => {
                                        const active = activeTemplate.id === tpl.id;
                                        return (
                                            <button
                                                key={tpl.id}
                                                type="button"
                                                onClick={() => handlePickTemplate(tpl)}
                                                className={`rounded-full px-2.5 py-0.5 text-[11px] transition-colors cursor-pointer ${
                                                    active
                                                        ? 'bg-[#191919] font-medium text-white dark:bg-[#F4F4F2] dark:text-[#111214]'
                                                        : 'text-[#8D8D8D] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2]'
                                                }`}
                                            >
                                                {tpl.name}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}

                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-medium text-[#5B5B5B] dark:text-[#A1A1AA]">
                                    {t.inspector.composerLabel}
                                </span>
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
                                rows={3}
                                value={messageDraft}
                                onChange={(e) => setMessageDraft(e.target.value)}
                                className="wabi-scroll w-full rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-base sm:text-xs leading-relaxed text-[#191919] transition-colors focus:border-black/25 focus:outline-none dark:border-white/[0.1] dark:bg-[#161719] dark:text-[#F4F4F2] dark:focus:border-white/25"
                            />

                            {(pitchStatus || messageDraft.trim()) && (
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                                    <span className="min-w-0">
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
                                    </span>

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
                            )}

                            <button
                                type="button"
                                onClick={handleSendWhatsApp}
                                disabled={sendingWa || !messageDraft.trim()}
                                className="flex h-10.5 w-full items-center justify-center gap-2 rounded-full bg-[#191919] px-5 text-xs font-medium text-white shadow-[0_10px_24px_rgba(0,0,0,0.14)] transition-all hover:bg-[#262626] active:scale-[0.985] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white disabled:opacity-50 cursor-pointer"
                            >
                                <MessageCircle className="h-3.5 w-3.5 text-emerald-500" />
                                <span>
                                    {lead.status === 'cold'
                                        ? t.inspector.sendWaAndWarm
                                        : t.inspector.sendWa}
                                </span>
                            </button>
                        </div>
                    )}

                    {hasUtilityActions && (
                        <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                {needsEnrichAction && (
                                    <button
                                        type="button"
                                        onClick={handleEnrichSingle}
                                        disabled={enrichingSingle || cleaningSingle}
                                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-[11.5px] font-medium text-[#191919] shadow-[0_2px_8px_rgba(0,0,0,0.03)] transition-colors hover:bg-black/[0.03] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] dark:hover:bg-white/[0.08] disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
                                    >
                                        {enrichingSingle ? (
                                            <Loader2 className="h-3 w-3 animate-spin" />
                                        ) : (
                                            <Sparkles className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                        )}
                                        <span>
                                            {enrichingSingle
                                                ? t.dashboard?.enriching || 'Enriching...'
                                                : t.dashboard?.enrichSelected || 'Find Contact'}
                                        </span>
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={handleAiCleanSingle}
                                    disabled={cleaningSingle || enrichingSingle}
                                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 text-[11.5px] font-medium text-[#191919] shadow-[0_2px_8px_rgba(0,0,0,0.03)] transition-colors hover:bg-black/[0.03] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] dark:hover:bg-white/[0.08] disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
                                >
                                    {cleaningSingle ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                        <Wand2 className="h-3 w-3 text-[#6B6B66] dark:text-[#A1A1AA]" />
                                    )}
                                    <span>
                                        {cleaningSingle
                                            ? t.inspector?.aiCleaningBtn || 'Tidying...'
                                            : t.inspector?.aiCleanBtn || 'Tidy with AI'}
                                    </span>
                                </button>
                                {safeWebsiteUrl && (
                                    <a
                                        href={safeWebsiteUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.08] px-3 text-[11.5px] font-medium text-[#191919] hover:bg-[#F8F8F8] dark:border-white/[0.1] dark:text-[#F4F4F2] dark:hover:bg-white/[0.06] transition-colors"
                                    >
                                        <span>
                                            {lead.website_type === 'social'
                                                ? t.inspector.socialLink
                                                : t.inspector.websiteLink}
                                        </span>
                                        <ExternalLink className="h-3 w-3 text-[#9A9A9A]" />
                                    </a>
                                )}
                                {safeSourceUrl && (
                                    <a
                                        href={safeSourceUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.08] px-3 text-[11.5px] font-medium text-[#191919] hover:bg-[#F8F8F8] dark:border-white/[0.1] dark:text-[#F4F4F2] dark:hover:bg-white/[0.06] transition-colors"
                                    >
                                        <span>{t.dashboard?.sourceColumn || 'Source'}</span>
                                        <ExternalLink className="h-3 w-3 text-[#9A9A9A]" />
                                    </a>
                                )}
                                {safeMapsUrl && (
                                    <a
                                        href={safeMapsUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-black/[0.08] px-3 text-[11.5px] font-medium text-[#191919] hover:bg-[#F8F8F8] dark:border-white/[0.1] dark:text-[#F4F4F2] dark:hover:bg-white/[0.06] transition-colors"
                                    >
                                        <span>{t.inspector.mapsLink}</span>
                                        <ExternalLink className="h-3 w-3 text-[#9A9A9A]" />
                                    </a>
                                )}
                            </div>

                            {(singleActionNote || (needsEnrichAction && enrichmentStatus === 'not_found')) && (
                                <p className="mt-1.5 text-[11px] text-[#8D8D8D] dark:text-[#71717A]">
                                    {singleActionNote ||
                                        (locale === 'id'
                                            ? 'Belum ada kontak publik ditemukan.'
                                            : 'No public contact found yet.')}
                                </p>
                            )}
                        </div>
                    )}
                </div>
            )}

            <div className="mt-4 border-t border-black/[0.06] pt-4 text-xs dark:border-white/[0.08]">
                <div className="mb-3 flex items-center justify-between">
                    <span className="text-[10.5px] font-medium uppercase tracking-[0.12em] text-[#8D8D8D] dark:text-[#71717A]">
                        {editingContact
                            ? locale === 'id'
                                ? 'Edit Detail'
                                : 'Edit Details'
                            : locale === 'id'
                              ? 'Detail'
                              : 'Details'}
                    </span>
                    <button
                        type="button"
                        onClick={() => setEditingContact((v) => !v)}
                        className="text-[11px] text-[#8D8D8D] transition-colors hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2] cursor-pointer"
                    >
                        {editingContact ? t.common.cancel : t.common.edit}
                    </button>
                </div>

                {editingContact ? (
                    <form onSubmit={handleSaveContact} className="space-y-2.5">
                        <div>
                            <label className="mb-1 block text-[11px] text-[#7D7D7D] dark:text-[#A1A1AA]">
                                {t.inspector?.nameLabel || 'Name'}
                            </label>
                            <input
                                type="text"
                                required
                                value={nameDraft}
                                onChange={(e) => setNameDraft(e.target.value)}
                                className="w-full rounded-xl border border-black/[0.08] bg-[#F8F8F8] px-3 py-1.5 text-base sm:text-xs text-[#191919] focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]"
                            />
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div>
                                <label className="mb-1 block text-[11px] text-[#7D7D7D] dark:text-[#A1A1AA]">
                                    {t.inspector.phoneLabel}
                                </label>
                                <input
                                    type="text"
                                    value={phoneDraft}
                                    onChange={(e) => setPhoneDraft(e.target.value)}
                                    placeholder="0812-3456-7890"
                                    className="w-full rounded-xl border border-black/[0.08] bg-[#F8F8F8] px-3 py-1.5 font-mono text-base sm:text-xs text-[#191919] focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-[11px] text-[#7D7D7D] dark:text-[#A1A1AA]">
                                    {t.inspector?.emailLabel || 'Email'}
                                </label>
                                <input
                                    type="email"
                                    value={emailDraft}
                                    onChange={(e) => setEmailDraft(e.target.value)}
                                    placeholder="hello@domain.com"
                                    className="w-full rounded-xl border border-black/[0.08] bg-[#F8F8F8] px-3 py-1.5 text-base sm:text-xs text-[#191919] focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]"
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div>
                                <label className="mb-1 block text-[11px] text-[#7D7D7D] dark:text-[#A1A1AA]">
                                    {t.inspector.categoryLabel}
                                </label>
                                <input
                                    type="text"
                                    value={categoryDraft}
                                    onChange={(e) => setCategoryDraft(e.target.value)}
                                    placeholder={t.inspector.categoryLabel}
                                    className="w-full rounded-xl border border-black/[0.08] bg-[#F8F8F8] px-3 py-1.5 text-base sm:text-xs text-[#191919] focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-[11px] text-[#7D7D7D] dark:text-[#A1A1AA]">
                                    {t.inspector?.orgLabel || 'Brand / Org'}
                                </label>
                                <input
                                    type="text"
                                    value={orgDraft}
                                    onChange={(e) => setOrgDraft(e.target.value)}
                                    placeholder="Studio / Agency"
                                    className="w-full rounded-xl border border-black/[0.08] bg-[#F8F8F8] px-3 py-1.5 text-base sm:text-xs text-[#191919] focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]"
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <div>
                                <label className="mb-1 block text-[11px] text-[#7D7D7D] dark:text-[#A1A1AA]">
                                    {t.inspector?.platformLabel || 'Platform'}
                                </label>
                                <input
                                    type="text"
                                    value={platformDraft}
                                    onChange={(e) => setPlatformDraft(e.target.value)}
                                    placeholder="instagram / web"
                                    className="w-full rounded-xl border border-black/[0.08] bg-[#F8F8F8] px-3 py-1.5 font-mono text-base sm:text-xs text-[#191919] focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-[11px] text-[#7D7D7D] dark:text-[#A1A1AA]">
                                    {t.inspector?.handleLabel || 'Handle'}
                                </label>
                                <input
                                    type="text"
                                    value={handleDraft}
                                    onChange={(e) => setHandleDraft(e.target.value)}
                                    placeholder="username"
                                    className="w-full rounded-xl border border-black/[0.08] bg-[#F8F8F8] px-3 py-1.5 font-mono text-base sm:text-xs text-[#191919] focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="mb-1 block text-[11px] text-[#7D7D7D] dark:text-[#A1A1AA]">
                                {t.inspector.websiteLabel}
                            </label>
                            <input
                                type="text"
                                value={websiteDraft}
                                onChange={(e) => setWebsiteDraft(e.target.value)}
                                placeholder="https://..."
                                className="w-full rounded-xl border border-black/[0.08] bg-[#F8F8F8] px-3 py-1.5 text-base sm:text-xs text-[#191919] focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[11px] text-[#7D7D7D] dark:text-[#A1A1AA]">
                                {t.inspector?.addressLabel || 'Address'}
                            </label>
                            <input
                                type="text"
                                value={addressDraft}
                                onChange={(e) => setAddressDraft(e.target.value)}
                                placeholder="Jakarta / Bandung..."
                                className="w-full rounded-xl border border-black/[0.08] bg-[#F8F8F8] px-3 py-1.5 text-base sm:text-xs text-[#191919] focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]"
                            />
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                                type="button"
                                onClick={() => setEditingContact(false)}
                                className="px-2.5 py-1 text-xs text-[#8D8D8D] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2] cursor-pointer"
                            >
                                {t.common.cancel}
                            </button>
                            <button
                                type="submit"
                                disabled={savingContact}
                                className="rounded-full bg-[#191919] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#262626] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white disabled:opacity-50 cursor-pointer"
                            >
                                {savingContact ? t.common.saving : t.common.save}
                            </button>
                        </div>
                    </form>
                ) : (
                    <div className="grid grid-cols-[92px_minmax(0,1fr)] items-baseline gap-x-3 gap-y-2.5">
                        <span className="text-[#8D8D8D] dark:text-[#8E8E93]">
                            {t.inspector.whatsapp}
                        </span>
                        <div className="flex min-w-0 items-center gap-1.5">
                            {lead.phone_wa ? (
                                <>
                                    <span className="truncate font-mono text-emerald-700 dark:text-emerald-400">
                                        {lead.phone_wa}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={handleCopyWa}
                                        className="shrink-0 p-0.5 text-[#9A9A9A] hover:text-[#191919] dark:hover:text-[#F4F4F2] cursor-pointer"
                                        title={t.common.copy}
                                    >
                                        {copiedWa ? (
                                            <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                                        ) : (
                                            <Copy className="h-3 w-3" />
                                        )}
                                    </button>
                                </>
                            ) : (
                                <span className="text-[#B0B0B0] dark:text-[#52525B]">—</span>
                            )}
                        </div>

                        {metaEmail && (
                            <>
                                <span className="text-[#8D8D8D] dark:text-[#8E8E93]">Email</span>
                                <a
                                    href={`mailto:${metaEmail}`}
                                    className="min-w-0 break-all text-[#191919] underline decoration-black/15 underline-offset-2 dark:text-[#F4F4F2] dark:decoration-white/20"
                                >
                                    {metaEmail}
                                </a>
                            </>
                        )}

                        {(metaHandle || metaPlatform) && (
                            <>
                                <span className="text-[#8D8D8D] dark:text-[#8E8E93]">
                                    Platform
                                </span>
                                <span className="min-w-0 break-words font-mono text-[#3A3A38] dark:text-[#D4D4D8]">
                                    {[metaPlatform, metaHandle ? `@${metaHandle}` : null]
                                        .filter(Boolean)
                                        .join(' · ')}
                                </span>
                            </>
                        )}

                        {metaFollowers && (
                            <>
                                <span className="text-[#8D8D8D] dark:text-[#8E8E93]">
                                    Followers
                                </span>
                                <span className="font-mono text-[#3A3A38] dark:text-[#D4D4D8]">
                                    {metaFollowers}
                                </span>
                            </>
                        )}

                        {(metaRole || metaOrg) && (
                            <>
                                <span className="text-[#8D8D8D] dark:text-[#8E8E93]">
                                    Profile
                                </span>
                                <span className="min-w-0 break-words leading-relaxed text-[#3A3A38] dark:text-[#D4D4D8]">
                                    {[metaRole, metaOrg].filter(Boolean).join(' · ')}
                                </span>
                            </>
                        )}

                        {lead.rating !== null && lead.rating !== undefined && (
                            <>
                                <span className="text-[#8D8D8D] dark:text-[#8E8E93]">
                                    {t.inspector.rating}
                                </span>
                                <span className="inline-flex items-center gap-1 text-[#191919] dark:text-[#F4F4F2]">
                                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                    <span>{Number(lead.rating).toFixed(1)}</span>
                                    <span className="text-[#9A9A9A] dark:text-[#71717A]">
                                        ({lead.reviews_count ?? 0})
                                    </span>
                                </span>
                            </>
                        )}

                        {lead.address && (
                            <>
                                <span className="text-[#8D8D8D] dark:text-[#8E8E93]">
                                    {t.inspector.address}
                                </span>
                                <span className="min-w-0 break-words leading-relaxed text-[#3A3A38] dark:text-[#D4D4D8]">
                                    {lead.address}
                                </span>
                            </>
                        )}

                        {lastContactedLabel && (
                            <>
                                <span className="text-[#8D8D8D] dark:text-[#8E8E93]">
                                    {t.inspector.lastContacted}
                                </span>
                                <span className="text-[#5B5B5B] dark:text-[#A1A1AA]">
                                    {lastContactedLabel}
                                </span>
                            </>
                        )}

                        {metaAiReason && metaAiReason !== (lead.notes || '').trim() && (
                            <>
                                <span className="text-[#8D8D8D] dark:text-[#8E8E93]">
                                    AI Match
                                </span>
                                <span className="min-w-0 break-words leading-relaxed text-[#6B6B66] dark:text-[#A1A1AA]">
                                    {metaAiReason}
                                </span>
                            </>
                        )}

                        <span className="text-[#8D8D8D] dark:text-[#8E8E93]">
                            {t.inspector.followUp}
                        </span>
                        <div className="min-w-0">
                            {editingFollowUp ? (
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <input
                                        type="date"
                                        value={followUpDateInput}
                                        onChange={(e) =>
                                            handleFollowUpChange(e.target.value || null)
                                        }
                                        className="rounded-full border border-black/[0.08] px-2.5 py-1 text-base sm:text-[11px] text-[#191919] focus:outline-none dark:border-white/[0.12] dark:bg-[#111214] dark:text-[#F4F4F2]"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => handleFollowUpChange(addDaysIsoDate(3))}
                                        className="text-[11px] text-[#5B5B5B] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2] cursor-pointer"
                                    >
                                        +3d
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleFollowUpChange(addDaysIsoDate(7))}
                                        className="text-[11px] text-[#5B5B5B] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2] cursor-pointer"
                                    >
                                        +7d
                                    </button>
                                    {followUpDateInput && (
                                        <button
                                            type="button"
                                            onClick={() => handleFollowUpChange(null)}
                                            className="text-[11px] text-rose-600 dark:text-rose-400 cursor-pointer"
                                        >
                                            {t.common.clear}
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setEditingFollowUp(true)}
                                    className="text-[#5B5B5B] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2] underline cursor-pointer"
                                >
                                    {followUpLabel || t.inspector.schedule}
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </div>

            <form onSubmit={handleSaveNotes} className="mt-4 border-t border-black/[0.06] pt-4 dark:border-white/[0.08]">
                <textarea
                    id={`lead-notes-${lead.id}`}
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t.inspector.notePlaceholder}
                    className="wabi-scroll min-h-[84px] w-full rounded-2xl border border-black/[0.07] bg-[#FBFBFB] px-3.5 py-2.5 text-base sm:text-xs leading-relaxed text-[#191919] placeholder:text-[#A0A0A0] transition-colors focus:border-black/20 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:placeholder:text-[#71717A] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]"
                />
                <div className="mt-2 flex items-center justify-between">
                    <button
                        type="button"
                        onClick={handleDelete}
                        className={`inline-flex items-center gap-1 rounded-full text-[11px] transition-all cursor-pointer ${
                            confirmDelete
                                ? 'bg-rose-600 px-3 py-1 font-medium text-white shadow-2xs'
                                : 'text-[#9A9A9A] hover:text-rose-600 dark:text-[#71717A] dark:hover:text-rose-400'
                        }`}
                    >
                        <Trash2 className="h-3 w-3" />
                        <span>{confirmDelete ? t.inspector.confirmDelete : t.common.delete}</span>
                    </button>

                    <div className="flex items-center gap-2.5">
                        {savedNotes && (
                            <span className="text-[11px] text-emerald-700 dark:text-emerald-400">{t.common.saved}</span>
                        )}
                        <button
                            type="submit"
                            disabled={savingNotes}
                            className="rounded-full border border-black/[0.08] bg-white px-3.5 py-1 text-xs font-medium text-[#191919] hover:bg-[#F8F8F8] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] dark:hover:bg-white/[0.08] disabled:opacity-50 cursor-pointer"
                        >
                            {savingNotes ? t.common.saving : t.inspector.saveNote}
                        </button>
                    </div>
                </div>
            </form>
        </div>
    );
}

export default function LeadDrawer({
    lead,
    onClose,
    onPrev,
    onNext,
    hasPrev = false,
    hasNext = false,
    waTemplates = [],
    selectedTemplateId = null,
    activeCampaign = null,
    onSelectTemplate = null,
}) {
    const [mountedLead, setMountedLead] = useState(lead);
    const [visible, setVisible] = useState(Boolean(lead));

    useEffect(() => {
        if (lead) {
            setMountedLead(lead);
            return undefined;
        }

        setVisible(false);
        const timer = setTimeout(() => setMountedLead(null), 350);
        return () => clearTimeout(timer);
    }, [lead]);

    useEffect(() => {
        if (!mountedLead || !lead) return undefined;

        let raf2 = 0;
        const raf1 = requestAnimationFrame(() => {
            raf2 = requestAnimationFrame(() => {
                setVisible(true);
            });
        });

        return () => {
            cancelAnimationFrame(raf1);
            cancelAnimationFrame(raf2);
        };
    }, [mountedLead, lead]);

    useEffect(() => {
        if (!lead) return undefined;
        const onKeyDown = (event) => {
            if (event.key === 'Escape') {
                onClose();
                return;
            }
            const tag = event.target?.tagName?.toLowerCase();
            if (tag === 'textarea' || tag === 'input') return;

            if (event.key === 'ArrowUp' && hasPrev && onPrev) {
                event.preventDefault();
                onPrev();
            } else if (event.key === 'ArrowDown' && hasNext && onNext) {
                event.preventDefault();
                onNext();
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [lead, onClose, onPrev, onNext, hasPrev, hasNext]);

    if (!mountedLead) return null;

    return (
        <div
            className={`fixed inset-0 z-50 flex justify-end ${
                visible ? 'pointer-events-auto' : 'pointer-events-none'
            }`}
        >
            <div
                className={`fixed inset-0 bg-zinc-950/15 dark:bg-black/60 backdrop-blur-[2px] transition-opacity duration-300 ease-out ${
                    visible ? 'opacity-100' : 'opacity-0'
                }`}
                onClick={onClose}
            />

            <aside
                className={`wabi-scroll-hidden relative z-50 flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-black/[0.06] bg-white p-6 sm:rounded-l-[30px] sm:p-7 shadow-[-20px_0_60px_rgba(0,0,0,0.08)] dark:border-white/[0.08] dark:bg-[#161719] dark:shadow-[-20px_0_60px_rgba(0,0,0,0.6)] transition-transform duration-[350ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
                    visible ? 'translate-x-0' : 'translate-x-full'
                }`}
            >
                <LeadInspectorPanel
                    lead={mountedLead}
                    onClose={onClose}
                    onPrev={onPrev}
                    onNext={onNext}
                    hasPrev={hasPrev}
                    hasNext={hasNext}
                    waTemplates={waTemplates}
                    selectedTemplateId={selectedTemplateId}
                    activeCampaign={activeCampaign}
                    onSelectTemplate={onSelectTemplate}
                    showCloseButton
                />
            </aside>
        </div>
    );
}
