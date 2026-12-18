<?php

namespace Tests\Unit;

use App\Services\PhoneNormalizer;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

class PhoneNormalizerTest extends TestCase
{
    #[DataProvider('phoneCasesProvider')]
    public function test_it_normalizes_indonesian_mobile_numbers(?string $input, ?string $expected): void
    {
        $this->assertSame($expected, PhoneNormalizer::normalize($input));
    }

    /**
     * @return array<string, array{0: ?string, 1: ?string}>
     */
    public static function phoneCasesProvider(): array
    {
        return [
            'local 08 with dashes' => ['0812-3456-7890', '6281234567890'],
            'leading 8 without zero' => ['812 3456 7890', '6281234567890'],
            'plus 628 with spaces and dashes' => ['+62 812-3456-7890', '6281234567890'],
            'plus 6208 hybrid format' => ['+62 0812-3456-7890', '6281234567890'],
            'clean 628 format' => ['62811223344', '62811223344'],
            'minimum valid length (10 digits)' => ['081234567', '6281234567'],
            'maximum valid length (15 digits)' => ['08123456789012', '628123456789012'],
            'too short (9 digits)' => ['08123456', null],
            'too long (16 digits)' => ['081234567890123', null],
            'jakarta landline 021' => ['(021) 555-1234', null],
            'jakarta landline +62 21' => ['+62 21 555 1234', null],
            'foreign number' => ['+1 (415) 555-0100', null],
            'empty string' => ['', null],
            'non-digit characters only' => ['--- ()', null],
            'null input' => [null, null],
        ];
    }
}
