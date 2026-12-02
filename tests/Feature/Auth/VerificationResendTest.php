<?php

namespace Tests\Feature\Auth;

use App\Models\User;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class VerificationResendTest extends TestCase
{
    use RefreshDatabase;

    public function test_guests_cannot_request_a_verification_email(): void
    {
        Notification::fake();
        $this->post(route('verification.send'))->assertRedirect(route('login'));
        Notification::assertNothingSent();
    }

    public function test_verified_users_are_redirected_without_sending_another_email(): void
    {
        Notification::fake();
        $this->actingAs(User::factory()->create())->post(route('verification.send'))
            ->assertRedirect(route('dashboard', absolute: false));
        Notification::assertNothingSent();
    }

    public function test_resend_cooldown_survives_refresh_and_prevents_duplicate_mail(): void
    {
        Notification::fake();
        $user = User::factory()->unverified()->create();
        $this->actingAs($user)->from('/verify-email')->post(route('verification.send'))
            ->assertRedirect('/verify-email')->assertSessionHas('status', 'verification-link-sent');
        $this->get('/verify-email')->assertInertia(fn (Assert $page) => $page
            ->component('Auth/VerifyEmail')->where('retryAfter', fn ($seconds) => $seconds > 0 && $seconds <= 60));
        $this->from('/verify-email')->post(route('verification.send'))->assertSessionHasErrors('email');
        Notification::assertSentToTimes($user, VerifyEmail::class, 1);
        $this->travel(61)->seconds();
        $this->from('/verify-email')->post(route('verification.send'))
            ->assertSessionHas('status', 'verification-link-sent');
        Notification::assertSentToTimes($user, VerifyEmail::class, 2);
    }

    public function test_link_in_resent_notification_verifies_the_account(): void
    {
        Notification::fake();
        $user = User::factory()->unverified()->create();
        $this->actingAs($user)->from('/verify-email')->post(route('verification.send'))
            ->assertSessionHas('status', 'verification-link-sent');
        $notification = Notification::sent($user, VerifyEmail::class)->sole();
        $url = $notification->toMail($user)->actionUrl;
        $this->get($url)->assertRedirect(route('dashboard', absolute: false).'?verified=1');
        $this->assertTrue($user->fresh()->hasVerifiedEmail());
    }

    public function test_missing_resend_key_does_not_crash_or_claim_delivery(): void
    {
        Notification::fake();
        config(['mail.default' => 'resend', 'services.resend.key' => null]);
        $user = User::factory()->unverified()->create();
        $this->actingAs($user)->from('/verify-email')->post(route('verification.send'))
            ->assertRedirect('/verify-email')->assertSessionHas('status', 'verification-link-failed');
        Notification::assertNothingSent();
        $this->assertFalse($user->fresh()->hasVerifiedEmail());
    }
}
