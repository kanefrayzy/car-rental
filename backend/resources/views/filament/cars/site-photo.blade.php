{{-- One of the website's own photos (/images/gallery/…) in the car form: a preview, not an upload. --}}
<div class="bueno-site-photo">
    <style>
        .bueno-site-photo img { display: block; width: 100%; aspect-ratio: 16 / 10; object-fit: cover; border-radius: 0.5rem; background: var(--gray-100); }
        .bueno-site-photo p { margin-top: 0.375rem; font-size: 0.75rem; color: var(--gray-500); }
    </style>
    <img src="{{ $site.$path }}" alt="" loading="lazy">
    <p>Website photo. To replace it, delete this one and add a new photo.</p>
</div>
