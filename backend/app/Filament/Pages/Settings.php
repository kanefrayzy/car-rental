<?php

namespace App\Filament\Pages;

use App\Support\SiteSettings;
use BackedEnum;
use Filament\Actions\Action;
use Filament\Forms\Components\TextInput;
use Filament\Notifications\Notification;
use Filament\Pages\Page;
use Filament\Schemas\Components\Actions;
use Filament\Schemas\Components\EmbeddedSchema;
use Filament\Schemas\Components\Form;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;

/**
 * Values the owner changes without a developer (user, 2026-10-16): the Instagram link. The
 * deposit was here until 2026-12-01; each car has its own since (Cars). The website picks them up within a minute or two.
 */
class Settings extends Page
{
    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedCog6Tooth;

    protected static ?int $navigationSort = 20;

    public ?array $data = [];

    public function mount(): void
    {
        $this->form->fill([
            'instagram_url' => SiteSettings::instagramUrl(),
        ]);
    }

    public function form(Schema $schema): Schema
    {
        return $schema
            ->statePath('data')
            ->components([
                Section::make('Deposit')
                    ->description('Each car has its own deposit now: open Cars and edit the car.')
                    ->schema([]),
                Section::make('Instagram')
                    ->description('Shown in the footer and on the contact page. Leave it empty to hide it.')
                    ->schema([
                        TextInput::make('instagram_url')
                            ->label('Instagram link')
                            ->placeholder('https://www.instagram.com/yourpage')
                            ->url()
                            ->maxLength(255)
                            ->rule('regex:/^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._\/?=&-]+$/')
                            ->validationMessages(['regex' => 'Paste the full link to the Instagram page, like https://www.instagram.com/yourpage']),
                    ]),
            ]);
    }

    public function content(Schema $schema): Schema
    {
        return $schema->components([
            Form::make([EmbeddedSchema::make('form')])
                ->id('form')
                ->livewireSubmitHandler('save')
                ->footer([
                    Actions::make([
                        Action::make('save')->label('Save')->submit('save')->keyBindings(['mod+s']),
                    ]),
                ]),
        ]);
    }

    public function save(): void
    {
        $state = $this->form->getState();

        SiteSettings::save($state['instagram_url'] ?? null);

        Notification::make()
            ->title('Saved')
            ->body('The website shows the change within a minute or two.')
            ->success()
            ->send();
    }
}
