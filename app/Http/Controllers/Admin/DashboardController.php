<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use App\Support\RolePermissions;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    public function index(Request $request): Response
    {
        $validated = $request->validate(['months' => ['sometimes', 'integer', 'in:3,6,12']]);
        $monthsCount = (int) ($validated['months'] ?? 6);
        $now = now();
        $currentStart = $now->copy()->subDays(30);
        $previousStart = $now->copy()->subDays(60);
        $currentSales = (float) Order::where('status', 'completed')->where('created_at', '>=', $currentStart)->sum('total');
        $previousSales = (float) Order::where('status', 'completed')
            ->where('created_at', '>=', $previousStart)->where('created_at', '<', $currentStart)->sum('total');
        $growth = $previousSales > 0 ? round(($currentSales - $previousSales) / $previousSales * 100, 1)
            : ($currentSales > 0 ? null : 0);

        $labels = [];
        $sales = [];
        $firstMonth = $now->copy()->startOfMonth()->subMonths($monthsCount - 1);
        // One query for the selected window; aggregate by calendar month in PHP
        // so the dashboard works with SQLite, MySQL, and PostgreSQL.
        $monthlyTotals = Order::where('status', 'completed')->where('created_at', '>=', $firstMonth)
            ->where('created_at', '<=', $now)->get(['created_at', 'total'])
            ->groupBy(fn ($order) => $order->created_at->format('Y-m'))
            ->map(fn ($orders) => (float) $orders->sum('total'));
        for ($i = 0; $i < $monthsCount; $i++) {
            $month = $firstMonth->copy()->addMonths($i);
            $labels[] = $month->format('M Y');
            $sales[] = $monthlyTotals->get($month->format('Y-m'), 0);
        }

        $periodOrders = Order::where('created_at', '>=', $firstMonth)->where('created_at', '<=', $now)
            ->get(['created_at', 'status', 'subtotal'])->groupBy(fn ($order) => $order->created_at->format('Y-m'));
        $periodCustomers = User::role(RolePermissions::CUSTOMER)->where('created_at', '>=', $firstMonth)
            ->where('created_at', '<=', $now)->get(['created_at'])
            ->groupBy(fn ($user) => $user->created_at->format('Y-m'));
        $activityData = [];
        for ($i = 0; $i < $monthsCount; $i++) {
            $key = $firstMonth->copy()->addMonths($i)->format('Y-m');
            $orders = $periodOrders->get($key, collect());
            $completed = $orders->where('status', 'completed');
            $activityData[] = [
                'orders' => $orders->count(), 'completed' => $completed->count(),
                'subtotal' => (float) $completed->sum('subtotal'),
                'customers' => $periodCustomers->get($key, collect())->count(),
            ];
        }

        $totalProducts = Product::count();
        $availableProducts = Product::where('is_available', true)->where('stock', '>', 0)->count();
        $customers = User::role(RolePermissions::CUSTOMER);

        return Inertia::render('Admin/Dashboard', [
            'filters' => ['months' => $monthsCount],
            'activityData' => $activityData,
            'recentCustomers' => $request->user()->can('manage orders')
                ? User::role(RolePermissions::CUSTOMER)->latest()->limit(5)->get(['id', 'name', 'email', 'email_verified_at']) : [],
            'growth' => [
                'percentage' => $growth, 'isUp' => $growth === null || $growth >= 0,
                'total_sales' => (float) Order::where('status', 'completed')->sum('total'),
            ],
            'chartData' => [
                'labels' => $labels,
                'datasets' => [[
                    'label' => 'Monthly Revenue (PHP)', 'data' => $sales,
                    'borderColor' => '#ff2d55', 'backgroundColor' => 'rgba(255,45,85,0.1)',
                    'fill' => true, 'tension' => 0.4,
                ]],
            ],
            'stats' => [
                ['name' => 'Total Orders', 'value' => Order::count()],
                ['name' => 'Total Customers', 'value' => (clone $customers)->count()],
                ['name' => 'Low Stock Items', 'value' => Product::whereColumn('stock', '<', 'low_stock_threshold')->count()],
            ],
            'storeHealth' => [
                'totalProducts' => $totalProducts, 'availableProducts' => $availableProducts,
                'availability' => $totalProducts > 0 ? round($availableProducts / $totalProducts * 100) : 0,
                'pendingOrders' => Order::where('status', 'pending')->count(),
                'completedOrders' => Order::where('status', 'completed')->count(),
                'verifiedCustomers' => (clone $customers)->whereNotNull('email_verified_at')->count(),
            ],
            'lowStockProducts' => $request->user()->can('view products') ? Product::where(function ($query) {
                $query->whereColumn('stock', '<', 'low_stock_threshold')->orWhere('stock', '<=', 0);
            })->orderBy('stock')->limit(5)->get(['id', 'name', 'slug', 'stock', 'low_stock_threshold']) : [],
            'recentOrders' => $request->user()->can('manage orders')
                ? Order::with('user:id,name,email')->latest()->limit(10)->get() : [],
        ]);
    }
}
