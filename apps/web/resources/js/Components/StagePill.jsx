import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

export const STAGE_CONFIG = {
    cold: {
        value: 'cold',
        label: 'Cold',
        dotClass: 'bg-zinc-400',
        pillClass: 'border-black/[0.08] bg-white text-zinc-700 hover:border-black/20',
    },
    warm: {
        value: 'warm',
        label: 'Warm',
        dotClass: 'bg-amber-500',
        pillClass: 'border-amber-200/90 bg-amber-50/75 text-amber-900 hover:border-amber-300',
    },
    hot: {
        value: 'hot',
        label: 'Hot',
        dotClass: 'bg-rose-500',
        pillClass: 'border-rose-200/90 bg-rose-50/75 text-rose-900 hover:border-rose-300',
    },
};

const OPTIONS = [STAGE_CONFIG.cold, STAGE_CONFIG.warm, STAGE_CONFIG.hot];

export default function StagePill({ value, onChange }) {
    const [open, setOpen] = useState(false);
    const rootRef = useRef(null);
    const current = STAGE_CONFIG[value] || STAGE_CONFIG.cold;

    useEffect(() => {
        if (!open) return undefined;
        const onDown = (e) => {
            if (rootRef.current && !rootRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        const onKey = (e) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    return (
        <div
            ref={rootRef}
            className="relative inline-block"
            onClick={(e) => e.stopPropagation()}
        >
            <button
                type="button"
                onClick={() => setOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all duration-150 cursor-pointer shadow-[0_1px_4px_rgba(0,0,0,0.03)] ${current.pillClass}`}
            >
                <span className={`h-1.5 w-1.5 rounded-full ${current.dotClass}`} />
                <span>{current.label}</span>
                <ChevronDown className="h-3 w-3 opacity-45" />
            </button>

            {open && (
                <div className="absolute right-0 top-full z-10 mt-1.5 w-28 rounded-2xl border border-black/[0.08] bg-white p-1 shadow-[0_14px_34px_rgba(0,0,0,0.09)]">
                    {OPTIONS.map((opt) => (
                        <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                                setOpen(false);
                                if (opt.value !== value) {
                                    onChange(opt.value);
                                }
                            }}
                            className={`flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                                opt.value === value
                                    ? 'bg-zinc-100 font-medium text-[#191919]'
                                    : 'text-zinc-600 hover:bg-zinc-50 hover:text-[#191919]'
                            }`}
                        >
                            <span className={`h-1.5 w-1.5 rounded-full ${opt.dotClass}`} />
                            <span>{opt.label}</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
