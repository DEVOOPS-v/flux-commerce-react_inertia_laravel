<?php

namespace App\Support;

use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

final class RolePermissions
{
    public const ADMIN = 'admin';

    public const CUSTOMER = 'user';

    public const ADMIN_PERMISSIONS = [
        'view dashboard', 'view products', 'create products',
        'edit products', 'delete products', 'manage orders',
    ];

    public static function seed(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        foreach (self::ADMIN_PERMISSIONS as $name) {
            Permission::findOrCreate($name, 'web');
        }
        Role::findOrCreate(self::ADMIN, 'web')->syncPermissions(self::ADMIN_PERMISSIONS);
        Role::findOrCreate(self::CUSTOMER, 'web')->syncPermissions(['view products']);
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
}
