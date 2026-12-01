<?php

use App\Models\User;
use App\Support\RolePermissions;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        RolePermissions::seed();
        // Preserve legacy administrators before retiring the boolean access check.
        User::where('is_admin', true)->chunkById(100, function ($users) {
            foreach ($users as $user) {
                $user->assignRole(RolePermissions::ADMIN);
            }
        });
    }

    public function down(): void
    {
        // Role assignments are retained: rollback must not revoke legitimate access.
    }
};
