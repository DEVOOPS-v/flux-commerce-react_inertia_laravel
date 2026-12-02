<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Symfony\Component\HttpClient\MockHttpClient;
use Symfony\Component\HttpClient\Response\MockResponse;
use Symfony\Component\Mailer\Bridge\Brevo\Transport\BrevoTransportFactory;
use Tests\TestCase;

class BrevoMailTest extends TestCase
{
    use RefreshDatabase;

    private function configureBrevo(callable $response): void
    {
        config([
            'mail.default' => 'brevo',
            'services.brevo.key' => 'test-brevo-key',
            'mail.from.address' => 'sender@example.test',
            'mail.from.name' => 'FLUX',
        ]);
        $this->app->instance(BrevoTransportFactory::class, new BrevoTransportFactory(
            client: new MockHttpClient($response),
        ));
    }

    public function test_registration_uses_brevo_https_and_the_delivered_link_verifies_the_user(): void
    {
        $payload = null;
        $this->configureBrevo(function ($method, $url, $options) use (&$payload) {
            $this->assertSame('POST', $method);
            $this->assertSame('https://api.brevo.com/v3/smtp/email', $url);
            $this->assertContains('api-key: test-brevo-key', $options['normalized_headers']['api-key']);
            $payload = json_decode($options['body'], true, 512, JSON_THROW_ON_ERROR);

            return new MockResponse('{"messageId":"brevo-test-message"}', ['http_code' => 201]);
        });
        $this->post('/register', [
            'name' => 'Brevo Test',
            'email' => 'brevo-test@example.test',
            'password' => 'test-password-123',
            'password_confirmation' => 'test-password-123',
        ])->assertRedirect(route('dashboard', absolute: false));
        $this->assertSame('brevo-test@example.test', $payload['to'][0]['email']);
        $this->assertSame('sender@example.test', $payload['sender']['email']);
        $this->assertStringContainsString('Verify Email Address', $payload['subject']);
        $user = User::where('email', 'brevo-test@example.test')->sole();
        $this->assertAuthenticatedAs($user);
        $this->assertFalse($user->hasVerifiedEmail());
        $this->assertSame(1, preg_match('~href="([^"]*verify-email/[^" ]+)"~', $payload['htmlContent'], $matches));
        $this->get(html_entity_decode($matches[1], ENT_QUOTES))
            ->assertRedirect(route('dashboard', absolute: false).'?verified=1');
        $this->assertTrue($user->fresh()->hasVerifiedEmail());
    }

    public function test_brevo_rejection_is_shown_as_failed_delivery_on_resend(): void
    {
        $this->configureBrevo(fn () => new MockResponse(
            '{"code":"permission_denied","message":"Sender is not authorized"}', ['http_code' => 403],
        ));
        $user = User::factory()->unverified()->create();
        $this->actingAs($user)->from('/verify-email')->post(route('verification.send'))
            ->assertRedirect('/verify-email')->assertSessionHas('status', 'verification-link-failed');
        $this->assertFalse($user->fresh()->hasVerifiedEmail());
    }

    public function test_missing_brevo_key_preserves_registration_without_claiming_delivery(): void
    {
        config(['mail.default' => 'brevo', 'services.brevo.key' => null]);
        $this->post('/register', [
            'name' => 'Brevo Test',
            'email' => 'missing-key@example.test',
            'password' => 'test-password-123',
            'password_confirmation' => 'test-password-123',
        ])->assertRedirect(route('verification.notice'))->assertSessionHas('status', 'verification-link-failed');
        $user = User::where('email', 'missing-key@example.test')->sole();
        $this->assertAuthenticatedAs($user);
        $this->assertFalse($user->hasVerifiedEmail());
    }

    public function test_password_reset_also_uses_brevo(): void
    {
        $requests = 0;
        $this->configureBrevo(function ($method, $url, $options) use (&$requests) {
            $requests++;
            $body = json_decode($options['body'], true, 512, JSON_THROW_ON_ERROR);
            $this->assertStringContainsString('Reset Password', $body['subject']);

            return new MockResponse('{"messageId":"brevo-reset-message"}', ['http_code' => 201]);
        });
        $user = User::factory()->create();
        $this->from('/forgot-password')->post('/forgot-password', ['email' => $user->email])
            ->assertRedirect('/forgot-password')->assertSessionHas('status');
        $this->assertSame(1, $requests);
    }
}
