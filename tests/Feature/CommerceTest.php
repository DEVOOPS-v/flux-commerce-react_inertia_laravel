<?php

namespace Tests\Feature;

use App\Mail\OrderConfirmation;
use App\Models\Cart;
use App\Models\Category;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class CommerceTest extends TestCase
{
    use RefreshDatabase;

    private function product(array $attributes = []): Product
    {
        return Product::factory()->create(array_merge([
            'price' => 99.99, 'stock' => 10, 'is_available' => true,
        ], $attributes));
    }

    private function checkoutData(array $attributes = []): array
    {
        return array_merge([
            'full_name' => 'Test Customer', 'phone' => '09123456789',
            'address' => '123 Main Street', 'city' => 'Manila', 'postal_code' => '1000',
            'payment_method' => 'cod', 'shipping' => 250,
        ], $attributes);
    }

    public function test_checkout_snapshots_prices_updates_stock_and_clears_only_the_buyers_cart(): void
    {
        Mail::fake();
        $user = User::factory()->create();
        $other = User::factory()->create();
        $product = $this->product();
        Cart::create(['user_id' => $user->id, 'product_id' => $product->id, 'quantity' => 2]);
        Cart::create(['user_id' => $other->id, 'product_id' => $product->id, 'quantity' => 1]);

        $response = $this->actingAs($user)->post('/checkout', $this->checkoutData());
        $order = Order::firstOrFail();
        $response->assertSessionHasNoErrors()->assertRedirect(route('checkout.success', $order));
        $this->assertEquals(199.98, $order->subtotal);
        $this->assertEquals(473.98, $order->total);
        $this->assertEquals(99.99, $order->items->first()->price);
        $this->assertEquals(8, $product->fresh()->stock);
        $this->assertDatabaseMissing('carts', ['user_id' => $user->id]);
        $this->assertDatabaseHas('carts', ['user_id' => $other->id]);
        Mail::assertQueued(OrderConfirmation::class);
        $this->post('/checkout', $this->checkoutData())->assertSessionHasErrors('error');
        $this->assertDatabaseCount('orders', 1);
    }

    public function test_checkout_rejects_insufficient_stock_without_partial_changes(): void
    {
        $user = User::factory()->create();
        $available = $this->product();
        $soldOut = $this->product(['stock' => 0]);
        foreach ([$available, $soldOut] as $product) {
            Cart::create(['user_id' => $user->id, 'product_id' => $product->id, 'quantity' => 1]);
        }
        $this->actingAs($user)->post('/checkout', $this->checkoutData())->assertSessionHasErrors('error');
        $this->assertDatabaseCount('orders', 0);
        $this->assertDatabaseCount('order_items', 0);
        $this->assertDatabaseCount('carts', 2);
        $this->assertEquals(10, $available->fresh()->stock);
    }

    public function test_shipping_prices_are_validated_on_preview_and_submission(): void
    {
        $this->actingAs(User::factory()->create());
        $this->post('/checkout', $this->checkoutData(['shipping' => 1]))->assertSessionHasErrors('shipping');
        $product = $this->product();
        Cart::create(['user_id' => auth()->id(), 'product_id' => $product->id, 'quantity' => 1]);
        $this->get('/checkout?shipping=-100')->assertSessionHasErrors('shipping');
        $this->get('/checkout?shipping=250')->assertInertia(fn (Assert $page) => $page
            ->component('Checkout/Index')->where('shippingCost', 250)->where('grandTotal', 361.99));
    }

    public function test_cart_merge_uses_existing_schema_and_checks_combined_quantity(): void
    {
        $product = $this->product(['stock' => 3]);
        $this->actingAs(User::factory()->create());
        $payload = ['items' => [['product_id' => $product->id, 'quantity' => 2, 'size' => 'M']]];
        $this->postJson('/cart/merge', $payload)->assertOk();
        $this->postJson('/cart/merge', $payload)->assertUnprocessable()->assertJsonValidationErrors('quantity');
        $this->assertDatabaseCount('carts', 1);
        $this->assertDatabaseHas('carts', ['quantity' => 2]);
    }

    public function test_cart_changes_reject_unavailable_stock_and_other_users_items(): void
    {
        $owner = User::factory()->create();
        $product = $this->product(['stock' => 2]);
        $cart = Cart::create(['user_id' => $owner->id, 'product_id' => $product->id, 'quantity' => 1]);
        $this->actingAs(User::factory()->create());
        $this->patch('/cart/'.$cart->id, ['quantity' => 1])->assertNotFound();
        $this->delete('/cart/'.$cart->id)->assertNotFound();
        $this->post('/cart/add', ['product_id' => $product->id, 'quantity' => 3])->assertSessionHasErrors('quantity');
        $product->update(['is_available' => false]);
        $this->post('/cart/add', ['product_id' => $product->id, 'quantity' => 1])->assertSessionHasErrors('quantity');
        $this->assertDatabaseCount('carts', 1);
    }

    public function test_category_filter_uses_the_category_relationship(): void
    {
        $category = Category::create(['name' => 'Jackets', 'slug' => 'jackets']);
        $product = $this->product(['category_id' => $category->id]);
        $otherCategory = Category::create(['name' => 'Jeans', 'slug' => 'jeans']);
        $this->product(['category_id' => $otherCategory->id]);
        $this->get('/shop?category=Jackets')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('Shop/Index')->has('products.data', 1)->where('products.data.0.id', $product->id));
    }

    public function test_deleting_a_purchased_product_preserves_the_order_items(): void
    {
        Mail::fake();
        $user = User::factory()->create();
        $product = $this->product();
        Cart::create(['user_id' => $user->id, 'product_id' => $product->id, 'quantity' => 1]);
        $this->actingAs($user)->post('/checkout', $this->checkoutData())->assertSessionHasNoErrors();
        $admin = User::factory()->create();
        $admin->assignRole(Role::findOrCreate('admin', 'web'));
        $this->actingAs($admin)->delete(route('admin.products.destroy', $product))->assertRedirect();
        $this->assertDatabaseCount('order_items', 1);
        $this->assertFalse($product->fresh()->is_available);
        $this->actingAs($user)->get('/orders/'.Order::firstOrFail()->id)->assertOk();
    }

    public function test_login_and_registration_reject_external_redirects(): void
    {
        User::factory()->create(['email' => 'buyer@example.com']);
        $this->post('/login', ['email' => 'buyer@example.com', 'password' => 'password',
            'redirect' => 'https://example.com'])->assertRedirect(route('dashboard', absolute: false));
        $this->post('/logout');
        $this->post('/register', ['name' => 'New Buyer', 'email' => 'new@example.com',
            'password' => 'password', 'password_confirmation' => 'password',
            'redirect' => '//example.com'])->assertRedirect(route('dashboard', absolute: false));
        $this->assertAuthenticated();
        $this->assertTrue(auth()->user()->hasRole('user'));
    }

    public function test_users_cannot_read_another_customers_order(): void
    {
        Mail::fake();
        $buyer = User::factory()->create();
        $product = $this->product();
        Cart::create(['user_id' => $buyer->id, 'product_id' => $product->id, 'quantity' => 1]);
        $this->actingAs($buyer)->post('/checkout', $this->checkoutData());
        $order = Order::firstOrFail();
        $this->actingAs(User::factory()->create());
        $this->get('/orders/'.$order->id)->assertForbidden();
        $this->get('/checkout/success/'.$order->id)->assertNotFound();
        $this->get('/admin/orders')->assertForbidden();
    }

    public function test_email_failure_does_not_report_a_successful_checkout_as_failed(): void
    {
        Mail::shouldReceive('to')->once()->andThrow(new \RuntimeException('Mail unavailable'));
        $user = User::factory()->create();
        $product = $this->product();
        Cart::create(['user_id' => $user->id, 'product_id' => $product->id, 'quantity' => 1]);
        $this->actingAs($user)->post('/checkout', $this->checkoutData())
            ->assertSessionHasNoErrors()->assertRedirect(route('checkout.success', 1));
        $this->assertDatabaseCount('orders', 1);
        $this->assertEquals(9, $product->fresh()->stock);
    }

    public function test_duplicate_legacy_cart_rows_cannot_oversell_inventory(): void
    {
        $user = User::factory()->create();
        $product = $this->product(['stock' => 3]);
        for ($i = 0; $i < 2; $i++) {
            Cart::create(['user_id' => $user->id, 'product_id' => $product->id, 'quantity' => 2]);
        }
        $this->actingAs($user)->post('/checkout', $this->checkoutData())->assertSessionHasErrors('error');
        $this->assertDatabaseCount('orders', 0);
        $this->assertEquals(3, $product->fresh()->stock);
    }

    public function test_category_migrations_are_safe_when_the_table_already_exists(): void
    {
        $category = Category::create(['name' => 'Existing', 'slug' => 'existing']);
        foreach (['2026_03_10_035800', '2026_03_31_100209'] as $timestamp) {
            $migration = require database_path('migrations/'.$timestamp.'_create_categories_table.php');
            $migration->up();
            $migration->down();
            $this->assertDatabaseHas('categories', ['id' => $category->id]);
        }
    }

    public function test_product_image_urls_preserve_external_images(): void
    {
        $product = $this->product(['image' => 'https://example.com/product.jpg']);
        $this->assertSame('https://example.com/product.jpg', $product->image_url);
        $product->image = 'products/test.jpg';
        $this->assertSame(asset('storage/products/test.jpg'), $product->image_url);
    }
}
