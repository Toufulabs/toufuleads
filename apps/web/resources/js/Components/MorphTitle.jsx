import { useState } from 'react';
import { TITLE_ICON_MAP } from '../config/icons';

const ICON_PATHS = TITLE_ICON_MAP;

/**
 * Compact editorial title with Wabi-style 3D spring swap on hover,
 * used on Dashboard, Campaigns, and Auth headers.
 */
export default function MorphTitle({ segments, className = '', as: Tag = 'h1' }) {
    const [hovered, setHovered] = useState(false);

    return (
        <Tag
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            className={`wabi-line inline-flex items-baseline font-serif cursor-default select-none ${className}`}
        >
            {segments.map((segment, index) => {
                const iconSrc = segment.icon ? ICON_PATHS[segment.icon] : null;
                if (!iconSrc) {
                    return (
                        <span key={index} className="whitespace-pre">
                            {segment.text}
                        </span>
                    );
                }

                return (
                    <span key={index} className={`ch ${hovered ? 'on' : ''}`}>
                        <i className="g">{segment.text}</i>
                        <i
                            className="o"
                            aria-hidden="true"
                            style={{ backgroundImage: `url("${iconSrc}")` }}
                        />
                    </span>
                );
            })}
        </Tag>
    );
}
