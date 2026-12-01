<?php

namespace Tests\Feature;

use App\Models\Product;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Mail\Transport\ResendTransport;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Mockery;
use Tests\TestCase;

class NeonDeploymentTest extends TestCase
{
    use RefreshDatabase;

    public function test_neon_url_is_parsed_as_postgres_with_tls_without_connecting(): void
    {
        config(['database.connections.neon_test' => [
            'driver' => 'pgsql', 'url' => 'postgresql://example:fake-password@ep-example.neon.tech/neondb?sslmode=require',
            'database' => 'ignored', 'prefix' => '',
        ]]);
        $connection = DB::connection('neon_test');
        $this->assertSame('pgsql', $connection->getConfig('driver'));
        $this->assertSame('neondb', $connection->getConfig('database'));
        $this->assertSame('ep-example.neon.tech', $connection->getConfig('host'));
        $this->assertSame('require', $connection->getConfig('sslmode'));
        DB::purge('neon_test');
    }

    public function test_resend_transport_resolves_without_sending_network_requests(): void
    {
        config(['services.resend.key' => 're_test_placeholder']);
        $this->assertInstanceOf(ResendTransport::class, Mail::mailer('resend')->getSymfonyTransport());
    }

    public function test_private_object_storage_images_use_signed_urls(): void
    {
        config(['filesystems.disks.public.driver' => 's3', 'filesystems.disks.public.url' => null]);
        $disk = Mockery::mock(FilesystemAdapter::class);
        $disk->shouldReceive('temporaryUrl')->once()->with('products/test.jpg', Mockery::any())
            ->andReturn('https://storage.example.com/products/test.jpg?signature=example');
        Storage::shouldReceive('disk')->with('public')->andReturn($disk);
        $product = new Product(['image' => 'products/test.jpg']);
        $this->assertSame('https://storage.example.com/products/test.jpg?signature=example', $product->image_url);
    }

    public function test_public_object_storage_images_use_the_configured_url(): void
    {
        config(['filesystems.disks.public.driver' => 's3', 'filesystems.disks.public.url' => 'https://cdn.example.com']);
        $disk = Mockery::mock(FilesystemAdapter::class);
        $disk->shouldReceive('url')->once()->with('products/test.jpg')->andReturn('https://cdn.example.com/products/test.jpg');
        Storage::shouldReceive('disk')->with('public')->andReturn($disk);
        $product = new Product(['image' => 'products/test.jpg']);
        $this->assertSame('https://cdn.example.com/products/test.jpg', $product->image_url);
    }
}
