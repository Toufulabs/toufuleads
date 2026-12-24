import { useForm, usePage } from '@inertiajs/react';
import GoogleAuthButton from '../../Components/GoogleAuthButton';
import AuthLayout from '../../Layouts/AuthLayout';
import { useLocale } from '../../i18n/LocaleContext';

const inputClasses =
    'w-full rounded-2xl border border-black/[0.08] bg-[#F8F8F8] px-4 py-3 text-base sm:text-sm text-[#191919] placeholder:text-[#8D8D8D] transition-colors focus:border-black/25 focus:bg-white focus:outline-none dark:border-white/[0.1] dark:bg-[#111214] dark:text-[#F4F4F2] dark:placeholder:text-[#71717A] dark:focus:border-white/25 dark:focus:bg-[#1E1F23]';

export default function Login({ googleAuthEnabled = false }) {
    const { t } = useLocale();
    const { flash } = usePage().props;
    const { data, setData, post, processing, errors } = useForm({
        email: '',
        password: '',
        remember: false,
    });

    const submit = (e) => {
        e.preventDefault();
        post('/login');
    };

    return (
        <AuthLayout
            title={t.auth.loginTitle}
            headlineLines={[t.auth.loginHeadline]}
            subtitle={t.auth.loginSubtitle}
            dividerLabel={t.auth.loginDivider}
            switchHref="/register"
            switchLabel={t.auth.loginSwitch}
        >
            {flash?.error && (
                <div className="mb-4 rounded-2xl border border-rose-200/80 bg-rose-50/80 px-4 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300">
                    {flash.error}
                </div>
            )}

            {googleAuthEnabled && <GoogleAuthButton />}

            <form onSubmit={submit} className="space-y-4">
                <div>
                    <label
                        htmlFor="email"
                        className="mb-1.5 block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]"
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
                        autoFocus
                        className={inputClasses}
                    />
                    {errors.email && (
                        <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{errors.email}</p>
                    )}
                </div>

                <div>
                    <label
                        htmlFor="password"
                        className="mb-1.5 block text-xs font-medium text-[#5B5B5B] dark:text-[#A1A1AA]"
                    >
                        {t.auth.passwordLabel}
                    </label>
                    <input
                        id="password"
                        type="password"
                        value={data.password}
                        onChange={(e) => setData('password', e.target.value)}
                        autoComplete="current-password"
                        placeholder="••••••••"
                        required
                        className={inputClasses}
                    />
                    {errors.password && (
                        <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{errors.password}</p>
                    )}
                </div>

                <label className="flex items-center gap-2 pt-0.5 text-xs text-[#6B6B66] dark:text-[#A1A1AA] cursor-pointer select-none">
                    <input
                        type="checkbox"
                        checked={data.remember}
                        onChange={(e) => setData('remember', e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-zinc-300 text-[#191919] focus:ring-0 dark:border-white/25 dark:bg-[#111214]"
                    />
                    <span>{t.auth.rememberMe}</span>
                </label>

                <div className="pt-2">
                    <button
                        type="submit"
                        disabled={processing}
                        className="h-[52px] w-full rounded-full bg-[#191919] px-6 text-[15px] font-medium tracking-[-0.011em] text-white shadow-[0_12px_28px_rgba(0,0,0,0.16)] transition-all duration-200 hover:bg-[#262626] hover:scale-[0.988] active:scale-[0.975] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
                    >
                        {processing ? t.auth.loginSubmitting : t.auth.loginSubmit}
                    </button>
                </div>
            </form>
        </AuthLayout>
    );
}
