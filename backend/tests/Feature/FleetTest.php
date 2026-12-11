<?php

namespace Tests\Feature;

use App\Enums\BookingStatus;
use App\Enums\HoldStatus;
use App\Filament\Pages\Calendar;
use App\Filament\Resources\Bookings\Pages\ListBookings;
use App\Filament\Resources\Bookings\Pages\ViewBooking;
use App\Filament\Resources\Cars\Pages\CreateCar;
use App\Filament\Resources\Cars\Pages\EditCar;
use App\Filament\Resources\Cars\Pages\ListCars;
use App\Mail\BookingConfirmed;
use App\Mail\BookingRequestConfirmation;
use App\Mail\BookingRequestReceived;
use App\Models\BlockedPeriod;
use App\Models\Booking;
use App\Models\Car;
use App\Models\User;
use App\Services\BookingManager;
use App\Services\Deposits\CardSetup;
use App\Services\Deposits\HoldGateway;
use App\Services\Deposits\HoldResult;
use App\Services\Deposits\SavedCard;
use Carbon\CarbonImmutable;
use Filament\Facades\Filament;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Queue\CallQueuedClosure;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Livewire\Livewire;
use Tests\TestCase;

/**
 * A fleet instead of one car (2026-12-01): each car has its own dates, price, deposit, miles
 * and fees, and the owner adds the next car in the admin panel without a developer.
 */
class FleetTest extends TestCase
{
    use RefreshDatabase;

    private Car $hellcat;

    private Car $bmw;

    protected function setUp(): void
    {
        parent::setUp();

        Mail::fake();
        Storage::fake('public');
        Filament::setCurrentPanel('admin');
        config(['rental.owner_email' => 'owner@example.com', 'rental.deposit.mode' => 'hold']);

        $this->hellcat = $this->charger(['name' => 'Dodge Charger Widebody', 'page_slug' => 'hellcat']);
        $this->bmw = Car::factory()->bmw()->create(['extra_mile_usd' => 2.5, 'late_fee_per_hour_usd' => 40]);
    }

    private function availability(string $carSlug, string $pickup = '2026-10-20', string $return = '2026-10-23')
    {
        return $this->postJson('/api/availability', [
            'carSlug' => $carSlug,
            'pickupDate' => $pickup,
            'pickupTime' => '10:00',
            'returnDate' => $return,
            'returnTime' => '10:00',
        ]);
    }

    private function book(string $carSlug, array $overrides = []): Booking
    {
        $this->postJson('/api/bookings', $this->bookingPayload(['carSlug' => $carSlug, ...$overrides]))->assertCreated();

        return Booking::latest('id')->firstOrFail();
    }

    // Availability -------------------------------------------------------------------------

    public function test_a_hellcat_booking_never_blocks_the_bmw_and_the_other_way_round(): void
    {
        $hellcat = $this->book('dodge-charger-widebody');
        app(BookingManager::class)->confirm($hellcat);

        $this->availability('dodge-charger-widebody')->assertJsonPath('available', false);
        $this->availability('bmw-330i')->assertJsonPath('available', true);
        // Same dates, the other car: accepted.
        $bmw = $this->book('bmw-330i');
        app(BookingManager::class)->confirm($bmw);

        // Next week the BMW is booked first; the Hellcat stays free.
        $this->book('bmw-330i', ['pickupDate' => '2026-10-27', 'returnDate' => '2026-10-29']);
        $this->availability('bmw-330i', '2026-10-28', '2026-10-30')->assertJsonPath('available', false);
        $this->availability('dodge-charger-widebody', '2026-10-28', '2026-10-30')->assertJsonPath('available', true);

        // And a second request for a booked car is still refused.
        $this->postJson('/api/bookings', $this->bookingPayload(['carSlug' => 'bmw-330i']))->assertConflict();
    }

    public function test_closed_dates_close_one_car_only(): void
    {
        BlockedPeriod::create(['car_id' => $this->bmw->id, 'starts_on' => '2026-10-21', 'ends_on' => '2026-10-21', 'note' => 'Service']);

        $this->availability('bmw-330i')
            ->assertJsonPath('available', false)
            // Closed dates are whole days, and the owner's note stays in the panel.
            ->assertJsonPath('taken', [['fromDate' => '2026-10-21', 'fromTime' => null, 'toDate' => '2026-10-21', 'toTime' => null]]);
        $this->availability('dodge-charger-widebody')->assertJsonPath('available', true);
    }

    public function test_a_hidden_car_cannot_be_checked_or_booked(): void
    {
        $this->bmw->update(['is_active' => false]);

        $this->availability('bmw-330i')->assertUnprocessable()->assertJsonValidationErrors('carSlug');
        $this->postJson('/api/bookings', $this->bookingPayload(['carSlug' => 'bmw-330i']))->assertUnprocessable();
        $this->getJson('/api/cars')->assertJsonCount(1, 'data')->assertJsonPath('data.0.slug', 'dodge-charger-widebody');
    }

    // Price, tax, miles and deposit --------------------------------------------------------

    public function test_each_car_is_quoted_on_its_own_terms(): void
    {
        $this->availability('bmw-330i')->assertExactJson([
            'available' => true,
            'days' => 3,
            'pricePerDay' => 125,
            'totalUsd' => 375,
            'taxRate' => 8.625,
            'taxUsd' => 32.34,
            'totalWithTaxUsd' => 407.34,
            'depositUsd' => 300,
            'milesPerDay' => 150,
            'extraMileUsd' => 2.5,
        ]);
        $this->availability('dodge-charger-widebody')
            ->assertJsonPath('totalUsd', 1497)
            ->assertJsonPath('taxUsd', 129.12)
            ->assertJsonPath('depositUsd', 500)
            ->assertJsonPath('milesPerDay', 110);
    }

    public function test_a_booking_keeps_its_cars_price_deposit_miles_and_fees(): void
    {
        $this->postJson('/api/bookings', $this->bookingPayload(['carSlug' => 'bmw-330i']))
            ->assertCreated()
            ->assertJsonPath('depositUsd', 300);
        $bmw = Booking::latest('id')->firstOrFail();
        $this->assertSame(
            [$this->bmw->id, 125, 375, 32.34, 300, 150, 2.5, 40],
            [$bmw->car_id, $bmw->price_per_day, $bmw->total_usd, $bmw->tax_usd, $bmw->deposit_usd, $bmw->miles_per_day, $bmw->extra_mile_usd, $bmw->late_fee_per_hour_usd],
        );

        $hellcat = $this->book('dodge-charger-widebody');
        $this->assertSame([499, 500, 110, 3.0, 50], [$hellcat->price_per_day, $hellcat->deposit_usd, $hellcat->miles_per_day, $hellcat->extra_mile_usd, $hellcat->late_fee_per_hour_usd]);

        // The owner changes the BMW's terms; the request already sent keeps its own.
        $this->bmw->update(['price_per_day' => 150, 'deposit_usd' => 400, 'miles_per_day' => 100]);
        $this->assertSame([125, 300, 150], [$bmw->refresh()->price_per_day, $bmw->deposit_usd, $bmw->miles_per_day]);
    }

    public function test_the_booking_page_and_emails_name_the_car_and_its_numbers(): void
    {
        $booking = $this->book('bmw-330i');

        $this->getJson($this->uploadPath($booking))
            ->assertOk()
            ->assertJsonPath('carSlug', 'bmw-330i')
            ->assertJsonPath('carName', '2024 BMW 330i xDrive')
            ->assertJsonPath('carShortName', 'BMW 330i xDrive')
            ->assertJsonPath('depositUsd', 300)
            ->assertJsonPath('milesPerDay', 150)
            ->assertJsonPath('extraMileUsd', 2.5);

        Mail::assertSent(BookingRequestConfirmation::class, function (BookingRequestConfirmation $mail) {
            $html = $mail->render();

            return str_contains($html, '2024 BMW 330i xDrive')
                && str_contains($html, '$300')
                && ! str_contains($html, '$500')
                && str_contains($html, '150 a day (450 in all), then $2.50 a mile')
                && str_contains($html, '3 days × $125 = $375');
        });
        Mail::assertSent(BookingRequestReceived::class, fn (BookingRequestReceived $mail) => str_contains($mail->render(), 'wants the 2024 BMW 330i xDrive')
            && str_contains($mail->render(), '$300 hold'));

        app(BookingManager::class)->confirm($booking->refresh());
        Mail::assertSent(BookingConfirmed::class, fn (BookingConfirmed $mail) => str_contains($mail->render(), 'the 2024 BMW 330i xDrive is reserved for you')
            && str_contains($mail->render(), '$300 refundable hold'));
    }

    public function test_the_hold_is_the_cars_own_deposit(): void
    {
        $gateway = $this->fakeHoldGateway();
        $this->travelTo(CarbonImmutable::parse('2026-11-11 12:00', 'America/New_York'));
        $pickup = ['pickupDate' => '2026-11-14', 'returnDate' => '2026-11-16'];
        $bmw = $this->book('bmw-330i', $pickup);
        $hellcat = $this->book('dodge-charger-widebody', $pickup);
        foreach ([$bmw, $hellcat] as $booking) {
            $booking->update([
                'status' => BookingStatus::CardSaved,
                'stripe_customer_id' => 'cus_1',
                'stripe_payment_method_id' => 'pm_visa',
                'card_label' => 'Visa •••• 4242',
                'card_saved_at' => now(),
                'hold_authorized_at' => now(),
                'hold_status' => HoldStatus::Scheduled,
            ]);
        }

        $this->travelTo(CarbonImmutable::parse('2026-11-13 10:00', 'America/New_York'));
        $this->artisan('bookings:deposit-holds')->assertSuccessful();

        $cents = collect($gateway->holds)->pluck('cents', 'booking')->all();
        $this->assertSame([$bmw->public_id => 30000, $hellcat->public_id => 50000], $cents);
        $this->assertSame(HoldStatus::OnHold, $bmw->refresh()->hold_status);
    }

    // Bookings from before the fleet -------------------------------------------------------

    public function test_bookings_from_before_the_fleet_are_the_hellcats_with_its_terms(): void
    {
        // The database as production has it before 2026-12-01: one car, its bookings, and the
        // deposit on the Settings page.
        // Only the fleet migration, whatever came after it.
        Artisan::call('migrate:rollback', ['--path' => 'database/migrations/2026_12_01_000001_add_fleet_fields_to_cars_table.php']);
        DB::table('bookings')->delete();
        DB::table('cars')->delete();
        $carId = DB::table('cars')->insertGetId([
            'slug' => 'dodge-charger-widebody', 'name' => 'Dodge Charger Widebody',
            'full_name' => '2023 Dodge Charger SRT Hellcat Widebody Jailbreak', 'category' => 'American Muscle',
            'price_per_day' => 549, 'specs' => '[]', 'gallery' => '[]', 'is_active' => true, 'position' => 0,
            'created_at' => now(), 'updated_at' => now(),
        ]);
        DB::table('settings')->updateOrInsert(['key' => 'deposit_usd'], ['value' => '500']);
        $old = Booking::factory()->make(['car_id' => $carId, 'deposit_usd' => 1000, 'deposit_mode' => 'charge'])->getAttributes();
        DB::table('bookings')->insert([
            ...array_diff_key($old, array_flip(['miles_per_day', 'extra_mile_usd', 'late_fee_per_hour_usd'])),
            'public_id' => (string) Str::ulid(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        Artisan::call('migrate');
        $this->seed();

        $hellcat = Car::where('slug', 'dodge-charger-widebody')->sole();
        $this->assertSame(['hellcat', 549, 500, 110, 3.0, 50, 21], [
            $hellcat->page_slug, $hellcat->price_per_day, $hellcat->deposit_usd, $hellcat->miles_per_day,
            $hellcat->extra_mile_usd, $hellcat->late_fee_per_hour_usd, $hellcat->min_age,
        ]);
        $booking = Booking::sole();
        $this->assertSame($hellcat->id, $booking->car_id);
        $this->assertSame([1000, 'charge', 110, 3.0, 50], [$booking->deposit_usd, $booking->deposit_mode, $booking->miles_per_day, $booking->extra_mile_usd, $booking->late_fee_per_hour_usd]);
        $this->assertTrue(Car::where('slug', 'bmw-330i')->exists());

        // The panel and the emails still read it as the Hellcat's, with its own deposit.
        $this->actingAs(User::factory()->create());
        Livewire::test(ViewBooking::class, ['record' => $booking->getRouteKey()])
            ->assertSee('2023 Dodge Charger SRT Hellcat Widebody Jailbreak')
            ->assertSee('110 a day');
        $html = (new BookingConfirmed($booking->load('car')))->render();
        $this->assertStringContainsString('the 2023 Dodge Charger SRT Hellcat Widebody Jailbreak is reserved for you', $html);
        $this->assertStringContainsString('$1,000', $html);
    }

    // The admin panel ----------------------------------------------------------------------

    public function test_a_third_car_is_added_in_the_panel_and_can_be_booked_without_code(): void
    {
        $this->actingAs(User::factory()->create());

        Livewire::test(CreateCar::class)
            ->fillForm([
                'name' => 'Porsche 911',
                'full_name' => '2022 Porsche 911 Carrera',
                'year' => 2022,
                'category' => 'Sports Car',
                'slug' => 'porsche-911',
                'page_slug' => 'porsche-911',
                'description' => 'Guards Red.',
                'price_per_day' => 650,
                'deposit_usd' => 1000,
                'miles_per_day' => 100,
                'extra_mile_usd' => 4,
                'late_fee_per_hour_usd' => 75,
                'min_age' => 25,
                'insurance' => 'Full coverage',
                'specs' => [['icon' => 'seats', 'value' => '4 seats', 'label' => 'Seating']],
                'details' => [['label' => 'Exterior', 'value' => 'Guards Red']],
                'highlights' => ['Sport exhaust'],
                'gallery' => [['upload' => [(string) Str::uuid() => UploadedFile::fake()->image('911.jpg', 1200, 750)], 'alt' => 'Red 911 from the front left']],
            ])
            ->call('create')
            ->assertHasNoFormErrors();

        $car = Car::where('slug', 'porsche-911')->sole();
        $this->assertSame([650, 1000, 100, 4.0, 75, 25, true, 2], [
            $car->price_per_day, $car->deposit_usd, $car->miles_per_day, $car->extra_mile_usd,
            $car->late_fee_per_hour_usd, $car->min_age, $car->is_active, $car->position,
        ]);
        // The photo is a WebP, with its smaller copies, on the public disk.
        $photo = $car->gallery[0]['image'];
        $this->assertMatchesRegularExpression('#^cars/[a-z0-9]+_1200x750\.webp$#', $photo);
        Storage::disk('public')->assertExists([$photo, str_replace('.webp', '-480.webp', $photo), str_replace('.webp', '-800.webp', $photo)]);

        // The website gets it, with the photo as a full address, after the first two cars.
        $api = $this->getJson('/api/cars')->assertJsonCount(3, 'data');
        $this->assertSame('porsche-911', $api->json('data.2.slug'));
        $this->assertSame('porsche-911', $api->json('data.2.pageSlug'));
        $this->assertStringEndsWith('/storage/'.$photo, $api->json('data.2.gallery.0.src'));
        $this->assertSame('Red 911 from the front left', $api->json('data.2.gallery.0.alt'));

        // And it can be checked and booked on its own terms.
        $this->availability('porsche-911')->assertJsonPath('available', true)->assertJsonPath('totalUsd', 1950)->assertJsonPath('depositUsd', 1000);
        $booking = $this->book('porsche-911');
        $this->assertSame([1000, 100, 4.0], [$booking->deposit_usd, $booking->miles_per_day, $booking->extra_mile_usd]);
        Mail::assertSent(BookingRequestConfirmation::class, fn ($mail) => str_contains($mail->render(), '2022 Porsche 911 Carrera') && str_contains($mail->render(), '$1,000'));

        // Its booking appears under its own filter.
        Livewire::test(ListBookings::class)
            ->filterTable('car', [$car->id])
            ->assertCanSeeTableRecords([$booking])
            ->assertCountTableRecords(1);
    }

    public function test_the_car_form_refuses_bad_addresses_and_missing_photos(): void
    {
        $this->actingAs(User::factory()->create());

        Livewire::test(CreateCar::class)
            ->fillForm([
                'name' => 'X', 'full_name' => 'X', 'category' => 'X',
                'slug' => 'BMW 330i', 'page_slug' => 'blog',
                'price_per_day' => 100, 'deposit_usd' => 100, 'miles_per_day' => 100, 'extra_mile_usd' => 1,
                'late_fee_per_hour_usd' => 10, 'min_age' => 21, 'insurance' => 'Full coverage',
                'specs' => [['icon' => 'seats', 'value' => '4 seats', 'label' => 'Seating']],
                'gallery' => [],
            ])
            ->call('create')
            ->assertHasFormErrors(['slug' => 'regex', 'page_slug' => 'not_in', 'gallery']);

        Livewire::test(CreateCar::class)
            ->fillForm(['slug' => 'bmw-330i', 'page_slug' => 'hellcat'])
            ->call('create')
            ->assertHasFormErrors(['slug' => 'unique', 'page_slug' => 'unique']);
    }

    public function test_editing_a_car_keeps_its_website_photos_and_its_booking_address(): void
    {
        $this->actingAs(User::factory()->create());
        $this->hellcat->update(['gallery' => [
            ['image' => '/images/gallery/charger-left.webp', 'zoom' => '/images/gallery/full/charger-left.webp', 'alt' => 'Left'],
            ['image' => '/images/gallery/charger-rear.webp', 'zoom' => '/images/gallery/full/charger-rear.webp', 'alt' => 'Rear'],
        ]]);

        Livewire::test(EditCar::class, ['record' => $this->hellcat->getRouteKey()])
            ->assertSee('Website photo')
            ->fillForm(['deposit_usd' => 600, 'unconfirmed' => ['deposit_usd']])
            ->call('save')
            ->assertHasNoFormErrors();

        $hellcat = $this->hellcat->refresh();
        $this->assertSame('dodge-charger-widebody', $hellcat->slug);
        $this->assertSame(600, $hellcat->deposit_usd);
        $this->assertSame(['Deposit'], $hellcat->unconfirmedLabels());
        $this->assertSame(['/images/gallery/charger-left.webp', '/images/gallery/charger-rear.webp'], array_column($hellcat->gallery, 'image'));
        $this->assertSame('/images/gallery/full/charger-rear.webp', $hellcat->gallery[1]['zoom']);
        $this->postJson('/api/bookings', $this->bookingPayload())->assertJsonPath('depositUsd', 600);
    }

    public function test_a_replaced_upload_is_deleted_a_day_later(): void
    {
        Queue::fake();
        $this->actingAs(User::factory()->create());
        Livewire::test(EditCar::class, ['record' => $this->bmw->getRouteKey()])
            ->fillForm(['gallery' => [['upload' => [(string) Str::uuid() => UploadedFile::fake()->image('a.jpg', 1200, 800)], 'alt' => 'First']]])
            ->call('save')
            ->assertHasNoFormErrors();
        $first = $this->bmw->refresh()->gallery[0]['image'];
        Storage::disk('public')->assertExists($first);

        Livewire::test(EditCar::class, ['record' => $this->bmw->getRouteKey()])
            ->fillForm(['gallery' => [['upload' => [(string) Str::uuid() => UploadedFile::fake()->image('b.jpg', 1200, 800)], 'alt' => 'Second']]])
            ->call('save')
            ->assertHasNoFormErrors();

        // The website's cached pages may still show the old photo for a while: it stays a day.
        Storage::disk('public')->assertExists($first);
        $cleanup = null;
        Queue::assertPushed(CallQueuedClosure::class, function (CallQueuedClosure $job) use (&$cleanup) {
            $cleanup = $job;

            return $job->delay !== null && now()->addDay()->diffInMinutes($job->delay) < 1;
        });

        $cleanup->handle(app());
        Storage::disk('public')->assertMissing($first);
        Storage::disk('public')->assertExists($this->bmw->refresh()->gallery[0]['image']);
    }

    public function test_the_owner_hides_and_shows_a_car_from_the_list(): void
    {
        $this->actingAs(User::factory()->create());

        $this->get('/be/cars')->assertOk()->assertSee('BMW 330i xDrive')->assertSee('$125');
        Livewire::test(ListCars::class)->callTableAction('toggle', $this->bmw);
        $this->assertFalse($this->bmw->refresh()->is_active);
        $this->getJson('/api/cars')->assertJsonCount(1, 'data');

        Livewire::test(ListCars::class)->callTableAction('toggle', $this->bmw);
        $this->assertTrue($this->bmw->refresh()->is_active);
    }

    public function test_the_calendar_shows_one_car_or_all_with_their_names(): void
    {
        $this->actingAs(User::factory()->create());
        $this->book('dodge-charger-widebody', ['name' => 'Hal Hellcat']);
        $this->book('bmw-330i', ['name' => 'Bea Bimmer']);

        Livewire::test(Calendar::class)
            ->assertSee('Dodge Charger Widebody: Hal Hellcat')
            ->assertSee('BMW 330i xDrive: Bea Bimmer')
            ->set('car', 'bmw-330i')
            ->assertSee('Bea Bimmer')
            ->assertDontSee('Hal Hellcat');
    }

    /** The fake Stripe of DepositHoldTest, reduced to what placing a hold needs. */
    private function fakeHoldGateway(): object
    {
        $gateway = new class implements HoldGateway
        {
            public array $holds = [];

            public function enabled(): bool
            {
                return true;
            }

            public function startCardSetup(Booking $booking): CardSetup
            {
                return new CardSetup('cus_1', 'seti_1', 'seti_1_secret');
            }

            public function savedCard(string $setupIntentId): ?SavedCard
            {
                return new SavedCard('pm_visa', 'Visa •••• 4242');
            }

            public function placeHold(Booking $booking, int $cents, string $key): HoldResult
            {
                $this->holds[] = ['booking' => $booking->public_id, 'cents' => $cents];

                return new HoldResult('held', 'pi_hold_'.count($this->holds), CarbonImmutable::now()->addDays(7));
            }

            public function holdState(string $intentId): HoldResult
            {
                return new HoldResult('held', $intentId, CarbonImmutable::now()->addDays(7));
            }

            public function resumeHold(string $intentId): ?string
            {
                return null;
            }

            public function detachCard(string $paymentMethodId): void {}

            public function releaseHold(string $intentId): void {}

            public function captureHold(string $intentId, int $cents): void {}

            public function chargeSavedCard(Booking $booking, int $cents, string $description, string $key): HoldResult
            {
                return new HoldResult('succeeded', 'pi_charge');
            }
        };
        $this->app->instance(HoldGateway::class, $gateway);

        return $gateway;
    }
}
