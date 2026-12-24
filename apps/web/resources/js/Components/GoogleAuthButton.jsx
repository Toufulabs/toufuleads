import React from 'react';
import { useLocale } from '../i18n/LocaleContext';

export default function GoogleAuthButton() {
    const { t } = useLocale();

    return (
        <div className="mb-5">
            <a
                href="/auth/google/redirect"
                className="flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full border border-black/[0.1] bg-white px-6 text-[14.5px] font-medium tracking-[-0.011em] text-[#191919] shadow-[0_2px_10px_rgba(0,0,0,0.03)] transition-all duration-200 hover:border-black/20 hover:bg-[#FAFAFA] active:scale-[0.985] dark:border-white/[0.12] dark:bg-[#1E1F23] dark:text-[#F4F4F2] dark:hover:border-white/25 dark:hover:bg-[#26282D]"
            >
                <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                    <path
                        d="M21.35 12.22c0-.68-.06-1.33-.17-1.96H12v3.71h5.25a4.49 4.49 0 0 1-1.95 2.95v2.45h3.15c1.84-1.7 2.9-4.2 2.9-7.15Z"
                        fill="#4285F4"
                    />
                    <path
                        d="M12 21.75c2.63 0 4.84-.87 6.45-2.37l-3.15-2.45c-.87.58-1.99.93-3.3.93-2.54 0-4.69-1.71-5.46-4.02H3.29v2.52A9.75 9.75 0 0 0 12 21.75Z"
                        fill="#34A853"
                    />
                    <path
                        d="M6.54 13.84A5.86 5.86 0 0 1 6.23 12c0-.64.11-1.26.31-1.84V7.64H3.29A9.75 9.75 0 0 0 2.25 12c0 1.57.38 3.06 1.04 4.36l3.25-2.52Z"
                        fill="#FBBC05"
                    />
                    <path
                        d="M12 6.14c1.43 0 2.71.49 3.72 1.46l2.79-2.79C16.83 3.24 14.63 2.25 12 2.25A9.75 9.75 0 0 0 3.29 7.64l3.25 2.52C7.31 7.85 9.46 6.14 12 6.14Z"
                        fill="#EA4335"
                    />
                </svg>
                <span>{t.auth.continueWithGoogle}</span>
            </a>

            <div className="relative my-5 flex items-center justify-center">
                <span className="h-px w-full bg-black/[0.06] dark:bg-white/[0.08]" />
                <span className="bg-white px-3 text-[11px] font-medium text-[#8D8D8D] dark:bg-[#161719] dark:text-[#71717A]">
                    {t.auth.orDivider}
                </span>
                <span className="h-px w-full bg-black/[0.06] dark:bg-white/[0.08]" />
            </div>
        </div>
    );
}
