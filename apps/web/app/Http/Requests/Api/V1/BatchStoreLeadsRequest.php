<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class BatchStoreLeadsRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'campaign_id' => ['required', 'integer', 'exists:campaigns,id'],
            'mode' => ['sometimes', 'string', Rule::in(['insert_new', 'update_existing_only'])],
            'leads' => ['required', 'array', 'min:1', 'max:100'],
            'leads.*.place_id' => ['required', 'string', 'max:255'],
            'leads.*.name' => ['required', 'string', 'max:255'],
            'leads.*.category' => ['nullable', 'string', 'max:255'],
            'leads.*.address' => ['nullable', 'string', 'max:2000'],
            'leads.*.phone_raw' => ['nullable', 'string', 'max:64'],
            'leads.*.website' => ['nullable', 'string', 'max:512'],
            'leads.*.google_maps_url' => ['nullable', 'string', 'max:1024'],
            'leads.*.photo_url' => ['nullable', 'string', 'max:1024'],
            'leads.*.rating' => ['nullable', 'numeric', 'min:0', 'max:5'],
            'leads.*.reviews_count' => ['nullable', 'integer', 'min:0'],
            'leads.*.scraped_at' => ['nullable', 'date'],
        ];
    }
}
