import { Link } from '@inertiajs/react';

const baseClasses =
    'inline-flex items-center justify-center gap-2 rounded-full border border-zinc-200 bg-white px-4 py-1.5 text-sm font-medium text-zinc-900 shadow-[0_2px_10px_rgba(0,0,0,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_6px_20px_rgba(0,0,0,0.07)] active:translate-y-0 disabled:pointer-events-none disabled:opacity-50 cursor-pointer';

export function PillButton({ className = '', children, ...props }) {
    return (
        <button className={`${baseClasses} ${className}`} {...props}>
            {children}
        </button>
    );
}

export function PillLink({ className = '', external = false, href, children, ...props }) {
    if (external) {
        return (
            <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className={`${baseClasses} ${className}`}
                {...props}
            >
                {children}
            </a>
        );
    }

    return (
        <Link href={href} className={`${baseClasses} ${className}`} {...props}>
            {children}
        </Link>
    );
}
