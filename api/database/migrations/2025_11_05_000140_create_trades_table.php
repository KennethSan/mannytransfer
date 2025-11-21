<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('trades', function (Blueprint $table) {
            $table->id();
            $table->string('market', 24)->index();
            $table->foreignId('buy_order_id')->constrained('orders')->cascadeOnDelete();
            $table->foreignId('sell_order_id')->constrained('orders')->cascadeOnDelete();
            $table->foreignId('taker_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('maker_user_id')->constrained('users')->cascadeOnDelete();
            $table->decimal('price', 24, 8);
            $table->decimal('quantity', 24, 8);
            $table->decimal('quote_quantity', 24, 8);
            $table->enum('taker_side', ['buy', 'sell']);
            $table->json('meta')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('trades');
    }
};
