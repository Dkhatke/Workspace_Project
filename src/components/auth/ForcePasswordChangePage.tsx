import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { updateMyPassword } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const PasswordSchema = z
  .object({
    password: z
      .string()
      .min(10, 'Password must be at least 10 characters long'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    message: 'Passwords do not match',
    path: ['confirm'],
  });

type PasswordValues = z.infer<typeof PasswordSchema>;

interface ForcePasswordChangePageProps {
  userId: string;
  email: string | null;
  onComplete: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function ForcePasswordChangePage({
  userId,
  email,
  onComplete,
  onSignOut,
}: ForcePasswordChangePageProps) {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PasswordValues>({
    resolver: zodResolver(PasswordSchema),
  });

  const onSubmit = async (values: PasswordValues) => {
    setErrorMsg(null);
    try {
      await updateMyPassword(userId, values.password, true);
      await onComplete();
      toast.success('Password updated. Welcome to the workspace!');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to update password',
      );
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F7FB] p-4">
      <div className="w-full max-w-md rounded-xl border border-[#E6E9EF] bg-white p-6 shadow-sm">
        <h1 className="text-lg font-bold text-[#323338]">Set your password</h1>
        <p className="mt-1 text-xs text-[#676879]">
          {email ? `Signed in as ${email}. ` : ''}
          For security, please replace your temporary password before entering
          the workspace.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="new-password"
              className="mb-1 block text-xs font-medium text-[#323338]"
            >
              New password (minimum 10 characters)
            </label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              {...register('password')}
            />
            {errors.password && (
              <p className="mt-1 text-xs text-[#DF2F4A]">
                {errors.password.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="confirm-password"
              className="mb-1 block text-xs font-medium text-[#323338]"
            >
              Confirm password
            </label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              {...register('confirm')}
            />
            {errors.confirm && (
              <p className="mt-1 text-xs text-[#DF2F4A]">
                {errors.confirm.message}
              </p>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-md border border-[#DF2F4A]/40 bg-[#DF2F4A]/10 px-3 py-2 text-xs text-[#A61B31]">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={onSignOut}>
              Sign out
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : 'Save password & continue'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
