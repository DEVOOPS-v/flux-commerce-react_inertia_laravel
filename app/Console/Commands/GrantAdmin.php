<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Support\RolePermissions;
use Illuminate\Console\Command;
use Spatie\Permission\Models\Role;

class GrantAdmin extends Command
{
    protected $signature = 'app:grant-admin {email : Email of an existing, verified user}';

    protected $description = 'Grant the admin role to an existing verified account';

    public function handle(): int
    {
        $user = User::where('email', strtolower(trim($this->argument('email'))))->first();
        if (! $user || ! $user->hasVerifiedEmail()) {
            $this->error('The account must exist and have a verified email address.');

            return self::FAILURE;
        }
        $user->assignRole(Role::findByName(RolePermissions::ADMIN, 'web'));
        $this->info('Admin role granted.');

        return self::SUCCESS;
    }
}
