<?php

namespace Tests\Feature;

use App\Models\Order;
use App\Models\User;
use App\Support\RolePermissions;
use Database\Seeders\RoleSeeder;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class AuthorizationTest extends TestCase
{
    use RefreshDatabase;

    private function admin(bool $verified = true): User
    {
        $user = $verified ? User::factory()->create() : User::factory()->unverified()->create();
        $user->assignRole(RolePermissions::ADMIN);

        return $user;
    }

    public function test_admin_routes_require_authentication(): void
    {
        foreach (['dashboard', 'products', 'orders'] as $path) {
            $this->get('/admin/'.$path)->assertRedirect('/login');
        }
    }

    public function test_customers_cannot_access_admin_pages_or_mutations(): void
    {
        $user = User::factory()->create();
        $user->assignRole(RolePermissions::CUSTOMER);
        $this->actingAs($user);
        foreach (['dashboard', 'products', 'products/create', 'orders'] as $path) {
            $this->get('/admin/'.$path)->assertForbidden();
        }
        $this->post('/admin/products', [])->assertForbidden();
    }

    public function test_legacy_boolean_alone_does_not_grant_admin_access(): void
    {
        $user = User::factory()->create();
        $user->forceFill(['is_admin' => true])->save();
        $this->assertFalse($user->isAdmin());
        $this->actingAs($user)->get('/admin/dashboard')->assertForbidden();
    }

    public function test_unverified_admin_and_customer_are_sent_to_verification(): void
    {
        $this->actingAs($this->admin(false))->get('/admin/dashboard')->assertRedirect(route('verification.notice'));
        $this->actingAs(User::factory()->unverified()->create());
        foreach (['/dashboard', '/cart', '/checkout', '/favorites', '/api/user/recent-orders'] as $path) {
            $this->get($path)->assertRedirect(route('verification.notice'));
        }
    }

    public function test_admin_permissions_are_checked_for_each_action(): void
    {
        $admin = $this->admin();
        $role = Role::findByName(RolePermissions::ADMIN, 'web');
        $role->revokePermissionTo('create products');
        $this->actingAs($admin)->get('/admin/products')->assertOk();
        $this->get('/admin/products/create')->assertForbidden();
        $this->post('/admin/products', [])->assertForbidden();
        $this->get('/admin/dashboard')->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.can.create products', false)->where('auth.user.can.view dashboard', true));
    }

    public function test_admin_dashboard_landing_redirects_to_the_admin_area(): void
    {
        $this->actingAs($this->admin())->get('/dashboard')->assertRedirect(route('admin.dashboard'));
    }

    public function test_revoking_a_role_takes_effect_on_the_next_request(): void
    {
        $admin = $this->admin();
        $this->actingAs($admin)->get('/admin/dashboard')->assertOk();
        $admin->removeRole(RolePermissions::ADMIN);
        $this->get('/admin/dashboard')->assertForbidden();
    }

    public function test_dashboard_does_not_include_data_without_its_permission(): void
    {
        $admin = $this->admin();
        Role::findByName(RolePermissions::ADMIN, 'web')->revokePermissionTo(['manage orders', 'view products']);
        $this->actingAs($admin)->get('/admin/dashboard')->assertInertia(fn (Assert $page) => $page
            ->where('recentOrders', [])->where('lowStockProducts', [])->where('recentCustomers', [])
            ->where('auth.user.can.manage orders', false)->where('auth.user.can.view products', false));
    }

    public function test_direct_permission_does_not_bypass_admin_role_requirement(): void
    {
        $user = User::factory()->create();
        $user->givePermissionTo('view dashboard');
        $this->actingAs($user)->get('/admin/dashboard')->assertForbidden();
    }

    public function test_registration_normalizes_email_and_cannot_assign_admin_privileges(): void
    {
        Notification::fake();
        $this->post('/register', [
            'name' => 'New Customer', 'email' => '  BUYER@EXAMPLE.COM  ',
            'password' => 'password', 'password_confirmation' => 'password',
            'is_admin' => true, 'roles' => ['admin'], 'permissions' => ['manage orders'],
        ])->assertSessionHasNoErrors()->assertRedirect('/dashboard');
        $user = User::where('email', 'buyer@example.com')->firstOrFail();
        $this->assertAuthenticatedAs($user);
        $this->assertFalse($user->isAdmin());
        $this->assertFalse($user->hasVerifiedEmail());
        $this->assertEquals(['user'], $user->getRoleNames()->all());
        Notification::assertSentTo($user, VerifyEmail::class);
    }

    public function test_non_string_email_inputs_return_validation_errors(): void
    {
        $this->post('/login', ['email' => ['invalid'], 'password' => 'password'])->assertSessionHasErrors('email');
        $this->post('/register', ['name' => 'Customer', 'email' => ['invalid'],
            'password' => 'password', 'password_confirmation' => 'password'])->assertSessionHasErrors('email');
        $this->assertDatabaseCount('users', 0);
    }

    public function test_admin_flag_is_not_mass_assignable(): void
    {
        $user = User::factory()->create();
        $user->fill(['is_admin' => true])->save();
        $this->assertFalse($user->fresh()->is_admin);
    }

    public function test_login_normalizes_email_and_admin_redirect_uses_roles(): void
    {
        $admin = $this->admin();
        $this->post('/login', ['email' => '  '.strtoupper($admin->email).'  ', 'password' => 'password'])
            ->assertSessionHasNoErrors()->assertRedirect(route('admin.dashboard'));
        $this->assertAuthenticatedAs($admin);
    }

    public function test_login_is_rate_limited_after_five_failed_attempts(): void
    {
        $user = User::factory()->create();
        for ($i = 0; $i < 5; $i++) {
            $this->post('/login', ['email' => $user->email, 'password' => 'wrong'])->assertSessionHasErrors('email');
        }
        $this->post('/login', ['email' => $user->email, 'password' => 'password'])->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_role_seeding_is_idempotent_and_does_not_create_or_reset_accounts(): void
    {
        $user = User::factory()->create();
        $hash = $user->password;
        $this->seed(RoleSeeder::class);
        $this->seed(RoleSeeder::class);
        $this->assertDatabaseCount('users', 1);
        $this->assertSame($hash, $user->fresh()->password);
        $this->assertCount(count(RolePermissions::ADMIN_PERMISSIONS), Role::findByName('admin')->permissions);
    }

    public function test_admin_grant_requires_a_verified_existing_account_and_preserves_password(): void
    {
        $unverified = User::factory()->unverified()->create();
        $verified = User::factory()->create();
        $hash = $verified->password;
        $this->artisan('app:grant-admin', ['email' => 'missing@example.com'])->assertFailed();
        $this->artisan('app:grant-admin', ['email' => $unverified->email])->assertFailed();
        $this->artisan('app:grant-admin', ['email' => $verified->email])->assertSuccessful();
        $this->assertTrue($verified->fresh()->isAdmin());
        $this->assertFalse($unverified->fresh()->isAdmin());
        $this->assertSame($hash, $verified->fresh()->password);
    }

    public function test_compatibility_migration_preserves_existing_boolean_admins(): void
    {
        $user = User::factory()->create();
        $user->forceFill(['is_admin' => true])->save();
        $migration = require database_path('migrations/2026_12_01_000000_normalize_admin_roles.php');
        $migration->up();
        $migration->up();
        $this->assertTrue($user->fresh()->isAdmin());
    }

    public function test_dashboard_uses_distinct_calendar_months_and_excludes_uncompleted_revenue(): void
    {
        $this->travelTo(now()->setDate(2026, 3, 31)->setTime(12, 0));
        $admin = $this->admin();
        $makeOrder = fn ($number, $date, $status, $total) => Order::create([
            'user_id' => $admin->id, 'order_number' => $number, 'subtotal' => $total,
            'shipping_fee' => 0, 'total' => $total, 'status' => $status,
            'payment_method' => 'cod', 'ship_name' => 'Admin', 'ship_phone' => '09123456789',
            'ship_address' => 'Main Street', 'ship_city' => 'Manila',
        ])->forceFill(['created_at' => $date])->save();
        $makeOrder('JAN', '2026-01-15', 'completed', 100);
        $makeOrder('FEB', '2026-02-15', 'completed', 200);
        $makeOrder('MAR', '2026-03-15', 'completed', 300);
        $makeOrder('PENDING', '2026-03-20', 'pending', 999);
        $this->actingAs($admin)->get('/admin/dashboard?months=3')->assertInertia(fn (Assert $page) => $page
            ->component('Admin/Dashboard')->where('filters.months', 3)
            ->where('chartData.labels', ['Jan 2026', 'Feb 2026', 'Mar 2026'])
            ->where('chartData.datasets.0.data', [100, 200, 300])
            ->where('growth.total_sales', 600)->where('storeHealth.pendingOrders', 1)
            ->where('storeHealth.completedOrders', 3)->where('activityData.2.orders', 2)
            ->where('activityData.2.completed', 1)->where('activityData.2.subtotal', 300));
        $this->get('/admin/dashboard?months=100')->assertSessionHasErrors('months');
    }
}
