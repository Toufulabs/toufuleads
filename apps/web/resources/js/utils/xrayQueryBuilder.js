const MANUAL_OPERATOR_PATTERN =
    /(?:\b(?:site:|inurl:|intitle:|filetype:|OR\b)|"wa\.me"|"gmail\.com")/i;

export function hasManualSearchOperators(rawQuery) {
    return MANUAL_OPERATOR_PATTERN.test(String(rawQuery || ''));
}
