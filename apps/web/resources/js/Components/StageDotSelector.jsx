export const LEAD_STAGES = [
    {
        value: 'cold',
        label: 'Cold',
        dotClass: 'bg-zinc-400',
        activeClass: 'bg-zinc-100 text-zinc-900 border-zinc-300',
    },
    {
        value: 'warm',
        label: 'Warm',
        dotClass: 'bg-amber-500',
        activeClass: 'bg-amber-50/80 text-zinc-900 border-amber-300/80',
    },
    {
        value: 'hot',
        label: 'Hot',
        dotClass: 'bg-rose-500',
        activeClass: 'bg-rose-50/80 text-zinc-900 border-rose-300/80',
    },
];

export default function StageDotSelector({ value, onChange, disabled = false, compact = false }) {
    return (
        <div
            className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white p-0.5"
            onClick={(e) => e.stopPropagation()}
        >
            {LEAD_STAGES.map((stage) => {
                const isSelected = value === stage.value;
                return (
                    <button
                        key={stage.value}
                        type="button"
                        disabled={disabled}
                        onClick={() => onChange(stage.value)}
                        title={stage.label}
                        className={`inline-flex items-center gap-1.5 rounded-full border transition-all duration-150 cursor-pointer ${
                            compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
                        } ${
                            isSelected
                                ? `${stage.activeClass} font-medium`
                                : 'border-transparent text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50'
                        }`}
                    >
                        <span className={`h-1.5 w-1.5 rounded-full ${stage.dotClass}`} />
                        <span>{stage.label}</span>
                    </button>
                );
            })}
        </div>
    );
}
