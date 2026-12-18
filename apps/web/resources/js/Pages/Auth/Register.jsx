import { useForm } from '@inertiajs/react';
import AuthLayout from '../../Layouts/AuthLayout';
import { useLocale } from '../../i18n/LocaleContext';

const inputClasses =
    'w-full rounded-2xl border border-black/[0.08] bg-[#F8F8F8] px-4 py-3 text-sm text-[#191919] placeholder:text-[#8D8D8D] transition-colors focus:border-black/25 focus:bg-white focus:outline-none';

export default function Register() {
    const { t } = useLocale();
    const { data, setData, post, processing, errors } = useForm({
        name: '',
        email: '',
        password: '',
        password_confirmation: '',
    });

    const submit = (e) => {
        e.preventDefault();
        post('/register');
    };

    return (
        <AuthLayout
            title={t.auth.registerTitle}
            headlineLines={[t.auth.registerHeadline]}
            subtitle={t.auth.registerSubtitle}
            dividerLabel={t.auth.registerDivider}
            switchHref="/login"
            switchLabel={t.auth.registerSwitch}
        >
            <form onSubmit={submit} className="space-y-3.5">
                <div>
                    <label
                        htmlFor="name"
                        className="mb-1.5 block text-xs font-medium text-[#5B5B5B]"
                    >
                        {t.auth.nameLabel}
                    </label>
                    <input
                        id="name"
                        type="text"
                        value={data.name}
                        onChange={(e) => setData('name', e.target.value)}
                        autoComplete="name"
                        placeholder={t.auth.namePlaceholder}
                        required
                        autoFocus
                        className={inputClasses}
                    />
                    {errors.name && (
                        <p className="mt-1.5 text-xs text-rose-600">{errors.name}</p>
                    )}
                </div>

                <div>
                    <label
                        htmlFor="email"
                        className="mb-1.5 block text-xs font-medium text-[#5B5B5B]"
                    >
                        {t.auth.emailLabel}
                    </label>
                    <input
                        id="email"
                        type="email"
                        value={data.email}
                        onChange={(e) => setData('email', e.target.value)}
                        autoComplete="email"
                        placeholder={t.auth.emailPlaceholder}
                        required
                        className={inputClasses}
                    />
                    {errors.email && (
                        <p className="mt-1.5 text-xs text-rose-600">{errors.email}</p>
                    )}
                </div>

                <div>
                    <label
                        htmlFor="password"
                        className="mb-1.5 block text-xs font-medium text-[#5B5B5B]"
                    >
                        {t.auth.passwordLabel}
                    </label>
                    <input
                        id="password"
                        type="password"
                        value={data.password}
                        onChange={(e) => setData('password', e.target.value)}
                        autoComplete="new-password"
                        placeholder={t.auth.passwordHint}
                        required
                        className={inputClasses}
                    />
                    {errors.password && (
                        <p className="mt-1.5 text-xs text-rose-600">{errors.password}</p>
                    )}
                </div>

                <div>
                    <label
                        htmlFor="password_confirmation"
                        className="mb-1.5 block text-xs font-medium text-[#5B5B5B]"
                    >
                        {t.auth.confirmPasswordLabel}
                    </label>
                    <input
                        id="password_confirmation"
                        type="password"
                        value={data.password_confirmation}
                        onChange={(e) => setData('password_confirmation', e.target.value)}
                        autoComplete="new-password"
                        placeholder={t.auth.confirmPasswordPlaceholder}
                        required
                        className={inputClasses}
                    />
                </div>

                <div className="pt-2">
                    <button
                        type="submit"
                        disabled={processing}
                        className="h-[52px] w-full rounded-full bg-[#191919] px-6 text-[15px] font-medium tracking-[-0.011em] text-white shadow-[0_12px_28px_rgba(0,0,0,0.16)] transition-all duration-200 hover:bg-[#262626] hover:scale-[0.988] active:scale-[0.975] disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
                    >
                        {processing ? t.auth.registerSubmitting : t.auth.registerSubmit}
                    </button>
                </div>
            </form>
        </AuthLayout>
    );
}
