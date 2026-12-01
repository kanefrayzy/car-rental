<?php

namespace App\Filament\Resources\Cars\Schemas;

use App\Models\Car;
use App\Services\BlogImages;
use App\Support\SiteSettings;
use Filament\Forms\Components\CheckboxList;
use Filament\Forms\Components\FileUpload;
use Filament\Forms\Components\Hidden;
use Filament\Forms\Components\Repeater;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TagsInput;
use Filament\Forms\Components\Textarea;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\Toggle;
use Filament\Forms\Components\ViewField;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;
use Livewire\Features\SupportFileUploads\TemporaryUploadedFile;
use RuntimeException;

/**
 * Everything about a car that the website shows, and its terms (2026-12-01: "so the next cars
 * can be added without code"). Photos are uploaded here and saved as WebP with smaller copies
 * (BlogImages, the blog's pictures); the first cars' photos are the website's own files and
 * show as a preview with their alt text.
 */
class CarForm
{
    public const PHOTO_DIRECTORY = 'cars';

    private const SLUG_PATTERN = '/^[a-z0-9]+(?:-[a-z0-9]+)*$/';

    public static function configure(Schema $schema): Schema
    {
        $site = rtrim((string) config('rental.frontend_url'), '/');

        return $schema
            ->columns(['default' => 1, 'lg' => 2])
            ->components([
                Section::make('The car')
                    ->description('How the website names and describes it.')
                    ->columnSpanFull()
                    ->columns(['default' => 1, 'md' => 2])
                    ->schema([
                        TextInput::make('name')
                            ->label('Short name')
                            ->helperText('Headings and cards, like “BMW 330i xDrive”.')
                            ->required()
                            ->maxLength(60),
                        TextInput::make('full_name')
                            ->label('Full name')
                            ->helperText('With the year, like “2024 BMW 330i xDrive”. Emails and the booking page use it.')
                            ->required()
                            ->maxLength(120),
                        TextInput::make('year')
                            ->integer()
                            ->minValue(1950)
                            ->maxValue((int) date('Y') + 2),
                        TextInput::make('category')
                            ->helperText('A few words above the name, like “Sport Sedan”.')
                            ->required()
                            ->maxLength(40),
                        TextInput::make('slug')
                            ->label('Booking address')
                            ->prefix('/book/')
                            ->helperText(fn (?Car $record): string => $record
                                ? 'Fixed once the car exists: links, ads and bookings use it.'
                                : 'Lowercase letters, numbers and dashes. Cannot be changed later.')
                            ->disabled(fn (?Car $record): bool => $record !== null)
                            ->dehydrated(fn (?Car $record): bool => $record === null)
                            ->required()
                            ->maxLength(60)
                            ->regex(self::SLUG_PATTERN)
                            ->unique(ignoreRecord: true)
                            ->validationMessages(['regex' => 'Use lowercase letters, numbers and dashes only, like bmw-330i.']),
                        TextInput::make('page_slug')
                            ->label('Page address')
                            ->prefix('/')
                            ->suffix('/rental')
                            ->helperText('The car’s page on the website. Changing it breaks links to the old address.')
                            ->required()
                            ->maxLength(60)
                            ->regex(self::SLUG_PATTERN)
                            ->notIn(Car::RESERVED_PAGE_SLUGS)
                            ->unique(ignoreRecord: true)
                            ->validationMessages([
                                'regex' => 'Use lowercase letters, numbers and dashes only, like bmw-330i.',
                                'not_in' => 'The website already uses this address for another page.',
                            ]),
                        Textarea::make('description')
                            ->helperText('A short paragraph for the car’s page. Only facts you can stand behind.')
                            ->rows(4)
                            ->maxLength(1000)
                            ->columnSpanFull(),
                        Toggle::make('is_active')
                            ->label('Shown on the website and bookable')
                            ->helperText('Off hides the car. Bookings already made stay as they are.')
                            ->default(true),
                    ]),

                Section::make('Price and terms')
                    ->description('A new request uses these; requests already sent keep the terms they were made with. The website shows a change within a minute or two.')
                    ->columnSpanFull()
                    ->columns(['default' => 1, 'sm' => 2, 'xl' => 4])
                    ->schema([
                        TextInput::make('price_per_day')
                            ->label('Price per day')
                            ->prefix('$')
                            ->integer()
                            ->minValue(1)
                            ->maxValue(100000)
                            ->required(),
                        TextInput::make('deposit_usd')
                            ->label('Deposit (card hold)')
                            ->prefix('$')
                            ->integer()
                            // Stripe does not charge less than $0.50.
                            ->minValue(1)
                            ->default(fn (): int => SiteSettings::depositUsd())
                            ->maxValue(100000)
                            ->required(),
                        TextInput::make('miles_per_day')
                            ->label('Miles a day included')
                            ->integer()
                            ->minValue(1)
                            ->maxValue(10000)
                            ->required(),
                        TextInput::make('extra_mile_usd')
                            ->label('Each extra mile')
                            ->prefix('$')
                            ->numeric()
                            ->minValue(0)
                            ->maxValue(1000)
                            ->required(),
                        TextInput::make('late_fee_per_hour_usd')
                            ->label('Late return, per hour')
                            ->prefix('$')
                            ->integer()
                            ->minValue(0)
                            ->maxValue(10000)
                            ->required(),
                        TextInput::make('min_age')
                            ->label('Minimum driver age')
                            ->integer()
                            ->minValue(18)
                            ->maxValue(99)
                            ->default(21)
                            ->required(),
                        TextInput::make('insurance')
                            ->label('Insurance the driver needs')
                            ->default('Full coverage that extends to a rental car')
                            ->maxLength(120)
                            ->required()
                            ->columnSpan(['sm' => 2]),
                        CheckboxList::make('unconfirmed')
                            ->label('Not confirmed yet')
                            ->helperText('Tick what still needs your OK. The website shows these numbers anyway; this list is a reminder here.')
                            ->options(Car::CONFIRMABLE)
                            ->columns(['default' => 1, 'sm' => 2, 'xl' => 4])
                            ->columnSpanFull(),
                    ]),

                Section::make('Specs')
                    ->description('The four figures under the car’s name. Only numbers you can check.')
                    ->schema([
                        Repeater::make('specs')
                            ->hiddenLabel()
                            ->schema([
                                Select::make('icon')
                                    ->options(Car::SPEC_ICONS)
                                    ->native()
                                    ->required(),
                                TextInput::make('value')
                                    ->placeholder('2.0L turbo')
                                    ->required()
                                    ->maxLength(20),
                                TextInput::make('label')
                                    ->placeholder('Engine')
                                    ->required()
                                    ->maxLength(20),
                            ])
                            ->columns(3)
                            ->minItems(1)
                            ->maxItems(4)
                            ->reorderable()
                            ->addActionLabel('Add a spec')
                            ->defaultItems(0),
                    ]),

                Section::make('Details and highlights')
                    ->description('The facts table and the list of what stands out, on the car’s page.')
                    ->schema([
                        Repeater::make('details')
                            ->label('Details')
                            ->schema([
                                TextInput::make('label')->placeholder('Exterior')->required()->maxLength(40),
                                TextInput::make('value')->placeholder('Black Sapphire Metallic')->required()->maxLength(80),
                            ])
                            ->columns(2)
                            ->reorderable()
                            ->addActionLabel('Add a detail')
                            ->defaultItems(0),
                        TagsInput::make('highlights')
                            ->label('Highlights')
                            ->placeholder('Type one and press Enter')
                            ->reorderable()
                            ->nestedRecursiveRules(['max:80']),
                    ]),

                Section::make('Photos')
                    ->description('The first photo is the one on cards and the booking page: the whole car, from the front left works best. JPG, PNG or WebP up to '.(config('blog.images.max_kb') / 1024).' MB, at least 800 px wide; each is saved as WebP. Describe every photo for people who cannot see it.')
                    ->columnSpanFull()
                    ->schema([
                        Repeater::make('gallery')
                            ->hiddenLabel()
                            ->schema([
                                // A website file ("/images/gallery/…"): shown, not replaceable here.
                                Hidden::make('image'),
                                Hidden::make('zoom'),
                                ViewField::make('site_photo')
                                    ->view('filament.cars.site-photo')
                                    ->viewData(fn ($get): array => ['site' => $site, 'path' => (string) $get('image')])
                                    ->visible(fn ($get): bool => Str::startsWith((string) $get('image'), '/')),
                                FileUpload::make('upload')
                                    ->label('Photo')
                                    ->disk('public')
                                    ->image()
                                    ->acceptedFileTypes(config('blog.images.types'))
                                    ->maxSize(config('blog.images.max_kb'))
                                    ->rule('dimensions:min_width=800,max_width='.config('blog.images.max_side').',max_height='.config('blog.images.max_side'))
                                    ->validationMessages([
                                        'dimensions' => 'Use a photo at least 800 pixels wide and at most '.number_format(config('blog.images.max_side')).' on each side.',
                                        'max' => 'The photo is over '.(config('blog.images.max_kb') / 1024).' MB. Use a smaller one.',
                                    ])
                                    ->saveUploadedFileUsing(function (TemporaryUploadedFile $file, $component): string {
                                        try {
                                            return BlogImages::store($file->getRealPath(), self::PHOTO_DIRECTORY);
                                        } catch (InvalidArgumentException|RuntimeException $exception) {
                                            throw ValidationException::withMessages([$component->getStatePath() => $exception->getMessage()]);
                                        }
                                    })
                                    // Replaced photos are deleted once the car is saved (EditCar).
                                    ->deleteUploadedFileUsing(fn () => null)
                                    ->imagePreviewHeight('150')
                                    ->required(fn ($get): bool => ! Str::startsWith((string) $get('image'), '/'))
                                    ->visible(fn ($get): bool => ! Str::startsWith((string) $get('image'), '/')),
                                TextInput::make('alt')
                                    ->label('What the photo shows')
                                    ->placeholder('Black BMW 330i from the front left')
                                    ->required()
                                    ->maxLength(150),
                            ])
                            ->grid(['default' => 1, 'md' => 2, 'xl' => 3])
                            ->minItems(1)
                            ->reorderable()
                            ->addActionLabel('Add a photo')
                            ->itemLabel(fn (array $state): ?string => Str::limit((string) ($state['alt'] ?? ''), 40) ?: null)
                            ->defaultItems(1)
                            ->validationMessages(['min' => 'Add at least one photo.']),
                    ]),

                Section::make('Order')
                    ->columnSpanFull()
                    ->schema([
                        TextInput::make('position')
                            ->label('Place in the fleet')
                            ->helperText('Lower comes first. The first car is the one the home page leads with.')
                            ->integer()
                            ->minValue(0)
                            ->maxValue(1000)
                            ->default(fn (): int => (int) Car::max('position') + 1)
                            ->required(),
                    ]),
            ]);
    }

    /**
     * Stored photos into the form: an uploaded one goes into its upload field, so it shows there
     * and can be replaced; a website file stays in `image` and shows as a preview.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public static function photosIntoForm(array $data): array
    {
        $data['gallery'] = collect($data['gallery'] ?? [])
            ->map(fn (array $photo) => Str::startsWith((string) ($photo['image'] ?? ''), '/')
                ? [...$photo, 'upload' => null]
                : ['image' => null, 'zoom' => null, 'upload' => $photo['image'] ?? null, 'alt' => $photo['alt'] ?? ''])
            ->values()
            ->all();

        return $data;
    }

    /**
     * The form's photos as they are stored: { image, zoom?, alt }, in the order shown.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public static function photosFromForm(array $data): array
    {
        $data['gallery'] = collect($data['gallery'] ?? [])
            ->map(function (array $photo) {
                $upload = $photo['upload'] ?? null;
                // A FileUpload keeps its state as [uuid => path].
                $upload = is_array($upload) ? (array_values($upload)[0] ?? null) : $upload;

                return filled($upload)
                    ? ['image' => $upload, 'alt' => trim((string) ($photo['alt'] ?? ''))]
                    : array_filter([
                        'image' => $photo['image'] ?? null,
                        'zoom' => $photo['zoom'] ?? null,
                        'alt' => trim((string) ($photo['alt'] ?? '')),
                    ], fn ($value) => $value !== null);
            })
            ->filter(fn (array $photo) => filled($photo['image'] ?? null))
            ->values()
            ->all();

        $data['highlights'] = array_values(array_filter(array_map('trim', $data['highlights'] ?? [])));
        $data['unconfirmed'] = array_values($data['unconfirmed'] ?? []);

        return $data;
    }

    /**
     * Uploaded photos the car no longer uses, after a save: deleted with their copies a day later
     * (queued). The website's cached pages keep pointing at the old file for a while after a
     * change (lib/catalog.ts refreshes in the background), and deleting it at once broke the photo
     * there until the page was rebuilt.
     */
    public static function deleteUnusedPhotos(array $before, array $after): void
    {
        $uploaded = fn (array $gallery) => collect($gallery)
            ->pluck('image')
            ->filter(fn ($image) => filled($image) && ! Str::startsWith($image, '/'))
            ->all();

        $unused = array_values(array_diff($uploaded($before), $uploaded($after)));
        if ($unused === []) {
            return;
        }

        dispatch(function () use ($unused) {
            foreach ($unused as $path) {
                BlogImages::delete($path);
            }
        })->delay(now()->addDay());
    }
}
