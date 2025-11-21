<?php

namespace App\Http\Requests\Orders;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'market' => ['required', 'string', Rule::in(['BTC/USDT', 'ETH/USDT'])],
            'side' => ['required', 'string', Rule::in(['buy', 'sell'])],
            'type' => ['required', 'string', Rule::in(['limit', 'market'])],
            'quantity' => ['required', 'numeric', 'gt:0'],
            'price' => ['nullable', 'numeric', 'gt:0'],
            'post_only' => ['sometimes', 'boolean'],
            'trigger_price' => ['nullable', 'numeric', 'gt:0'],
            'expires_at' => ['nullable', 'date', 'after:now'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $type = $this->input('type');
            $hasPrice = $this->filled('price');

            if ($type === 'limit' && ! $hasPrice) {
                $validator->errors()->add('price', 'Limit orders require a price.');
            }
        });
    }
}
