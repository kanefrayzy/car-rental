<?php

namespace Tests\Feature;

use App\Filament\Pages\Settings;
use App\Models\User;
use Filament\Facades\Filament;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Livewire\Livewire;
use Tests\TestCase;

/**
 * The Settings page. The deposit was here until 2026-12-01; each car has its own since
 * (FleetTest). The API still names the default deposit for a website build from before.
 */
class SettingsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        Mail::fake();
        Filament::setCurrentPanel('admin');
        $this->actingAs(User::factory()->create());
        config(['rental.deposit.amount_usd' => 500]);
    }

    public function test_the_api_gives_the_defaults_until_the_owner_saves_something(): void
    {
        $this->getJson('/api/settings')->assertExactJson(['depositUsd' => 500, 'depositMode' => 'hold', 'instagramUrl' => null]);
    }

    public function test_the_owner_sets_instagram_and_the_page_points_to_the_cars_for_the_deposit(): void
    {
        Livewire::test(Settings::class)
            ->assertSee('Each car has its own deposit now')
            ->assertFormFieldDoesNotExist('deposit_usd')
            ->set('data.instagram_url', 'https://www.instagram.com/buenoexotics')
            ->call('save')
            ->assertHasNoFormErrors();

        $this->getJson('/api/settings')
            ->assertExactJson(['depositUsd' => 500, 'depositMode' => 'hold', 'instagramUrl' => 'https://www.instagram.com/buenoexotics']);
    }

    public function test_bad_values_are_refused(): void
    {
        Livewire::test(Settings::class)
            ->set('data.instagram_url', 'https://example.com/page')
            ->call('save')
            ->assertHasFormErrors(['instagram_url']);
    }

    public function test_an_empty_instagram_link_hides_it(): void
    {
        Livewire::test(Settings::class)
            ->set('data.instagram_url', 'https://www.instagram.com/buenoexotics')
            ->call('save');
        Livewire::test(Settings::class)
            ->set('data.instagram_url', '')
            ->call('save')
            ->assertHasNoFormErrors();

        $this->getJson('/api/settings')->assertJsonPath('instagramUrl', null);
    }

    public function test_the_page_is_for_signed_in_owners_only(): void
    {
        auth()->logout();

        $this->get('/be/settings')->assertRedirect();
        $this->getJson('/api/settings')->assertOk();
    }
}
