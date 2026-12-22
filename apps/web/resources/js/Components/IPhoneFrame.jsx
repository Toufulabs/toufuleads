/**
 * Realistic portrait iPhone hardware frame with side buttons,
 * sculpted Dynamic Island + camera lens, and iOS status bar.
 */
export default function IPhoneFrame({
    children,
    className = '',
    screenClassName = 'bg-white dark:bg-[#18191C]',
    time = '9:41',
}) {
    return (
        <div
            className={`relative select-none rounded-[46px] bg-gradient-to-b from-[#ECECEF] via-[#F7F7F9] to-[#E2E2E6] p-[3px] shadow-[0_28px_70px_rgba(0,0,0,0.11),0_4px_16px_rgba(0,0,0,0.05)] dark:from-[#2C2E33] dark:via-[#222428] dark:to-[#18191D] dark:shadow-[0_28px_70px_rgba(0,0,0,0.55),0_4px_16px_rgba(0,0,0,0.3)] ${className}`}
        >
            {/* Side hardware buttons */}
            <span
                aria-hidden="true"
                className="absolute -left-[2.5px] top-[96px] h-[22px] w-[2.5px] rounded-l-sm bg-[#D4D4D8] dark:bg-[#3A3D44]"
            />
            <span
                aria-hidden="true"
                className="absolute -left-[2.5px] top-[132px] h-[42px] w-[2.5px] rounded-l-sm bg-[#D4D4D8] dark:bg-[#3A3D44]"
            />
            <span
                aria-hidden="true"
                className="absolute -left-[2.5px] top-[184px] h-[42px] w-[2.5px] rounded-l-sm bg-[#D4D4D8] dark:bg-[#3A3D44]"
            />
            <span
                aria-hidden="true"
                className="absolute -right-[2.5px] top-[148px] h-[58px] w-[2.5px] rounded-r-sm bg-[#D4D4D8] dark:bg-[#3A3D44]"
            />

            {/* Inner glass bezel */}
            <div className="h-full w-full rounded-[43px] bg-white/90 p-[8px] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.07)] dark:bg-[#141518] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]">
                {/* Screen viewport */}
                <div
                    className={`relative flex h-full w-full flex-col overflow-hidden rounded-[36px] border border-black/[0.06] dark:border-white/[0.08] ${screenClassName}`}
                >
                    {/* iOS Status Bar + Dynamic Island */}
                    <div className="relative z-20 flex h-11 shrink-0 items-center justify-between px-6 pt-1 text-[11px] font-semibold tracking-tight text-[#191919] dark:text-[#F4F4F2]">
                        <span>{time}</span>

                        {/* Dynamic Island */}
                        <div
                            aria-hidden="true"
                            className="absolute left-1/2 top-2.5 flex h-[23px] w-[84px] -translate-x-1/2 items-center justify-end rounded-full bg-[#121214] px-2 shadow-[inset_0_1px_1px_rgba(255,255,255,0.12)]"
                        >
                            <span className="h-2.5 w-2.5 rounded-full bg-[#1F2430] ring-1 ring-white/10">
                                <span className="block h-1 w-1 translate-x-0.5 translate-y-0.5 rounded-full bg-[#3B82F6]/45" />
                            </span>
                        </div>

                        {/* Signal / Wi-Fi / Battery */}
                        <div className="flex items-center gap-1.5">
                            <span className="flex items-end gap-[1.5px]">
                                <span className="h-1 w-[2px] rounded-full bg-[#191919] dark:bg-[#F4F4F2]" />
                                <span className="h-1.5 w-[2px] rounded-full bg-[#191919] dark:bg-[#F4F4F2]" />
                                <span className="h-2 w-[2px] rounded-full bg-[#191919] dark:bg-[#F4F4F2]" />
                                <span className="h-2.5 w-[2px] rounded-full bg-[#191919] dark:bg-[#F4F4F2]" />
                            </span>
                            <span className="inline-flex h-2.5 w-5 items-center rounded-[3px] border border-[#191919]/75 p-[1px] dark:border-[#F4F4F2]/75">
                                <span className="h-full w-3.5 rounded-[1.5px] bg-[#191919] dark:bg-[#F4F4F2]" />
                            </span>
                        </div>
                    </div>

                    {/* Screen body */}
                    <div className="relative flex-1 overflow-hidden">{children}</div>
                </div>
            </div>
        </div>
    );
}
