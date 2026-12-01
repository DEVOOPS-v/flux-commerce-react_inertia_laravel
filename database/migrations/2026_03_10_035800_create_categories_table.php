<?php

use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    // Run before products on fresh installs while retaining the original migration
    // filename for databases that already recorded it in their migration history.
    public function up(): void
    {
        $migration = require __DIR__.'/2026_03_31_100209_create_categories_table.php';
        $migration->up();
    }

    public function down(): void
    {
        $migration = require __DIR__.'/2026_03_31_100209_create_categories_table.php';
        $migration->down();
    }
};
