<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Lead;
use App\Services\LeadFilterQuery;
use App\Services\PhoneNormalizer;
use App\Services\WebsiteClassifier;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class LeadController extends Controller
{
    /**
     * Update a lead's stage, contact details, follow-up date, or outreach timestamp.
     */
    public function update(Request $request, Lead $lead): RedirectResponse
    {
        abort_unless($lead->user_id === $request->user()->id, 403);

        $validated = $request->validate([
            'status' => ['sometimes', 'required', Rule::in(['cold', 'warm', 'hot'])],
            'notes' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'phone_raw' => ['sometimes', 'nullable', 'string', 'max:64'],
            'website' => ['sometimes', 'nullable', 'string', 'max:500'],
            'category' => ['sometimes', 'nullable', 'string', 'max:255'],
            'next_follow_up_at' => ['sometimes', 'nullable', 'date'],
            'log_contact' => ['sometimes', 'boolean'],
        ]);

        $updates = [];

        foreach (['status', 'notes', 'category'] as $field) {
            if (array_key_exists($field, $validated)) {
                $updates[$field] = $validated[$field];
            }
        }

        if (array_key_exists('phone_raw', $validated)) {
            $raw = $validated['phone_raw'] !== null ? trim($validated['phone_raw']) : null;
            $updates['phone_raw'] = $raw === '' ? null : $raw;
            $updates['phone_wa'] = PhoneNormalizer::normalize($updates['phone_raw']);
        }

        if (array_key_exists('website', $validated)) {
            $site = $validated['website'] !== null ? trim($validated['website']) : null;
            $updates['website'] = $site === '' ? null : $site;
            $updates['website_type'] = WebsiteClassifier::classify($updates['website']);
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
     * Export filtered leads as a CSV download.
     */
    public function export(Request $request): StreamedResponse
    {
        $user = $request->user();
        $filters = LeadFilterQuery::filtersFromRequest($request);

        $filename = 'toufuleads-leads-'.now()->format('Y-m-d').'.csv';

        return response()->streamDownload(function () use ($user, $filters): void {
            $handle = fopen('php://output', 'w');
            if ($handle === false) {
                return;
            }

            // UTF-8 BOM for clean Excel opening
            fwrite($handle, "\xEF\xBB\xBF");

            fputcsv($handle, [
                'ID',
                'Place ID',
                'Name',
                'Category',
                'Address',
                'Phone Raw',
                'WhatsApp (628)',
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
            ]);

            LeadFilterQuery::applySort(
                LeadFilterQuery::forUser($user, $filters)->with('campaign:id,name'),
                $filters['sort'],
            )->chunk(200, function ($leads) use ($handle): void {
                foreach ($leads as $lead) {
                    fputcsv($handle, [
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
                    ]);
                }
            });

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }
}
