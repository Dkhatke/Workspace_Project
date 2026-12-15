import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { signInWithPassword } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const LoginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginValues = z.infer<typeof LoginSchema>;

export function LoginPage() {
  const [authError, setAuthError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(LoginSchema),
  });

  const onSubmit = async (values: LoginValues) => {
    setAuthError(null);
    try {
      await signInWithPassword(values.email, values.password);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Invalid email or password',
      );
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F7FB] p-4">
      <div className="w-full max-w-sm rounded-xl border border-[#E6E9EF] bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center gap-2.5">
          <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
            <rect x="2" y="3" width="6" height="18" rx="3" fill="#0073EA" />
            <rect x="10" y="7" width="6" height="14" rx="3" fill="#FDAB3D" />
            <circle cx="20" cy="18" r="3" fill="#00C875" />
          </svg>
          <div>
            <h1 className="text-lg font-bold text-[#323338]">TeamFlow</h1>
            <p className="text-xs text-[#676879]">
              Invite-only team task workspace
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="mb-1 block text-xs font-medium text-[#323338]"
            >
              Email
            </label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="you@company.com"
              {...register('email')}
            />
            {errors.email && (
              <p className="mt-1 text-xs text-[#DF2F4A]">
                {errors.email.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-1 block text-xs font-medium text-[#323338]"
            >
              Password
            </label>
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              {...register('password')}
            />
            {errors.password && (
              <p className="mt-1 text-xs text-[#DF2F4A]">
                {errors.password.message}
              </p>
            )}
          </div>

          {authError && (
            <div className="rounded-md border border-[#DF2F4A]/40 bg-[#DF2F4A]/10 px-3 py-2 text-xs text-[#A61B31]">
              {authError}
            </div>
          )}

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in...' : 'Sign in'}
          </Button>
        </form>

        <p className="mt-4 text-center text-[11px] text-[#676879]">
          Need access? Ask your workspace admin to create an account for you.
        </p>
      </div>
    </div>
  );
}
