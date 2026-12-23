<?php

namespace App\Services;

class WebsiteClassifier
{
    public const TYPE_NONE = 'none';

    public const TYPE_SOCIAL = 'social';

    public const TYPE_REAL = 'real';

    /**
     * Domains considered social/link-in-bio/messaging profiles rather than a standalone website.
     *
     * @var list<string>
     */
    private const SOCIAL_HOSTS = [
        'instagram.com',
        'facebook.com',
        'fb.com',
        'fb.me',
        'linktr.ee',
        'bio.link',
        'beacons.ai',
        'tiktok.com',
        'wa.me',
        'api.whatsapp.com',
        'chat.whatsapp.com',
        'taplink.cc',
        'milkshake.app',
        'carrd.co',
        'lynk.id',
        's.id',
        'bit.ly',
        'sites.google.com',
    ];

    /**
     * Classify a business URL into 'none', 'social', or 'real'.
     */
    public static function classify(?string $url): string
    {
        if ($url === null) {
            return self::TYPE_NONE;
        }

        $trimmed = trim($url);
        if ($trimmed === '') {
            return self::TYPE_NONE;
        }

        if (preg_match('/^[a-z][a-z0-9+\-.]*:/i', $trimmed) && ! preg_match('/^https?:\/\//i', $trimmed)) {
            return self::TYPE_NONE;
        }

        $candidate = preg_match('/^https?:\/\//i', $trimmed) ? $trimmed : 'https://'.$trimmed;
        $host = parse_url($candidate, PHP_URL_HOST);

        if (! is_string($host) || $host === '') {
            return self::TYPE_NONE;
        }

        $normalizedHost = strtolower(preg_replace('/^www\./i', '', $host));

        foreach (self::SOCIAL_HOSTS as $socialHost) {
            if ($normalizedHost === $socialHost || str_ends_with($normalizedHost, '.'.$socialHost)) {
                return self::TYPE_SOCIAL;
            }
        }

        return self::TYPE_REAL;
    }
}
