<?php

namespace Database\Factories;

use App\Models\Car;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Car>
 */
class CarFactory extends Factory
{
    public function definition(): array
    {
        $slug = fake()->unique()->slug(3);

        return [
            'slug' => $slug,
            'page_slug' => $slug,
            'name' => 'Dodge Charger Widebody',
            'full_name' => '2023 Dodge Charger SRT Hellcat Widebody Jailbreak',
            'year' => 2023,
            'category' => 'American Muscle',
            'price_per_day' => 499,
            'deposit_usd' => 500,
            'miles_per_day' => 110,
            'extra_mile_usd' => 3,
            'late_fee_per_hour_usd' => 50,
            'min_age' => 21,
            'insurance' => 'Full coverage that extends to a rental car',
            'specs' => [
                ['icon' => 'horsepower', 'value' => '717 HP', 'label' => 'Horsepower'],
            ],
            'gallery' => [
                ['image' => '/images/gallery/charger-left.webp', 'zoom' => '/images/gallery/full/charger-left.webp', 'alt' => 'The whole car from the front left'],
            ],
            'is_active' => true,
            'position' => 0,
        ];
    }

    /** The second car: the 2024 BMW 330i xDrive on its own terms. */
    public function bmw(): static
    {
        return $this->state([
            'slug' => 'bmw-330i',
            'page_slug' => 'bmw-330i',
            'name' => 'BMW 330i xDrive',
            'full_name' => '2024 BMW 330i xDrive',
            'year' => 2024,
            'category' => 'Sport Sedan',
            'price_per_day' => 125,
            'deposit_usd' => 300,
            'miles_per_day' => 150,
            'position' => 1,
        ]);
    }
}
