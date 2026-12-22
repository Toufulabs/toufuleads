import { useState } from 'react';
import { Link } from '@inertiajs/react';
import { useTheme } from '../i18n/ThemeContext';

const variantClasses = {
    compact: 'mgb--compact',
    sm: 'mgb--header',
    md: 'mgb--hero',
    lg: 'mgb--heroLarge',
};

function FrostLayer({ spotlight }) {
    const { isDark } = useTheme();
    return (
        <span
            aria-hidden="true"
            className="lg-frost"
            style={{
                background: `radial-gradient(circle at ${spotlight.x}% ${spotlight.y}%, rgba(255, 255, 255, ${
                    isDark ? '0.16' : '0.58'
                }) 0%, rgba(255, 255, 255, 0) 68%)`,
            }}
        />
    );
}

function GlassInner({ spotlight, children }) {
    return (
        <>
            <FrostLayer spotlight={spotlight} />
            <span className="mgb-label">
                {children}
                <span className="mgb-shine" aria-hidden="true" />
            </span>
            <span className="mgb-ring" aria-hidden="true" />
        </>
    );
}

export function LiquidGlassButton({
    size = 'md',
    className = '',
    children,
    onMouseMove,
    ...props
}) {
    const [spotlight, setSpotlight] = useState({ x: 50, y: 50 });

    const handleMouseMove = (event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / rect.width) * 100;
        const y = ((event.clientY - rect.top) / rect.height) * 100;
        setSpotlight({ x, y });
        if (onMouseMove) onMouseMove(event);
    };

    return (
        <div className={`mgb ${variantClasses[size] || variantClasses.md}`}>
            <button
                onMouseMove={handleMouseMove}
                className={`mgb-btn ${className}`}
                {...props}
            >
                <GlassInner spotlight={spotlight}>{children}</GlassInner>
            </button>
            <div className="mgb-shadow" aria-hidden="true">
                <span />
            </div>
        </div>
    );
}

export function LiquidGlassLink({
    href,
    size = 'md',
    external = false,
    className = '',
    children,
    onMouseMove,
    ...props
}) {
    const [spotlight, setSpotlight] = useState({ x: 50, y: 50 });

    const handleMouseMove = (event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / rect.width) * 100;
        const y = ((event.clientY - rect.top) / rect.height) * 100;
        setSpotlight({ x, y });
        if (onMouseMove) onMouseMove(event);
    };

    const variant = variantClasses[size] || variantClasses.md;

    if (external || href?.startsWith('#') || href?.startsWith('http')) {
        return (
            <div className={`mgb ${variant}`}>
                <a
                    href={href}
                    onMouseMove={handleMouseMove}
                    className={`mgb-btn ${className}`}
                    {...props}
                >
                    <GlassInner spotlight={spotlight}>{children}</GlassInner>
                </a>
                <div className="mgb-shadow" aria-hidden="true">
                    <span />
                </div>
            </div>
        );
    }

    return (
        <div className={`mgb ${variant}`}>
            <Link
                href={href}
                onMouseMove={handleMouseMove}
                className={`mgb-btn ${className}`}
                {...props}
            >
                <GlassInner spotlight={spotlight}>{children}</GlassInner>
            </Link>
            <div className="mgb-shadow" aria-hidden="true">
                <span />
            </div>
        </div>
    );
}
