<?php

namespace Tests\Unit;

use App\Services\WebsiteClassifier;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class WebsiteClassifierTest extends TestCase
{
    #[DataProvider('urlProvider')]
    public function test_it_classifies_business_urls(?string $url, string $expected): void
    {
        $this->assertSame($expected, WebsiteClassifier::classify($url));
    }

    /**
     * @return array<string, array{0: ?string, 1: string}>
     */
    public static function urlProvider(): array
    {
        return [
            'null value' => [null, WebsiteClassifier::TYPE_NONE],
            'empty string' => ['', WebsiteClassifier::TYPE_NONE],
            'whitespace only' => ['   ', WebsiteClassifier::TYPE_NONE],
            'instagram profile' => ['https://www.instagram.com/warungkopi/', WebsiteClassifier::TYPE_SOCIAL],
            'linktree page' => ['https://linktr.ee/restoranenak', WebsiteClassifier::TYPE_SOCIAL],
            'facebook page' => ['https://m.facebook.com/baksojuara', WebsiteClassifier::TYPE_SOCIAL],
            'whatsapp shortlink' => ['https://wa.me/6281234567890', WebsiteClassifier::TYPE_SOCIAL],
            'tiktok profile' => ['https://tiktok.com/@kafesantai', WebsiteClassifier::TYPE_SOCIAL],
            'bitly shortlink' => ['bit.ly/order-sekarang', WebsiteClassifier::TYPE_SOCIAL],
            'real https domain' => ['https://kliniksenyum.id', WebsiteClassifier::TYPE_REAL],
            'real domain without scheme' => ['www.baksomasragil.com/menu', WebsiteClassifier::TYPE_REAL],
        ];
    }
}
