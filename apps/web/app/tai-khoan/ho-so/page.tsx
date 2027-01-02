'use client';

import {
  CheckCircle2,
  Loader2,
  MapPin,
  Phone,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { KYC_STATUS_LABELS, PROVINCES, type KycStatus } from '@reloop/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import { api, ApiRequestError } from '@/lib/api';

interface AddressRow {
  id: number;
  receiverName: string;
  phone: string;
  street: string;
  ward: string | null;
  district: string | null;
  province: string;
  isDefault: boolean;
}

export default function ProfilePage() {
  const { user, refreshUser: refreshAuth } = useAuth();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState('');
  const [province, setProvince] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // OTP state
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);

  // KYC state
  const [idNumber, setIdNumber] = useState('');
  const [fullNameOnId, setFullNameOnId] = useState('');
  const [frontUrl, setFrontUrl] = useState('');
  const [backUrl, setBackUrl] = useState('');
  const [uploadingFront, setUploadingFront] = useState(false);
  const [uploadingBack, setUploadingBack] = useState(false);
  const [submittingKyc, setSubmittingKyc] = useState(false);

  // Addresses
  const [addresses, setAddresses] = useState<AddressRow[]>([]);
  const [loadingAddr, setLoadingAddr] = useState(true);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName || '');
      setPhone(user.phone || '');
      setBio(user.bio || '');
      setProvince(user.province || '');
      setFullNameOnId(user.fullName || '');
    }
  }, [user]);

  const loadAddresses = useCallback(async () => {
    setLoadingAddr(true);
    try {
      const list = await api.get<AddressRow[]>('/users/addresses');
      setAddresses(list);
    } catch {
      setAddresses([]);
    } finally {
      setLoadingAddr(false);
    }
  }, []);

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.patch('/users/profile', {
        fullName: fullName.trim(),
        phone: phone.trim() || undefined,
        bio: bio.trim() || undefined,
        province: province || undefined,
      });
      await refreshAuth();
      toast.success('Đã cập nhật hồ sơ cá nhân');
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Cập nhật thất bại');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSendOtp = async () => {
    if (!phone.trim()) {
      toast.error('Vui lòng nhập số điện thoại trước');
      return;
    }
    setOtpBusy(true);
    try {
      await api.post('/auth/otp/send', { phone: phone.trim() });
      setOtpSent(true);
      toast.success('Đã gửi mã OTP mô phỏng (kiểm tra console server API)');
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Gửi OTP thất bại');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpCode.trim()) return;
    setOtpBusy(true);
    try {
      await api.post('/auth/otp/verify', { phone: phone.trim(), code: otpCode.trim() });
      await refreshAuth();
      setOtpSent(false);
      setOtpCode('');
      toast.success('Xác thực số điện thoại thành công!');
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Mã OTP không đúng');
    } finally {
      setOtpBusy(false);
    }
  };

  const uploadKycImage = async (file: File | undefined, side: 'front' | 'back') => {
    if (!file) return;
    if (side === 'front') setUploadingFront(true);
    else setUploadingBack(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await api.post<{ url: string }>('/uploads', form);
      if (side === 'front') setFrontUrl(res.url);
      else setBackUrl(res.url);
      toast.success(`Đã tải ảnh CCCD mặt ${side === 'front' ? 'trước' : 'sau'}`);
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Tải ảnh thất bại');
    } finally {
      if (side === 'front') setUploadingFront(false);
      else setUploadingBack(false);
    }
  };

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!frontUrl) {
      toast.error('Vui lòng tải ảnh mặt trước CCCD');
      return;
    }
    setSubmittingKyc(true);
    try {
      await api.post('/users/kyc', {
        idNumber: idNumber.trim(),
        fullNameOnId: fullNameOnId.trim(),
        frontImageUrl: frontUrl,
        backImageUrl: backUrl || undefined,
      });
      await refreshAuth();
      toast.success('Đã gửi hồ sơ eKYC, vui lòng chờ Admin duyệt.');
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Gửi eKYC thất bại');
    } finally {
      setSubmittingKyc(false);
    }
  };

  const handleDeleteAddress = async (id: number) => {
    try {
      await api.delete(`/users/addresses/${id}`);
      setAddresses((prev) => prev.filter((a) => a.id !== id));
      toast.success('Đã xóa địa chỉ');
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : 'Xóa thất bại');
    }
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  const kycStatus = (user.kycStatus || 'NONE') as KycStatus;
  const kycMeta = KYC_STATUS_LABELS[kycStatus];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Hồ sơ cá nhân</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Cập nhật thông tin tài khoản, xác thực số điện thoại và định danh eKYC để mở khóa rút tiền.
        </p>
      </div>

      {/* Profile form */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-xl border border-border bg-card p-5 space-y-4"
      >
        <h2 className="text-base font-semibold text-foreground">Thông tin cơ bản</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pf-email">Email</Label>
            <Input id="pf-email" value={user.email} disabled className="min-h-[44px] bg-muted/50" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pf-name">Họ và tên</Label>
            <Input
              id="pf-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="min-h-[44px]"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pf-phone">Số điện thoại</Label>
            <div className="flex gap-2">
              <Input
                id="pf-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09xxxxxxxx"
                className="min-h-[44px]"
              />
              {!user.phoneVerified && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={otpBusy}
                  onClick={() => void handleSendOtp()}
                  className="min-h-[44px] shrink-0"
                >
                  <Phone className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Gửi OTP
                </Button>
              )}
            </div>
            {user.phoneVerified ? (
              <p className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Số điện thoại đã xác thực
              </p>
            ) : otpSent ? (
              <div className="mt-2 flex gap-2">
                <Input
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="Nhập mã OTP 6 số"
                  className="min-h-[40px] font-mono"
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={otpBusy}
                  onClick={() => void handleVerifyOtp()}
                  className="min-h-[40px]"
                >
                  Xác nhận
                </Button>
              </div>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pf-prov">Tỉnh / Thành phố (34 tỉnh mới)</Label>
            <Select value={province} onValueChange={setProvince}>
              <SelectTrigger id="pf-prov" className="min-h-[44px]">
                <SelectValue placeholder="Chọn tỉnh/thành" />
              </SelectTrigger>
              <SelectContent>
                {PROVINCES.map((p) => (
                  <SelectItem key={p.code} value={p.name}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="pf-bio">Giới thiệu gian hàng</Label>
          <Textarea
            id="pf-bio"
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Giới thiệu ngắn về tủ đồ của bạn..."
          />
        </div>
        <Button type="submit" disabled={savingProfile} className="min-h-[44px]">
          {savingProfile ? 'Đang lưu...' : 'Lưu thông tin'}
        </Button>
      </form>

      {/* eKYC section */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-escrow" aria-hidden="true" />
            <h2 className="text-base font-semibold text-foreground">Xác thực định danh eKYC</h2>
          </div>
          <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${kycMeta.badgeClass}`}>
            {kycMeta.label}
          </span>
        </div>

        {kycStatus === 'VERIFIED' ? (
          <p className="text-sm text-primary">
            Tài khoản đã hoàn tất xác thực eKYC. Bạn được phép đăng tin không giới hạn và rút tiền từ Ví ReLoop.
          </p>
        ) : (
          <form onSubmit={handleSubmitKyc} className="space-y-4">
            <p className="text-xs text-muted-foreground">
              {kycStatus === 'PENDING'
                ? 'Hồ sơ của bạn đang chờ Admin duyệt. Bạn có thể gửi cập nhật lại nếu cần.'
                : 'Mô phỏng eKYC: tải ảnh CCCD để Admin xét duyệt trong mục Quản lý người dùng.'}
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="kyc-id">Số CCCD / CMND</Label>
                <Input
                  id="kyc-id"
                  value={idNumber}
                  onChange={(e) => setIdNumber(e.target.value)}
                  placeholder="079xxxxxxxxx"
                  className="min-h-[44px] font-mono"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="kyc-name">Họ tên trên giấy tờ</Label>
                <Input
                  id="kyc-name"
                  value={fullNameOnId}
                  onChange={(e) => setFullNameOnId(e.target.value)}
                  className="min-h-[44px]"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="flex min-h-[96px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border bg-background p-3 text-center transition hover:border-primary">
                {frontUrl ? (
                  <img src={frontUrl} alt="CCCD mặt trước" className="h-24 rounded object-cover" />
                ) : (
                  <>
                    <Upload className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                    <span className="mt-1.5 text-xs font-medium">
                      {uploadingFront ? 'Đang tải...' : 'Tải ảnh mặt trước CCCD *'}
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => void uploadKycImage(e.target.files?.[0], 'front')}
                />
              </label>

              <label className="flex min-h-[96px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-border bg-background p-3 text-center transition hover:border-primary">
                {backUrl ? (
                  <img src={backUrl} alt="CCCD mặt sau" className="h-24 rounded object-cover" />
                ) : (
                  <>
                    <Upload className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
                    <span className="mt-1.5 text-xs font-medium">
                      {uploadingBack ? 'Đang tải...' : 'Tải ảnh mặt sau (tùy chọn)'}
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => void uploadKycImage(e.target.files?.[0], 'back')}
                />
              </label>
            </div>

            <Button
              type="submit"
              disabled={submittingKyc || uploadingFront || uploadingBack}
              className="min-h-[44px]"
            >
              {submittingKyc ? 'Đang gửi...' : 'Gửi hồ sơ eKYC'}
            </Button>
          </form>
        )}
      </section>

      {/* Addresses */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <MapPin className="h-4 w-4 text-primary" aria-hidden="true" />
          <h2 className="text-base font-semibold text-foreground">Sổ địa chỉ giao hàng</h2>
        </div>
        {loadingAddr ? (
          <p className="text-xs text-muted-foreground">Đang tải địa chỉ...</p>
        ) : addresses.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Bạn chưa lưu địa chỉ nào (có thể thêm khi thanh toán đơn hàng).
          </p>
        ) : (
          <div className="divide-y divide-border">
            {addresses.map((a) => (
              <div key={a.id} className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0 text-sm">
                <div>
                  <p className="font-medium text-foreground">
                    {a.receiverName} · {a.phone}{' '}
                    {a.isDefault && (
                      <span className="ml-1 rounded bg-accent px-1.5 py-0.5 text-[11px] text-primary">
                        Mặc định
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {[a.street, a.ward, a.district, a.province].filter(Boolean).join(', ')}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Xóa địa chỉ"
                  onClick={() => void handleDeleteAddress(a.id)}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

