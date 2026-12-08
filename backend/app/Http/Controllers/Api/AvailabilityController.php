<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\CheckAvailabilityRequest;
use App\Models\BlockedPeriod;
use App\Models\Booking;
use App\Models\Car;
use App\Services\AvailabilityService;
use Carbon\CarbonInterface;
use Illuminate\Http\JsonResponse;

class AvailabilityController extends Controller
{
    public function __invoke(CheckAvailabilityRequest $request, AvailabilityService $availability): JsonResponse
    {
        $car = Car::active()->where('slug', $request->validated('carSlug'))->firstOrFail();
        $pickup = $request->pickupAt();
        $return = $request->returnAt();
        $available = $availability->isAvailable($car, $pickup, $return);

        return response()->json([
            'available' => $available,
            ...$availability->quote($car, $pickup, $return),
            // Taken dates: what is in the way, so the site can say until when (owner, 2026-12-07:
            // "Those dates are already booked" alone read as "the site lets you book nothing").
            // Times only, New York time; never who booked. A closed period has no times.
            ...($available ? [] : ['taken' => $this->taken($availability, $car, $pickup, $return)]),
        ]);
    }

    /** @return list<array{fromDate: string, fromTime: ?string, toDate: string, toTime: ?string}> */
    private function taken(AvailabilityService $availability, Car $car, CarbonInterface $pickup, CarbonInterface $return): array
    {
        $bookings = $availability->conflictingBookings($car, $pickup, $return)->map(fn (Booking $booking) => [
            'fromDate' => $booking->pickup_date->toDateString(),
            'fromTime' => $booking->pickup_time,
            'toDate' => $booking->return_date->toDateString(),
            'toTime' => $booking->return_time,
        ]);
        $closed = $availability->blockedPeriods($car, $pickup, $return)->map(fn (BlockedPeriod $period) => [
            'fromDate' => $period->starts_on->toDateString(),
            'fromTime' => null,
            'toDate' => $period->ends_on->toDateString(),
            'toTime' => null,
        ]);

        return $bookings->toBase()->merge($closed)->sortBy('fromDate')->values()->all();
    }
}
