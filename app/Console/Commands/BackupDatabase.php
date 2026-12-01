<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class BackupDatabase extends Command
{
    protected $signature = 'app:backup-database {--directory=/var/data/backups}';

    protected $description = 'Create a consistent SQLite backup, including committed WAL data';

    public function handle(): int
    {
        $connection = DB::connection();
        if ($connection->getDriverName() !== 'sqlite') {
            $this->error('This backup command supports SQLite only.');

            return self::FAILURE;
        }
        $directory = $this->option('directory');
        if (! is_dir($directory) && ! mkdir($directory, 0770, true) && ! is_dir($directory)) {
            $this->error('Could not create the backup directory.');

            return self::FAILURE;
        }
        $path = rtrim($directory, '/\\').'/flux-'.now()->format('Ymd-His').'-'.bin2hex(random_bytes(3)).'.sqlite';
        $pdo = $connection->getPdo();
        $pdo->exec('VACUUM INTO '.$pdo->quote($path));
        chmod($path, 0600);
        $this->info('Database backup created: '.$path);

        return self::SUCCESS;
    }
}
