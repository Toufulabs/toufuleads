import { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import {
    Check,
    ChevronLeft,
    ChevronRight,
    Copy,
    ExternalLink,
    MessageCircle,
    Star,
    Trash2,
    X,
} from 'lucide-react';
import StageDotSelector from './StageDotSelector';
import { buildWhatsAppUrl, resolveActiveTemplate } from './WhatsAppTemplateHelper';
import { useLocale } from '../i18n/LocaleContext';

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
    onSelectTemplate = null,
    showCloseButton = false,
}) {
    const { locale, t } = useLocale();
    const [notes, setNotes] = useState('');
    const [savingNotes, setSavingNotes] = useState(false);
    const [savedNotes, setSavedNotes] = useState(false);
    const [copiedWa, setCopiedWa] = useState(false);

    const [editingContact, setEditingContact] = useState(false);
    const [phoneDraft, setPhoneDraft] = useState('');
    const [websiteDraft, setWebsiteDraft] = useState('');
    const [categoryDraft, setCategoryDraft] = useState('');
    const [savingContact, setSavingContact] = useState(false);
    const [editingFollowUp, setEditingFollowUp] = useState(false);
    const [photoFailed, setPhotoFailed] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);

    useEffect(() => {
        setNotes(lead?.notes ?? '');
        setSavedNotes(false);
        setCopiedWa(false);
        setEditingContact(false);
        setEditingFollowUp(false);
        setPhotoFailed(false);
        setConfirmDelete(false);
        setPhoneDraft(lead?.phone_raw ?? lead?.phone_wa ?? '');
        setWebsiteDraft(lead?.website ?? '');
        setCategoryDraft(lead?.category ?? '');
    }, [lead?.id, lead?.notes, lead?.phone_raw, lead?.phone_wa, lead?.website, lead?.category, lead?.photo_url]);

    if (!lead) {
        return (
            <div className="py-20 text-center text-xs text-[#9A9A9A]">
                {t.inspector.emptyPrompt}
            </div>
        );
    }

    const activeTemplate = resolveActiveTemplate(waTemplates, selectedTemplateId);

    const handleStageChange = (status) => {
        router.patch(
            `/leads/${lead.id}`,
            { status },
            { preserveScroll: true, preserveState: true },
        );
    };

    const handleSaveContact = (e) => {
        e.preventDefault();
        setSavingContact(true);
        router.patch(
            `/leads/${lead.id}`,
            {
                phone_raw: phoneDraft,
                website: websiteDraft,
                category: categoryDraft,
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

    const handleOpenWaAndLog = () => {
        if (!lead.phone_wa) return;
        window.open(buildWhatsAppUrl(lead, activeTemplate.body), '_blank', 'noopener,noreferrer');
        router.patch(
            `/leads/${lead.id}`,
            { log_contact: true },
            { preserveScroll: true, preserveState: true },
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

    return (
        <div className="flex flex-col">
            {lead.photo_url && !photoFailed && (
                <div className="mb-4 h-36 w-full overflow-hidden rounded-2xl border border-black/[0.05] bg-zinc-100">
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

            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h2 className="font-serif text-[25px] leading-[1.12] tracking-[-0.015em] text-[#191919]">
                        {lead.name}
                    </h2>
                    {(lead.category || lead.campaign?.name) && (
                        <p className="mt-1 text-xs text-[#8D8D8D]">
                            {[lead.category, lead.campaign?.name].filter(Boolean).join(' · ')}
                        </p>
                    )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                    <button
                        type="button"
                        disabled={!hasPrev}
                        onClick={onPrev}
                        title={t.common.prev}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#6B6B66] hover:bg-[#F4F5F4] hover:text-[#191919] disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                    >
                        <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        disabled={!hasNext}
                        onClick={onNext}
                        title={t.common.next}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#6B6B66] hover:bg-[#F4F5F4] hover:text-[#191919] disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                    >
                        <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                    {showCloseButton && onClose && (
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label={t.common.close}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#6B6B66] hover:bg-[#F4F5F4] hover:text-[#191919] transition-colors cursor-pointer"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    )}
                </div>
            </div>

            <div className="mt-4">
                <StageDotSelector value={lead.status} onChange={handleStageChange} />
            </div>

            {(lead.phone_wa || lead.website || lead.google_maps_url) && (
                <div className="mt-4 space-y-2">
                    {lead.phone_wa && (
                        <>
                            {waTemplates.length > 1 && (
                                <div className="flex flex-wrap gap-1">
                                    {waTemplates.map((tpl) => {
                                        const active = activeTemplate.id === tpl.id;
                                        return (
                                            <button
                                                key={tpl.id}
                                                type="button"
                                                onClick={() =>
                                                    onSelectTemplate && onSelectTemplate(tpl.id)
                                                }
                                                className={`rounded-full px-2.5 py-0.5 text-[11px] transition-colors cursor-pointer ${
                                                    active
                                                        ? 'bg-[#F2F3F2] font-medium text-[#191919]'
                                                        : 'text-[#8D8D8D] hover:text-[#191919]'
                                                }`}
                                            >
                                                {tpl.name}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}

                            <button
                                type="button"
                                onClick={handleOpenWaAndLog}
                                className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#191919] px-5 text-xs font-medium text-white shadow-[0_10px_24px_rgba(0,0,0,0.14)] transition-all hover:bg-[#262626] active:scale-[0.985] cursor-pointer"
                            >
                                <MessageCircle className="h-3.5 w-3.5 text-emerald-400" />
                                <span>
                                    {lead.status === 'cold'
                                        ? t.inspector.sendWaAndWarm
                                        : t.inspector.sendWa}
                                </span>
                            </button>
                        </>
                    )}

                    {(lead.website || lead.google_maps_url) && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            {lead.website && (
                                <a
                                    href={lead.website}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] px-3 py-1.5 text-xs text-[#191919] hover:bg-[#F8F8F8] transition-colors"
                                >
                                    <span>
                                        {lead.website_type === 'social'
                                            ? t.inspector.socialLink
                                            : t.inspector.websiteLink}
                                    </span>
                                    <ExternalLink className="h-3 w-3 text-[#9A9A9A]" />
                                </a>
                            )}
                            {lead.google_maps_url && (
                                <a
                                    href={lead.google_maps_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] px-3 py-1.5 text-xs text-[#191919] hover:bg-[#F8F8F8] transition-colors"
                                >
                                    <span>{t.inspector.mapsLink}</span>
                                    <ExternalLink className="h-3 w-3 text-[#9A9A9A]" />
                                </a>
                            )}
                        </div>
                    )}
                </div>
            )}

            <div className="mt-5 border-t border-black/[0.06] pt-4 text-xs">
                {editingContact ? (
                    <form onSubmit={handleSaveContact} className="space-y-2.5">
                        <div>
                            <label className="mb-1 block text-[11px] text-[#7D7D7D]">
                                {t.inspector.phoneLabel}
                            </label>
                            <input
                                type="text"
                                value={phoneDraft}
                                onChange={(e) => setPhoneDraft(e.target.value)}
                                placeholder="0812-3456-7890"
                                className="w-full rounded-xl border border-black/[0.08] bg-[#F8F8F8] px-3 py-1.5 font-mono text-xs text-[#191919] focus:border-black/25 focus:bg-white focus:outline-none"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[11px] text-[#7D7D7D]">
                                {t.inspector.websiteLabel}
                            </label>
                            <input
                                type="text"
                                value={websiteDraft}
                                onChange={(e) => setWebsiteDraft(e.target.value)}
                                placeholder="https://..."
                                className="w-full rounded-xl border border-black/[0.08] bg-[#F8F8F8] px-3 py-1.5 text-xs text-[#191919] focus:border-black/25 focus:bg-white focus:outline-none"
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-[11px] text-[#7D7D7D]">
                                {t.inspector.categoryLabel}
                            </label>
                            <input
                                type="text"
                                value={categoryDraft}
                                onChange={(e) => setCategoryDraft(e.target.value)}
                                placeholder={t.inspector.categoryLabel}
                                className="w-full rounded-xl border border-black/[0.08] bg-[#F8F8F8] px-3 py-1.5 text-xs text-[#191919] focus:border-black/25 focus:bg-white focus:outline-none"
                            />
                        </div>
                        <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                                type="button"
                                onClick={() => setEditingContact(false)}
                                className="px-2.5 py-1 text-xs text-[#8D8D8D] hover:text-[#191919] cursor-pointer"
                            >
                                {t.common.cancel}
                            </button>
                            <button
                                type="submit"
                                disabled={savingContact}
                                className="rounded-full bg-[#191919] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#262626] disabled:opacity-50 cursor-pointer"
                            >
                                {savingContact ? t.common.saving : t.common.save}
                            </button>
                        </div>
                    </form>
                ) : (
                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[#8D8D8D]">{t.inspector.whatsapp}</span>
                            <div className="flex items-center gap-1.5">
                                {lead.phone_wa ? (
                                    <>
                                        <span className="font-mono text-emerald-700">
                                            {lead.phone_wa}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={handleCopyWa}
                                            className="p-0.5 text-[#9A9A9A] hover:text-[#191919] cursor-pointer"
                                            title={t.common.copy}
                                        >
                                            {copiedWa ? (
                                                <Check className="h-3 w-3 text-emerald-600" />
                                            ) : (
                                                <Copy className="h-3 w-3" />
                                            )}
                                        </button>
                                    </>
                                ) : (
                                    <span className="text-[#B0B0B0]">—</span>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setEditingContact(true)}
                                    className="ml-1 text-[11px] text-[#8D8D8D] hover:text-[#191919] underline cursor-pointer"
                                >
                                    {t.common.edit}
                                </button>
                            </div>
                        </div>

                        {lead.rating !== null && lead.rating !== undefined && (
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[#8D8D8D]">{t.inspector.rating}</span>
                                <span className="inline-flex items-center gap-1 text-[#191919]">
                                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                                    <span>{Number(lead.rating).toFixed(1)}</span>
                                    <span className="text-[#9A9A9A]">
                                        ({lead.reviews_count ?? 0})
                                    </span>
                                </span>
                            </div>
                        )}

                        {lead.address && (
                            <div className="flex items-start justify-between gap-4">
                                <span className="shrink-0 text-[#8D8D8D]">
                                    {t.inspector.address}
                                </span>
                                <span className="text-right leading-relaxed text-[#3A3A38]">
                                    {lead.address}
                                </span>
                            </div>
                        )}

                        {lastContactedLabel && (
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[#8D8D8D]">
                                    {t.inspector.lastContacted}
                                </span>
                                <span className="text-[#5B5B5B]">{lastContactedLabel}</span>
                            </div>
                        )}

                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[#8D8D8D]">{t.inspector.followUp}</span>
                            {editingFollowUp ? (
                                <div className="flex items-center gap-1.5">
                                    <input
                                        type="date"
                                        value={followUpDateInput}
                                        onChange={(e) =>
                                            handleFollowUpChange(e.target.value || null)
                                        }
                                        className="rounded-full border border-black/[0.08] px-2 py-0.5 text-[11px] text-[#191919] focus:outline-none"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => handleFollowUpChange(addDaysIsoDate(3))}
                                        className="text-[11px] text-[#5B5B5B] hover:text-[#191919] cursor-pointer"
                                    >
                                        +3d
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleFollowUpChange(addDaysIsoDate(7))}
                                        className="text-[11px] text-[#5B5B5B] hover:text-[#191919] cursor-pointer"
                                    >
                                        +7d
                                    </button>
                                    {followUpDateInput && (
                                        <button
                                            type="button"
                                            onClick={() => handleFollowUpChange(null)}
                                            className="text-[11px] text-rose-600 cursor-pointer"
                                        >
                                            {t.common.clear}
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setEditingFollowUp(true)}
                                    className="text-[#5B5B5B] hover:text-[#191919] underline cursor-pointer"
                                >
                                    {followUpLabel || t.inspector.schedule}
                                </button>
                            )}
                        </div>
                    </div>
                )}
            </div>

            <form onSubmit={handleSaveNotes} className="mt-5 border-t border-black/[0.06] pt-4">
                <textarea
                    id={`lead-notes-${lead.id}`}
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t.inspector.notePlaceholder}
                    className="w-full rounded-2xl border border-black/[0.07] bg-[#FBFBFB] px-3.5 py-2.5 text-xs leading-relaxed text-[#191919] placeholder:text-[#A0A0A0] transition-colors focus:border-black/20 focus:bg-white focus:outline-none"
                />
                <div className="mt-2 flex items-center justify-between">
                    <button
                        type="button"
                        onClick={handleDelete}
                        className={`inline-flex items-center gap-1 rounded-full text-[11px] transition-all cursor-pointer ${
                            confirmDelete
                                ? 'bg-rose-600 px-3 py-1 font-medium text-white shadow-2xs'
                                : 'text-[#9A9A9A] hover:text-rose-600'
                        }`}
                    >
                        <Trash2 className="h-3 w-3" />
                        <span>{confirmDelete ? t.inspector.confirmDelete : t.common.delete}</span>
                    </button>

                    <div className="flex items-center gap-2.5">
                        {savedNotes && (
                            <span className="text-[11px] text-emerald-700">{t.common.saved}</span>
                        )}
                        <button
                            type="submit"
                            disabled={savingNotes}
                            className="rounded-full border border-black/[0.08] bg-white px-3.5 py-1 text-xs font-medium text-[#191919] hover:bg-[#F8F8F8] disabled:opacity-50 cursor-pointer"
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
                className={`fixed inset-0 bg-zinc-950/15 backdrop-blur-[2px] transition-opacity duration-300 ease-out ${
                    visible ? 'opacity-100' : 'opacity-0'
                }`}
                onClick={onClose}
            />

            <aside
                className={`wabi-scroll relative z-50 flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-black/[0.06] bg-white p-6 sm:rounded-l-[30px] sm:p-7 shadow-[-20px_0_60px_rgba(0,0,0,0.08)] transition-transform duration-[350ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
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
                    onSelectTemplate={onSelectTemplate}
                    showCloseButton
                />
            </aside>
        </div>
    );
}
