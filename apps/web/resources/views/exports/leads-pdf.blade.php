@php
    $isId = $locale === 'id';
    $titleText = $databaseNames !== []
        ? implode(' · ', $databaseNames)
        : ($isId ? 'Semua Kontak' : 'All Contacts');
@endphp
<!DOCTYPE html>
<html lang="{{ $locale }}">
<head>
    <meta charset="utf-8" />
    <title>ToufuLeads — {{ $titleText }}</title>
    <style>
        @font-face {
            font-family: 'Instrument Serif';
            font-style: normal;
            font-weight: 400;
            src: url('file://{{ $fontBase }}/InstrumentSerif-Regular.ttf') format('truetype');
        }
        @font-face {
            font-family: 'Inter';
            font-style: normal;
            font-weight: 400;
            src: url('file://{{ $fontBase }}/Inter-Regular.ttf') format('truetype');
        }
        @font-face {
            font-family: 'Inter';
            font-style: normal;
            font-weight: 500;
            src: url('file://{{ $fontBase }}/Inter-Medium.ttf') format('truetype');
        }
        @font-face {
            font-family: 'Inter';
            font-style: normal;
            font-weight: 600;
            src: url('file://{{ $fontBase }}/Inter-SemiBold.ttf') format('truetype');
        }
        @font-face {
            font-family: 'JetBrains Mono';
            font-style: normal;
            font-weight: 400;
            src: url('file://{{ $fontBase }}/JetBrainsMono-Regular.ttf') format('truetype');
        }
        @font-face {
            font-family: 'JetBrains Mono';
            font-style: normal;
            font-weight: 500;
            src: url('file://{{ $fontBase }}/JetBrainsMono-Medium.ttf') format('truetype');
        }

        @page {
            margin: 14mm 13mm 15mm 13mm;
        }

        body {
            font-family: 'Inter', sans-serif;
            font-size: 9.2px;
            line-height: 1.42;
            color: #191919;
            background: #FFFFFF;
            margin: 0;
            padding: 0;
        }

        .mono {
            font-family: 'JetBrains Mono', monospace;
        }

        .header-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 12px;
            padding-bottom: 10px;
            border-bottom: 1px solid #E4E4E7;
        }

        .header-table td {
            vertical-align: bottom;
            padding-bottom: 10px;
        }

        .brand-logo {
            height: 24px;
            width: auto;
            display: block;
            margin-bottom: 8px;
        }

        .report-title {
            font-family: 'Instrument Serif', serif;
            font-size: 26px;
            font-weight: 400;
            line-height: 1.08;
            color: #191919;
            margin: 0;
        }

        .report-meta {
            margin-top: 3px;
            font-size: 8.5px;
            color: #71717A;
        }

        .summary-cell {
            text-align: right;
            white-space: nowrap;
        }

        .summary-strip {
            display: inline-block;
            border: 1px solid #E4E4E7;
            border-radius: 999px;
            padding: 5px 12px;
            background: #FAFAFA;
            font-size: 8.5px;
            color: #52525B;
        }

        .summary-strip strong {
            color: #191919;
            font-weight: 600;
        }

        .summary-wa {
            color: #047857;
            font-weight: 600;
        }

        .limit-note {
            margin-bottom: 10px;
            padding: 6px 10px;
            border: 1px solid #E4E4E7;
            border-radius: 8px;
            background: #FAFAFA;
            font-size: 8px;
            color: #52525B;
        }

        .leads-table {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
        }

        .leads-table thead {
            display: table-header-group;
        }

        .leads-table th {
            text-align: left;
            font-size: 7.8px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            color: #71717A;
            background: #F7F7F7;
            border-top: 1px solid #E4E4E7;
            border-bottom: 1px solid #D4D4D8;
            padding: 6px 7px;
        }

        .leads-table td {
            vertical-align: top;
            border-bottom: 1px solid #ECECEE;
            padding: 6.5px 7px;
            word-wrap: break-word;
            overflow-wrap: break-word;
        }

        .leads-table tbody tr {
            page-break-inside: avoid;
        }

        .leads-table tbody tr:nth-child(even) {
            background: #FCFCFC;
        }

        .num-col {
            color: #A1A1AA;
            font-size: 8px;
            text-align: center;
        }

        .biz-name {
            font-size: 9.6px;
            font-weight: 600;
            color: #191919;
        }

        .biz-sub {
            margin-top: 1.5px;
            font-size: 8px;
            color: #71717A;
        }

        .biz-note {
            margin-top: 3px;
            font-size: 7.8px;
            color: #52525B;
            font-style: italic;
        }

        .wa-link {
            font-family: 'JetBrains Mono', monospace;
            font-size: 8.6px;
            font-weight: 500;
            color: #047857;
            text-decoration: underline;
        }

        .mail-link {
            display: block;
            margin-top: 2px;
            font-size: 8px;
            color: #191919;
            text-decoration: underline;
            word-break: break-all;
        }

        .raw-phone {
            margin-top: 1.5px;
            font-family: 'JetBrains Mono', monospace;
            font-size: 7.6px;
            color: #71717A;
        }

        .muted {
            color: #A1A1AA;
        }

        .rating-val {
            font-weight: 600;
            color: #191919;
        }

        .rating-count {
            font-size: 7.8px;
            color: #71717A;
        }

        .stage-badge {
            display: inline-block;
            border-radius: 999px;
            padding: 2px 7px;
            font-size: 7.8px;
            font-weight: 500;
            text-transform: capitalize;
        }

        .stage-cold {
            background: #F4F4F5;
            color: #52525B;
            border: 1px solid #E4E4E7;
        }

        .stage-warm {
            background: #FEF3C7;
            color: #92400E;
            border: 1px solid #FDE68A;
        }

        .stage-hot {
            background: #FFE4E6;
            color: #9F1239;
            border: 1px solid #FECDD3;
        }

        .ext-link {
            display: inline-block;
            font-size: 8px;
            font-weight: 500;
            color: #191919;
            text-decoration: underline;
            margin-right: 6px;
        }

        .db-name {
            font-size: 8.2px;
            color: #52525B;
        }

        .empty-box {
            padding: 36px 12px;
            text-align: center;
            color: #71717A;
            font-size: 10px;
            border: 1px solid #E4E4E7;
            border-radius: 10px;
        }

        .footer-note {
            position: fixed;
            bottom: -24px;
            left: 0;
            right: 0;
            font-size: 7.6px;
            color: #A1A1AA;
        }

        .footer-table {
            width: 100%;
            border-collapse: collapse;
        }
    </style>
</head>
<body>
    <table class="header-table">
        <tr>
            <td style="width: 58%;">
                @if($logoDataUri)
                    <img src="{{ $logoDataUri }}" alt="ToufuLeads" class="brand-logo" />
                @endif
                <h1 class="report-title">{{ $titleText }}</h1>
                <div class="report-meta">
                    {{ $isId ? 'Diekspor pada' : 'Exported' }} <span class="mono">{{ $generatedAt }}</span>
                    @if(!empty($filters['status']) && $filters['status'] !== 'all')
                        · Stage: {{ ucfirst($filters['status']) }}
                    @endif
                    @if(($filters['wa_filter'] ?? 'all') === 'ready')
                        · {{ $isId ? 'Khusus WhatsApp siap' : 'WhatsApp ready only' }}
                    @endif
                </div>
            </td>
            <td class="summary-cell" style="width: 42%;">
                <div class="summary-strip mono">
                    <strong>{{ $stats['total'] }}</strong> {{ $isId ? 'kontak' : 'leads' }}
                    · <span class="summary-wa">{{ $stats['wa'] }} WA</span>
                    @if(($stats['email'] ?? 0) > 0)
                        · {{ $stats['email'] }} email
                    @endif
                    · {{ $stats['cold'] }} cold
                    · {{ $stats['warm'] }} warm
                    · {{ $stats['hot'] }} hot
                </div>
            </td>
        </tr>
    </table>

    @if($truncated)
        <div class="limit-note">
            {{ $isId
                ? "Menampilkan {$pdfLimit} kontak pertama dari total {$stats['totalMatching']} data. Gunakan format Excel (.xlsx) atau CSV untuk mengunduh seluruh baris."
                : "Showing first {$pdfLimit} of {$stats['totalMatching']} matching leads. Use Excel (.xlsx) or CSV for complete rows." }}
        </div>
    @endif

    @if($leads->isEmpty())
        <div class="empty-box">
            {{ $isId ? 'Tidak ada kontak yang sesuai dengan pilihan filter ini.' : 'No leads match the selected filters.' }}
        </div>
    @else
        <table class="leads-table">
            <thead>
                <tr>
                    <th style="width: 4%; text-align: center;">#</th>
                    <th style="width: 29%;">{{ $isId ? 'Kontak & Info' : 'Lead & Details' }}</th>
                    <th style="width: 20%;">{{ $isId ? 'Kontak Langsung' : 'Contacts' }}</th>
                    <th style="width: 11%;">{{ ($hasRatings ?? true) ? 'Rating' : ($isId ? 'Tipe / Platform' : 'Type / Platform') }}</th>
                    <th style="width: 8%;">Stage</th>
                    <th style="width: 13%;">Database</th>
                    <th style="width: 15%;">{{ $isId ? 'Tautan' : 'Links' }}</th>
                </tr>
            </thead>
            <tbody>
                @foreach($leads as $index => $lead)
                    @php
                        $waHref = \App\Services\LeadExportService::whatsappUrl($lead->phone_wa);
                        $siteHref = \App\Services\LeadExportService::safeExternalUrl($lead->website);
                        $mapsHref = \App\Services\LeadExportService::safeExternalUrl($lead->google_maps_url);
                        $sourceHref = \App\Services\LeadExportService::safeExternalUrl(\App\Services\LeadExportService::metaSourceUrl($lead));
                        $distinctSourceHref = ($sourceHref && $sourceHref !== $siteHref && $sourceHref !== $mapsHref) ? $sourceHref : null;
                        $metaEmail = \App\Services\LeadExportService::metaEmail($lead);
                        $metaHandle = \App\Services\LeadExportService::metaPlatformHandle($lead);
                        $metaOrg = \App\Services\LeadExportService::metaCompanyOrOrg($lead);
                        $subParts = array_values(array_filter([
                            $lead->category ?: null,
                            $metaOrg,
                            $lead->address ?: null,
                        ]));
                        $stageClass = match ($lead->status) {
                            'warm' => 'stage-warm',
                            'hot' => 'stage-hot',
                            default => 'stage-cold',
                        };
                    @endphp
                    <tr>
                        <td class="num-col mono">{{ $index + 1 }}</td>
                        <td>
                            <div class="biz-name">{{ $lead->name }}</div>
                            @if($subParts !== [])
                                <div class="biz-sub">{{ implode(' · ', $subParts) }}</div>
                            @endif
                            @if($lead->notes)
                                <div class="biz-note">{{ \Illuminate\Support\Str::limit($lead->notes, 110) }}</div>
                            @endif
                        </td>
                        <td>
                            @if($waHref)
                                <a href="{{ $waHref }}" class="wa-link">{{ $lead->phone_wa }}</a>
                                @if($lead->phone_raw && $lead->phone_raw !== $lead->phone_wa)
                                    <div class="raw-phone">{{ $lead->phone_raw }}</div>
                                @endif
                            @elseif($lead->phone_raw)
                                <div class="raw-phone">{{ $lead->phone_raw }}</div>
                            @endif
                            @if($metaEmail)
                                <a href="mailto:{{ $metaEmail }}" class="mail-link">{{ $metaEmail }}</a>
                            @endif
                            @if($metaHandle)
                                <div class="raw-phone">{{ $metaHandle }}</div>
                            @endif
                            @if(!$waHref && !$lead->phone_raw && !$metaEmail && !$metaHandle)
                                <span class="muted">—</span>
                            @endif
                        </td>
                        <td>
                            @if($lead->rating !== null)
                                <span class="rating-val">&#9733; {{ number_format((float) $lead->rating, 1) }}</span>
                                @if($lead->reviews_count !== null)
                                    <div class="rating-count mono">({{ number_format((int) $lead->reviews_count) }})</div>
                                @endif
                            @elseif($lead->entity_type || $lead->source_type)
                                <span class="db-name">{{ ucfirst((string) ($lead->entity_type ?: $lead->source_type)) }}</span>
                            @else
                                <span class="muted">—</span>
                            @endif
                        </td>
                        <td>
                            <span class="stage-badge {{ $stageClass }}">{{ $lead->status }}</span>
                        </td>
                        <td>
                            <span class="db-name">{{ $lead->campaign?->name ?? '—' }}</span>
                        </td>
                        <td>
                            @if($waHref)
                                <a href="{{ $waHref }}" class="ext-link">WhatsApp</a>
                            @endif
                            @if($siteHref)
                                <a href="{{ $siteHref }}" class="ext-link">{{ $lead->website_type === 'social' ? ($isId ? 'Sosmed' : 'Social') : 'Website' }}</a>
                            @endif
                            @if($distinctSourceHref)
                                <a href="{{ $distinctSourceHref }}" class="ext-link">Source</a>
                            @endif
                            @if($mapsHref)
                                <a href="{{ $mapsHref }}" class="ext-link">Maps</a>
                            @endif
                            @if(!$waHref && !$siteHref && !$distinctSourceHref && !$mapsHref)
                                <span class="muted">—</span>
                            @endif
                        </td>
                    </tr>
                @endforeach
            </tbody>
        </table>
    @endif

    <div class="footer-note">
        <table class="footer-table">
            <tr>
                <td>ToufuLeads · Lead Discovery &amp; Outreach CRM</td>
                <td style="text-align: right;" class="mono">{{ $generatedAt }}</td>
            </tr>
        </table>
    </div>
</body>
</html>
