<?php

namespace App\Services;

use App\Models\Car;
use App\Models\Post;
use Illuminate\Support\Collection;
use InvalidArgumentException;

/**
 * The cover pool for posts published through the API (config blog.cover_pool): real photos of
 * the cars in resources/blog-covers. Picks the next cover so the same angle never follows itself
 * and every picture comes round before any repeats; a post about one car gets one of its own
 * pictures (2026-12-01).
 */
class BlogCoverPool
{
    /** @return list<string> */
    public static function keys(): array
    {
        return array_keys(config('blog.cover_pool'));
    }

    /** @return list<string> the cars the pool has pictures of (their slugs) */
    public static function cars(): array
    {
        return array_values(array_unique(array_column(config('blog.cover_pool'), 'car')));
    }

    /**
     * Cars hidden from the website (Cars page, "Hide"; the BMW since 2026-12-11): new posts
     * neither show nor name them.
     *
     * @return Collection<int, Car>
     */
    public static function hiddenCars(): Collection
    {
        return Car::query()->where('is_active', false)->get();
    }

    /** @return list<string> the cars a new post may be about: in the pool and not hidden */
    public static function shownCars(): array
    {
        return array_values(array_diff(self::cars(), self::hiddenCars()->pluck('slug')->all()));
    }

    /** @return list<string> the covers a new post may get: pictures of cars that are not hidden */
    public static function shownKeys(): array
    {
        $shown = self::shownCars();

        return array_keys(array_filter(config('blog.cover_pool'), fn (array $cover) => in_array($cover['car'], $shown, true)));
    }

    public static function car(?string $key): ?string
    {
        return $key ? config("blog.cover_pool.{$key}.car") : null;
    }

    public static function path(string $key): string
    {
        if (! array_key_exists($key, config('blog.cover_pool'))) {
            throw new InvalidArgumentException("Unknown cover: {$key}");
        }

        return resource_path("blog-covers/{$key}.webp");
    }

    public static function alt(string $key): string
    {
        return config("blog.cover_pool.{$key}.alt");
    }

    public static function view(?string $key): ?string
    {
        return $key ? config("blog.cover_pool.{$key}.view") : null;
    }

    /**
     * The picture unused longest (never used first, then pool order), skipping the view of the
     * newest post's cover; only the given car's pictures when there is one, and never a hidden
     * car's.
     */
    public static function pick(?string $car = null): string
    {
        $pool = config('blog.cover_pool');
        $pool = array_intersect_key($pool, array_flip(self::shownKeys())) ?: $pool;
        if ($car !== null) {
            $pool = array_filter($pool, fn (array $cover) => $cover['car'] === $car) ?: $pool;
        }

        // When each picture was last given to a post (the highest post id that wears it).
        $lastUsed = Post::query()
            ->whereNotNull('cover_source')
            ->selectRaw('cover_source, max(id) as last_id')
            ->groupBy('cover_source')
            ->pluck('last_id', 'cover_source');

        $newestView = self::view(Post::query()->newestFirst()->value('cover_source'));

        $candidates = array_keys(array_filter($pool, fn (array $cover) => $cover['view'] !== $newestView)) ?: array_keys($pool);
        $order = array_flip(array_keys($pool));

        usort($candidates, fn (string $a, string $b) => [(int) ($lastUsed[$a] ?? 0), $order[$a]] <=> [(int) ($lastUsed[$b] ?? 0), $order[$b]]);

        return $candidates[0];
    }
}
