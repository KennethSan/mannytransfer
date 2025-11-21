<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('assets', function (Blueprint $table) {
            $table->id();
            $table->string('symbol', 16)->unique();
            $table->string('name');
            $table->unsignedTinyInteger('precision')->default(8);
            $table->decimal('withdrawal_fee', 18, 8)->default(0);
            $table->boolean('is_tradable')->default(true);
            $table->boolean('is_withdrawable')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('assets');
    }
};
