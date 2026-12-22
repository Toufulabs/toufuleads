export default function BrandLogo({
    variant = 'horizontal',
    className = '',
    markClassName = 'h-7 w-7',
    textClassName = 'text-[22px]',
}) {
    const markSvg = (
        <svg
            viewBox="0 0 100 100"
            fill="none"
            aria-hidden="true"
            className={`shrink-0 ${variant === 'mark' ? className || markClassName : markClassName}`}
        >
            {/* Primary charcoal dots -> off-white in dark mode */}
            <circle cx="34" cy="18" r="13.5" className="fill-[#191919] dark:fill-[#F4F4F2]" />
            <circle cx="17" cy="48" r="13" className="fill-[#191919] dark:fill-[#F4F4F2]" />
            <circle cx="44" cy="48" r="9.5" className="fill-[#191919] dark:fill-[#F4F4F2]" />

            {/* Soft stone dots */}
            <circle cx="66" cy="24" r="12" className="fill-[#ECEAE4] dark:fill-[#2B2D31]" />
            <circle cx="35" cy="79" r="14.5" className="fill-[#ECEAE4] dark:fill-[#2B2D31]" />

            {/* Signature emerald accent dot preserved across both modes */}
            <circle cx="75" cy="68" r="19" fill="#0EA874" />
        </svg>
    );

    if (variant === 'mark') {
        return markSvg;
    }

    return (
        <span className={`inline-flex items-center gap-2 select-none ${className}`}>
            {markSvg}
            <span
                className={`font-serif font-normal tracking-[-0.025em] leading-none text-[#191919] dark:text-[#F4F4F2] ${textClassName}`}
            >
                ToufuLeads
            </span>
        </span>
    );
}
