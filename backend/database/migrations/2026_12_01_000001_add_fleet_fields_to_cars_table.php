<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * A fleet instead of one car (2026-12-01): everything the website shows about a car, and the
 * terms that differ between cars, live on the car, so the owner adds the next one in the admin
 * panel. The deposit moves from the Settings page to each car. A booking keeps the terms it was
 * made with (price, deposit, miles, fees), like it already kept the price.
 *
 * Every booking made so far is the Hellcat's: there was one car, and bookings.car_id points at
 * it (foreign key). Nothing is reassigned here.
 */
return new class extends Migration
{
    /** The Hellcat's terms, confirmed by the client on 2026-10-14 and 2026-10-20. */
    private const HELLCAT = ['slug' => 'dodge-charger-widebody', 'miles' => 110, 'extra_mile' => 3, 'late_fee' => 50, 'min_age' => 21];

    public function up(): void
    {
        Schema::table('cars', function (Blueprint $table) {
            // The car's page on the website: /{page_slug}/rental. Separate from `slug`, which is
            // the booking address (/book/{slug}) and what the site sends to this API.
            $table->string('page_slug', 60)->nullable()->unique()->after('slug');
            $table->unsignedSmallInteger('year')->nullable()->after('full_name');
            $table->text('description')->nullable()->after('category');
            // [{label, value}]: the facts table on the car's page.
            $table->json('details')->nullable()->after('specs');
            // A short list of what stands out, one line each.
            $table->json('highlights')->nullable()->after('details');
            $table->unsignedInteger('deposit_usd')->default(500)->after('price_per_day');
            $table->unsignedSmallInteger('miles_per_day')->nullable()->after('deposit_usd');
            $table->decimal('extra_mile_usd', 8, 2)->nullable()->after('miles_per_day');
            $table->unsignedInteger('late_fee_per_hour_usd')->nullable()->after('extra_mile_usd');
            $table->unsignedTinyInteger('min_age')->default(21)->after('late_fee_per_hour_usd');
            $table->string('insurance', 120)->nullable()->after('min_age');
            // Which of the terms above the owner has not confirmed yet (field names).
            $table->json('unconfirmed')->nullable()->after('insurance');
        });

        Schema::table('bookings', function (Blueprint $table) {
            $table->unsignedSmallInteger('miles_per_day')->nullable()->after('deposit_mode');
            $table->decimal('extra_mile_usd', 8, 2)->nullable()->after('miles_per_day');
            $table->unsignedInteger('late_fee_per_hour_usd')->nullable()->after('extra_mile_usd');
        });

        // The deposit the owner set on the Settings page becomes the Hellcat's.
        $deposit = DB::table('settings')->where('key', 'deposit_usd')->value('value');
        DB::table('cars')->where('slug', self::HELLCAT['slug'])->update([
            'page_slug' => 'hellcat',
            'year' => 2023,
            'deposit_usd' => $deposit !== null ? (int) $deposit : (int) config('rental.deposit.amount_usd'),
            'miles_per_day' => self::HELLCAT['miles'],
            'extra_mile_usd' => self::HELLCAT['extra_mile'],
            'late_fee_per_hour_usd' => self::HELLCAT['late_fee'],
            'min_age' => self::HELLCAT['min_age'],
            'insurance' => 'Full coverage that extends to a rental car',
        ]);

        // Bookings made so far were all under the Hellcat's terms.
        DB::table('bookings')->update([
            'miles_per_day' => self::HELLCAT['miles'],
            'extra_mile_usd' => self::HELLCAT['extra_mile'],
            'late_fee_per_hour_usd' => self::HELLCAT['late_fee'],
        ]);
    }

    public function down(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->dropColumn(['miles_per_day', 'extra_mile_usd', 'late_fee_per_hour_usd']);
        });

        Schema::table('cars', function (Blueprint $table) {
            $table->dropUnique(['page_slug']);
            $table->dropColumn([
                'page_slug', 'year', 'description', 'details', 'highlights', 'deposit_usd', 'miles_per_day',
                'extra_mile_usd', 'late_fee_per_hour_usd', 'min_age', 'insurance', 'unconfirmed',
            ]);
        });
    }
};
