<?php

namespace App\Http\Controllers;

use App\Http\Requests\CartItemRequest;
use App\Http\Requests\CheckoutRequest;
use App\Mail\OrderConfirmation;
use App\Models\Order;
use App\Services\CartService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Inertia\Inertia;
use Inertia\Response;

class CartController extends Controller
{
    public function __construct(protected CartService $cartService)
    {
        $this->middleware(['auth', 'verified']);
    }

    public function index(): Response
    {
        $cart = $this->cartService->getUserCart(auth()->id());

        return Inertia::render('Cart/Index', [
            'cart' => $cart,
            'total' => collect($cart)->sum('subtotal'),
        ]);
    }

    public function checkout(Request $request): Response|RedirectResponse
    {
        $cart = $this->cartService->getUserCart(auth()->id());
        if ($cart->isEmpty()) {
            return redirect()->route('cart.index')->with('error', 'Your bag is empty.');
        }

        $subtotal = $cart->sum('subtotal');
        $validated = $request->validate(['shipping' => ['nullable', 'numeric', 'in:0,250']]);
        $shipping = (float) ($validated['shipping'] ?? 0);

        return Inertia::render('Checkout/Index', [
            'cart' => $cart,
            'total' => $subtotal,
            'vatAmount' => round($subtotal * 0.12, 2),
            'shippingCost' => $shipping,
            'grandTotal' => $subtotal + round($subtotal * 0.12, 2) + $shipping,
        ]);
    }

    public function storeCheckout(CheckoutRequest $request): RedirectResponse
    {
        try {
            $order = $this->cartService->processOrder(
                auth()->id(),
                $request->validated()
            );

            // A notification failure must not make a committed order look unsuccessful.
            try {
                Mail::to(auth()->user()->email)->queue(new OrderConfirmation($order));
            } catch (\Throwable $exception) {
                report($exception);
            }

            return redirect()
                ->route('checkout.success', $order->id)
                ->with('success', 'Order placed successfully!');
        } catch (\Illuminate\Validation\ValidationException $exception) {
            throw $exception;
        } catch (\Throwable $exception) {
            report($exception);

            return back()->withErrors(['error' => 'Checkout could not be completed. Please try again.']);
        }
    }

    public function success(int $orderId): Response
    {
        $order = Order::with('items.product')
            ->where('user_id', auth()->id())
            ->findOrFail($orderId);

        return Inertia::render('Checkout/OrderSuccess', [
            'order' => $order,
        ]);
    }

    // Standard cart operations...
    public function store(CartItemRequest $request): RedirectResponse
    {
        $this->cartService->add(auth()->id(), $request->product_id, $request->quantity);

        return back()->with('success', 'Added to bag.');
    }

    public function update(CartItemRequest $request, int $cartId): RedirectResponse
    {
        $this->cartService->update(auth()->id(), $cartId, $request->quantity);

        return back()->with('success', 'Bag updated.');
    }

    public function destroy(int $cartId): RedirectResponse
    {
        $this->cartService->remove(auth()->id(), $cartId);

        return back()->with('success', 'Item removed.');
    }
}
