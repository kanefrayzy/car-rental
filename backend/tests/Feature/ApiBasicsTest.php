<?php

namespace Tests\Feature;

use App\Models\Car;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ApiBasicsTest extends TestCase
{
    use RefreshDatabase;

    public function test_the_car_list_has_the_shape_the_site_expects(): void
    {
        $this->charger(['price_per_day' => 499, 'page_slug' => 'hellcat', 'description' => 'Silver.', 'details' => [['label' => 'Year', 'value' => '2023']], 'highlights' => ['Red calipers']]);
        Car::factory()->create(['is_active' => false]);

        $this->getJson('/api/cars')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0', [
                'slug' => 'dodge-charger-widebody',
                'pageSlug' => 'hellcat',
                'name' => 'Dodge Charger Widebody',
                'fullName' => '2023 Dodge Charger SRT Hellcat Widebody Jailbreak',
                'year' => 2023,
                'category' => 'American Muscle',
                'description' => 'Silver.',
                'pricePerDay' => 499,
                'currency' => 'USD',
                'depositUsd' => 500,
                'milesPerDay' => 110,
                'extraMileUsd' => 3,
                'lateFeePerHourUsd' => 50,
                'minAge' => 21,
                'insurance' => 'Full coverage that extends to a rental car',
                'specs' => [['icon' => 'horsepower', 'value' => '717 HP', 'label' => 'Horsepower']],
                'details' => [['label' => 'Year', 'value' => '2023']],
                'highlights' => ['Red calipers'],
                'gallery' => [[
                    'src' => '/images/gallery/charger-left.webp',
                    'zoom' => '/images/gallery/full/charger-left.webp',
                    'alt' => 'The whole car from the front left',
                ]],
            ]);
    }

    public function test_an_uploaded_photo_is_sent_as_a_full_address(): void
    {
        $this->charger(['gallery' => [['image' => 'cars/abc_1600x1000.webp', 'alt' => 'Side']]]);

        $photo = $this->getJson('/api/cars')->json('data.0.gallery.0');
        $this->assertStringEndsWith('/storage/cars/abc_1600x1000.webp', $photo['src']);
        $this->assertStringStartsWith('http', $photo['src']);
        $this->assertSame($photo['src'], $photo['zoom']);
    }

    public function test_seeding_twice_keeps_one_of_each_car(): void
    {
        $this->seed(DatabaseSeeder::class);
        $this->seed(DatabaseSeeder::class);

        $this->assertSame(['dodge-charger-widebody', 'bmw-330i'], Car::fleetOrder()->pluck('slug')->all());
        foreach (Car::all() as $car) {
            $this->assertCount(4, $car->specs);
            $this->assertNotEmpty($car->gallery);
        }
        $bmw = Car::where('slug', 'bmw-330i')->sole();
        $this->assertSame([125, 300, 150], [$bmw->price_per_day, $bmw->deposit_usd, $bmw->miles_per_day]);
        // Everything else is the Hellcat's, and nothing waits for the owner (user, 2026-12-01).
        $hellcat = Car::where('slug', 'dodge-charger-widebody')->sole();
        $shared = ['extra_mile_usd', 'late_fee_per_hour_usd', 'min_age', 'insurance'];
        $this->assertSame($hellcat->only($shared), $bmw->only($shared));
        $this->assertSame([], $bmw->unconfirmed);
    }

    public function test_seeding_fills_what_an_older_car_lacks_and_keeps_what_the_owner_set(): void
    {
        // The Hellcat as production had it before the fleet: a price the owner changed, no photos.
        $this->charger(['price_per_day' => 549, 'deposit_usd' => 500, 'gallery' => [], 'details' => null, 'description' => null]);

        $this->seed(DatabaseSeeder::class);

        $hellcat = Car::where('slug', 'dodge-charger-widebody')->sole();
        $this->assertSame(549, $hellcat->price_per_day);
        $this->assertCount(7, $hellcat->gallery);
        $this->assertNotEmpty($hellcat->details);
        $this->assertNotEmpty($hellcat->description);
    }

    public function test_only_the_site_may_call_the_api_from_a_browser(): void
    {
        config(['cors.allowed_origins' => ['https://rental.example', 'https://www.rental.example']]);

        $this->getJson('/api/cars', ['Origin' => 'https://rental.example'])
            ->assertHeader('Access-Control-Allow-Origin', 'https://rental.example');

        $this->getJson('/api/cars', ['Origin' => 'https://evil.example'])
            ->assertHeaderMissing('Access-Control-Allow-Origin');

        // With a single allowed site the header always names that site, never the caller.
        config(['cors.allowed_origins' => ['https://rental.example']]);

        $this->getJson('/api/cars', ['Origin' => 'https://evil.example'])
            ->assertHeader('Access-Control-Allow-Origin', 'https://rental.example');
    }

    public function test_errors_are_json_for_api_paths(): void
    {
        $this->get('/api/nothing-here')
            ->assertNotFound()
            ->assertHeader('Content-Type', 'application/json');
    }

    public function test_a_missing_booking_does_not_reveal_how_the_app_is_built(): void
    {
        config(['app.debug' => true]);

        $this->postJson('/api/bookings/01ARZ3NDEKTSV4RRFFQ69G5FAV/deposit')
            ->assertNotFound()
            ->assertExactJson(['message' => 'Not found.']);
    }

    public function test_the_root_says_this_is_an_api(): void
    {
        $this->getJson('/')->assertOk()->assertJsonPath('status', 'ok');
    }
}
