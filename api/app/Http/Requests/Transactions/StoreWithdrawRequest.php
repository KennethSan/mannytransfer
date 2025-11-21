<?php

namespace App\Http\Requests\Transactions;

use Illuminate\Foundation\Http\FormRequest;

class StoreWithdrawRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'asset_id' => ['required', 'integer', 'exists:assets,id'],
            'amount' => ['required', 'numeric', 'min:0.00000001'],
            'external_address' => ['nullable', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'totp_code' => ['nullable', 'string', 'size:6'],
            'backup_code' => ['nullable', 'string', 'min:6', 'max:16'],
        ];
    }
}
