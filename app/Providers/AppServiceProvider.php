<?php

namespace App\Providers;

use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Vite;
use Illuminate\Support\ServiceProvider;
use Symfony\Component\HttpClient\HttpClient;
use Symfony\Component\Mailer\Bridge\Brevo\Transport\BrevoTransportFactory;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mailer\Transport\Dsn;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(BrevoTransportFactory::class, fn () => new BrevoTransportFactory(
            client: HttpClient::create(['timeout' => 10, 'max_duration' => 20]),
        ));
    }

    public function boot(): void
    {
        Mail::extend('brevo', function (array $config) {
            $key = config('services.brevo.key');
            if (! is_string($key) || trim($key) === '') {
                throw new TransportException('Brevo email delivery is not configured.');
            }

            return app(BrevoTransportFactory::class)->create(new Dsn('brevo+api', 'default', $key));
        });

        Vite::prefetch(concurrency: 3);
    }
}
