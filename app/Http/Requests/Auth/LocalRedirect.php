<?php

namespace App\Http\Requests\Auth;

trait LocalRedirect
{
    private function localRedirect(mixed $path, string $fallback): string
    {
        // Only root-relative paths are accepted; browsers normalize backslashes.
        if (! is_string($path) || ! str_starts_with($path, '/') || str_starts_with($path, '//')
            || str_contains($path, chr(92)) || preg_match('/[\x00-\x20\x7f]/', $path)) {
            return $fallback;
        }

        return $path;
    }
}
