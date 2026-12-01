<?php

namespace Database\Seeders;

use App\Support\RolePermissions;
use Illuminate\Database\Seeder;

class RoleSeeder extends Seeder
{
    public function run(): void
    {
        RolePermissions::seed();
    }
}
