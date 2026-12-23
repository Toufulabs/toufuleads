import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import useAnimatedPresence from '../hooks/useAnimatedPresence';

export default function WabiSelect({
    value,
    onChange,
    options = [],
    placeholder = 'Select...',
    ariaLabel,
    className = '',
    triggerClassName = '',
    menuClassName = 'min-w-[200px]',
    align = 'left',
}) {
    const [open, setOpen] = useState(false);
    const [focusedIndex, setFocusedIndex] = useState(-1);
    const containerRef = useRef(null);
    const triggerRef = useRef(null);
    const optionRefs = useRef([]);
    const { mounted, closing } = useAnimatedPresence(open, 150);

    useEffect(() => {
        if (!open) {
            setFocusedIndex(-1);
            return undefined;
        }

        const currentIdx = options.findIndex((opt) => String(opt.value) === String(value));
        setFocusedIndex(currentIdx >= 0 ? currentIdx : 0);

        const handleOutsideClick = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setOpen(false);
            }
        };

        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                setOpen(false);
                triggerRef.current?.focus();
            } else if (event.key === 'ArrowDown' && options.length > 0) {
                event.preventDefault();
                setFocusedIndex((prev) => {
                    const next = prev + 1 < options.length ? prev + 1 : 0;
                    optionRefs.current[next]?.scrollIntoView?.({ block: 'nearest' });
                    return next;
                });
            } else if (event.key === 'ArrowUp' && options.length > 0) {
                event.preventDefault();
                setFocusedIndex((prev) => {
                    const next = prev - 1 >= 0 ? prev - 1 : options.length - 1;
                    optionRefs.current[next]?.scrollIntoView?.({ block: 'nearest' });
                    return next;
                });
            } else if (event.key === 'Home' && options.length > 0) {
                event.preventDefault();
                setFocusedIndex(0);
                optionRefs.current[0]?.scrollIntoView?.({ block: 'nearest' });
            } else if (event.key === 'End' && options.length > 0) {
                event.preventDefault();
                const last = options.length - 1;
                setFocusedIndex(last);
                optionRefs.current[last]?.scrollIntoView?.({ block: 'nearest' });
            } else if (event.key === 'Enter' && focusedIndex >= 0 && options[focusedIndex]) {
                event.preventDefault();
                onChange(String(options[focusedIndex].value));
                setOpen(false);
                triggerRef.current?.focus();
            }
        };

        document.addEventListener('mousedown', handleOutsideClick);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleOutsideClick);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [open, options, value, focusedIndex, onChange]);

    const selectedOption = options.find((opt) => String(opt.value) === String(value));
    const displayLabel = selectedOption ? selectedOption.label : placeholder;

    return (
        <div ref={containerRef} className={`relative inline-flex min-w-0 items-center ${className}`}>
            <button
                ref={triggerRef}
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                aria-label={ariaLabel}
                aria-haspopup="listbox"
                aria-expanded={open}
                className={`inline-flex items-center justify-between gap-1.5 rounded-full border border-black/[0.08] bg-black/[0.03] py-1.5 pl-3 pr-2.5 text-xs text-zinc-700 transition-colors hover:border-black/15 hover:bg-black/[0.05] hover:text-zinc-900 focus:outline-none dark:border-white/[0.1] dark:bg-[#1E1F23] dark:text-[#D4D4D8] dark:hover:border-white/20 dark:hover:bg-[#26282D] dark:hover:text-[#F4F4F2] cursor-pointer ${triggerClassName}`}
            >
                <span className="truncate">{displayLabel}</span>
                <ChevronDown
                    className={`h-3 w-3 shrink-0 text-zinc-400 transition-transform duration-200 dark:text-zinc-500 ${
                        open ? 'rotate-180' : ''
                    }`}
                />
            </button>

            {mounted && (
                <div
                    role="listbox"
                    aria-label={ariaLabel}
                    className={`absolute top-full z-50 mt-2 max-w-[calc(100vw-2rem)] rounded-2xl border border-black/[0.08] bg-white/95 p-1.5 shadow-[0_18px_48px_rgba(0,0,0,0.12)] backdrop-blur-xl dark:border-white/[0.1] dark:bg-[#161719]/95 dark:shadow-[0_20px_52px_rgba(0,0,0,0.55)] ${
                        align === 'right'
                            ? 'right-0 origin-top-right'
                            : 'left-0 origin-top-left'
                    } ${menuClassName} ${
                        closing ? 'animate-popover-out' : 'animate-popover-in'
                    }`}
                >
                    <div className="wabi-scroll max-h-60 space-y-0.5 overflow-y-auto">
                        {options.map((opt, idx) => {
                            const active = String(opt.value) === String(value);
                            const isKeyboardFocused = idx === focusedIndex;
                            return (
                                <button
                                    key={String(opt.value)}
                                    ref={(el) => {
                                        optionRefs.current[idx] = el;
                                    }}
                                    type="button"
                                    role="option"
                                    aria-selected={active}
                                    onClick={() => {
                                        onChange(String(opt.value));
                                        setOpen(false);
                                    }}
                                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                                        active || isKeyboardFocused
                                            ? 'bg-black/[0.05] font-medium text-[#191919] dark:bg-white/[0.08] dark:text-[#F4F4F2]'
                                            : 'text-zinc-600 hover:bg-black/[0.035] hover:text-zinc-900 dark:text-[#A1A1AA] dark:hover:bg-white/[0.05] dark:hover:text-[#F4F4F2]'
                                    }`}
                                >
                                    <span className="flex min-w-0 items-center gap-2">
                                        <span className="truncate">{opt.label}</span>
                                        {opt.badge && (
                                            <span className="shrink-0 rounded-full border border-black/[0.08] bg-black/[0.03] px-1.5 py-0.5 text-[9.5px] font-medium text-[#7D7D7D] dark:border-white/[0.12] dark:bg-white/[0.06] dark:text-[#A1A1AA]">
                                                {opt.badge}
                                            </span>
                                        )}
                                    </span>
                                    {active && (
                                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}
