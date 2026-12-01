<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Product;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

class RenderCatalogSeeder extends Seeder
{
    public function run(): void
    {
        $category = Category::firstOrCreate(['slug' => 'essentials'], ['name' => 'Essentials']);
        foreach (['Flux Core Hoodie', 'Flux Everyday Tee', 'Flux Utility Jacket', 'Flux Studio Shirt',
            'Flux Relaxed Sweatshirt', 'Flux Classic Overshirt', 'Flux Layered Hoodie', 'Flux Essential Top'] as $index => $name) {
            Product::firstOrCreate(['slug' => Str::slug($name)], [
                'name' => $name, 'description' => 'Everyday comfort with the signature FLUX style.',
                'category_id' => $category->id, 'price' => 899 + $index * 200,
                'stock' => 20, 'low_stock_threshold' => 5, 'sizes' => ['S', 'M', 'L', 'XL'],
                'image' => asset('images/product_'.($index % 4 + 1).'.jpg'),
                'is_available' => true, 'is_featured' => $index < 4,
            ]);
        }
    }
}
