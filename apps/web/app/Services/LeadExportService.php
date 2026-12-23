<?php

namespace App\Services;

use App\Models\Lead;
use App\Models\User;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\File;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Cell\Hyperlink;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class LeadExportService
{
    public const FORMATS = ['csv', 'xlsx', 'pdf', 'json'];

    private const PDF_ROW_LIMIT = 500;

    /**
     * @var list<string>
     */
    private const HEADERS = [
        'ID',
        'Place ID',
        'Name',
        'Category',
        'Address',
        'Phone Raw',
        'WhatsApp',
        'Website',
        'Website Type',
        'Google Maps URL',
        'Rating',
        'Reviews',
        'Stage',
        'Campaign',
        'Last Contacted',
        'Next Follow Up',
        'Notes',
        'Scraped At',
        'Email',
        'Platform / Handle',
        'Source URL',
        'Source Type',
        'Brand / Org',
    ];

    /**
     * Export leads matching the user's filters in the requested format.
     *
     * @param  array<string, mixed>  $filters
     */
    public function download(
        User $user,
        array $filters,
        string $format = 'csv',
        string $locale = 'id',
    ): Response {
        $normalizedFormat = in_array($format, self::FORMATS, true) ? $format : 'csv';
        $normalizedLocale = $locale === 'en' ? 'en' : 'id';

        $query = LeadFilterQuery::applySort(
            LeadFilterQuery::forUser($user, $filters)->with('campaign:id,name'),
            (string) ($filters['sort'] ?? 'newest'),
        );

        $date = now()->format('Y-m-d');
        $baseName = 'toufuleads-leads-'.$date;

        return match ($normalizedFormat) {
            'xlsx' => $this->streamXlsx($query, $baseName.'.xlsx'),
            'pdf' => $this->streamPdf($user, $filters, $query, $baseName.'.pdf', $normalizedLocale),
            'json' => $this->streamJson($user, $filters, $query, $baseName.'.json'),
            default => $this->streamCsv($query, $baseName.'.csv'),
        };
    }

    /**
     * Stream UTF-8 BOM CSV output.
     */
    private function streamCsv(Builder $query, string $filename): StreamedResponse
    {
        return response()->streamDownload(function () use ($query): void {
            $handle = fopen('php://output', 'w');
            if ($handle === false) {
                return;
            }

            fwrite($handle, "\xEF\xBB\xBF");
            fputcsv($handle, self::HEADERS);

            $query->chunk(200, function ($leads) use ($handle): void {
                foreach ($leads as $lead) {
                    $csvRow = array_map(
                        fn ($val) => is_string($val) ? $this->neutralizeFormulaCell($val) : $val,
                        $this->rowValues($lead)
                    );
                    fputcsv($handle, $csvRow);
                }
            });

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Stream styled XLSX workbook with clickable WhatsApp, Website, and Maps hyperlinks.
     */
    private function streamXlsx(Builder $query, string $filename): StreamedResponse
    {
        return response()->streamDownload(function () use ($query): void {
            $spreadsheet = new Spreadsheet();
            $sheet = $spreadsheet->getActiveSheet();
            $sheet->setTitle('ToufuLeads');

            $colCount = count(self::HEADERS);
            $lastCol = Coordinate::stringFromColumnIndex($colCount);

            foreach (self::HEADERS as $index => $header) {
                $col = Coordinate::stringFromColumnIndex($index + 1);
                $sheet->setCellValue($col.'1', $header);
            }

            $sheet->getStyle("A1:{$lastCol}1")->applyFromArray([
                'font' => [
                    'name' => 'Inter',
                    'bold' => true,
                    'size' => 10,
                    'color' => ['rgb' => '191919'],
                ],
                'fill' => [
                    'fillType' => Fill::FILL_SOLID,
                    'startColor' => ['rgb' => 'F4F4F5'],
                ],
                'borders' => [
                    'bottom' => [
                        'borderStyle' => Border::BORDER_THIN,
                        'color' => ['rgb' => 'D4D4D8'],
                    ],
                ],
                'alignment' => [
                    'vertical' => Alignment::VERTICAL_CENTER,
                ],
            ]);
            $sheet->getRowDimension(1)->setRowHeight(24);

            $rowNum = 2;
            $query->chunk(200, function ($leads) use ($sheet, &$rowNum): void {
                foreach ($leads as $lead) {
                    $values = $this->rowValues($lead);
                    foreach ($values as $colIdx => $val) {
                        $col = Coordinate::stringFromColumnIndex($colIdx + 1);
                        $cellCoord = $col.$rowNum;
                        if (is_int($val) || is_float($val)) {
                            $sheet->setCellValue($cellCoord, $val);
                        } else {
                            $safeText = $val === null ? '' : $this->neutralizeFormulaCell((string) $val);
                            $sheet->setCellValueExplicit($cellCoord, $safeText, DataType::TYPE_STRING);
                        }
                    }

                    // Clickable WhatsApp link on column G (WhatsApp 628)
                    $waUrl = self::whatsappUrl($lead->phone_wa);
                    if ($waUrl !== null) {
                        $sheet->getCell("G{$rowNum}")->setHyperlink(new Hyperlink($waUrl, 'Chat WhatsApp'));
                        $sheet->getStyle("G{$rowNum}")->getFont()->getColor()->setRGB('047857');
                        $sheet->getStyle("G{$rowNum}")->getFont()->setUnderline(true);
                    }

                    // Clickable Website link on column H
                    $websiteUrl = self::safeExternalUrl($lead->website);
                    if ($websiteUrl !== null) {
                        $sheet->getCell("H{$rowNum}")->setHyperlink(new Hyperlink($websiteUrl, 'Open Website'));
                        $sheet->getStyle("H{$rowNum}")->getFont()->getColor()->setRGB('27272A');
                        $sheet->getStyle("H{$rowNum}")->getFont()->setUnderline(true);
                    }

                    // Clickable Google Maps link on column J
                    $mapsUrl = self::safeExternalUrl($lead->google_maps_url);
                    if ($mapsUrl !== null) {
                        $sheet->getCell("J{$rowNum}")->setHyperlink(new Hyperlink($mapsUrl, 'Open Google Maps'));
                        $sheet->getStyle("J{$rowNum}")->getFont()->getColor()->setRGB('27272A');
                        $sheet->getStyle("J{$rowNum}")->getFont()->setUnderline(true);
                    }

                    // Clickable Source URL on column U
                    $sourceUrl = self::safeExternalUrl(self::metaSourceUrl($lead));
                    if ($sourceUrl !== null) {
                        $sheet->getCell("U{$rowNum}")->setHyperlink(new Hyperlink($sourceUrl, 'Open Source'));
                        $sheet->getStyle("U{$rowNum}")->getFont()->getColor()->setRGB('27272A');
                        $sheet->getStyle("U{$rowNum}")->getFont()->setUnderline(true);
                    }

                    $sheet->getStyle("A{$rowNum}:W{$rowNum}")->applyFromArray([
                        'font' => [
                            'name' => 'Inter',
                            'size' => 10,
                            'color' => ['rgb' => '191919'],
                        ],
                        'borders' => [
                            'bottom' => [
                                'borderStyle' => Border::BORDER_HAIR,
                                'color' => ['rgb' => 'E4E4E7'],
                            ],
                        ],
                        'alignment' => [
                            'vertical' => Alignment::VERTICAL_CENTER,
                        ],
                    ]);

                    if ($lead->rating !== null) {
                        $sheet->getStyle("K{$rowNum}")->getNumberFormat()->setFormatCode('0.0');
                    }
                    if ($lead->reviews_count !== null) {
                        $sheet->getStyle("L{$rowNum}")->getNumberFormat()->setFormatCode('#,##0');
                    }

                    $rowNum++;
                }
            });

            $sheet->freezePane('A2');
            $sheet->setAutoFilter("A1:{$lastCol}1");

            $widths = [
                'A' => 8,
                'B' => 24,
                'C' => 30,
                'D' => 22,
                'E' => 38,
                'F' => 18,
                'G' => 18,
                'H' => 28,
                'I' => 14,
                'J' => 34,
                'K' => 10,
                'L' => 10,
                'M' => 10,
                'N' => 24,
                'O' => 20,
                'P' => 20,
                'Q' => 30,
                'R' => 20,
                'S' => 26,
                'T' => 24,
                'U' => 36,
                'V' => 16,
                'W' => 24,
            ];
            foreach ($widths as $col => $width) {
                $sheet->getColumnDimension($col)->setWidth($width);
            }

            $writer = new Xlsx($spreadsheet);
            $writer->save('php://output');
            $spreadsheet->disconnectWorksheets();
        }, $filename, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        ]);
    }

    /**
     * Render editorial branded PDF report with web fonts, logo, and clickable hyperlinks.
     *
     * @param  array<string, mixed>  $filters
     */
    private function streamPdf(
        User $user,
        array $filters,
        Builder $query,
        string $filename,
        string $locale,
    ): Response {
        File::ensureDirectoryExists(storage_path('fonts'));

        $totalMatching = (clone $query)->count();
        $leads = (clone $query)->limit(self::PDF_ROW_LIMIT)->get();
        $truncated = $totalMatching > self::PDF_ROW_LIMIT;

        $databaseNames = $this->resolveSelectedDatabaseNames($user, $filters);

        $logoPath = public_path('images/brand/toufuleads-horizontal.png');
        $logoDataUri = is_file($logoPath)
            ? 'data:image/png;base64,'.base64_encode((string) file_get_contents($logoPath))
            : null;

        $fontBase = str_replace('\\', '/', resource_path('fonts'));

        $stats = [
            'total' => $leads->count(),
            'totalMatching' => $totalMatching,
            'wa' => $leads->whereNotNull('phone_wa')->count(),
            'email' => $leads->filter(fn (Lead $l) => self::metaEmail($l) !== null)->count(),
            'cold' => $leads->where('status', 'cold')->count(),
            'warm' => $leads->where('status', 'warm')->count(),
            'hot' => $leads->where('status', 'hot')->count(),
        ];

        $hasRatings = $leads->contains(fn (Lead $l) => $l->rating !== null);

        $pdf = Pdf::loadView('exports.leads-pdf', [
            'leads' => $leads,
            'stats' => $stats,
            'hasRatings' => $hasRatings,
            'truncated' => $truncated,
            'pdfLimit' => self::PDF_ROW_LIMIT,
            'databaseNames' => $databaseNames,
            'logoDataUri' => $logoDataUri,
            'fontBase' => $fontBase,
            'locale' => $locale,
            'generatedAt' => now()->format('d M Y, H:i'),
            'filters' => $filters,
        ])
            ->setPaper('a4', 'landscape')
            ->setOption([
                'chroot' => base_path(),
                'fontDir' => storage_path('fonts'),
                'fontCache' => storage_path('fonts'),
                'isHtml5ParserEnabled' => true,
                'isRemoteEnabled' => false,
                'defaultFont' => 'Inter',
            ]);

        return $pdf->download($filename);
    }

    /**
     * Stream clean JSON payload of filtered leads.
     *
     * @param  array<string, mixed>  $filters
     */
    private function streamJson(
        User $user,
        array $filters,
        Builder $query,
        string $filename,
    ): StreamedResponse {
        $databaseNames = $this->resolveSelectedDatabaseNames($user, $filters);

        return response()->streamDownload(function () use ($query, $databaseNames): void {
            $exportedAt = json_encode(now()->toIso8601String(), JSON_UNESCAPED_SLASHES);
            $databasesJson = json_encode($databaseNames, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);

            echo "{\n";
            echo "  \"exported_at\": {$exportedAt},\n";
            echo "  \"databases\": {$databasesJson},\n";
            echo "  \"leads\": [\n";

            $count = 0;
            $query->chunk(200, function ($leads) use (&$count): void {
                foreach ($leads as $lead) {
                    $row = [
                        'id' => $lead->id,
                        'place_id' => $lead->place_id,
                        'source_type' => $lead->source_type,
                        'entity_type' => $lead->entity_type,
                        'name' => $lead->name,
                        'category' => $lead->category,
                        'company_or_org' => self::metaCompanyOrOrg($lead),
                        'address' => $lead->address,
                        'phone_raw' => $lead->phone_raw,
                        'phone_wa' => $lead->phone_wa,
                        'wa_url' => self::whatsappUrl($lead->phone_wa),
                        'website' => $lead->website,
                        'website_type' => $lead->website_type,
                        'google_maps_url' => $lead->google_maps_url,
                        'email' => self::metaEmail($lead),
                        'platform_handle' => self::metaPlatformHandle($lead),
                        'source_url' => self::metaSourceUrl($lead),
                        'rating' => $lead->rating !== null ? (float) $lead->rating : null,
                        'reviews_count' => $lead->reviews_count,
                        'stage' => $lead->status,
                        'database' => $lead->campaign?->name,
                        'last_contacted_at' => $lead->last_contacted_at?->toIso8601String(),
                        'next_follow_up_at' => $lead->next_follow_up_at?->toIso8601String(),
                        'notes' => $lead->notes,
                        'scraped_at' => $lead->scraped_at?->toIso8601String(),
                    ];

                    $prefix = $count === 0 ? '    ' : ",\n    ";
                    echo $prefix.(json_encode($row, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) ?: '{}');
                    $count++;
                }
            });

            echo "\n  ],\n";
            echo "  \"total\": {$count}\n";
            echo "}\n";
        }, $filename, [
            'Content-Type' => 'application/json; charset=UTF-8',
        ]);
    }

    private function neutralizeFormulaCell(string $value): string
    {
        if ($value === '') {
            return '';
        }

        if (preg_match('/^[=+\-@\t\r]/', $value)) {
            return "'".$value;
        }

        return $value;
    }

    /**
     * Normalize a Lead into tabular values matching HEADERS.
     *
     * @return list<mixed>
     */
    private function rowValues(Lead $lead): array
    {
        return [
            $lead->id,
            $lead->place_id,
            $lead->name,
            $lead->category,
            $lead->address,
            $lead->phone_raw,
            $lead->phone_wa,
            $lead->website,
            $lead->website_type,
            $lead->google_maps_url,
            $lead->rating,
            $lead->reviews_count,
            $lead->status,
            $lead->campaign?->name,
            $lead->last_contacted_at?->toIso8601String(),
            $lead->next_follow_up_at?->toIso8601String(),
            $lead->notes,
            $lead->scraped_at?->toIso8601String(),
            self::metaEmail($lead),
            self::metaPlatformHandle($lead),
            self::metaSourceUrl($lead),
            $lead->source_type,
            self::metaCompanyOrOrg($lead),
        ];
    }

    public static function metaCompanyOrOrg(Lead $lead): ?string
    {
        $meta = is_array($lead->meta) ? $lead->meta : [];
        $org = isset($meta['company_or_org']) && is_string($meta['company_or_org']) ? trim($meta['company_or_org']) : '';

        return $org !== '' ? $org : null;
    }

    public static function metaEmail(Lead $lead): ?string
    {
        $meta = is_array($lead->meta) ? $lead->meta : [];
        $email = isset($meta['email']) && is_string($meta['email']) ? trim($meta['email']) : '';

        return $email !== '' ? $email : null;
    }

    public static function metaPlatformHandle(Lead $lead): ?string
    {
        $meta = is_array($lead->meta) ? $lead->meta : [];
        $platform = isset($meta['platform']) && is_string($meta['platform']) ? trim($meta['platform']) : '';
        $handle = isset($meta['handle']) && is_string($meta['handle']) ? ltrim(trim($meta['handle']), '@') : '';

        $parts = array_filter([
            $platform !== '' ? $platform : null,
            $handle !== '' ? '@'.$handle : null,
        ]);

        return $parts !== [] ? implode(' · ', $parts) : null;
    }

    public static function metaSourceUrl(Lead $lead): ?string
    {
        $meta = is_array($lead->meta) ? $lead->meta : [];
        $source = isset($meta['contact_url']) && is_string($meta['contact_url']) && trim($meta['contact_url']) !== ''
            ? trim($meta['contact_url'])
            : (isset($meta['source_url']) && is_string($meta['source_url']) && trim($meta['source_url']) !== ''
                ? trim($meta['source_url'])
                : null);

        return $source ?? ($lead->website ?: $lead->google_maps_url);
    }

    /**
     * Resolve human-readable selected database names for headers & metadata.
     *
     * @param  array<string, mixed>  $filters
     * @return list<string>
     */
    private function resolveSelectedDatabaseNames(User $user, array $filters): array
    {
        $ids = $filters['campaign_ids'] ?? [];
        if ((! is_array($ids) || $ids === []) && ! empty($filters['campaign_id'])) {
            $ids = [(int) $filters['campaign_id']];
        }

        if (! is_array($ids) || $ids === []) {
            return [];
        }

        return $user->campaigns()
            ->whereIn('id', $ids)
            ->orderBy('name')
            ->pluck('name')
            ->values()
            ->all();
    }

    public static function whatsappUrl(?string $phoneWa): ?string
    {
        if ($phoneWa === null || trim($phoneWa) === '') {
            return null;
        }

        return 'https://wa.me/'.preg_replace('/\D+/', '', $phoneWa);
    }

    public static function safeExternalUrl(?string $url): ?string
    {
        if ($url === null) {
            return null;
        }

        $trimmed = trim($url);
        if ($trimmed === '') {
            return null;
        }

        if (! preg_match('/^[a-z][a-z0-9+.-]*:\/\//i', $trimmed)) {
            $trimmed = 'https://'.$trimmed;
        }

        $scheme = strtolower((string) parse_url($trimmed, PHP_URL_SCHEME));

        return in_array($scheme, ['http', 'https'], true) ? $trimmed : null;
    }
}
