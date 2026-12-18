<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\WaTemplate;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class WaTemplateController extends Controller
{
    /**
     * Create a new WhatsApp outreach template for the authenticated user.
     */
    public function store(Request $request): RedirectResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'body' => ['required', 'string', 'max:2000'],
            'is_default' => ['sometimes', 'boolean'],
        ]);

        $isDefault = (bool) ($validated['is_default'] ?? false);

        if ($isDefault) {
            $user->waTemplates()->update(['is_default' => false]);
        }

        $user->waTemplates()->create([
            'name' => trim($validated['name']),
            'body' => trim($validated['body']),
            'is_default' => $isDefault || ! $user->waTemplates()->where('is_default', true)->exists(),
        ]);

        return back();
    }

    /**
     * Update an existing WhatsApp template owned by the authenticated user.
     */
    public function update(Request $request, WaTemplate $waTemplate): RedirectResponse
    {
        abort_unless($waTemplate->user_id === $request->user()->id, 403);

        $validated = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:100'],
            'body' => ['sometimes', 'required', 'string', 'max:2000'],
            'is_default' => ['sometimes', 'boolean'],
        ]);

        if (! empty($validated['is_default'])) {
            $request->user()->waTemplates()->where('id', '!=', $waTemplate->id)->update(['is_default' => false]);
        }

        $waTemplate->update($validated);

        return back();
    }

    /**
     * Delete a WhatsApp template owned by the authenticated user.
     */
    public function destroy(Request $request, WaTemplate $waTemplate): RedirectResponse
    {
        abort_unless($waTemplate->user_id === $request->user()->id, 403);

        $wasDefault = $waTemplate->is_default;
        $waTemplate->delete();

        if ($wasDefault) {
            $next = $request->user()->waTemplates()->oldest('id')->first();
            if ($next) {
                $next->update(['is_default' => true]);
            }
        }

        return back();
    }
}
