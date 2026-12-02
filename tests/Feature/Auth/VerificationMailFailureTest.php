<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Symfony\Component\Mailer\Exception\TransportException;
use Tests\TestCase;

class VerificationMailFailureTest extends TestCase
{
    use RefreshDatabase;

    public function test_registration_survives_mail_outage_without_verifying_or_duplicating_account(): void
    {
        Notification::shouldReceive('send')->once()->andThrow(new TransportException('Mail server unavailable'));

        $response = $this->post('/register', [
            'name' => 'Test Customer',
            'email' => 'mail-outage@example.com',
            'password' => 'test-password-123',
            'password_confirmation' => 'test-password-123',
        ]);

        $response->assertRedirect(route('verification.notice'));
        $response->assertSessionHas('status', 'verification-link-failed');
        $user = User::where('email', 'mail-outage@example.com')->sole();
        $this->assertAuthenticatedAs($user);
        $this->assertFalse($user->hasVerifiedEmail());
        $this->assertTrue($user->hasRole('user'));
        $this->assertFalse($user->isAdmin());
        $this->assertDatabaseCount('users', 1);
        $this->get('/checkout')->assertRedirect(route('verification.notice'));
    }

    public function test_resend_reports_transport_failure_and_keeps_user_unverified(): void
    {
        $user = User::factory()->unverified()->create();
        Notification::shouldReceive('send')->once()->andThrow(new TransportException('Mail server unavailable'));

        $this->actingAs($user)->from('/verify-email')
            ->post(route('verification.send'))
            ->assertRedirect('/verify-email')
            ->assertSessionHas('status', 'verification-link-failed');

        $this->assertFalse($user->fresh()->hasVerifiedEmail());
        $this->assertAuthenticatedAs($user);
    }

    public function test_resend_can_recover_when_mail_delivery_is_restored(): void
    {
        Notification::fake();
        $user = User::factory()->unverified()->create();

        $this->actingAs($user)->from('/verify-email')
            ->post(route('verification.send'))
            ->assertRedirect('/verify-email')
            ->assertSessionHas('status', 'verification-link-sent');

        Notification::assertSentTo($user, VerifyEmail::class);
        $this->assertFalse($user->fresh()->hasVerifiedEmail());
    }
}
