<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Trade extends Model
{
    use HasFactory;

    protected $fillable = [
        'market',
        'buy_order_id',
        'sell_order_id',
        'taker_user_id',
        'maker_user_id',
        'price',
        'quantity',
        'quote_quantity',
        'taker_side',
        'meta',
    ];

    protected $casts = [
        'price' => 'decimal:8',
        'quantity' => 'decimal:8',
        'quote_quantity' => 'decimal:8',
        'meta' => 'array',
    ];

    public function buyOrder(): BelongsTo
    {
        return $this->belongsTo(Order::class, 'buy_order_id');
    }

    public function sellOrder(): BelongsTo
    {
        return $this->belongsTo(Order::class, 'sell_order_id');
    }

    public function taker(): BelongsTo
    {
        return $this->belongsTo(User::class, 'taker_user_id');
    }

    public function maker(): BelongsTo
    {
        return $this->belongsTo(User::class, 'maker_user_id');
    }
}
