import { useEffect, useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import { Check, Lock, Plus, Star, Trash2 } from 'lucide-react';
import { LiquidGlassButton } from './LiquidGlassButton';
import { DEFAULT_WA_TEMPLATE, formatWaMessage } from './WhatsAppTemplateHelper';
import useAnimatedPresence from '../hooks/useAnimatedPresence';
import { useLocale } from '../i18n/LocaleContext';

export default function WaTemplateManager({
    waTemplates = [],
    selectedTemplateId,
    activeCampaign = null,
    onSelectTemplate,
    previewLead,
}) {
    const { t } = useLocale();
    const [open, setOpen] = useState(false);
    const [creatingNew, setCreatingNew] = useState(false);
    const [nameDraft, setNameDraft] = useState('');
    const [bodyDraft, setBodyDraft] = useState('');
    const [saving, setSaving] = useState(false);
    const [savedFlash, setSavedFlash] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const { mounted: popoverMounted, closing: popoverClosing } = useAnimatedPresence(open, 150);

    const containerRef = useRef(null);

    const activeTemplate =
        waTemplates.find((tpl) => tpl.id === selectedTemplateId) ||
        (activeCampaign?.default_wa_template_id
            ? waTemplates.find((tpl) => tpl.id === activeCampaign.default_wa_template_id)
            : null) ||
        waTemplates.find((tpl) => tpl.is_default) ||
        waTemplates[0] ||
        null;

    useEffect(() => {
        if (!open) return undefined;
        const onOutside = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', onOutside);
        return () => document.removeEventListener('mousedown', onOutside);
    }, [open]);

    useEffect(() => {
        setConfirmDelete(false);
        if (creatingNew) return;
        setNameDraft(activeTemplate?.name || '');
        setBodyDraft(activeTemplate?.body || DEFAULT_WA_TEMPLATE);
    }, [activeTemplate?.id, activeTemplate?.name, activeTemplate?.body, creatingNew, open]);

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!nameDraft.trim() || !bodyDraft.trim()) return;
        setSaving(true);

        if (creatingNew || !activeTemplate) {
            router.post(
                '/wa-templates',
                {
                    name: nameDraft.trim(),
                    body: bodyDraft.trim(),
                    is_default: waTemplates.length === 0,
                },
                {
                    preserveScroll: true,
                    preserveState: true,
                    onSuccess: () => {
                        setSaving(false);
                        setCreatingNew(false);
                        setSavedFlash(true);
                        setTimeout(() => setSavedFlash(false), 1200);
                    },
                    onError: () => setSaving(false),
                },
            );
            return;
        }

        router.patch(
            `/wa-templates/${activeTemplate.id}`,
            {
                name: nameDraft.trim(),
                body: bodyDraft.trim(),
            },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => {
                    setSaving(false);
                    setSavedFlash(true);
                    setTimeout(() => setSavedFlash(false), 1200);
                },
                onError: () => setSaving(false),
            },
        );
    };

    const handleSetDefault = () => {
        if (!activeTemplate) return;
        router.patch(
            `/wa-templates/${activeTemplate.id}`,
            { is_default: true },
            { preserveScroll: true, preserveState: true },
        );
    };

    const handleLockToDatabase = () => {
        if (!activeCampaign?.id || !activeTemplate?.id) return;
        router.patch(
            `/campaigns/${activeCampaign.id}`,
            { default_wa_template_id: activeTemplate.id },
            { preserveScroll: true, preserveState: true },
        );
    };

    const handleDelete = () => {
        if (!activeTemplate || waTemplates.length <= 1) return;
        if (!confirmDelete) {
            setConfirmDelete(true);
            return;
        }
        router.delete(`/wa-templates/${activeTemplate.id}`, {
            preserveScroll: true,
            preserveState: true,
            onSuccess: () => {
                setConfirmDelete(false);
                const remaining = waTemplates.find((tpl) => tpl.id !== activeTemplate.id);
                if (remaining && onSelectTemplate) {
                    onSelectTemplate(remaining.id);
                }
            },
        });
    };

    return (
        <div ref={containerRef} className="relative">
            <LiquidGlassButton
                type="button"
                size="compact"
                onClick={() => setOpen((prev) => !prev)}
            >
                <span>{t.templates.buttonLabel}</span>
            </LiquidGlassButton>

            {popoverMounted && (
                <div
                    className={`fixed inset-x-4 top-20 z-50 max-h-[80vh] overflow-y-auto rounded-[26px] border border-black/[0.07] bg-white p-5 text-left shadow-[0_26px_60px_rgba(0,0,0,0.14)] dark:border-white/[0.1] dark:bg-[#18191C] dark:shadow-[0_26px_60px_rgba(0,0,0,0.65)] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-3 sm:max-h-none sm:w-[380px] sm:overflow-visible origin-top-right will-change-transform ${
                        popoverClosing
                            ? 'animate-popover-out pointer-events-none'
                            : 'animate-popover-in pointer-events-auto'
                    }`}
                >
                    <div className="mb-3 flex flex-wrap items-center gap-1.5">
                        {waTemplates.map((tpl) => {
                            const selected = !creatingNew && activeTemplate?.id === tpl.id;
                            return (
                                <button
                                    key={tpl.id}
                                    type="button"
                                    onClick={() => {
                                        setCreatingNew(false);
                                        if (onSelectTemplate) onSelectTemplate(tpl.id);
                                    }}
                                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition-all cursor-pointer ${
                                        selected
                                            ? 'border-[#191919] bg-[#191919] text-white font-medium dark:border-[#F4F4F2] dark:bg-[#F4F4F2] dark:text-[#111214]'
                                            : 'border-black/[0.07] bg-[#F8F8F8] text-[#5B5B5B] hover:bg-white hover:text-[#191919] dark:border-white/[0.08] dark:bg-[#111214] dark:text-[#A1A1AA] dark:hover:bg-[#1E1F23] dark:hover:text-[#F4F4F2]'
                                    }`}
                                >
                                    {tpl.is_default && (
                                        <Star className="h-2.5 w-2.5 fill-amber-400 text-amber-400" />
                                    )}
                                    <span>{tpl.name}</span>
                                </button>
                            );
                        })}

                        <button
                            type="button"
                            onClick={() => {
                                setCreatingNew(true);
                                setNameDraft('');
                                setBodyDraft('');
                            }}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition-all cursor-pointer ${
                                creatingNew
                                    ? 'border-[#191919] bg-[#191919] text-white font-medium dark:border-[#F4F4F2] dark:bg-[#F4F4F2] dark:text-[#111214]'
                                    : 'border-dashed border-black/[0.15] text-[#6B6B66] hover:border-black/30 hover:text-[#191919] dark:border-white/[0.16] dark:text-[#A1A1AA] dark:hover:border-white/30 dark:hover:text-[#F4F4F2]'
                            }`}
                        >
                            <Plus className="h-3 w-3" />
                            <span>{t.templates.newBtn}</span>
                        </button>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-2.5">
                        <input
                            type="text"
                            value={nameDraft}
                            onChange={(e) => setNameDraft(e.target.value)}
                            placeholder={t.templates.namePlaceholder}
                            required
                            className="w-full rounded-xl border border-black/[0.08] bg-[#F8F8F8] px-3 py-1.5 text-base sm:text-xs font-medium text-[#191919] placeholder:text-[#9A9A9A] focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:placeholder:text-[#71717A] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]"
                        />

                        <div>
                            <div className="mb-1 flex items-center justify-between">
                                <span className="text-[11px] text-[#7D7D7D] dark:text-[#A1A1AA]">
                                    {t.templates.messageLabel}
                                </span>
                                <span className="font-mono text-[10px] text-[#8D8D8D] dark:text-[#71717A]">
                                    {'{name}'} {'{category}'} {'{location}'}
                                </span>
                            </div>
                            <textarea
                                rows={3}
                                value={bodyDraft}
                                onChange={(e) => setBodyDraft(e.target.value)}
                                placeholder={t.templates.messagePlaceholder}
                                required
                                className="w-full rounded-2xl border border-black/[0.08] bg-[#F8F8F8] p-3 text-base sm:text-xs leading-relaxed text-[#191919] focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]"
                            />
                        </div>

                        <div className="rounded-xl bg-[#F8F8F8] px-3 py-2 text-[11px] leading-relaxed text-[#6B6B66] dark:bg-[#111214] dark:text-[#A1A1AA]">
                            {formatWaMessage(previewLead, bodyDraft)}
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                            <div className="flex flex-wrap items-center gap-2">
                                {!creatingNew && activeTemplate && !activeTemplate.is_default && (
                                    <button
                                        type="button"
                                        onClick={handleSetDefault}
                                        className="text-[11px] text-[#6B6B66] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2] cursor-pointer"
                                    >
                                        {t.templates.setDefault}
                                    </button>
                                )}
                                {!creatingNew && activeTemplate && activeCampaign && (
                                    <button
                                        type="button"
                                        onClick={handleLockToDatabase}
                                        className={`inline-flex items-center gap-1 text-[11px] transition-colors cursor-pointer ${
                                            activeCampaign.default_wa_template_id === activeTemplate.id
                                                ? 'font-medium text-emerald-700 dark:text-emerald-400'
                                                : 'text-[#6B6B66] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2]'
                                        }`}
                                    >
                                        <Lock className="h-2.5 w-2.5" />
                                        <span>
                                            {activeCampaign.default_wa_template_id === activeTemplate.id
                                                ? t.templates.lockedToDatabase
                                                : t.templates.lockToDatabase}
                                        </span>
                                    </button>
                                )}
                                {!creatingNew && activeTemplate && waTemplates.length > 1 && (
                                    <button
                                        type="button"
                                        onClick={handleDelete}
                                        title={t.common.delete}
                                        className={`inline-flex items-center gap-1 rounded-full text-[11px] transition-all cursor-pointer ${
                                            confirmDelete
                                                ? 'bg-rose-600 px-2.5 py-1 font-medium text-white'
                                                : 'p-1 text-[#9A9A9A] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400'
                                        }`}
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        {confirmDelete && <span>{t.common.confirm}</span>}
                                    </button>
                                )}
                            </div>

                            <div className="flex items-center gap-2">
                                {creatingNew && waTemplates.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setCreatingNew(false)}
                                        className="text-[11px] text-[#7D7D7D] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2] cursor-pointer"
                                    >
                                        {t.common.cancel}
                                    </button>
                                )}
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="inline-flex items-center gap-1.5 rounded-full bg-[#191919] px-4 py-1.5 text-xs font-medium text-white shadow-[0_6px_16px_rgba(0,0,0,0.15)] hover:bg-[#262626] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white disabled:opacity-50 transition-all cursor-pointer"
                                >
                                    {savedFlash ? (
                                        <>
                                            <Check className="h-3 w-3 text-emerald-500" />
                                            <span>{t.common.saved}</span>
                                        </>
                                    ) : (
                                        <span>
                                            {creatingNew ? t.common.create : t.common.save}
                                        </span>
                                    )}
                                </button>
                            </div>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
