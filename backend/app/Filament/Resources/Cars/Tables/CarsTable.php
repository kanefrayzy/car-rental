<?php

namespace App\Filament\Resources\Cars\Tables;

use App\Models\Car;
use Filament\Actions\Action;
use Filament\Actions\EditAction;
use Filament\Notifications\Notification;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Columns\ImageColumn;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;

class CarsTable
{
    public static function configure(Table $table): Table
    {
        $site = rtrim((string) config('rental.frontend_url'), '/');

        return $table
            ->defaultSort('position')
            ->reorderable('position')
            ->paginated(false)
            ->columns([
                ImageColumn::make('photo')
                    ->label('')
                    ->state(function (Car $record) use ($site): ?string {
                        $src = $record->photosForSite()[0]['src'] ?? null;

                        return $src && str_starts_with($src, '/') ? $site.$src : $src;
                    })
                    ->imageWidth(96)
                    ->imageHeight(60)
                    ->extraImgAttributes(['style' => 'object-fit: cover; border-radius: 0.375rem;']),
                TextColumn::make('name')
                    ->label('Car')
                    ->weight('medium')
                    ->description(fn (Car $record): string => $record->full_name),
                TextColumn::make('price_per_day')
                    ->label('Price per day')
                    ->money('USD', decimalPlaces: 0)
                    ->description(fn (Car $record): string => number_format((int) $record->miles_per_day).' miles a day'),
                TextColumn::make('deposit_usd')
                    ->label('Deposit')
                    ->visibleFrom('md')
                    ->money('USD', decimalPlaces: 0)
                    ->description('card hold'),
                TextColumn::make('unconfirmed')
                    ->label('To confirm')
                    ->visibleFrom('lg')
                    ->state(fn (Car $record): array => $record->unconfirmedLabels())
                    ->badge()
                    ->color('warning')
                    ->placeholder('All confirmed'),
                TextColumn::make('is_active')
                    ->label('On the website')
                    ->badge()
                    ->formatStateUsing(fn (bool $state): string => $state ? 'Shown' : 'Hidden')
                    ->color(fn (bool $state): string => $state ? 'success' : 'gray'),
            ])
            ->recordActions([
                EditAction::make(),
                Action::make('toggle')
                    ->label(fn (Car $record): string => $record->is_active ? 'Hide' : 'Show')
                    ->icon(fn (Car $record) => $record->is_active ? Heroicon::OutlinedEyeSlash : Heroicon::OutlinedEye)
                    ->color('gray')
                    ->requiresConfirmation()
                    ->modalHeading(fn (Car $record): string => $record->is_active ? "Hide the {$record->name}?" : "Show the {$record->name}?")
                    ->modalDescription(fn (Car $record): string => $record->is_active
                        ? 'It leaves the website and cannot be requested. Bookings already made stay as they are, and you can show it again any time.'
                        : 'It comes back on the website and can be requested again.')
                    ->action(function (Car $record): void {
                        $record->update(['is_active' => ! $record->is_active]);
                        Notification::make()
                            ->title($record->is_active ? 'Shown on the website' : 'Hidden from the website')
                            ->body('The website shows the change within a minute or two.')
                            ->success()
                            ->send();
                    }),
            ])
            ->emptyStateHeading('No cars yet')
            ->emptyStateDescription('Add a car to show it on the website.');
    }
}
