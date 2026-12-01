<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Support\RolePermissions;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Spatie\Permission\Models\Role;

class BootstrapAdmin extends Command
{
    protected $signature = 'app:bootstrap-admin';

    protected $description = 'Create an initial administrator from ADMIN_EMAIL and ADMIN_PASSWORD secrets';

    public function handle(): int
    {
        $email = strtolower(trim(getenv('ADMIN_EMAIL') ?: ''));
        $password = getenv('ADMIN_PASSWORD') ?: '';
        if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            $this->error('Set ADMIN_EMAIL to a valid email address.');

            return self::FAILURE;
        }
        $existing = User::where('email', $email)->first();
        if ($existing) {
            if (! $existing->isAdmin()) {
                $this->error('That email already belongs to a non-admin account. Use app:grant-admin after verifying it.');

                return self::FAILURE;
            }
            $this->info('Admin already exists; password and verification status unchanged.');

            return self::SUCCESS;
        }
        if (Validator::make(['password' => $password], ['password' => ['required', 'string', 'min:12']])->fails()) {
            $this->error('Set ADMIN_PASSWORD to a unique password of at least 12 characters.');

            return self::FAILURE;
        }
        DB::transaction(function () use ($email, $password) {
            $user = User::create(['name' => getenv('ADMIN_NAME') ?: 'Flux Administrator', 'email' => $email, 'password' => $password]);
            // Explicit operator-provided deployment credentials establish the initial owner.
            $user->forceFill(['email_verified_at' => now()])->save();
            $user->assignRole(Role::findByName(RolePermissions::ADMIN, 'web'));
        });
        $this->info('Initial admin created. Remove ADMIN_EMAIL and ADMIN_PASSWORD from the deployment environment.');

        return self::SUCCESS;
    }
}
