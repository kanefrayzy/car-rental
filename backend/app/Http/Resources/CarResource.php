<?php

namespace App\Http\Resources;

use App\Models\Car;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The shape of `Car` in frontend/config/cars.ts. Since 2026-12-01 the website takes the whole
 * car from here (lib/catalog.ts), so a car added in the admin panel shows up without a deploy;
 * its config is only the fallback while this API cannot be reached.
 *
 * @mixin Car
 */
class CarResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'slug' => $this->slug,
            'pageSlug' => $this->page_slug ?: $this->slug,
            'name' => $this->name,
            'fullName' => $this->full_name,
            'year' => $this->year,
            'category' => $this->category,
            'description' => (string) $this->description,
            'pricePerDay' => $this->price_per_day,
            'currency' => 'USD',
            'depositUsd' => $this->deposit_usd,
            'milesPerDay' => $this->miles_per_day,
            'extraMileUsd' => $this->extra_mile_usd,
            'lateFeePerHourUsd' => $this->late_fee_per_hour_usd,
            'minAge' => $this->min_age,
            'insurance' => $this->insurance,
            'specs' => array_values($this->specs ?? []),
            'details' => array_values($this->details ?? []),
            'highlights' => array_values($this->highlights ?? []),
            'gallery' => $this->photosForSite(),
        ];
    }
}
