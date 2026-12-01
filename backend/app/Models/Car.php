<?php

namespace App\Models;

use App\Services\BlogImages;
use Database\Factories\CarFactory;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A car of the fleet (2026-12-01). Everything the website shows about it and the terms that
 * differ between cars live here, edited on the admin panel's Cars page. A booking copies the
 * price, deposit, miles and fees when it is made (BookingController), so editing a car never
 * changes a booking already sent.
 */
class Car extends Model
{
    /** @use HasFactory<CarFactory> */
    use HasFactory;

    /**
     * Terms the owner may not have confirmed yet for a car, with the words the panel uses. A car
     * lists the unconfirmed ones in `unconfirmed`; the panel shows them as a warning.
     */
    public const CONFIRMABLE = [
        'price_per_day' => 'Price per day',
        'deposit_usd' => 'Deposit',
        'miles_per_day' => 'Miles a day',
        'extra_mile_usd' => 'Extra mile fee',
        'late_fee_per_hour_usd' => 'Late return fee',
        'min_age' => 'Minimum age',
        'insurance' => 'Insurance',
    ];

    /** Spec icons the website can draw (components/ui/spec-icons.tsx). */
    public const SPEC_ICONS = [
        'horsepower' => 'Horsepower',
        'acceleration' => 'Acceleration',
        'topSpeed' => 'Top speed',
        'seats' => 'Seats',
        'engine' => 'Engine',
        'drivetrain' => 'Drivetrain',
        'transmission' => 'Transmission',
    ];

    /**
     * Addresses the website uses for pages of its own, which no car page may take
     * (/{page_slug}/rental would not clash today, but keep the first path part unambiguous).
     */
    public const RESERVED_PAGE_SLUGS = [
        'api', 'be', 'blog', 'book', 'booking', 'contact', 'fleet', 'internal', 'locations',
        'privacy', 'rental-terms', 'services', 'storage', 'terms', 'upload', 'brand', 'images',
    ];

    protected $fillable = [
        'slug',
        'page_slug',
        'name',
        'full_name',
        'year',
        'category',
        'description',
        'price_per_day',
        'deposit_usd',
        'miles_per_day',
        'extra_mile_usd',
        'late_fee_per_hour_usd',
        'min_age',
        'insurance',
        'unconfirmed',
        'specs',
        'details',
        'highlights',
        'gallery',
        'is_active',
        'position',
    ];

    protected function casts(): array
    {
        return [
            'price_per_day' => 'integer',
            'deposit_usd' => 'integer',
            'miles_per_day' => 'integer',
            'extra_mile_usd' => 'float',
            'late_fee_per_hour_usd' => 'integer',
            'min_age' => 'integer',
            'year' => 'integer',
            'unconfirmed' => 'array',
            'specs' => 'array',
            'details' => 'array',
            'highlights' => 'array',
            'gallery' => 'array',
            'is_active' => 'boolean',
        ];
    }

    /** @return HasMany<Booking, $this> */
    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class);
    }

    /** @return HasMany<BlockedPeriod, $this> */
    public function blockedPeriods(): HasMany
    {
        return $this->hasMany(BlockedPeriod::class);
    }

    /** Cars that can be shown and booked. */
    public function scopeActive(Builder $query): void
    {
        $query->where('is_active', true);
    }

    /** The order of the fleet everywhere: the owner's position, then the oldest first. */
    public function scopeFleetOrder(Builder $query): void
    {
        $query->orderBy('position')->orderBy('id');
    }

    /**
     * The photos as the website takes them: { src, zoom, alt }. A photo is either one of the
     * website's own files ("/images/gallery/…", the first cars, made by scripts/images.mjs) or a
     * picture uploaded in the panel, stored on the public disk ("cars/…_1600x1000.webp", made by
     * BlogImages, with its copies), which is sent as a full address.
     *
     * @return list<array{src: string, zoom: string, alt: string}>
     */
    public function photosForSite(): array
    {
        return collect($this->gallery ?? [])
            ->filter(fn ($photo) => is_array($photo) && filled($photo['image'] ?? null))
            ->map(function (array $photo) {
                $src = self::photoUrl($photo['image']);

                return [
                    'src' => $src,
                    'zoom' => filled($photo['zoom'] ?? null) ? self::photoUrl($photo['zoom']) : $src,
                    'alt' => (string) ($photo['alt'] ?? ''),
                ];
            })
            ->values()
            ->all();
    }

    public static function photoUrl(string $image): string
    {
        return str_starts_with($image, '/') ? $image : BlogImages::url($image);
    }

    /** The terms the owner has not confirmed yet, in the panel's words. */
    public function unconfirmedLabels(): array
    {
        return array_values(array_intersect_key(self::CONFIRMABLE, array_flip($this->unconfirmed ?? [])));
    }

    /** "$3" or "$2.50" a mile; null when the car has no extra mile fee set. */
    public function extraMileLabel(): ?string
    {
        if ($this->extra_mile_usd === null) {
            return null;
        }

        return '$'.(fmod($this->extra_mile_usd, 1.0) === 0.0 ? number_format($this->extra_mile_usd) : number_format($this->extra_mile_usd, 2));
    }
}
