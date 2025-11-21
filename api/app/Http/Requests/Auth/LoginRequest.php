<?php

namespace App\Http\Requests\Auth;

use Illuminate\Foundation\Http\FormRequest;

class LoginRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'email' => ['required', 'string', 'email:rfc'],
            'password' => ['required', 'string'],
            'totp_code' => ['nullable', 'string', 'size:6'],
            'backup_code' => ['nullable', 'string', 'min:6', 'max:16'],
        ];
    }
}
