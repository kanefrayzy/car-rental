/**
 * Cars taken off the website (owner, 2026-12-11: the BMW 330i). The live switch is the admin
 * panel's Cars page ("Hide"): the API then leaves the car out of /api/cars and refuses its
 * bookings, so every list on the site drops it within a minute or two. This list covers what
 * the API cannot: the build (which runs without the API and falls back to config/cars.ts), the
 * static page descriptions, and the permanent redirects of the car's pages (next.config.ts),
 * so search engines and old links land on /fleet.
 *
 * To show a car again: "Show" in the panel, remove it here, deploy. No imports: next.config.ts
 * reads this file.
 */
export const hiddenCars: ReadonlyArray<{ slug: string; pageSlug: string }> = [{ slug: "bmw-330i", pageSlug: "bmw-330i" }];

export const isHiddenCar = (car: { slug: string }) => hiddenCars.some((hidden) => hidden.slug === car.slug);
