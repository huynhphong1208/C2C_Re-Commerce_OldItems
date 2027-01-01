'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { PROVINCES } from '@reloop/shared';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import type { BrandItem, CategoryNode, ListingImageItem } from '@/lib/catalog-api';
import { CONDITION_META, ConditionGrade, formatVnd } from '@/lib/format';
import { MapPicker } from '@/components/map/MapPicker';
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

const STEPS = ['Ảnh sản phẩm', 'Thông tin', 'Giá & Phí sàn', 'Giao hàng'];
const COMMISSION_RATE = 0.08;
const CONDITION_OPTIONS: ConditionGrade[] = [
  'NEW_TAG',
  'LIKE_NEW',
  'GOOD',
  'FAIR',
  'UPCYCLED',
];

export default function NewListingPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [categories, setCategories] = useState<CategoryNode[]>([]);
  const [brands, setBrands] = useState<BrandItem[]>([]);

  // Step 1: images
  const [images, setImages] = useState<ListingImageItem[]>([]);
  const [uploading, setUploading] = useState(false);

  // Step 2: info
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [brandId, setBrandId] = useState('');
  const [size, setSize] = useState('');
  const [color, setColor] = useState('');
  const [material, setMaterial] = useState('');
  const [lengthCm, setLengthCm] = useState('');
  const [chestCm, setChestCm] = useState('');
  const [waistCm, setWaistCm] = useState('');
  const [conditionGrade, setConditionGrade] = useState<ConditionGrade>('LIKE_NEW');
  const [defectNote, setDefectNote] = useState('');

  // Step 3: price
  const [price, setPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');

  // Step 4: shipping
  const [weightG, setWeightG] = useState('500');
  const [province, setProvince] = useState(PROVINCES[0]?.name ?? 'TP. Hồ Chí Minh');
  const [district, setDistrict] = useState('');
  const [lat, setLat] = useState<number>(PROVINCES[0]?.lat ?? 10.7769);
  const [lng, setLng] = useState<number>(PROVINCES[0]?.lng ?? 106.7009);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<CategoryNode[]>('/categories').then(setCategories).catch(() => {});
    api.get<BrandItem[]>('/brands').then(setBrands).catch(() => {});
  }, []);

  const flatCategories = categories.flatMap((c) =>
    c.children && c.children.length > 0 ? c.children : [c],
  );

  const numericPrice = Math.max(0, Number(price) || 0);
  const feeAmount = Math.round(numericPrice * COMMISSION_RATE);
  const netAmount = Math.max(0, numericPrice - feeAmount);

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    setUploading(true);
    try {
      const next = [...images];
      for (const file of Array.from(files)) {
        if (next.length >= 10) break;
        const form = new FormData();
        form.append('file', file);
        const res = await api.post<{ url: string }>('/uploads', form);
        next.push({ url: res.url, position: next.length, isDefect: false });
      }
      setImages(next.map((img, i) => ({ ...img, position: i })));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Tải ảnh thất bại');
    } finally {
      setUploading(false);
    }
  };

  const moveImage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= images.length) return;
    const copy = [...images];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setImages(copy.map((img, i) => ({ ...img, position: i })));
  };

  const toggleDefect = (idx: number) => {
    setImages((prev) =>
      prev.map((img, i) => (i === idx ? { ...img, isDefect: !img.isDefect } : img)),
    );
  };

  const removeImage = (idx: number) => {
    setImages((prev) =>
      prev.filter((_, i) => i !== idx).map((img, i) => ({ ...img, position: i })),
    );
  };

  const validateStep = (): boolean => {
    setError(null);
    if (step === 0) {
      if (images.length < 3) {
        setError('Vui lòng tải lên tối thiểu 3 ảnh sản phẩm (BR-10).');
        return false;
      }
    } else if (step === 1) {
      if (title.trim().length < 10) {
        setError('Tiêu đề cần tối thiểu 10 ký tự.');
        return false;
      }
      if (description.trim().length < 10) {
        setError('Mô tả cần tối thiểu 10 ký tự.');
        return false;
      }
      if (!categoryId) {
        setError('Vui lòng chọn danh mục sản phẩm.');
        return false;
      }
      if (conditionGrade === 'FAIR') {
        if (!defectNote.trim() || !images.some((i) => i.isDefect)) {
          setError('Tình trạng Khá (FAIR) bắt buộc ghi chú lỗi và gắn nhãn ít nhất 1 ảnh lỗi.');
          return false;
        }
      }
    } else if (step === 2) {
      if (numericPrice < 10000 || numericPrice > 50000000) {
        setError('Giá bán phải từ 10.000₫ đến 50.000.000₫ (BR-14).');
        return false;
      }
      const orig = Number(originalPrice) || 0;
      if (orig > 0 && conditionGrade !== 'NEW_TAG' && numericPrice > orig) {
        setError('Giá bán không được vượt quá giá gốc với đồ đã qua sử dụng.');
        return false;
      }
    }
    return true;
  };

  const handleSubmit = async (saveAsDraft: boolean) => {
    setError(null);
    if (!saveAsDraft && !validateStep()) return;
    if (images.length < 3) {
      setError('Vui lòng tải tối thiểu 3 ảnh trước khi lưu.');
      return;
    }

    const selectedProv = PROVINCES.find((p) => p.name === province);
    const measurements: Record<string, number> = {};
    if (Number(lengthCm) > 0) measurements.length = Number(lengthCm);
    if (Number(chestCm) > 0) measurements.chest = Number(chestCm);
    if (Number(waistCm) > 0) measurements.waist = Number(waistCm);

    setSubmitting(true);
    try {
      await api.post('/listings', {
        title: title.trim(),
        description: description.trim(),
        categoryId: Number(categoryId),
        brandId: brandId && brandId !== '__NONE__' ? Number(brandId) : undefined,
        size: size.trim() || undefined,
        color: color.trim() || undefined,
        material: material.trim() || undefined,
        measurements: Object.keys(measurements).length > 0 ? measurements : undefined,
        conditionGrade,
        defectNote: defectNote.trim() || undefined,
        price: numericPrice,
        originalPrice: Number(originalPrice) > 0 ? Number(originalPrice) : undefined,
        weightG: Math.max(50, Number(weightG) || 500),
        lat,
        lng,
        province,
        district: district.trim() || undefined,
        images,
        saveAsDraft,
      });
      router.push('/kenh-nguoi-ban/tin-dang');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không thể đăng tin. Vui lòng kiểm tra lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Đăng tin mới
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Hoàn tất 4 bước để gửi kiểm duyệt và lên kệ ReLoop.
        </p>
      </div>

      {user && !user.phoneVerified && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="space-y-1">
            <p className="font-semibold">Tài khoản chưa xác thực số điện thoại (BR-03)</p>
            <p className="text-xs leading-relaxed">
              Bạn cần xác thực SĐT bằng mã OTP trước khi gửi duyệt tin đăng.{' '}
              <Link href="/tai-khoan/ho-so" className="font-semibold underline underline-offset-2">
                Đi tới trang hồ sơ để xác thực →
              </Link>
            </p>
          </div>
        </div>
      )}

      {/* Stepper */}
      <ol className="grid grid-cols-4 gap-2">
        {STEPS.map((label, idx) => {
          const done = idx < step;
          const active = idx === step;
          return (
            <li
              key={label}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                active
                  ? 'border-primary bg-accent text-accent-foreground'
                  : done
                  ? 'border-primary/40 bg-card text-primary'
                  : 'border-border bg-card text-muted-foreground'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  active || done
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-secondary text-muted-foreground'
                }`}
              >
                {done ? <Check className="h-3 w-3" /> : idx + 1}
              </span>
              <span className="truncate">{label}</span>
            </li>
          );
        })}
      </ol>

      {/* Card body */}
      <div className="rounded-2xl border border-border bg-card p-5 md:p-7">
        {/* Step 1: Photos */}
        {step === 0 && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-foreground">
                  Tải ảnh sản phẩm (tối thiểu 3, tối đa 10)
                </h2>
                <p className="text-xs text-muted-foreground">
                  Ảnh đầu tiên làm ảnh bìa. Với hàng Khá (FAIR), nhớ gắn nhãn &quot;Ảnh lỗi&quot;.
                </p>
              </div>
              <span className="text-xs font-semibold text-primary tabular-price">
                {images.length}/10 ảnh
              </span>
            </div>

            <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-background/60 px-6 py-8 text-center transition hover:border-primary">
              <Upload className="h-6 w-6 text-primary" />
              <span className="text-sm font-medium text-foreground">
                {uploading ? 'Đang tải lên Cloudinary...' : 'Chọn ảnh JPEG / PNG / WEBP (≤ 5MB)'}
              </span>
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={uploading || images.length >= 10}
                onChange={(e) => handleUploadFiles(e.target.files)}
              />
            </label>

            {images.length > 0 && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {images.map((img, idx) => (
                  <div
                    key={img.url + idx}
                    className="overflow-hidden rounded-xl border border-border bg-secondary"
                  >
                    <div className="relative aspect-[4/5]">
                      <img
                        src={img.url}
                        alt={`Ảnh ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                      {idx === 0 && (
                        <span className="absolute left-2 top-2 rounded bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">
                          Ảnh bìa
                        </span>
                      )}
                      {img.isDefect && (
                        <span className="absolute right-2 top-2 rounded bg-destructive px-2 py-0.5 text-[10px] font-semibold text-white">
                          Lỗi
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-1 bg-card p-1.5">
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveImage(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Chuyển sang trái"
                          className="rounded p-1 hover:bg-secondary disabled:opacity-30"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveImage(idx, 1)}
                          disabled={idx === images.length - 1}
                          aria-label="Chuyển sang phải"
                          className="rounded p-1 hover:bg-secondary disabled:opacity-30"
                        >
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleDefect(idx)}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          img.isDefect
                            ? 'bg-destructive/15 text-destructive'
                            : 'bg-secondary text-muted-foreground'
                        }`}
                      >
                        Ảnh lỗi
                      </button>
                      <button
                        type="button"
                        onClick={() => removeImage(idx)}
                        aria-label="Xóa ảnh"
                        className="rounded p-1 text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {images.length === 0 && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <ImagePlus className="h-4 w-4" />
                Gợi ý: chụp mặt trước, mặt sau, tag thương hiệu và cận cảnh vết lỗi (nếu có).
              </div>
            )}
          </div>
        )}

        {/* Step 2: Info */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="listing-title">Tiêu đề (10–120 ký tự)</Label>
              <Input
                id="listing-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Áo khoác jean Levi's Trucker vintage xanh đậm"
                maxLength={120}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Danh mục *</Label>
                <Select value={categoryId} onValueChange={setCategoryId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Chọn danh mục" />
                  </SelectTrigger>
                  <SelectContent>
                    {flatCategories.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Thương hiệu</Label>
                <Select value={brandId || '__NONE__'} onValueChange={setBrandId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Không rõ / Local" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__NONE__">Không rõ</SelectItem>
                    {brands.map((b) => (
                      <SelectItem key={b.id} value={String(b.id)}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="listing-size">Size</Label>
                <Input
                  id="listing-size"
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                  placeholder="S, M, L, 40..."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="listing-color">Màu sắc</Label>
                <Input
                  id="listing-color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder="Đen, Be, Xanh..."
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="listing-material">Chất liệu</Label>
                <Input
                  id="listing-material"
                  value={material}
                  onChange={(e) => setMaterial(e.target.value)}
                  placeholder="Cotton, Linen..."
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="m-len">Dài (cm)</Label>
                <Input id="m-len" type="number" value={lengthCm} onChange={(e) => setLengthCm(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-chest">Ngực (cm)</Label>
                <Input id="m-chest" type="number" value={chestCm} onChange={(e) => setChestCm(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="m-waist">Eo (cm)</Label>
                <Input id="m-waist" type="number" value={waistCm} onChange={(e) => setWaistCm(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Tình trạng (Condition Grade) *</Label>
              <div className="grid gap-2 sm:grid-cols-3">
                {CONDITION_OPTIONS.map((grade) => {
                  const meta = CONDITION_META[grade];
                  const active = conditionGrade === grade;
                  return (
                    <button
                      key={grade}
                      type="button"
                      onClick={() => setConditionGrade(grade)}
                      className={`rounded-lg border p-2.5 text-left transition ${
                        active
                          ? 'border-primary bg-accent'
                          : 'border-border bg-card hover:border-primary/50'
                      }`}
                    >
                      <p className="text-xs font-semibold text-foreground">{meta.label}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">{meta.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {conditionGrade === 'FAIR' && (
              <div className="space-y-1.5">
                <Label htmlFor="defect-note" className="text-destructive">
                  Mô tả chi tiết vết lỗi (bắt buộc với tình trạng Khá) *
                </Label>
                <Textarea
                  id="defect-note"
                  rows={2}
                  value={defectNote}
                  onChange={(e) => setDefectNote(e.target.value)}
                  placeholder="VD: Vết xước nhỏ 1cm ở cổ tay trái, đã chụp ở ảnh số 3."
                />
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="listing-desc">Mô tả chi tiết *</Label>
              <Textarea
                id="listing-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Số lần mặc, form dáng, độ mới thực tế, lý do pass..."
              />
            </div>
          </div>
        )}

        {/* Step 3: Pricing */}
        {step === 2 && (
          <div className="space-y-5">
            {/* Slot AI gợi ý giá (N4) */}
            <div className="flex items-start gap-3 rounded-xl border border-dashed border-primary/40 bg-accent/50 p-4">
              <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              <div>
                <p className="text-sm font-semibold text-foreground">
                  AI gợi ý định giá đồ cũ (ra mắt ở Ngày 4)
                </p>
                <p className="text-xs text-muted-foreground">
                  Hệ thống sẽ phân tích lịch sử giao dịch cùng danh mục, thương hiệu và tình trạng để gợi ý khoảng giá P25–P75.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="listing-price">Giá bán (₫) *</Label>
                <Input
                  id="listing-price"
                  type="number"
                  min={10000}
                  max={50000000}
                  step={5000}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="250000"
                  className="tabular-price"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="listing-orig">Giá gốc khi mua mới (tùy chọn)</Label>
                <Input
                  id="listing-orig"
                  type="number"
                  min={10000}
                  step={5000}
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="790000"
                  className="tabular-price"
                />
              </div>
            </div>

            <div className="rounded-xl border border-border bg-background/70 p-4 text-sm space-y-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Giá bán niêm yết</span>
                <span className="font-medium tabular-price">{formatVnd(numericPrice)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Phí sàn dự kiến (8%)</span>
                <span className="text-destructive tabular-price">-{formatVnd(feeAmount)}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-2 font-bold">
                <span>Bạn thực nhận</span>
                <span className="text-primary tabular-price">{formatVnd(netAmount)}</span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Người bán mới trong 30 ngày đầu được ưu đãi phí sàn 5% khi giải ngân.
              </p>
            </div>
          </div>
        )}

        {/* Step 4: Shipping */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="listing-weight">Cân nặng ước tính (gram) *</Label>
              <Input
                id="listing-weight"
                type="number"
                min={50}
                max={30000}
                step={50}
                value={weightG}
                onChange={(e) => setWeightG(e.target.value)}
                className="tabular-price"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Tỉnh / Thành phố lấy hàng *</Label>
                <Select value={province} onValueChange={setProvince}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PROVINCES.map((p) => (
                      <SelectItem key={p.name} value={p.name}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="listing-district">Quận / Huyện / Phường</Label>
                <Input
                  id="listing-district"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="VD: Quận 3"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Ghim địa chỉ lấy hàng trên bản đồ</Label>
              <MapPicker
                value={{ lat, lng, province }}
                onChange={(picked) => {
                  setLat(picked.lat);
                  setLng(picked.lng);
                  if (picked.province) setProvince(picked.province);
                }}
              />
            </div>
          </div>
        )}

        {error && (
          <p className="mt-4 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
            {error}
          </p>
        )}

        {/* Footer buttons */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
          <div className="flex gap-2">
            {step > 0 && (
              <Button type="button" variant="outline" onClick={() => setStep((s) => s - 1)}>
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                Quay lại
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              disabled={submitting}
              onClick={() => handleSubmit(true)}
            >
              Lưu nháp
            </Button>
          </div>

          {step < STEPS.length - 1 ? (
            <Button
              type="button"
              onClick={() => {
                if (validateStep()) setStep((s) => s + 1);
              }}
            >
              Tiếp theo
              <ArrowRight className="ml-1.5 h-4 w-4" />
            </Button>
          ) : (
            <Button
              type="button"
              disabled={submitting}
              onClick={() => handleSubmit(false)}
            >
              {submitting ? 'Đang gửi duyệt...' : 'Gửi duyệt tin'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
