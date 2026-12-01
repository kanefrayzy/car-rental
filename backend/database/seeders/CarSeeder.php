<?php

namespace Database\Seeders;

use App\Models\Car;
use Illuminate\Database\Seeder;

/**
 * The fleet the site started with. Mirrors frontend/config/cars.ts, which is the website's
 * fallback while the API cannot be reached: the slugs must match, because the site sends them
 * with every availability check and booking. Cars after these are added in the admin panel.
 *
 * Safe to run on every deploy: it adds a car only if it is missing and never overwrites a price
 * or text that was changed in the database afterwards.
 */
class CarSeeder extends Seeder
{
    public function run(): void
    {
        foreach (self::cars() as $attributes) {
            $car = Car::firstOrCreate(['slug' => $attributes['slug']], $attributes);
            if ($car->wasRecentlyCreated) {
                continue;
            }

            // A car from before the fleet fields (the Hellcat in production): fill what is still
            // empty, keep everything the owner already set.
            foreach ($attributes as $key => $value) {
                if (blank($car->getAttribute($key)) && ! blank($value)) {
                    $car->setAttribute($key, $value);
                }
            }
            $car->save();
        }
    }

    /** @return list<array<string, mixed>> */
    public static function cars(): array
    {
        return [self::hellcat(), self::bmw()];
    }

    /**
     * The Hellcat's terms beyond price, miles and deposit (client, 2026-10-14 and 2026-10-20),
     * which the BMW shares (user, 2026-12-01). The site has the same: hellcatTerms in
     * frontend/config/cars.ts.
     */
    private const HELLCAT_TERMS = [
        'extra_mile_usd' => 3,
        'late_fee_per_hour_usd' => 50,
        'min_age' => 21,
        'insurance' => 'Full coverage that extends to a rental car',
        'unconfirmed' => [],
    ];

    /** The specs are the Hellcat's (CHARGER_TRIM in frontend/config/cars.ts). */
    private static function hellcat(): array
    {
        $photo = fn (string $name, string $alt) => [
            'image' => "/images/gallery/{$name}.webp",
            'zoom' => "/images/gallery/full/{$name}.webp",
            'alt' => $alt,
        ];

        return [
            'slug' => 'dodge-charger-widebody',
            'page_slug' => 'hellcat',
            'name' => 'Dodge Charger Widebody',
            'full_name' => '2023 Dodge Charger SRT Hellcat Widebody Jailbreak',
            'year' => 2023,
            'category' => 'American Muscle',
            'description' => 'A 2023 Dodge Charger SRT Hellcat Widebody Jailbreak in silver with a satin black hood, a black roof and red leather inside. 717 horsepower and 650 lb-ft of torque, 0 to 60 mph in 3.6 seconds and a 196 mph top speed, with room for five.',
            // Confirmed by the client on 2026-10-14 ($499, 110 miles, $3, 21) and 2026-10-20 ($50 an hour).
            'price_per_day' => 499,
            'deposit_usd' => 500,
            'miles_per_day' => 110,
            ...self::HELLCAT_TERMS,
            'specs' => [
                ['icon' => 'horsepower', 'value' => '717 HP', 'label' => 'Horsepower'],
                ['icon' => 'acceleration', 'value' => '3.6 s', 'label' => '0–60 mph'],
                ['icon' => 'topSpeed', 'value' => '196 mph', 'label' => 'Top speed'],
                ['icon' => 'seats', 'value' => '5 seats', 'label' => 'Seating'],
            ],
            'details' => [
                ['label' => 'Year', 'value' => '2023'],
                ['label' => 'Horsepower', 'value' => '717 hp'],
                ['label' => 'Torque', 'value' => '650 lb-ft'],
                ['label' => '0 to 60 mph', 'value' => '3.6 s'],
                ['label' => 'Top speed', 'value' => '196 mph'],
                ['label' => 'Drivetrain', 'value' => 'Rear-wheel drive'],
                ['label' => 'Exterior', 'value' => 'Silver, satin black hood, black roof'],
                ['label' => 'Interior', 'value' => 'Red leather'],
                ['label' => 'Seats', 'value' => '5'],
            ],
            'highlights' => [
                'Widebody fender flares',
                'Satin black wheels and red brake calipers',
                'Smoked headlights',
                'Red perforated leather seats',
                'Flat-bottom SRT steering wheel',
            ],
            // The website's own files (scripts/images.mjs); the order is the gallery's.
            'gallery' => [
                $photo('charger-left', 'The whole car from the front left: satin black wheels, red calipers, black roof'),
                $photo('charger-front-three-quarter', 'Freshly washed Charger Widebody from the front three-quarter: black hood, smoked headlights, widebody flares'),
                $photo('charger-interior', "Red leather front seats and the SRT steering wheel through the open driver's door"),
                $photo('charger-rear-seats', 'Red leather rear bench seen through the open rear door'),
                $photo('charger-rear', 'Rear three-quarter view at sunset with the full-width tail light lit'),
                $photo('charger-front', 'Front of the silver Charger Widebody at dusk, headlights on, black hood'),
                $photo('charger-headlights', 'Headlights on at dusk, with the hood scoop and red front side marker'),
            ],
            'is_active' => true,
            'position' => 0,
        ];
    }

    /**
     * The 2024 BMW 330i xDrive (owner, 2026-12-01: $125 a day, 150 miles a day, $300 deposit).
     * Facts only from the dealer's listing (design/car/bmw-330i/listing-facts.md): it gives no
     * horsepower or acceleration figures, so the site shows none.
     * Everything else (extra mile fee, late fee, minimum age, insurance, delivery) is the
     * Hellcat's (user, 2026-12-01).
     */
    private static function bmw(): array
    {
        $photo = fn (string $name, string $alt) => [
            'image' => "/images/gallery/bmw-330i-{$name}.webp",
            'zoom' => "/images/gallery/full/bmw-330i-{$name}.webp",
            'alt' => $alt,
        ];

        return [
            'slug' => 'bmw-330i',
            'page_slug' => 'bmw-330i',
            'name' => 'BMW 330i xDrive',
            'full_name' => '2024 BMW 330i xDrive',
            'year' => 2024,
            'category' => 'Sport Sedan',
            'description' => 'A 2024 BMW 330i xDrive in Black Sapphire Metallic with a Tacora Red interior. It has the M Sport Package with M Sport brakes and red calipers, 19-inch Jet Black M wheels and Shadowline trim, a 2.0-liter turbocharged four-cylinder, an 8-speed Sport automatic and full-time all-wheel drive. Five seats, a power moonroof and a heated steering wheel.',
            'price_per_day' => 125,
            'deposit_usd' => 300,
            'miles_per_day' => 150,
            ...self::HELLCAT_TERMS,
            'specs' => [
                ['icon' => 'engine', 'value' => '2.0L turbo', 'label' => 'Engine'],
                ['icon' => 'drivetrain', 'value' => 'AWD', 'label' => 'Drivetrain'],
                ['icon' => 'transmission', 'value' => '8-speed', 'label' => 'Automatic'],
                ['icon' => 'seats', 'value' => '5 seats', 'label' => 'Seating'],
            ],
            'details' => [
                ['label' => 'Year', 'value' => '2024'],
                ['label' => 'Body', 'value' => '4-door sedan'],
                ['label' => 'Engine', 'value' => '2.0L turbocharged 4-cylinder'],
                ['label' => 'Transmission', 'value' => '8-speed Sport automatic'],
                ['label' => 'Drivetrain', 'value' => 'Full-time all-wheel drive (xDrive)'],
                ['label' => 'Exterior', 'value' => 'Black Sapphire Metallic'],
                ['label' => 'Interior', 'value' => 'Tacora Red'],
                ['label' => 'Seats', 'value' => '5'],
                ['label' => 'Fuel economy', 'value' => '24 city / 33 highway mpg (EPA estimate)'],
            ],
            'highlights' => [
                'M Sport Package and M Sport Package Pro',
                'M Sport brakes with red calipers',
                '19-inch M Double-Spoke Jet Black wheels',
                'Shadowline trim and black mirror caps',
                'Power moonroof',
                'Heated steering wheel and heated seats',
                'Apple CarPlay and Android Auto',
                'Navigation and wireless charging',
            ],
            'gallery' => [
                $photo('front-left', 'Black Sapphire BMW 330i xDrive from the front left, LED headlights on'),
                $photo('side', 'Side profile of the black BMW 330i with Jet Black M wheels and red brake calipers'),
                $photo('rear-three-quarter', 'Rear three-quarter view of the BMW 330i with its tail lights on'),
                $photo('dashboard', 'Dashboard of the BMW 330i: M steering wheel, curved display, Tacora Red seats'),
                $photo('front-seats', "Tacora Red front sport seats through the open driver's door"),
                $photo('rear-seats', 'Tacora Red rear bench seen through the open rear door'),
                $photo('front', 'The BMW 330i head on, black kidney grille and LED headlights'),
                $photo('rear', 'The BMW 330i from behind, with two exhaust tips'),
                $photo('wheel', '19-inch Jet Black M wheel with a red M Sport brake caliper'),
                $photo('headlight', 'Full LED headlight of the BMW 330i'),
                $photo('moonroof', 'Power moonroof above the Tacora Red seats'),
                $photo('trunk', 'Open trunk of the BMW 330i'),
            ],
            'is_active' => true,
            'position' => 1,
        ];
    }
}
