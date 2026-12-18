<?php

namespace App\Services;

class PhoneNormalizer
{
    /**
     * Normalize an Indonesian mobile phone number to WhatsApp-ready `628...` digits.
     *
     * Returns null for landlines, empty inputs, or invalid mobile lengths (valid: 10–15 digits).
     */
    public static function normalize(?string $raw): ?string
    {
        if ($raw === null) {
            return null;
        }

        $digits = preg_replace('/\D+/', '', $raw);

        if ($digits === null || $digits === '') {
            return null;
        }

        if (str_starts_with($digits, '6208')) {
            $normalized = '62'.substr($digits, 3);
        } elseif (str_starts_with($digits, '08')) {
            $normalized = '62'.substr($digits, 1);
        } elseif (str_starts_with($digits, '8')) {
            $normalized = '62'.$digits;
        } elseif (str_starts_with($digits, '628')) {
            $normalized = $digits;
        } else {
            return null;
        }

        if (! preg_match('/^628\d{7,12}$/', $normalized)) {
            return null;
        }

        return $normalized;
    }
}
