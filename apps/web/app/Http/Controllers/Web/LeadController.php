<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Lead;
use App\Services\LeadCleanupService;
use App\Services\LeadEnrichmentService;
use App\Services\LeadExportService;
use App\Services\LeadFilterQuery;
use App\Services\OutreachPitchService;
use App\Services\PhoneNormalizer;
use App\Services\WebsiteClassifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;

class LeadController extends Controller
{
    /**
     * Update a lead's stage, contact details, follow-up date, or outreach timestamp.
     */
    public function update(Request $request, Lead $lead): RedirectResponse|JsonResponse
    {
        abort_unless($lead->user_id === $request->user()->id, 403);

        $validated = $request->validate([
            'status' => ['sometimes', 'required', Rule::in(['cold', 'warm', 'hot'])],
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'phone_raw' => ['sometimes', 'nullable', 'string', 'max:64'],
            'website' => ['sometimes', 'nullable', 'string', 'max:500'],
            'category' => ['sometimes', 'nullable', 'string', 'max:255'],
            'address' => ['sometimes', 'nullable', 'string', 'max:500'],
            'email' => ['sometimes', 'nullable', 'email', 'max:255'],
            'platform' => ['sometimes', 'nullable', 'string', 'max:60'],
            'handle' => ['sometimes', 'nullable', 'string', 'max:120'],
            'company_or_org' => ['sometimes', 'nullable', 'string', 'max:255'],
            'next_follow_up_at' => ['sometimes', 'nullable', 'date'],
            'log_contact' => ['sometimes', 'boolean'],
        ]);

        $updates = [];

        foreach (['status', 'name', 'notes', 'category', 'address'] as $field) {
            if (array_key_exists($field, $validated)) {
                $value = is_string($validated[$field]) ? trim($validated[$field]) : $validated[$field];
                $updates[$field] = $value === '' ? null : $value;
            }
        }

        if (array_key_exists('status', $updates) && $updates['status'] !== $lead->status) {
            $updates['pipeline_position'] = null;
        }

        if (array_key_exists('phone_raw', $validated)) {
            $raw = $validated['phone_raw'] !== null ? trim($validated['phone_raw']) : null;
            $updates['phone_raw'] = $raw === '' ? null : $raw;
            $normalizedWa = PhoneNormalizer::normalize($updates['phone_raw']);

            if ($normalizedWa === null && $updates['phone_raw'] !== null) {
                $digits = preg_replace('/\D+/', '', $updates['phone_raw']);
                if (is_string($digits) && preg_match('/^[1-9]\d{8,14}$/', $digits)) {
                    $normalizedWa = $digits;
                }
            }

            $updates['phone_wa'] = $normalizedWa;
        }

        if (array_key_exists('website', $validated)) {
            $site = $validated['website'] !== null ? trim($validated['website']) : null;
            $updates['website'] = $site === '' ? null : $site;
            $updates['website_type'] = WebsiteClassifier::classify($updates['website']);
        }

        $metaFields = ['email', 'platform', 'handle', 'company_or_org'];
        $touchedMeta = false;
        $meta = is_array($lead->meta) ? $lead->meta : [];

        foreach ($metaFields as $metaKey) {
            if (! array_key_exists($metaKey, $validated)) {
                continue;
            }

            $touchedMeta = true;
            $val = $validated[$metaKey] !== null ? trim((string) $validated[$metaKey]) : '';
            if ($metaKey === 'handle') {
                $val = ltrim($val, '@');
            }
            if ($metaKey === 'email') {
                $val = strtolower($val);
            }

            if ($val === '') {
                unset($meta[$metaKey]);
            } else {
                $meta[$metaKey] = $val;
            }
        }

        if ($touchedMeta) {
            $updates['meta'] = $meta;
        }

        if (array_key_exists('next_follow_up_at', $validated)) {
            $updates['next_follow_up_at'] = $validated['next_follow_up_at'];
        }

        if (! empty($validated['log_contact'])) {
            $updates['last_contacted_at'] = now();

            if (! array_key_exists('status', $updates) && $lead->status === 'cold') {
                $updates['status'] = 'warm';
            }

            if (! array_key_exists('next_follow_up_at', $updates) && $lead->next_follow_up_at === null) {
                $updates['next_follow_up_at'] = now()->addDays(3);
            }
        }

        if ($updates !== []) {
            $lead->update($updates);
        }

        if ($request->wantsJson()) {
            return response()->json(['ok' => true, 'lead' => $lead->fresh()]);
        }

        return back();
    }

    /**
     * Persist intra-column drag-and-drop order (and optional stage move) for Pipeline cards.
     */
    public function reorder(Request $request): RedirectResponse|JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'lead_id' => ['required', 'integer'],
            'status' => ['required', Rule::in(['cold', 'warm', 'hot'])],
            'ordered_ids' => ['required', 'array', 'min:1', 'max:250'],
            'ordered_ids.*' => ['integer'],
        ]);

        $lead = Lead::query()->findOrFail((int) $validated['lead_id']);
        abort_unless($lead->user_id === $user->id, 403);

        $requestedIds = array_values(array_unique(array_map('intval', $validated['ordered_ids'])));

        $ownedIdMap = Lead::query()
            ->where('user_id', $user->id)
            ->whereIn('id', $requestedIds)
            ->pluck('id')
            ->flip()
            ->all();

        $orderedOwnedIds = array_values(array_filter(
            $requestedIds,
            fn (int $id): bool => isset($ownedIdMap[$id]),
        ));

        DB::transaction(function () use ($user, $lead, $validated, $orderedOwnedIds): void {
            $targetStatus = $validated['status'];

            if ($lead->status !== $targetStatus) {
                $lead->update(['status' => $targetStatus]);
            }

            if ($orderedOwnedIds === []) {
                return;
            }

            $cases = [];
            $bindings = [];
            foreach ($orderedOwnedIds as $index => $id) {
                $cases[] = 'WHEN ? THEN ?';
                $bindings[] = $id;
                $bindings[] = $index + 1;
            }

            $placeholders = implode(', ', array_fill(0, count($orderedOwnedIds), '?'));
            $caseSql = 'CASE id '.implode(' ', $cases).' ELSE pipeline_position END';

            DB::update(
                "UPDATE leads SET pipeline_position = {$caseSql}, updated_at = ? WHERE user_id = ? AND id IN ({$placeholders})",
                [...$bindings, now()->utc()->format('Y-m-d H:i:s'), $user->id, ...$orderedOwnedIds],
            );
        });

        if ($request->wantsJson()) {
            return response()->json(['ok' => true]);
        }

        return back();
    }

    /**
     * Delete a single lead owned by the authenticated user.
     */
    public function destroy(Request $request, Lead $lead): RedirectResponse
    {
        abort_unless($lead->user_id === $request->user()->id, 403);

        $lead->delete();

        return back();
    }

    /**
     * Bulk-delete leads owned by the authenticated user.
     */
    public function bulkDestroy(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer'],
        ]);

        Lead::query()
            ->where('user_id', $request->user()->id)
            ->whereIn('id', $validated['ids'])
            ->delete();

        return back();
    }

    /**
     * Run Clay/Apollo-style Waterfall contact enrichment on up to 10 selected leads.
     */
    public function enrich(Request $request, LeadEnrichmentService $enricher): JsonResponse
    {
        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1', 'max:10'],
            'ids.*' => ['integer'],
        ]);

        $user = $request->user();

        $leads = Lead::query()
            ->where('user_id', $user->id)
            ->whereIn('id', $validated['ids'])
            ->get();

        if ($leads->isEmpty()) {
            return response()->json([
                'ok' => false,
                'message' => 'No matching leads found.',
            ], 403);
        }

        $summary = $enricher->enrichLeads($user, $leads);

        return response()->json([
            'ok' => true,
            ...$summary,
        ]);
    }

    /**
     * Clean and normalize up to 10 selected leads using AI + database keyword context.
     */
    public function aiClean(Request $request, LeadCleanupService $cleaner): JsonResponse
    {
        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1', 'max:10'],
            'ids.*' => ['integer'],
            'keyword' => ['nullable', 'string', 'max:255'],
        ]);

        $user = $request->user();

        $leads = Lead::query()
            ->where('user_id', $user->id)
            ->whereIn('id', $validated['ids'])
            ->get();

        if ($leads->isEmpty()) {
            return response()->json([
                'ok' => false,
                'message' => 'No matching leads found.',
            ], 403);
        }

        $keyword = isset($validated['keyword']) ? trim((string) $validated['keyword']) : null;
        $summary = $cleaner->cleanLeads($user, $leads, $keyword !== '' ? $keyword : null);

        return response()->json([
            'ok' => true,
            ...$summary,
        ]);
    }

    /**
     * Return matching lead count for the interactive Export modal preview.
     */
    public function exportPreview(Request $request): JsonResponse
    {
        $user = $request->user();
        $filters = LeadFilterQuery::filtersFromRequest($request);

        $count = LeadFilterQuery::forUser($user, $filters)->count();

        return response()->json(['count' => $count]);
    }

    /**
     * Generate a 1-to-1 personalized WhatsApp opening message for this lead.
     */
    public function generatePitch(
        Request $request,
        Lead $lead,
        OutreachPitchService $pitchService
    ): JsonResponse {
        abort_unless($lead->user_id === $request->user()->id, 403);

        $validated = $request->validate([
            'offer_override' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]);

        $result = $pitchService->generateLeadPitch(
            $request->user(),
            $lead,
            $validated['offer_override'] ?? null
        );

        return response()->json($result);
    }

    /**
     * Export filtered leads in CSV, Excel (XLSX), PDF, or JSON format.
     */
    public function export(Request $request, LeadExportService $exporter): Response
    {
        $user = $request->user();
        $filters = LeadFilterQuery::filtersFromRequest($request);
        $format = strtolower((string) $request->string('format', 'csv'));
        $locale = strtolower((string) $request->string('locale', 'id'));

        return $exporter->download($user, $filters, $format, $locale);
    }
}
