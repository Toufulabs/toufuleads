import { useEffect, useMemo, useRef } from 'react';
import { HERO_ICONS } from '../config/icons';

const DEFAULT_ICON_POOL = HERO_ICONS;

function randBetween(min, max) {
    return min + Math.random() * (max - min);
}

/**
 * Wabi.ai-accurate per-character pointer-proximity 3D spring swap headline.
 *
 * Uses explicit `.ln` (`white-space: nowrap`) lines and `width: max-content`
 * so expanding characters never trigger line-break wrapping or layout glitches.
 */
export default function MorphHeadline({
    text,
    lines = null,
    icons = DEFAULT_ICON_POOL,
    entrancePhrase = null,
    className = '',
    as: Tag = 'h1',
}) {
    const rootRef = useRef(null);

    const parsedLines = useMemo(() => {
        const rawLines = Array.isArray(lines) && lines.length > 0 ? lines : [String(text || '')];
        return rawLines.map((line) => line.split(/(\s+)/));
    }, [text, lines]);

    const fullText = useMemo(
        () => (Array.isArray(lines) && lines.length > 0 ? lines.join(' ') : String(text || '')),
        [text, lines],
    );

    useEffect(() => {
        const el = rootRef.current;
        if (!el) return undefined;

        const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        const canHover = window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches ?? true;
        if (prefersReduced) return undefined;

        // Preload icon pool
        icons.forEach((src) => {
            const img = new Image();
            img.src = src;
        });

        const charNodes = Array.from(el.querySelectorAll('.ch'));
        if (charNodes.length === 0) return undefined;

        const charState = charNodes.map((node, index) => ({
            node,
            index,
            char: node.dataset.char || '',
            on: false,
            outAt: 0,
            lockAuto: false,
            icon: null,
            iconEl: null,
            removeTimer: null,
            w0: 0,
            wOn: 0,
        }));

        const seenIcons = new Map();
        let turnCounter = 0;

        const pickIcon = () => {
            const activeIcons = new Set(charState.filter((c) => c.on && c.icon).map((c) => c.icon));
            const candidates = icons.filter((src) => !activeIcons.has(src));
            const pool = candidates.length > 0 ? candidates : icons;

            let chosen = pool[0];
            let oldestTurn = Infinity;
            for (const src of pool) {
                const last = seenIcons.get(src) ?? -1;
                if (last < oldestTurn) {
                    oldestTurn = last;
                    chosen = src;
                }
            }
            turnCounter += 1;
            seenIcons.set(chosen, turnCounter);
            return chosen;
        };

        const measureAndFit = () => {
            // Reset fontSize & char widths to natural CSS values first
            el.style.fontSize = '';
            charState.forEach((item) => {
                item.node.style.width = '';
                item.node.style.removeProperty('--w');
                item.node.style.removeProperty('--wOn');
            });

            // Auto-fit font size so explicit `.ln` lines stay unbroken inside container
            const parent = el.parentElement;
            if (parent) {
                const availWidth = Math.max(240, parent.clientWidth - 16);
                const lineEls = Array.from(el.querySelectorAll('.ln'));
                const widestLine = lineEls.reduce(
                    (max, ln) => Math.max(max, ln.getBoundingClientRect().width),
                    0,
                );
                if (widestLine > availWidth && widestLine > 0) {
                    const currentFs = parseFloat(window.getComputedStyle(el).fontSize) || 48;
                    const fittedFs = Math.max(20, currentFs * (availWidth / widestLine) * 0.98);
                    el.style.fontSize = `${fittedFs.toFixed(2)}px`;
                }
            }

            const computed = window.getComputedStyle(el);
            const fontSize = parseFloat(computed.fontSize) || 48;
            const tilePx = 0.78 * fontSize;

            // Measure every character's exact width at the fitted font size
            charState.forEach((item) => {
                const measured = item.node.getBoundingClientRect().width;
                item.w0 = Math.max(1, measured);
                item.wOn = Math.max(item.w0, tilePx * 1.02);
            });

            // Apply measured widths after all reads to avoid layout thrashing
            charState.forEach((item) => {
                item.node.style.setProperty('--w', `${item.w0.toFixed(2)}px`);
                item.node.style.setProperty('--wOn', `${item.wOn.toFixed(2)}px`);
            });
        };

        let cancelled = false;
        const initAfterFonts = async () => {
            try {
                await document.fonts.ready;
            } catch {
                // Ignore font readiness errors
            }
            if (!cancelled) {
                measureAndFit();
            }
        };

        measureAndFit();
        initAfterFonts();

        const activate = (item, lockWidth = false) => {
            if (item.on) return;
            if (item.removeTimer) {
                clearTimeout(item.removeTimer);
                item.removeTimer = null;
            }

            if (!item.iconEl) {
                const iconEl = document.createElement('i');
                iconEl.className = 'o';
                item.node.appendChild(iconEl);
                item.iconEl = iconEl;
            }

            const src = pickIcon();
            item.icon = src;
            item.iconEl.style.backgroundImage = `url("${src}")`;
            item.iconEl.style.setProperty('--r', `${randBetween(-9, 9).toFixed(1)}deg`);
            item.iconEl.style.setProperty('--r0', `${randBetween(-40, 40).toFixed(1)}deg`);
            item.iconEl.style.setProperty('--rx', `${randBetween(38, 74).toFixed(1)}deg`);
            item.iconEl.style.setProperty('--rise', `${randBetween(0.16, 0.42).toFixed(2)}em`);

            item.node.style.setProperty(
                '--wOn',
                `${(lockWidth ? item.w0 : item.wOn).toFixed(2)}px`,
            );

            void item.iconEl.offsetWidth;
            item.on = true;
            item.outAt = 0;
            item.node.classList.add('on');
        };

        const deactivate = (item) => {
            if (!item.on) return;
            item.on = false;
            item.outAt = 0;
            item.node.classList.remove('on');

            item.removeTimer = setTimeout(() => {
                if (!item.on && item.iconEl && item.iconEl.parentNode) {
                    item.iconEl.parentNode.removeChild(item.iconEl);
                    item.iconEl = null;
                    item.icon = null;
                }
            }, 420);
        };

        let pointerX = -9999;
        let pointerY = -9999;
        let pointerActive = false;
        let rafId = 0;
        let leaveTimer = null;

        const tick = () => {
            rafId = 0;
            const now = performance.now();
            const fontSize = parseFloat(window.getComputedStyle(el).fontSize) || 48;
            const radius = 48 * (fontSize / 64);
            const keepRadius = radius * 1.22;

            const rect = el.getBoundingClientRect();
            const pad = radius * 1.6;
            const insideBox =
                pointerActive &&
                pointerX >= rect.left - pad &&
                pointerX <= rect.right + pad &&
                pointerY >= rect.top - pad &&
                pointerY <= rect.bottom + pad;

            // Batch rect reads before mutating classes to keep 60fps smooth
            const rects = insideBox
                ? charState.map((item) => item.node.getBoundingClientRect())
                : null;

            let anyStillOn = false;

            for (let i = 0; i < charState.length; i += 1) {
                const item = charState[i];
                if (item.lockAuto) continue;

                if (insideBox && rects) {
                    const cRect = rects[i];
                    const cx = cRect.left + cRect.width / 2;
                    const cy = cRect.top + cRect.height / 2;
                    const dist = Math.hypot(cx - pointerX, cy - pointerY);

                    if (dist < radius || (item.on && dist < keepRadius)) {
                        item.outAt = 0;
                        activate(item, false);
                        anyStillOn = true;
                        continue;
                    }
                }

                if (item.on) {
                    if (!item.outAt) {
                        item.outAt = now;
                    }
                    if (now - item.outAt > 380) {
                        deactivate(item);
                    } else {
                        anyStillOn = true;
                    }
                }
            }

            if (anyStillOn || insideBox) {
                rafId = requestAnimationFrame(tick);
            }
        };

        const scheduleTick = () => {
            if (!rafId) {
                rafId = requestAnimationFrame(tick);
            }
        };

        const onPointerMove = (event) => {
            pointerX = event.clientX;
            pointerY = event.clientY;
            pointerActive = true;
            if (leaveTimer) {
                clearTimeout(leaveTimer);
                leaveTimer = null;
            }
            scheduleTick();
        };

        const onPointerLeave = () => {
            pointerActive = false;
            if (leaveTimer) clearTimeout(leaveTimer);
            leaveTimer = setTimeout(() => {
                charState.forEach((item) => {
                    if (!item.lockAuto) deactivate(item);
                });
            }, 220);
        };

        if (canHover) {
            window.addEventListener('pointermove', onPointerMove, { passive: true });
            document.addEventListener('mouseleave', onPointerLeave);
            window.addEventListener('blur', onPointerLeave);
        }
        window.addEventListener('resize', measureAndFit, { passive: true });

        // Entrance autoplay wave (width locked so hero stays rock-steady)
        const autoTimers = [];
        if (entrancePhrase) {
            const fullLower = fullText.toLowerCase();
            const phraseLower = entrancePhrase.toLowerCase();
            const startCharIdx = fullLower.indexOf(phraseLower);

            if (startCharIdx !== -1) {
                let nonSpaceCounter = 0;
                const candidateIndices = [];
                for (let i = 0; i < fullLower.length; i += 1) {
                    if (!/\s/.test(fullLower[i])) {
                        if (i >= startCharIdx && i < startCharIdx + phraseLower.length) {
                            candidateIndices.push(nonSpaceCounter);
                        }
                        nonSpaceCounter += 1;
                    }
                }

                const picked = [];
                for (const idx of candidateIndices) {
                    if (picked.length === 0 || idx - picked[picked.length - 1] >= 2) {
                        if (idx % 2 === 1 || picked.length < 2) {
                            picked.push(idx);
                        }
                    }
                    if (picked.length >= 5) break;
                }

                const startTimer = setTimeout(() => {
                    picked.forEach((charIdx, step) => {
                        const item = charState[charIdx];
                        if (!item) return;
                        const t1 = setTimeout(() => {
                            item.lockAuto = true;
                            activate(item, true);
                            const t2 = setTimeout(() => {
                                item.lockAuto = false;
                                deactivate(item);
                            }, 460);
                            autoTimers.push(t2);
                        }, step * 75);
                        autoTimers.push(t1);
                    });
                }, 1350);
                autoTimers.push(startTimer);
            }
        }

        return () => {
            cancelled = true;
            if (rafId) cancelAnimationFrame(rafId);
            if (leaveTimer) clearTimeout(leaveTimer);
            autoTimers.forEach(clearTimeout);
            if (canHover) {
                window.removeEventListener('pointermove', onPointerMove);
                document.removeEventListener('mouseleave', onPointerLeave);
                window.removeEventListener('blur', onPointerLeave);
            }
            window.removeEventListener('resize', measureAndFit);
            charState.forEach((item) => {
                if (item.removeTimer) clearTimeout(item.removeTimer);
            });
        };
    }, [fullText, icons, entrancePhrase]);

    return (
        <Tag
            key={fullText}
            ref={rootRef}
            className={`wabi-line cursor-default select-none ${className}`}
        >
            {parsedLines.map((tokens, lineIdx) => (
                <span key={lineIdx} className="ln">
                    {tokens.map((token, wIdx) => {
                        if (/^\s+$/.test(token)) {
                            return token;
                        }
                        return (
                            <span key={wIdx} className="w">
                                {Array.from(token).map((ch, cIdx) => (
                                    <span key={cIdx} className="ch" data-char={ch}>
                                        <i className="g">{ch}</i>
                                    </span>
                                ))}
                            </span>
                        );
                    })}
                </span>
            ))}
        </Tag>
    );
}
