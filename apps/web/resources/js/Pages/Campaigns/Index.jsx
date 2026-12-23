import { useState } from 'react';
import { Head, router, useForm } from '@inertiajs/react';
import axios from 'axios';
import { ChevronDown, Loader2, Plus, SlidersHorizontal, Sparkles, Trash2, X } from 'lucide-react';
import AppLayout from '../../Layouts/AppLayout';
import { LiquidGlassButton } from '../../Components/LiquidGlassButton';
import WabiSelect from '../../Components/WabiSelect';
import useAnimatedPresence from '../../hooks/useAnimatedPresence';
import { useLocale } from '../../i18n/LocaleContext';

const campaignStatuses = ['active', 'paused', 'archived'];

const inputClasses =
    'w-full rounded-2xl border border-black/[0.08] bg-[#F8F8F8] px-4 py-2.5 text-base sm:text-sm text-[#191919] placeholder:text-[#8D8D8D] transition-colors focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:placeholder:text-[#71717A] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]';

export default function CampaignsIndex({
    campaigns,
    waTemplates = [],
    default_offer_profile = '',
}) {
    const { locale, t } = useLocale();
    const isId = locale === 'id';
    const [showCreateForm, setShowCreateForm] = useState(false);
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const [editingOutreachId, setEditingOutreachId] = useState(null);
    const [outreachDrafts, setOutreachDrafts] = useState({});
    const [savingOutreachId, setSavingOutreachId] = useState(null);
    const [generatingId, setGeneratingId] = useState(null);
    const [outreachNotice, setOutreachNotice] = useState(null);
    const { mounted: formMounted, visible: formVisible } = useAnimatedPresence(
        showCreateForm,
        240,
    );

    const { data, setData, post, processing, errors, reset } = useForm({
        name: '',
        keyword: '',
        location: '',
        offer_niche: '',
        offer_context: '',
    });

    const handleCreate = (e) => {
        e.preventDefault();
        post('/campaigns', {
            preserveScroll: true,
            onSuccess: () => {
                reset();
                setShowCreateForm(false);
            },
        });
    };

    const toggleOutreachPanel = (campaign) => {
        if (editingOutreachId === campaign.id) {
            setEditingOutreachId(null);
            return;
        }
        setOutreachDrafts((prev) => ({
            ...prev,
            [campaign.id]: prev[campaign.id] || {
                offer_niche: campaign.offer_niche || '',
                offer_context: campaign.offer_context || '',
                default_wa_template_id: campaign.default_wa_template_id
                    ? String(campaign.default_wa_template_id)
                    : '',
            },
        }));
        setOutreachNotice(null);
        setEditingOutreachId(campaign.id);
    };

    const updateOutreachDraft = (campaignId, patch) => {
        setOutreachDrafts((prev) => ({
            ...prev,
            [campaignId]: {
                ...(prev[campaignId] || {}),
                ...patch,
            },
        }));
    };

    const handleSaveOutreach = (campaignId) => {
        const draft = outreachDrafts[campaignId] || {};
        setSavingOutreachId(campaignId);
        setOutreachNotice(null);

        router.patch(
            `/campaigns/${campaignId}`,
            {
                offer_niche: draft.offer_niche || null,
                offer_context: draft.offer_context || null,
                default_wa_template_id: draft.default_wa_template_id
                    ? Number(draft.default_wa_template_id)
                    : null,
            },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => {
                    setSavingOutreachId(null);
                    setOutreachNotice({
                        id: campaignId,
                        text: t.databasesPage.savedOutreachNote,
                    });
                },
                onError: () => setSavingOutreachId(null),
            },
        );
    };

    const handleGenerateTemplate = async (campaignId) => {
        const draft = outreachDrafts[campaignId] || {};
        setGeneratingId(campaignId);
        setOutreachNotice(null);

        try {
            const { data: res } = await axios.post(
                `/campaigns/${campaignId}/generate-template`,
                {
                    offer_niche: draft.offer_niche || null,
                    offer_context: draft.offer_context || null,
                },
            );

            if (res?.template?.id) {
                updateOutreachDraft(campaignId, {
                    default_wa_template_id: String(res.template.id),
                });
            }

            setOutreachNotice({
                id: campaignId,
                text: t.databasesPage.generatedTemplateNote,
            });

            router.reload({
                only: ['campaigns', 'waTemplates'],
                preserveScroll: true,
                preserveState: true,
            });
        } catch (error) {
            setOutreachNotice({
                id: campaignId,
                tone: 'error',
                text: error?.response?.data?.message || t.common?.error || 'Gagal membuat template.',
            });
        } finally {
            setGeneratingId(null);
        }
    };

    const handleStatusChange = (campaignId, status) => {
        router.patch(
            `/campaigns/${campaignId}`,
            { status },
            { preserveScroll: true, preserveState: true },
        );
    };

    const handleDeleteCampaign = (campaignId) => {
        if (confirmDeleteId !== campaignId) {
            setConfirmDeleteId(campaignId);
            return;
        }
        router.delete(`/campaigns/${campaignId}`, {
            preserveScroll: true,
            onSuccess: () => setConfirmDeleteId(null),
        });
    };

    return (
        <AppLayout>
            <Head title={t.databasesPage.title} />

            <header className="flex flex-wrap items-center justify-between gap-4">
                <h1 className="font-serif font-normal text-3xl sm:text-[36px] leading-[1.08] tracking-[-0.02em] text-[#191919] dark:text-[#F4F4F2]">
                    {t.databasesPage.heading}
                </h1>

                <LiquidGlassButton
                    type="button"
                    size="compact"
                    onClick={() => setShowCreateForm((prev) => !prev)}
                >
                    {showCreateForm ? (
                        <>
                            <X className="h-3.5 w-3.5 text-[#5B5B5B] dark:text-[#A1A1AA]" />
                            <span>{t.common.cancel}</span>
                        </>
                    ) : (
                        <>
                            <Plus className="h-3.5 w-3.5 text-[#5B5B5B] dark:text-[#A1A1AA]" />
                            <span>{t.databasesPage.newButton}</span>
                        </>
                    )}
                </LiquidGlassButton>
            </header>

            {formMounted && (
                <div
                    className={`grid transition-[grid-template-rows,opacity,transform] duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        formVisible
                            ? 'grid-rows-[1fr] opacity-100 translate-y-0'
                            : 'grid-rows-[0fr] opacity-0 -translate-y-1.5 pointer-events-none'
                    }`}
                >
                    <div className="overflow-hidden px-1 pb-6 -mx-1 -mb-6">
                        <form
                            onSubmit={handleCreate}
                            className="mt-5 max-w-xl rounded-[28px] border border-black/[0.05] bg-white p-6 shadow-[0_20px_60px_rgba(0,0,0,0.05)] dark:border-white/[0.08] dark:bg-[#161719] dark:shadow-[0_20px_60px_rgba(0,0,0,0.45)]"
                        >
                    <div className="space-y-3.5">
                        <div>
                            <label
                                htmlFor="campaign-name"
                                className="mb-1 block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]"
                            >
                                {t.databasesPage.nameLabel}
                            </label>
                            <input
                                id="campaign-name"
                                type="text"
                                value={data.name}
                                onChange={(e) => setData('name', e.target.value)}
                                placeholder={t.databasesPage.namePlaceholder}
                                required
                                autoFocus
                                className={inputClasses}
                            />
                            {errors.name && (
                                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{errors.name}</p>
                            )}
                        </div>

                        <div className="grid gap-3.5 sm:grid-cols-2">
                            <div>
                                <label
                                    htmlFor="campaign-keyword"
                                    className="mb-1 block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]"
                                >
                                    {t.databasesPage.typeLabel}
                                </label>
                                <input
                                    id="campaign-keyword"
                                    type="text"
                                    value={data.keyword}
                                    onChange={(e) => setData('keyword', e.target.value)}
                                    placeholder={t.databasesPage.typePlaceholder}
                                    className={inputClasses}
                                />
                            </div>

                            <div>
                                <label
                                    htmlFor="campaign-location"
                                    className="mb-1 block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]"
                                >
                                    {t.databasesPage.locationLabel}
                                </label>
                                <input
                                    id="campaign-location"
                                    type="text"
                                    value={data.location}
                                    onChange={(e) => setData('location', e.target.value)}
                                    placeholder={t.databasesPage.locationPlaceholder}
                                    className={inputClasses}
                                />
                            </div>
                        </div>

                        <div className="space-y-2 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
                            <label
                                htmlFor="create-offer-niche"
                                className="block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]"
                            >
                                {t.databasesPage.offerNicheLabel}
                            </label>
                            <input
                                id="create-offer-niche"
                                type="text"
                                value={data.offer_niche}
                                onChange={(e) => setData('offer_niche', e.target.value)}
                                placeholder={
                                    isId
                                        ? 'cth. Jasa Website, Endorse Kreator, Partnership B2B...'
                                        : 'e.g. Web Design, Creator Partnerships, B2B...'
                                }
                                className={inputClasses}
                            />
                            <input
                                type="text"
                                value={data.offer_context}
                                onChange={(e) => setData('offer_context', e.target.value)}
                                placeholder={t.databasesPage.offerContextPlaceholder}
                                className={inputClasses}
                            />
                        </div>

                        <div className="pt-1 flex justify-end">
                            <button
                                type="submit"
                                disabled={processing}
                                className="h-10 rounded-full bg-[#191919] px-5 text-xs font-medium text-white shadow-[0_8px_20px_rgba(0,0,0,0.14)] hover:bg-[#262626] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white disabled:opacity-50 cursor-pointer"
                            >
                                {processing ? t.common.creating : t.common.create}
                            </button>
                        </div>
                    </div>
                        </form>
                    </div>
                </div>
            )}

            <section className="mt-5 rounded-[28px] border border-black/[0.05] bg-white px-5 py-2 shadow-[0_20px_60px_rgba(0,0,0,0.045)] dark:border-white/[0.08] dark:bg-[#161719] dark:shadow-[0_20px_60px_rgba(0,0,0,0.4)]">
                {campaigns.length === 0 ? (
                    <div className="py-16 text-center text-xs text-[#8D8D8D] dark:text-[#71717A]">
                        {t.databasesPage.empty}
                    </div>
                ) : (
                    <div className="divide-y divide-black/[0.045] dark:divide-white/[0.06]">
                        {campaigns.map((campaign) => {
                            const outreachOpen = editingOutreachId === campaign.id;
                            const draft = outreachDrafts[campaign.id] || {};
                            const activeTplName = campaign.default_wa_template?.name;
                            return (
                            <div key={campaign.id} className="py-4">
                                <div className="flex flex-wrap items-center justify-between gap-4">
                                    <div
                                        onClick={() =>
                                            router.get('/dashboard', {
                                                campaign_id: campaign.id,
                                            })
                                        }
                                        className="min-w-0 basis-full sm:basis-auto sm:min-w-[200px] flex-1 cursor-pointer hover:opacity-75 transition-opacity"
                                    >
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-[15px] font-medium text-[#191919] dark:text-[#F4F4F2]">
                                                {campaign.name}
                                            </span>
                                            {campaign.offer_niche && (
                                                <span className="rounded-full border border-black/[0.07] bg-[#FAFAFA] px-2 py-0.5 text-[10px] text-[#5B5B5B] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#A1A1AA]">
                                                    {campaign.offer_niche}
                                                </span>
                                            )}
                                            {activeTplName && (
                                                <span className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#F8F8F6] px-2 py-0.5 text-[10px] text-[#191919] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2]">
                                                    <span className="h-1.5 w-1.5 rounded-full bg-[#0EA874]" />
                                                    WA: {activeTplName}
                                                </span>
                                            )}
                                        </div>
                                        <div className="mt-1 flex flex-wrap items-center gap-2.5 font-mono text-[11px] text-[#8D8D8D] dark:text-[#8E8E93]">
                                            <span className="text-[#191919] dark:text-[#F4F4F2]">
                                                {campaign.total_leads_count} {t.databasesPage.total}
                                            </span>
                                            <span>· {campaign.cold_leads_count} cold</span>
                                            <span>· {campaign.warm_leads_count} warm</span>
                                            <span>· {campaign.hot_leads_count} hot</span>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => toggleOutreachPanel(campaign)}
                                            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] transition-colors cursor-pointer ${
                                                outreachOpen
                                                    ? 'border-[#191919] bg-[#191919] font-medium text-white dark:border-[#F4F4F2] dark:bg-[#F4F4F2] dark:text-[#111214]'
                                                    : 'border-black/[0.08] bg-white text-[#5B5B5B] hover:border-black/20 hover:text-[#191919] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F2]'
                                            }`}
                                        >
                                            <SlidersHorizontal className="h-3 w-3" />
                                            <span>{t.databasesPage.outreachSettingsBtn}</span>
                                            <ChevronDown
                                                className={`h-3 w-3 transition-transform ${
                                                    outreachOpen ? 'rotate-180' : ''
                                                }`}
                                            />
                                        </button>

                                        <div className="inline-flex items-center gap-0.5 rounded-full bg-[#F4F5F4] dark:bg-[#111214] p-1">
                                            {campaignStatuses.map((statusOption) => {
                                                const active = campaign.status === statusOption;
                                                return (
                                                    <button
                                                        key={statusOption}
                                                        type="button"
                                                        onClick={() =>
                                                            handleStatusChange(
                                                                campaign.id,
                                                                statusOption,
                                                            )
                                                        }
                                                        className={`rounded-full px-3 py-1 text-[11px] capitalize transition-all cursor-pointer ${
                                                            active
                                                                ? 'bg-white font-medium text-[#191919] shadow-2xs dark:bg-[#24262B] dark:text-[#F4F4F2]'
                                                                : 'text-[#8D8D8D] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:text-[#F4F4F2]'
                                                        }`}
                                                    >
                                                        {t.databasesPage.statuses[statusOption]}
                                                    </button>
                                                );
                                            })}
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => handleDeleteCampaign(campaign.id)}
                                            title={
                                                confirmDeleteId === campaign.id
                                                    ? t.common.confirm
                                                    : t.common.delete
                                            }
                                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] transition-colors cursor-pointer ${
                                                confirmDeleteId === campaign.id
                                                    ? 'bg-rose-600 text-white font-medium'
                                                    : 'text-[#9A9A9A] hover:bg-rose-50 hover:text-rose-600 dark:text-[#71717A] dark:hover:bg-rose-950/50 dark:hover:text-rose-400'
                                            }`}
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                            {confirmDeleteId === campaign.id && (
                                                <span>{t.common.confirm}</span>
                                            )}
                                        </button>
                                    </div>
                                </div>

                                {outreachOpen && (
                                    <div className="mt-4 space-y-3 rounded-2xl border border-black/[0.06] bg-[#FAFAFA]/80 p-4 dark:border-white/[0.08] dark:bg-[#111214]/90">
                                        <div className="grid gap-3 sm:grid-cols-2">
                                            <div>
                                                <label className="mb-1 block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]">
                                                    {t.databasesPage.offerNicheLabel}
                                                </label>
                                                <input
                                                    type="text"
                                                    value={draft.offer_niche || ''}
                                                    onChange={(e) =>
                                                        updateOutreachDraft(campaign.id, {
                                                            offer_niche: e.target.value,
                                                        })
                                                    }
                                                    placeholder="e.g. Jasa Website / KOL Endorse"
                                                    className={inputClasses}
                                                />
                                            </div>

                                            <div>
                                                <label className="mb-1 block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]">
                                                    {t.databasesPage.defaultTemplateLabel}
                                                </label>
                                                <WabiSelect
                                                    value={draft.default_wa_template_id || ''}
                                                    onChange={(val) =>
                                                        updateOutreachDraft(campaign.id, {
                                                            default_wa_template_id: val,
                                                        })
                                                    }
                                                    ariaLabel={t.databasesPage.defaultTemplateLabel}
                                                    className="w-full"
                                                    triggerClassName="w-full justify-between"
                                                    options={[
                                                        {
                                                            value: '',
                                                            label: t.databasesPage.noTemplateLocked,
                                                        },
                                                        ...waTemplates.map((tpl) => ({
                                                            value: String(tpl.id),
                                                            label: tpl.name,
                                                        })),
                                                    ]}
                                                />
                                            </div>
                                        </div>

                                        <div>
                                            <label className="mb-1 block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]">
                                                {t.databasesPage.offerContextLabel}
                                            </label>
                                            <textarea
                                                rows={2}
                                                value={draft.offer_context || ''}
                                                onChange={(e) =>
                                                    updateOutreachDraft(campaign.id, {
                                                        offer_context: e.target.value,
                                                    })
                                                }
                                                placeholder={
                                                    default_offer_profile ||
                                                    t.databasesPage.offerContextPlaceholder
                                                }
                                                className="w-full rounded-2xl border border-black/[0.08] bg-white px-3.5 py-2 text-base sm:text-xs leading-relaxed text-[#191919] placeholder:text-[#8D8D8D] focus:border-black/25 focus:outline-none dark:border-white/[0.1] dark:bg-[#161719] dark:text-[#F4F4F2] dark:placeholder:text-[#71717A]"
                                            />
                                        </div>

                                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                            <button
                                                type="button"
                                                onClick={() => handleGenerateTemplate(campaign.id)}
                                                disabled={generatingId === campaign.id}
                                                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3.5 py-1.5 text-xs font-medium text-[#191919] transition-colors hover:bg-black/[0.03] dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#F4F4F2] dark:hover:bg-white/[0.08] disabled:opacity-50 cursor-pointer"
                                            >
                                                {generatingId === campaign.id ? (
                                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                ) : (
                                                    <Sparkles className="h-3.5 w-3.5 text-[#0EA874]" />
                                                )}
                                                <span>
                                                    {generatingId === campaign.id
                                                        ? t.databasesPage.generatingTemplate
                                                        : t.databasesPage.generateTemplateAi}
                                                </span>
                                            </button>

                                            <div className="flex items-center gap-2.5">
                                                {outreachNotice?.id === campaign.id && (
                                                    <span className="text-[11px] text-[#0A845B] dark:text-[#26C48D]">
                                                        {outreachNotice.text}
                                                    </span>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => handleSaveOutreach(campaign.id)}
                                                    disabled={savingOutreachId === campaign.id}
                                                    className="inline-flex items-center gap-1.5 rounded-full bg-[#191919] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#262626] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white disabled:opacity-50 cursor-pointer"
                                                >
                                                    {savingOutreachId === campaign.id && (
                                                        <Loader2 className="h-3 w-3 animate-spin" />
                                                    )}
                                                    <span>{t.databasesPage.saveOutreachBtn}</span>
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                        })}
                    </div>
                )}
            </section>
        </AppLayout>
    );
}
