'use client';

import { ArrowRight, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { ApiRequestError } from '@/lib/api';
import { track, TRACK_EVENTS } from '@/lib/tracking';

const STRONG_PW = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,100}$/;

function readRefCookie(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.split('; ').find((row) => row.startsWith('rl_ref='));
  return match ? decodeURIComponent(match.split('=').slice(1).join('=')) : '';
}

function RegisterFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { register } = useAuth();

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const nextUrl = searchParams.get('next');
  const safeNext = nextUrl && nextUrl.startsWith('/') && !nextUrl.startsWith('//') ? nextUrl : '/';

  useEffect(() => {
    const fromQuery = searchParams.get('ref')?.trim();
    const initialRef = fromQuery || readRefCookie();
    if (initialRef) {
      setReferralCode(initialRef.toUpperCase());
    }
  }, [searchParams]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (fullName.trim().length < 2) {
      setErrorMsg('Họ tên tối thiểu 2 ký tự.');
      return;
    }
    if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(username.trim())) {
      setErrorMsg('Username 3–30 ký tự, chỉ gồm chữ, số, dấu chấm, gạch dưới/ngang.');
      return;
    }
    if (!email.trim().includes('@')) {
      setErrorMsg('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    if (!STRONG_PW.test(password)) {
      setErrorMsg(
        'Mật khẩu tối thiểu 8 ký tự, gồm ít nhất 1 chữ hoa, 1 chữ số và 1 ký tự đặc biệt.',
      );
      return;
    }

    setSubmitting(true);
    try {
      await register({
        fullName: fullName.trim(),
        username: username.trim().toLowerCase(),
        email: email.trim().toLowerCase(),
        password,
        referralCode: referralCode.trim() || undefined,
      });
      track(TRACK_EVENTS.SIGN_UP, { hasReferral: Boolean(referralCode.trim()) });
      toast.success('Tạo tài khoản thành công');
      router.push(safeNext);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Không thể đăng ký lúc này, vui lòng thử lại.');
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
          Tạo tài khoản mới
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground">
          Tham gia cộng đồng ReLoop
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Một tài khoản dùng cho cả mua và bán đồ cũ an toàn với Escrow.
        </p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="reg-fullname">Họ và tên</Label>
            <Input
              id="reg-fullname"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nguyễn Minh An"
              className="min-h-[44px] rounded-xl"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-username">Tên người dùng (username)</Label>
            <Input
              id="reg-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="minhan_vintage"
              className="min-h-[44px] rounded-xl"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-email">Email</Label>
            <Input
              id="reg-email"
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
            <Label htmlFor="reg-password">Mật khẩu</Label>
            <div className="relative">
              <Input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="VD: Reloop@123"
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
            <p className="text-[11px] text-muted-foreground">
              Tối thiểu 8 ký tự, gồm chữ hoa, chữ số và ký tự đặc biệt.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-ref">Mã giới thiệu (không bắt buộc)</Label>
            <Input
              id="reg-ref"
              value={referralCode}
              onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
              placeholder="VD: RLBUY001"
              className="min-h-[44px] rounded-xl uppercase"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-destructive/30 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-destructive"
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
                Đăng ký tài khoản
                <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
              </>
            )}
          </Button>
        </form>

        <div className="mt-6 border-t border-border pt-5 text-center text-sm text-muted-foreground">
          Đã có tài khoản?{' '}
          <Link
            href={nextUrl ? `/dang-nhap?next=${encodeURIComponent(safeNext)}` : '/dang-nhap'}
            className="font-semibold text-primary hover:underline"
          >
            Đăng nhập
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="container py-16 text-center text-sm text-muted-foreground">
          Đang tải...
        </div>
      }
    >
      <RegisterFormInner />
    </Suspense>
  );
}

