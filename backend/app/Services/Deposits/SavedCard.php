<?php

namespace App\Services\Deposits;

/**
 * A card saved for later charges: Stripe's payment method, "Visa •••• 4242" for people, and
 * its funding (credit, debit, prepaid, unknown; null for a wallet without a card).
 */
final readonly class SavedCard
{
    public function __construct(
        public string $paymentMethodId,
        public string $label,
        public ?string $funding = null,
    ) {}
}
