<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/*
 * Prepaid cards are refused for the deposit hold (owner, 2026-12-11). The last refused card is
 * kept on the booking for the admin panel ("Prepaid Visa •••• 3714 refused"), with the Stripe
 * intent it came through, so the webhook and the page never handle the same refusal twice.
 * Existing rows are left as they are.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->timestamp('card_refused_at')->nullable()->after('card_saved_at');
            $table->string('card_refusal', 120)->nullable()->after('card_refused_at');
            $table->string('card_refused_intent_id')->nullable()->after('card_refusal');
        });
    }

    public function down(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->dropColumn(['card_refused_at', 'card_refusal', 'card_refused_intent_id']);
        });
    }
};
