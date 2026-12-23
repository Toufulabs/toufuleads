import React, { useId } from 'react';
import { Cpu, Globe } from 'lucide-react';

/**
 * Crisp inline SVG brand logos for supported AI providers and Web Search engines.
 * Keeps contrast clean across Light mode, Dark mode, and inverted active pills.
 */
export default function ProviderLogo({ id, kind = 'ai', inverted = false, className = 'h-4 w-4' }) {
    const key = (id || '').toLowerCase();
    const uid = useId().replace(/:/g, '');
    const geminiGradId = `gemini-spark-${uid}`;

    switch (key) {
        case 'gemini':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
                    <defs>
                        <linearGradient id={geminiGradId} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
                            <stop offset="0%" stopColor="#1C7DF7" />
                            <stop offset="52%" stopColor="#8966E8" />
                            <stop offset="100%" stopColor="#E15B74" />
                        </linearGradient>
                    </defs>
                    <path
                        d="M12 2.2C12.75 7.45 16.55 11.25 21.8 12C16.55 12.75 12.75 16.55 12 21.8C11.25 16.55 7.45 12.75 2.2 12C7.45 11.25 11.25 7.45 12 2.2Z"
                        fill={`url(#${geminiGradId})`}
                    />
                </svg>
            );

        case 'openai':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
                    <path
                        d="M20.2 10.1a4.7 4.7 0 0 0-.4-3.86 4.76 4.76 0 0 0-5.13-2.28A4.72 4.72 0 0 0 11.12 2.4a4.76 4.76 0 0 0-4.54 3.3 4.7 4.7 0 0 0-3.14 2.28 4.76 4.76 0 0 0 .59 5.58 4.7 4.7 0 0 0 .4 3.86 4.76 4.76 0 0 0 5.13 2.28 4.72 4.72 0 0 0 3.55 1.56 4.76 4.76 0 0 0 4.54-3.3 4.7 4.7 0 0 0 3.14-2.28 4.76 4.76 0 0 0-.59-5.58ZM13.11 20a3.53 3.53 0 0 1-2.27-.82l.11-.06 3.77-2.18a.61.61 0 0 0 .31-.53v-5.32l1.6.92a.06.06 0 0 1 .03.04v4.4A3.55 3.55 0 0 1 13.1 20ZM5.48 16.74a3.52 3.52 0 0 1-.42-2.37l.11.07 3.77 2.17a.62.62 0 0 0 .62 0l4.6-2.66v1.84a.06.06 0 0 1-.02.05l-3.81 2.2a3.55 3.55 0 0 1-4.85-1.3ZM4.49 8.5a3.52 3.52 0 0 1 1.85-1.55v4.48a.61.61 0 0 0 .31.53l4.6 2.66-1.6.92a.06.06 0 0 1-.05 0L5.8 13.34A3.55 3.55 0 0 1 4.49 8.5Zm13.11 3.04-4.61-2.66 1.6-.92a.06.06 0 0 1 .05 0l3.81 2.2a3.55 3.55 0 0 1-.55 6.4v-4.49a.61.61 0 0 0-.3-.53Zm1.59-2.38-.11-.07-3.77-2.18a.62.62 0 0 0-.62 0l-4.6 2.66V7.73a.06.06 0 0 1 .02-.05l3.81-2.2a3.55 3.55 0 0 1 5.27 3.68Zm-9.99 3.29-1.6-.92a.06.06 0 0 1-.03-.04V7.1a3.55 3.55 0 0 1 5.82-2.73l-.11.06-3.77 2.18a.61.61 0 0 0-.31.53v5.31Zm.87-1.87 2.05-1.18 2.05 1.18v2.36l-2.05 1.18-2.05-1.18v-2.36Z"
                        fill="currentColor"
                    />
                </svg>
            );

        case 'anthropic':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
                    <path
                        d="M14.15 4.5h2.55L21.5 19.5h-2.55l-4.8-15Zm-6.85 0h2.65L14.75 19.5h-2.55l-.92-3.05H6.02l-.92 3.05H2.5L7.3 4.5Zm-.54 9.65h3.76L8.64 7.95l-1.88 6.2Z"
                        fill="#D97757"
                    />
                </svg>
            );

        case 'openrouter':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
                    <path
                        d="M4 12h4.2c1.4 0 2.5-.6 3.5-1.8l2.1-2.6C14.6 6.6 15.6 6 16.9 6H20"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                    />
                    <path
                        d="M4 12h4.2c1.4 0 2.5.6 3.5 1.8l2.1 2.6c.8 1 1.8 1.6 3.1 1.6H20"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                    />
                    <path
                        d="m17.5 3.5 2.7 2.5-2.7 2.5M17.5 15.5l2.7 2.5-2.7 2.5"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                    <circle cx="4.5" cy="12" r="2" fill="#0EA874" />
                </svg>
            );

        case 'groq':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
                    <path
                        d="M12 3a9 9 0 1 0 9 9v-1.2h-7.8v2.6h4.9A5.9 5.9 0 1 1 12 6.1c1.7 0 3.24.72 4.32 1.88l2.06-2.06A8.95 8.95 0 0 0 12 3Z"
                        fill="#F55036"
                    />
                    <circle cx="19.5" cy="18.5" r="2" fill="#F55036" />
                </svg>
            );

        case 'deepseek':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
                    <path
                        d="M4.2 13.8C4.2 9.4 7.7 6 12.1 6c2.65 0 4.55 1.1 5.75 2.45.85-.45 1.8-.8 2.65-.65-.2 1.3-.95 2.35-1.55 2.95.2.7.3 1.45.3 2.25 0 4.2-3.45 7.2-8.25 7.2-4.25 0-6.8-2.6-6.8-6.4Z"
                        fill="#4D6BFE"
                    />
                    <path
                        d="M8.6 13.4c.55-.85 1.45-1.2 2.45-1.05.95.15 1.7.85 2.55 1.05 1.05.25 2.1-.15 2.8-1.1"
                        stroke="#FFFFFF"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                    />
                    <circle cx="9.6" cy="10.1" r="1.05" fill="#FFFFFF" />
                </svg>
            );

        case 'serper':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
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
            );

        case 'tavily':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
                    <circle cx="12" cy="12" r="9.5" stroke="#2563EB" strokeWidth="1.9" />
                    <path
                        d="M7.5 8.7h9M12 8.7v7.6"
                        stroke="#2563EB"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                    />
                    <circle cx="16.8" cy="15.8" r="2.1" fill="#0EA874" />
                </svg>
            );

        case 'brave':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
                    <path
                        d="M18.6 5.1 16.9 3.4 14.3 4.3c-.75-.2-1.52-.3-2.3-.3s-1.55.1-2.3.3L7.1 3.4 5.4 5.1l.45 2.3L4.4 9.7l1.75 6.8L12 21l5.85-4.5 1.75-6.8-1.45-2.3.45-2.3Z"
                        fill="#FB542B"
                    />
                    <path
                        d="M8.6 9.6 10.6 11 9.5 12.6l2.5 2.9 2.5-2.9L13.4 11l2-1.4-.9-1.6H9.5l-.9 1.6Z"
                        fill="#FFFFFF"
                    />
                </svg>
            );

        case 'exa':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
                    <rect x="3" y="3" width="18" height="18" rx="4.5" fill="#2A4DF7" />
                    <path
                        d="M8.2 8.2h7.6M8.2 12h6.1M8.2 15.8h7.6M8.2 8.2v7.6"
                        stroke="#FFFFFF"
                        strokeWidth="2"
                        strokeLinecap="round"
                    />
                </svg>
            );

        case 'duckduckgo':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={`shrink-0 ${className}`} aria-hidden="true">
                    <circle cx="12" cy="12" r="9.8" fill="#DE5833" />
                    <path
                        d="M10.4 7.1c2.1 0 3.5 1.35 3.5 3.1 0 .55-.14 1.04-.35 1.44.8.22 2.45.28 3.25.66.45.22.5.85-.12 1.15-.95.44-2.55.4-3.48.28-.28.9-.6 1.95-.65 3.17H8.85c-.15-1.35-.45-2.5-.6-3.75-.2-1.68.18-6.05 2.15-6.05Z"
                        fill="#FFFFFF"
                    />
                    <circle cx="11.35" cy="9.6" r="0.72" fill="#191919" />
                    <path d="m9.4 17.5 1.7-.7 1.7.7v1.1l-1.7-.65-1.7.65v-1.1Z" fill="#0EA874" />
                </svg>
            );

        case 'custom':
        default: {
            const customTone = inverted
                ? 'text-white/85 dark:text-[#111214]/85'
                : 'text-[#6B6B66] dark:text-[#A1A1AA]';
            return kind === 'search'
                ? <Globe className={`shrink-0 ${customTone} ${className}`} aria-hidden="true" />
                : <Cpu className={`shrink-0 ${customTone} ${className}`} aria-hidden="true" />;
        }
    }
}
