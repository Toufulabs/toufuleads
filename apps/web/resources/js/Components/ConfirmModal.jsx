import { useEffect } from 'react';
import { X } from 'lucide-react';
import useAnimatedPresence from '../hooks/useAnimatedPresence';

export default function ConfirmModal({
    open,
    onClose,
    onConfirm,
    title,
    body = '',
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    tone = 'danger',
}) {
    const { mounted, closing } = useAnimatedPresence(open, 180);

    useEffect(() => {
        if (!open) return undefined;
        const onKeyDown = (event) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [open, onClose]);

    if (!mounted) return null;

    const confirmBtnClass =
        tone === 'danger'
            ? 'bg-rose-600 text-white hover:bg-rose-700 shadow-[0_8px_20px_rgba(225,29,72,0.22)]'
            : 'bg-[#191919] text-white hover:bg-[#262626] shadow-[0_8px_20px_rgba(0,0,0,0.14)] dark:bg-[#F4F4F2] dark:text-[#111214] dark:hover:bg-white';

    return (
        <div
            className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${
                closing ? 'pointer-events-none' : 'pointer-events-auto'
            }`}
        >
            <div
                className={`fixed inset-0 bg-zinc-950/20 dark:bg-black/60 backdrop-blur-[2px] ${
                    closing ? 'animate-backdrop-out' : 'animate-backdrop-in'
                }`}
                onClick={onClose}
            />

            <div
                className={`relative z-10 w-full max-w-[380px] rounded-[28px] border border-black/[0.06] bg-white p-6 shadow-[0_30px_90px_rgba(0,0,0,0.14)] dark:border-white/[0.1] dark:bg-[#18191C] dark:shadow-[0_30px_90px_rgba(0,0,0,0.65)] will-change-transform ${
                    closing ? 'animate-modal-out' : 'animate-modal-in'
                }`}
            >
                <div className="flex items-start justify-between gap-3">
                    <h3 className="font-serif text-[24px] leading-tight tracking-[-0.02em] text-[#191919] dark:text-[#F4F4F2]">
                        {title}
                    </h3>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={cancelLabel}
                        className="rounded-full p-1.5 text-[#8D8D8D] hover:bg-[#F4F5F4] hover:text-[#191919] dark:text-[#8E8E93] dark:hover:bg-white/[0.07] dark:hover:text-[#F4F4F2] transition-colors cursor-pointer"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {body && (
                    <p className="mt-2 text-xs leading-relaxed text-[#6B6B66] dark:text-[#A1A1AA]">{body}</p>
                )}

                <div className="mt-5 flex items-center justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="h-9 rounded-full px-4 text-xs font-medium text-[#6B6B66] hover:bg-[#F4F5F4] hover:text-[#191919] dark:text-[#A1A1AA] dark:hover:bg-white/[0.07] dark:hover:text-[#F4F4F2] transition-colors cursor-pointer"
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            onConfirm();
                            onClose();
                        }}
                        className={`h-9 rounded-full px-5 text-xs font-medium transition-all cursor-pointer ${confirmBtnClass}`}
                    >
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
