<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\LocalRedirect;
use App\Models\User;
use App\Support\RolePermissions;
use Illuminate\Auth\Events\Registered;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Spatie\Permission\Models\Role;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;

class RegisteredUserController extends Controller
{
    use LocalRedirect;

    /**
     * Display the registration view.
     */
    public function create(): Response
    {
        return Inertia::render('Auth/Register');
    }

    /**
     * Handle an incoming registration request.
     *
     * @throws ValidationException
     */
    public function store(Request $request): RedirectResponse
    {
        if (is_string($email = $request->input('email'))) {
            $request->merge(['email' => strtolower(trim($email))]);
        }
        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'bail|required|string|lowercase|email|max:255|unique:'.User::class,
            'password' => ['required', 'confirmed', Rules\Password::defaults()],
        ]);

        $user = DB::transaction(function () use ($validated) {
            $user = User::create([
                'name' => $validated['name'],
                'email' => $validated['email'],
                'password' => Hash::make($validated['password']),
            ]);
            $user->assignRole(Role::findOrCreate(RolePermissions::CUSTOMER, 'web'));

            return $user;
        });

        $verificationMailFailed = false;
        try {
            event(new Registered($user));
        } catch (TransportExceptionInterface $exception) {
            report($exception);
            $verificationMailFailed = true;
        }

        Auth::login($user);
        $request->session()->regenerate();

        if ($verificationMailFailed) {
            return redirect()->route('verification.notice')->with('status', 'verification-link-failed');
        }

        $redirectTo = $this->localRedirect($request->input('redirect'), route('dashboard', absolute: false));

        return redirect()->to($redirectTo)->with('new_user', true);
    }
}
