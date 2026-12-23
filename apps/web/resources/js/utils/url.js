/**
 * Sanitize external URLs rendered into anchor href attributes.
 * Accepts http/https URLs or bare domain strings (normalized to https://)
 * and rejects dangerous schemes such as javascript:, data:, or vbscript:.
 */
export function normalizeExternalUrl(value) {
    if (value === null || value === undefined) {
        return null;
    }

    const text = String(value).trim();
    if (text === '') {
        return null;
    }

    if (/^https?:\/\//i.test(text)) {
        return text;
    }

    if (/^[\w.-]+\.[a-z]{2,}(?:[/:?#].*)?$/i.test(text)) {
        return `https://${text}`;
    }

    return null;
}
