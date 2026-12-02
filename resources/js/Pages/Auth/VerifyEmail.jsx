import { useEffect, useState } from 'react';
import PrimaryButton from '@/Components/PrimaryButton';
import GuestLayout from '@/Layouts/GuestLayout';
import { Head, Link, useForm, usePage } from '@inertiajs/react';

export default function VerifyEmail({ status, retryAfter = 0 }) {
    const { auth } = usePage().props;
    const { post, processing, errors } = useForm({});
    const [remaining, setRemaining] = useState(retryAfter);

    useEffect(() => setRemaining(retryAfter), [retryAfter]);
    useEffect(() => {
        if (remaining <= 0) return;
        const timer = setTimeout(() => setRemaining((value) => Math.max(0, value - 1)), 1000);
        return () => clearTimeout(timer);
    }, [remaining]);

    const submit = (event) => {
        event.preventDefault();
        if (processing || remaining > 0) return;
        post(route('verification.send'), {
            preserveScroll: true,
            onSuccess: (page) => setRemaining(page.props.retryAfter ?? 0),
        });
    };

    return (
        <GuestLayout>
            <Head title="Email Verification" />
            <div className="mx-auto max-w-xl px-6 py-20 md:py-32 mt-6 md:mt-10">
                <div className="mb-4 text-sm text-gray-600">
                    Verify your email address to finish setting up your account.
                    Open the verification link in your inbox. If it hasn't arrived,
                    check your spam folder or request another email below.
                </div>
                {auth?.user?.email && (
                    <p className="mb-4 text-sm text-gray-600 break-words">
                        Verification address: <strong>{auth.user.email}</strong>
                    </p>
                )}
                {status === 'verification-link-failed' && (
                    <div role="alert" className="mb-4 text-sm font-medium text-red-600">
                        We couldn't send the verification email. Your account is saved.
                        Please try again later or contact support if the problem continues.
                    </div>
                )}
                {status === 'verification-link-sent' && (
                    <div role="status" className="mb-4 text-sm font-medium text-green-600">
                        A verification email has been sent. Check your inbox and spam folder.
                    </div>
                )}
                {errors.email && (
                    <div role="alert" className="mb-4 text-sm font-medium text-red-600">{errors.email}</div>
                )}
                <form onSubmit={submit}>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                        <PrimaryButton disabled={processing || remaining > 0} aria-busy={processing}>
                            {processing ? 'Sending...' : remaining > 0 ? `Resend in ${remaining}s` : 'Resend Verification Email'}
                        </PrimaryButton>
                        <Link
                            href={route('logout')}
                            method="post"
                            as="button"
                            className="rounded-md text-sm text-gray-600 underline hover:text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2"
                        >
                            Log Out
                        </Link>
                    </div>
                </form>
            </div>
        </GuestLayout>
    );
}