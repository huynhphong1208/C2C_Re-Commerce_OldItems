'use client';

import { ArrowRight, Check, Copy, Flame } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { track, TRACK_EVENTS } from '@/lib/tracking';
import { Countdown } from './Countdown';

interface FlashSaleVoucher {
  id: number;
  code: string;
  name: string;
  type: 'PERCENT' | 'FIXED' | 'FREESHIP';
  value: number;
}

interface FlashSaleCampaign {
  id: number;
  name: string;
  slug: string;
  heroTitle: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  endsAt: string;
  vouchers: FlashSaleVoucher[];
}

export function FlashSaleStrip() {
  const [campaign, setCampaign] = useState<FlashSaleCampaign | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get<FlashSaleCampaign | null>('/campaigns/active-flash-sale', {
        skipAuthRefresh: true,
      })
      .then((data) => {
        if (active && data) setCampaign(data);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  if (!campaign || expired) {
    return null;
  }

  const topVoucher = campaign.vouchers?.[0];

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      toast.success(`Đã sao chép mã ${code}`);
      track(TRACK_EVENTS.VOUCHER_APPLY, { code, source: 'flash_sale_strip' });
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      toast.error('Không thể sao chép mã, vui lòng nhập tay');
    }
  };

  const campaignUrl = `/campaign/${campaign.slug}?utm_source=${encodeURIComponent(
    campaign.utmSource,
  )}&utm_medium=${encodeURIComponent(
    campaign.utmMedium,
  )}&utm_campaign=${encodeURIComponent(campaign.utmCampaign)}`;

  return (
    <section
      aria-label="Chương trình Flash Sale đang diễn ra"
      className="rounded-xl bg-gradient-to-r from-primary via-[#285E45] to-cta p-4 text-white shadow-card md:p-5"
    >
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
            <Flame className="h-5 w-5 text-white" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-white/20 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide">
                Flash Sale
              </span>
              <Countdown
                endsAt={campaign.endsAt}
                variant="light"
                onExpire={() => setExpired(true)}
              />
            </div>
            <h2 className="mt-1.5 text-base font-bold leading-snug md:text-lg">
              {campaign.heroTitle}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 md:shrink-0">
          {topVoucher && (
            <button
              type="button"
              onClick={() => handleCopy(topVoucher.code)}
              aria-label={`Sao chép mã giảm giá ${topVoucher.code}`}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-dashed border-white/70 bg-white/15 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/25"
            >
              <span className="tracking-wider">{topVoucher.code}</span>
              {copiedCode === topVoucher.code ? (
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
            </button>
          )}
          <Button
            asChild
            className="min-h-[44px] rounded-lg bg-white text-foreground hover:bg-white/90"
          >
            <Link href={campaignUrl}>
              Săn ngay
              <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

