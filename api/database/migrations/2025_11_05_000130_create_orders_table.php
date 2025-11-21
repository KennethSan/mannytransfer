<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('market', 24)->index();
            $table->enum('side', ['buy', 'sell']);
            $table->enum('type', ['limit', 'market']);
            $table->decimal('price', 24, 8)->nullable();
            $table->decimal('quantity', 24, 8);
            $table->decimal('quantity_filled', 24, 8)->default(0);
            $table->decimal('quote_quantity_filled', 24, 8)->default(0);
            $table->enum('status', ['open', 'partially_filled', 'filled', 'cancelled', 'expired'])->default('open')->index();
            $table->decimal('trigger_price', 24, 8)->nullable();
            $table->boolean('post_only')->default(false);
            $table->timestamp('expires_at')->nullable();
            $table->json('meta')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            $table->timestamps();

            $table->index(['market', 'side', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('orders');
    }
};
