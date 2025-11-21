<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Asset extends Model
{
    use HasFactory;

    protected $fillable = [
        'symbol',
        'name',
        'precision',
        'withdrawal_fee',
        'is_tradable',
        'is_withdrawable',
    ];

    protected $casts = [
        'precision' => 'integer',
        'withdrawal_fee' => 'decimal:8',
        'is_tradable' => 'boolean',
        'is_withdrawable' => 'boolean',
    ];

    public function wallets(): HasMany
    {
        return $this->hasMany(Wallet::class);
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(Transaction::class);
    }
}
