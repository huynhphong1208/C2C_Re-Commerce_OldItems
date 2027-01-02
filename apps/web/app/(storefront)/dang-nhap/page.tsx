'use client';

import { ArrowRight, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { ApiRequestError } from '@/lib/api';
import { track, TRACK_EVENTS } from '@/lib/tracking';

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isLockedError, setIsLockedError] = useState(false);

  const nextUrl = searchParams.get('next');
  const safeNext = nextUrl && nextUrl.startsWith('/') && !nextUrl.startsWith('//') ? nextUrl : '/';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsLockedError(false);

    if (!email.trim() || !password) {
      setErrorMsg('Vui lòng nhập đầy đủ email và mật khẩu.');
      return;
    }

    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      track(TRACK_EVENTS.LOGIN, { method: 'email' });
      toast.success('Đăng nhập thành công');
      router.push(safeNext);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setErrorMsg(err.message);
        setIsLockedError(err.code === 'ACCOUNT_LOCKED');
      } else {
        setErrorMsg('Không thể đăng nhập lúc này, vui lòng thử lại.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="container py-10 md:py-16">
      <div className="mx-auto max-w-md rounded-xl border border-border bg-card p-6 shadow-card md:p-8">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-primary">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Đăng nhập tài khoản
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground">
          Chào mừng trở lại ReLoop
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Tiếp tục mua bán đồ cũ an toàn với cơ chế ký quỹ Escrow.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="login-email">Email</Label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ban@example.com"
              className="min-h-[44px] rounded-xl"
              required
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="login-password">Mật khẩu</Label>
              <Link
                href="/quen-mat-khau"
                className="text-xs font-medium text-primary hover:underline"
              >
                Quên mật khẩu?
              </Link>
            </div>
            <div className="relative">
              <Input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu"
                className="min-h-[44px] rounded-xl pr-11"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className={
                isLockedError
                  ? 'rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900'
                  : 'rounded-xl border border-destructive/30 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-destructive'
              }
            >
              {errorMsg}
            </div>
          )}

          <Button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] w-full rounded-xl bg-primary text-primary-foreground hover:bg-primary-hover"
          >
            {submitting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <>
                Đăng nhập
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
              </>
            )}
          </Button>
        </form>

        <div className="mt-6 border-t border-border pt-5 text-center text-sm text-muted-foreground">
          Chưa có tài khoản?{' '}
          <Link
            href={nextUrl ? `/dang-ky?next=${encodeURIComponent(safeNext)}` : '/dang-ky'}
            className="font-semibold text-primary hover:underline"
          >
            Đăng ký miễn phí
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="container py-16 text-center text-sm text-muted-foreground">
          Đang tải...
        </div>
      }
    >
      <LoginFormInner />
    </Suspense>
  );
}

