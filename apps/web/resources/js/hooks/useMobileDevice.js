import { useEffect, useState } from 'react';

const MOBILE_UA_REGEX = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i;

function computeIsMobileDevice() {
    if (typeof window === 'undefined') {
        return false;
    }

    const narrowViewport = window.matchMedia?.('(max-width: 1023px)')?.matches ?? window.innerWidth < 1024;
    const coarsePointer = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
    const mobileUa = typeof navigator !== 'undefined' && MOBILE_UA_REGEX.test(navigator.userAgent || '');

    return narrowViewport || (coarsePointer && mobileUa);
}

/**
 * Detects mobile/tablet browsers or narrow touch viewports (< 1024px) where
 * desktop Chrome extensions cannot run. SSR-safe via post-mount effect sync.
 */
export default function useMobileDevice() {
    const [isMobileDevice, setIsMobileDevice] = useState(false);

    useEffect(() => {
        const update = () => {
            setIsMobileDevice(computeIsMobileDevice());
        };

        update();

        const widthMq = window.matchMedia?.('(max-width: 1023px)');
        const pointerMq = window.matchMedia?.('(pointer: coarse)');

        widthMq?.addEventListener?.('change', update);
        pointerMq?.addEventListener?.('change', update);
        window.addEventListener('resize', update, { passive: true });

        return () => {
            widthMq?.removeEventListener?.('change', update);
            pointerMq?.removeEventListener?.('change', update);
            window.removeEventListener('resize', update);
        };
    }, []);

    return isMobileDevice;
}
