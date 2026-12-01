<?php

namespace App\Services;

use App\Models\Cart;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CartService
{
    /**
     * Get transformed cart items for the user.
     */
    public function getUserCart($userId)
    {
        return Cart::with('product.category')
            ->where('user_id', $userId)
            ->get()
            ->map(fn ($item) => $this->transform($item));
    }

    /**
     * Add or increment a product in the cart.
     */
    public function add($userId, $productId, $qty)
    {
        return DB::transaction(function () use ($userId, $productId, $qty) {
            // Serialize cart writes and checkout for this customer.
            User::whereKey($userId)->lockForUpdate()->firstOrFail();
            $product = Product::whereKey($productId)->lockForUpdate()->firstOrFail();

            $item = Cart::where('user_id', $userId)
                ->where('product_id', $productId)
                ->lockForUpdate()
                ->first();

            $this->validateQuantity($product, ($item?->quantity ?? 0) + $qty);

            if ($item) {
                $item->increment('quantity', $qty);
            } else {
                $item = Cart::create([
                    'user_id' => $userId,
                    'product_id' => $productId,
                    'quantity' => $qty,
                ]);
            }

            return $item->fresh('product');
        });
    }

    /**
     * Update the quantity of a cart item.
     */
    public function update($userId, $cartId, $qty)
    {
        return DB::transaction(function () use ($userId, $cartId, $qty) {
            User::whereKey($userId)->lockForUpdate()->firstOrFail();
            $item = Cart::where('id', $cartId)
                ->where('user_id', $userId)
                ->lockForUpdate()
                ->firstOrFail();

            $product = Product::whereKey($item->product_id)->lockForUpdate()->firstOrFail();
            $this->validateQuantity($product, $qty);
            $item->update(['quantity' => $qty]);

            return $item->fresh('product');
        });
    }

    /**
     * Remove an item from the cart.
     */
    public function remove($userId, $cartId)
    {
        return DB::transaction(function () use ($userId, $cartId) {
            User::whereKey($userId)->lockForUpdate()->firstOrFail();
            $item = Cart::where('id', $cartId)
                ->where('user_id', $userId)
                ->lockForUpdate()
                ->firstOrFail();

            $item->delete();
        });
    }

    /**
     * Process the checkout – convert cart to order.
     */
    public function processOrder(int $userId, array $data): Order
    {
        return DB::transaction(function () use ($userId, $data) {
            User::whereKey($userId)->lockForUpdate()->firstOrFail();
            $cartItems = Cart::where('user_id', $userId)->orderBy('product_id')->lockForUpdate()->get();
            if ($cartItems->isEmpty()) {
                throw ValidationException::withMessages(['error' => 'Your shopping bag is empty.']);
            }

            $products = Product::whereIn('id', $cartItems->pluck('product_id'))
                ->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            $quantities = $cartItems->groupBy('product_id')->map(fn ($items) => $items->sum('quantity'));
            $subtotalCents = 0;
            foreach ($cartItems as $item) {
                $product = $products->get($item->product_id);
                if (! $product) {
                    throw ValidationException::withMessages(['error' => 'A product in your bag is no longer available.']);
                }
                $this->validateQuantity($product, $quantities[$item->product_id], 'error');
                $subtotalCents += (int) round((float) $product->price * 100) * $item->quantity;
            }

            // The server accepts only the shipping options offered by the store.
            $shippingFee = $data['shipping'] ?? 0;
            if (! in_array((string) $shippingFee, ['0', '250'], true)) {
                throw ValidationException::withMessages(['shipping' => 'Choose a valid shipping option.']);
            }
            $subtotal = $subtotalCents / 100;
            $total = ($subtotalCents + (int) round($subtotalCents * 0.12)) / 100 + (int) $shippingFee;

            // 3. Create the order
            $order = Order::create([
                'user_id' => $userId,
                'order_number' => 'FX-'.strtoupper(bin2hex(random_bytes(4))),
                'subtotal' => $subtotal,
                'shipping_fee' => $shippingFee,
                'total' => $total,
                'status' => 'pending',
                'payment_method' => $data['payment_method'],
                'ship_name' => $data['full_name'],
                'ship_phone' => $data['phone'],
                'ship_address' => $data['address'],
                'ship_city' => $data['city'].' '.($data['postal_code'] ?? ''),
            ]);

            // 4. Create order items (price snapshots)
            foreach ($cartItems as $item) {
                OrderItem::create([
                    'order_id' => $order->id,
                    'product_id' => $item->product_id,
                    'quantity' => $item->quantity,
                    'price' => $products[$item->product_id]->price,
                ]);
                $products[$item->product_id]->decrement('stock', $item->quantity);
            }

            // 5. Clear the user's cart
            Cart::whereIn('id', $cartItems->pluck('id'))->delete();

            return $order;
        });
    }

    /**
     * Enforce availability for every cart write and checkout.
     */
    private function validateQuantity(Product $product, int $quantity, string $field = 'quantity'): void
    {
        if (! $product->is_available || $quantity < 1 || $quantity > 100 || $quantity > $product->stock) {
            throw ValidationException::withMessages([
                $field => "The requested quantity of {$product->name} is unavailable.",
            ]);
        }
    }

    private function transform($item)
    {
        $product = $item->product;
        $price = $product->price ?? 0;

        return [
            'id' => $item->id,
            'quantity' => $item->quantity,
            'subtotal' => $price * $item->quantity,
            'product_id' => $item->product_id,
            'product' => [
                'id' => $product->id ?? null,
                'name' => $product->name ?? 'Unknown Item',
                'price' => $price,
                'image' => $product?->image,
                'image_url' => $product?->image_url,
                'slug' => $product?->slug,
                'stock' => $product?->stock ?? 0,
                'category' => $product?->category?->name ?? 'General',
            ],
        ];
    }
}
