import { useState } from 'react';
import { Head, router, useForm } from '@inertiajs/react';
import { Plus, Trash2, X } from 'lucide-react';
import AppLayout from '../../Layouts/AppLayout';
import { LiquidGlassButton } from '../../Components/LiquidGlassButton';
import useAnimatedPresence from '../../hooks/useAnimatedPresence';
import { useLocale } from '../../i18n/LocaleContext';

const campaignStatuses = ['active', 'paused', 'archived'];

const inputClasses =
    'w-full rounded-2xl border border-black/[0.08] bg-[#F8F8F8] px-4 py-2.5 text-sm text-[#191919] placeholder:text-[#8D8D8D] transition-colors focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:placeholder:text-[#71717A] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]';

export default function CampaignsIndex({ campaigns }) {
    const { t } = useLocale();
    const [showCreateForm, setShowCreateForm] = useState(false);
    const [confirmDeleteId, setConfirmDeleteId] = useState(null);
    const { mounted: formMounted, visible: formVisible } = useAnimatedPresence(
        showCreateForm,
        240,
    );

    const { data, setData, post, processing, errors, reset } = useForm({
        name: '',
        keyword: '',
        location: '',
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
                        {campaigns.map((campaign) => (
                            <div
                                key={campaign.id}
                                className="flex flex-wrap items-center justify-between gap-4 py-4"
                            >
                                <div
                                    onClick={() =>
                                        router.get('/dashboard', {
                                            campaign_id: campaign.id,
                                        })
                                    }
                                    className="min-w-0 basis-full sm:basis-auto sm:min-w-[200px] flex-1 cursor-pointer hover:opacity-75 transition-opacity"
                                >
                                    <div className="text-[15px] font-medium text-[#191919] dark:text-[#F4F4F2]">
                                        {campaign.name}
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
                        ))}
                    </div>
                )}
            </section>
        </AppLayout>
    );
}
