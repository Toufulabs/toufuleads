import { useEffect, useState } from 'react';

/**
 * Keep an animated overlay/popover mounted long enough for both
 * double-rAF enter transitions and smooth exit transitions to complete.
 */
export default function useAnimatedPresence(open, durationMs = 260) {
    const [mounted, setMounted] = useState(Boolean(open));
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        if (open) {
            setMounted(true);
            return undefined;
        }

        setVisible(false);
        const timer = setTimeout(() => setMounted(false), durationMs);
        return () => clearTimeout(timer);
    }, [open, durationMs]);

    useEffect(() => {
        if (!mounted || !open) return undefined;

        let raf2 = 0;
        const raf1 = requestAnimationFrame(() => {
            raf2 = requestAnimationFrame(() => {
                setVisible(true);
            });
        });

        return () => {
            cancelAnimationFrame(raf1);
            cancelAnimationFrame(raf2);
        };
    }, [mounted, open]);

    return {
        mounted,
        visible,
        closing: mounted && !open,
    };
}
