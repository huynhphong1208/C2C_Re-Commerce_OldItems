import { BR, CONDITION_GRADE_LABELS } from '@reloop/shared';

export default function HomePage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <div className="rounded-xl border border-[#2f6b4f]/20 bg-white p-8 shadow-sm">
        <span className="inline-block rounded-full bg-[#2b6cb0]/10 px-3 py-1 text-xs font-medium text-[#2b6cb0]">
          ReLoop Escrow Ready
        </span>
        <h1 className="mt-4 text-3xl font-bold text-[#2f6b4f]">
          ReLoop – Đồ cũ &amp; Thời trang tái chế
        </h1>
        <p className="mt-2 text-slate-600">
          Bộ khung monorepo đã khởi tạo thành công. Kiểm hàng {BR.INSPECTION_HOURS}h,
          hạn gửi hàng {BR.SHIP_DEADLINE_HOURS}h, hoa hồng sàn{' '}
          {BR.COMMISSION_RATE * 100}%.
        </p>

        <div className="mt-6 flex flex-wrap gap-2">
          {Object.entries(CONDITION_GRADE_LABELS).map(([key, meta]) => (
            <span
              key={key}
              className={`rounded-full border px-3 py-1 text-xs font-medium ${meta.badgeClass}`}
            >
              {meta.label}
            </span>
          ))}
        </div>
      </div>
    </main>
  );
}

