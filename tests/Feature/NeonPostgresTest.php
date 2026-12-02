<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use App\Services\CartService;
use App\Support\RolePermissions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class NeonPostgresTest extends TestCase
{
    public function test_pooled_postgres_supports_transactional_checkout_with_boolean_and_json_fields(): void
    {
        // Opt in with a pooled URL for an already migrated, disposable Neon branch.
        // Do not use RefreshDatabase: this test must never wipe a hosted schema.
        $url = getenv('NEON_TEST_DATABASE_URL');
        if (! $url) {
            $this->markTestSkipped('Set NEON_TEST_DATABASE_URL to test real pooled PostgreSQL.');
        }

        $this->assertTrue(extension_loaded('pdo_pgsql'), 'Enable pdo_pgsql for the Neon integration test.');
        $this->assertStringContainsString('-pooler', parse_url($url, PHP_URL_HOST) ?: '');
        config([
            'database.default' => 'pgsql',
            'database.connections.pgsql.url' => $url,
        ]);
        DB::purge('pgsql');
        $db = DB::connection('pgsql');
        $db->beginTransaction();

        try {
            $tag = bin2hex(random_bytes(8));
            $user = User::create([
                'name' => 'Postgres integration test',
                'email' => "neon-test-{$tag}@example.invalid",
                'password' => bin2hex(random_bytes(24)),
            ]);
            // A second statement in the same transaction catches PDO/PgBouncer
            // prepared statement cleanup failures that SQLite cannot reproduce.
            $user->forceFill(['email_verified_at' => now()])->save();
            $user->assignRole(RolePermissions::CUSTOMER);
            $this->assertTrue($user->fresh()->hasRole(RolePermissions::CUSTOMER));
            $this->assertFalse($user->isAdmin());

            $category = Category::create(['name' => "Neon test {$tag}", 'slug' => "neon-test-{$tag}"]);
            $product = Product::create([
                'name' => "Neon test {$tag}",
                'slug' => "neon-test-{$tag}",
                'description' => 'Rolled back after verification.',
                'category_id' => $category->id,
                'price' => 100,
                'stock' => 5,
                'sizes' => ['M', 'L'],
                'is_available' => true,
            ]);
            $this->assertTrue($product->fresh()->is_available);
            $this->assertSame(['M', 'L'], $product->fresh()->sizes);
            $this->assertTrue(Product::whereKey($product->id)->whereJsonContains('sizes', 'M')->exists());
            $product->update(['is_available' => false]);
            $this->assertFalse($product->fresh()->is_available);
            $product->update(['is_available' => true]);

            $cart = app(CartService::class);
            $cart->add($user->id, $product->id, 2);
            $order = $cart->processOrder($user->id, [
                'full_name' => 'Neon test',
                'phone' => '09123456789',
                'address' => 'Test address',
                'city' => 'Manila',
                'postal_code' => '1000',
                'payment_method' => 'cod',
                'shipping' => 0,
            ]);
            $this->assertSame(224.0, (float) $order->fresh()->total);
            $this->assertSame(2, $order->items()->sum('quantity'));
            $this->assertSame(3, $product->fresh()->stock);
            $this->assertTrue($cart->getUserCart($user->id)->isEmpty());
        } finally {
            $db->rollBack();
            DB::purge('pgsql');
        }
    }
}
