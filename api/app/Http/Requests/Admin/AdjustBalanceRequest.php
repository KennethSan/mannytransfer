<?php

namespace App\Http\Requests\Admin;

use Illuminate\Foundation\Http\FormRequest;

class AdjustBalanceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'user_id' => ['required', 'integer', 'exists:users,id'],
            'asset_id' => ['required', 'integer', 'exists:assets,id'],
            'amount' => ['required', 'numeric', 'min:0.00000001'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
