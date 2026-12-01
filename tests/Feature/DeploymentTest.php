<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\User;
use Database\Seeders\RenderCatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class DeploymentTest extends TestCase
{
    use RefreshDatabase;

    private array $originalEnvironment = [];

    protected function setUp(): void
    {
        parent::setUp();
        foreach (['ADMIN_EMAIL', 'ADMIN_PASSWORD', 'ADMIN_NAME'] as $key) {
            $this->originalEnvironment[$key] = getenv($key);
            putenv($key);
        }
    }

    protected function tearDown(): void
    {
        foreach ($this->originalEnvironment as $key => $value) {
            putenv($value === false ? $key : $key.'='.$value);
        }
        parent::tearDown();
    }

    public function test_bootstrap_creates_a_verified_admin_and_never_resets_its_password(): void
    {
        putenv('ADMIN_EMAIL=owner@example.com');
        putenv('ADMIN_PASSWORD=A-unique-passphrase-123');
        $this->artisan('app:bootstrap-admin')->assertSuccessful();
        $user = User::where('email', 'owner@example.com')->firstOrFail();
        $this->assertTrue($user->isAdmin());
        $this->assertTrue($user->hasVerifiedEmail());
        $hash = $user->password;
        putenv('ADMIN_PASSWORD=A-different-passphrase-456');
        $this->artisan('app:bootstrap-admin')->assertSuccessful();
        $this->assertSame($hash, $user->fresh()->password);
        $this->assertDatabaseCount('users', 1);
    }

    public function test_bootstrap_requires_valid_explicit_secrets(): void
    {
        $this->artisan('app:bootstrap-admin')->assertFailed();
        putenv('ADMIN_EMAIL=owner@example.com');
        putenv('ADMIN_PASSWORD=short');
        $this->artisan('app:bootstrap-admin')->assertFailed();
        $this->assertDatabaseCount('users', 0);
    }

    public function test_bootstrap_refuses_to_promote_an_existing_customer(): void
    {
        $user = User::factory()->create(['email' => 'customer@example.com']);
        putenv('ADMIN_EMAIL=customer@example.com');
        putenv('ADMIN_PASSWORD=A-unique-passphrase-123');
        $this->artisan('app:bootstrap-admin')->assertFailed();
        $this->assertFalse($user->fresh()->isAdmin());
    }

    public function test_catalog_seed_is_repeatable_and_preserves_edited_stock_and_prices(): void
    {
        $this->seed(RenderCatalogSeeder::class);
        $product = Product::firstOrFail();
        $product->update(['stock' => 3, 'price' => 123.45, 'is_available' => false]);
        $this->seed(RenderCatalogSeeder::class);
        $this->assertDatabaseCount('products', 8);
        $this->assertSame(3, $product->fresh()->stock);
        $this->assertSame('123.45', $product->fresh()->price);
        $this->assertFalse($product->fresh()->is_available);
    }

    public function test_sqlite_backup_contains_committed_database_rows(): void
    {
        $directory = sys_get_temp_dir().'/flux-backup-test-'.bin2hex(random_bytes(5));
        mkdir($directory);
        config(['database.connections.backup_test' => ['driver' => 'sqlite', 'database' => ':memory:', 'prefix' => '']]);
        $originalConnection = DB::getDefaultConnection();
        try {
            DB::setDefaultConnection('backup_test');
            DB::statement('CREATE TABLE deployment_probe (value TEXT)');
            DB::insert('INSERT INTO deployment_probe (value) VALUES (?)', ['preserved']);
            $this->artisan('app:backup-database', ['--directory' => $directory])->assertSuccessful();
            $files = glob($directory.'/*.sqlite');
            $this->assertCount(1, $files);
            $backup = new \PDO('sqlite:'.$files[0]);
            $this->assertSame('preserved', $backup->query('SELECT value FROM deployment_probe')->fetchColumn());
            $backup = null;
        } finally {
            DB::disconnect('backup_test');
            DB::setDefaultConnection($originalConnection);
            foreach (glob($directory.'/*') as $file) {
                unlink($file);
            }
            rmdir($directory);
        }
    }
}
