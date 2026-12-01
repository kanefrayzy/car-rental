<?php

namespace App\Filament\Resources\Cars\Pages;

use App\Filament\Resources\Cars\CarResource;
use App\Filament\Resources\Cars\Schemas\CarForm;
use Filament\Resources\Pages\EditRecord;

class EditCar extends EditRecord
{
    protected static string $resource = CarResource::class;

    /** The photos before this save, to delete the uploads the car no longer uses. */
    private array $galleryBefore = [];

    protected function mutateFormDataBeforeFill(array $data): array
    {
        return CarForm::photosIntoForm($data);
    }

    protected function mutateFormDataBeforeSave(array $data): array
    {
        $this->galleryBefore = $this->getRecord()->gallery ?? [];

        return CarForm::photosFromForm($data);
    }

    protected function afterSave(): void
    {
        CarForm::deleteUnusedPhotos($this->galleryBefore, $this->getRecord()->gallery ?? []);
    }

    protected function getSavedNotificationTitle(): ?string
    {
        return 'Saved. The website shows it within a minute or two.';
    }

    protected function getRedirectUrl(): string
    {
        return $this->getResource()::getUrl('index');
    }
}
