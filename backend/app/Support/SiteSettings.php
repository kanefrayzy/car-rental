<?php

namespace App\Support;

use App\Models\Setting;

/**
 * What the owner sets on the admin panel's Settings page, with the config values as defaults.
 * The website reads the same values from GET /api/settings.
 */
class SiteSettings
{
    /**
     * The deposit a new car starts with in the admin panel, in whole dollars. Since 2026-12-01
     * each car has its own deposit (cars.deposit_usd), which is what a request is charged; the
     * old Settings value was moved to the Hellcat by the migration of that day.
     */
    public static function depositUsd(): int
    {
        return (int) config('rental.deposit.amount_usd');
    }

    /** The business's Instagram page, or null to hide it on the site. */
    public static function instagramUrl(): ?string
    {
        return Setting::find('instagram_url')?->value ?: null;
    }

    public static function save(?string $instagramUrl): void
    {
        Setting::updateOrCreate(['key' => 'instagram_url'], ['value' => $instagramUrl ?: null]);
    }
}
