import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EscrowStatus, OrderStatus } from '@prisma/client';
import { ORDER_STATUS_LABELS, OrderStatus as SharedOrderStatus } from '@reloop/shared';
import * as fs from 'fs';
import * as path from 'path';
import PDFDocument from 'pdfkit';
import * as QRCode from 'qrcode';
import { PrismaService } from '../../prisma/prisma.service';
import { computeReceiptVerifyCode, safeEqualCode } from './receipt-hmac.util';

const ESCROW_STATUS_VI: Record<EscrowStatus, string> = {
  HELD: 'Đang giữ ký quỹ (An toàn)',
  RELEASED: 'Đã giải ngân cho người bán',
  REFUNDED: 'Đã hoàn tiền toàn bộ cho người mua',
  PARTIAL_REFUNDED: 'Đã hoàn tiền một phần',
};

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')} đ`;
}

function formatDateVN(d: Date): string {
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

function resolveFontPath(filename: string): string | null {
  const candidates = [
    path.resolve(__dirname, '../../../assets/fonts', filename),
    path.resolve(process.cwd(), 'assets/fonts', filename),
    path.resolve(process.cwd(), 'apps/api/assets/fonts', filename),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function formatAddress(raw: unknown, province: string): string {
  if (!raw || typeof raw !== 'object') return province;
  const a = raw as Record<string, unknown>;
  const parts = [a.street, a.ward, a.district, a.province || province]
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
  return parts.join(', ') || province;
}

@Injectable()
export class DocumentsService {
  constructor(private readonly prisma: PrismaService) {}

  private getWebUrl(): string {
    return (process.env.WEB_URL || 'http://localhost:3000').replace(/\/+$/, '');
  }

  async generateReceiptPdf(orderCode: string, userId: number, role: string) {
    const order = await this.prisma.order.findUnique({
      where: { code: orderCode },
      include: {
        buyer: { select: { id: true, fullName: true, email: true, phone: true } },
        seller: { select: { id: true, fullName: true, username: true } },
        items: true,
        payment: true,
        escrow: true,
        shipment: true,
      },
    });

    if (!order) {
      throw new NotFoundException({
        code: 'ORDER_NOT_FOUND',
        message: 'Không tìm thấy đơn hàng',
      });
    }

    if (
      order.buyerId !== userId &&
      order.sellerId !== userId &&
      role !== 'ADMIN'
    ) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Bạn không có quyền tải chứng từ của đơn hàng này',
      });
    }

    if (
      !order.payment.paidAt ||
      order.status === OrderStatus.PENDING_PAYMENT ||
      order.status === OrderStatus.CANCELLED
    ) {
      throw new BadRequestException({
        code: 'ORDER_NOT_PAID',
        message: 'Đơn hàng chưa thanh toán, chưa thể xuất biên lai ký quỹ',
      });
    }

    const verifyCode = computeReceiptVerifyCode(
      order.code,
      order.total,
      order.payment.paidAt,
    );
    const verifyUrl = `${this.getWebUrl()}/verify/${verifyCode}?order=${order.code}`;
    const qrBuffer = await QRCode.toBuffer(verifyUrl, {
      width: 150,
      margin: 1,
      color: { dark: '#1E3A2F', light: '#FFFFFF' },
    });

    const regularFontPath = resolveFontPath('BeVietnamPro-Regular.ttf');
    const boldFontPath = resolveFontPath('BeVietnamPro-Bold.ttf');

    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 44,
        info: {
          Title: `Bien lai ky quy ReLoop - ${order.code}`,
          Author: 'ReLoop C2C Re-commerce',
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      if (regularFontPath && boldFontPath) {
        doc.registerFont('Regular', regularFontPath);
        doc.registerFont('Bold', boldFontPath);
      }
      const F_REG = regularFontPath ? 'Regular' : 'Helvetica';
      const F_BOLD = boldFontPath ? 'Bold' : 'Helvetica-Bold';

      const pageW = doc.page.width - 88; // 507pt

      // Header bar
      doc.rect(44, 44, pageW, 64).fill('#2F6B4F');
      doc
        .fillColor('#FFFFFF')
        .font(F_BOLD)
        .fontSize(20)
        .text('ReLoop.', 62, 58, { continued: false });
      doc
        .font(F_REG)
        .fontSize(9.5)
        .fillColor('#E6EFE9')
        .text('Sàn TMĐT Đồ cũ & Thời trang tái chế · Bảo vệ bởi Escrow', 62, 83);

      doc
        .fillColor('#FFFFFF')
        .font(F_BOLD)
        .fontSize(12)
        .text('BIÊN LAI KÝ QUỸ ESCROW', 44, 60, {
          width: pageW - 18,
          align: 'right',
        });
      doc
        .font(F_REG)
        .fontSize(9)
        .fillColor('#E6EFE9')
        .text(`Mã đơn: ${order.code}`, 44, 80, {
          width: pageW - 18,
          align: 'right',
        });

      let y = 126;

      // Escrow status callout box
      doc.roundedRect(44, y, pageW, 50, 6).fillAndStroke('#EFF5FB', '#BDD5ED');
      const escrowLabel = order.escrow
        ? ESCROW_STATUS_VI[order.escrow.status]
        : 'Đang cập nhật';
      const orderStatusLabel =
        ORDER_STATUS_LABELS[order.status as SharedOrderStatus]?.label || order.status;

      doc
        .fillColor('#1E4E7E')
        .font(F_BOLD)
        .fontSize(10.5)
        .text(`Trạng thái ký quỹ: ${escrowLabel}`, 60, y + 11);
      doc
        .fillColor('#334155')
        .font(F_REG)
        .fontSize(9)
        .text(
          `Trạng thái đơn: ${orderStatusLabel}   |   Thanh toán: ${order.payment.provider} (${formatDateVN(order.payment.paidAt!)})`,
          60,
          y + 28,
        );

      y += 68;

      // Buyer & Seller 2-column block
      const colW = (pageW - 16) / 2;
      doc.roundedRect(44, y, colW, 86, 6).stroke('#E2DDD2');
      doc
        .fillColor('#64748B')
        .font(F_BOLD)
        .fontSize(8)
        .text('NGƯỜI MUA', 58, y + 10);
      doc
        .fillColor('#1F2421')
        .font(F_BOLD)
        .fontSize(10)
        .text(order.buyer.fullName, 58, y + 25, { width: colW - 28 });
      doc
        .fillColor('#475569')
        .font(F_REG)
        .fontSize(8.5)
        .text(`Email: ${order.buyer.email}`, 58, y + 42, { width: colW - 28 })
        .text(
          `Địa chỉ: ${formatAddress(order.addressSnapshot, order.province)}`,
          58,
          y + 56,
          { width: colW - 28, height: 24, ellipsis: true },
        );

      const col2X = 44 + colW + 16;
      doc.roundedRect(col2X, y, colW, 86, 6).stroke('#E2DDD2');
      doc
        .fillColor('#64748B')
        .font(F_BOLD)
        .fontSize(8)
        .text('NGƯỜI BÁN', col2X + 14, y + 10);
      doc
        .fillColor('#1F2421')
        .font(F_BOLD)
        .fontSize(10)
        .text(order.seller.fullName, col2X + 14, y + 25, { width: colW - 28 });
      doc
        .fillColor('#475569')
        .font(F_REG)
        .fontSize(8.5)
        .text(`Gian hàng: @${order.seller.username}`, col2X + 14, y + 42, {
          width: colW - 28,
        })
        .text(
          order.shipment
            ? `Vận đơn: ${order.shipment.carrier} · ${order.shipment.trackingCode}`
            : 'Vận chuyển: Đang chờ người bán gửi hàng',
          col2X + 14,
          y + 56,
          { width: colW - 28 },
        );

      y += 106;

      // Items table header
      doc
        .fillColor('#1F2421')
        .font(F_BOLD)
        .fontSize(10.5)
        .text('Chi tiết sản phẩm', 44, y);
      y += 18;

      doc.rect(44, y, pageW, 24).fill('#F7F3EA');
      doc
        .fillColor('#475569')
        .font(F_BOLD)
        .fontSize(8.5)
        .text('STT', 54, y + 7)
        .text('Tên sản phẩm', 84, y + 7)
        .text('Thành tiền', 44, y + 7, { width: pageW - 14, align: 'right' });
      y += 24;

      order.items.forEach((item, idx) => {
        const rowH = 26;
        doc
          .moveTo(44, y + rowH)
          .lineTo(44 + pageW, y + rowH)
          .stroke('#ECE8DF');
        doc
          .fillColor('#1F2421')
          .font(F_REG)
          .fontSize(9)
          .text(String(idx + 1), 54, y + 8)
          .text(item.titleSnapshot, 84, y + 8, {
            width: pageW - 160,
            height: 14,
            ellipsis: true,
          })
          .font(F_BOLD)
          .text(formatVnd(item.priceSnapshot), 44, y + 8, {
            width: pageW - 14,
            align: 'right',
          });
        y += rowH;
      });

      y += 14;

      // Financial breakdown (right-aligned box)
      const sumW = 248;
      const sumX = 44 + pageW - sumW;
      const moneyRows: Array<{ label: string; value: string; accent?: string }> = [
        { label: 'Tạm tính hàng hóa', value: formatVnd(order.subtotal) },
        { label: 'Phí vận chuyển', value: formatVnd(order.shippingFee) },
        {
          label: 'Phí bảo vệ Escrow (2%)',
          value: formatVnd(order.protectionFee),
        },
      ];
      if (order.discount > 0) {
        moneyRows.push({
          label: `Giảm giá${order.voucherCode ? ` (${order.voucherCode})` : ''}`,
          value: `-${formatVnd(order.discount)}`,
          accent: '#2F6B4F',
        });
      }

      for (const row of moneyRows) {
        doc
          .fillColor('#475569')
          .font(F_REG)
          .fontSize(9)
          .text(row.label, sumX, y);
        doc
          .fillColor(row.accent || '#1F2421')
          .font(F_REG)
          .fontSize(9)
          .text(row.value, sumX, y, { width: sumW, align: 'right' });
        y += 18;
      }

      doc
        .moveTo(sumX, y + 2)
        .lineTo(sumX + sumW, y + 2)
        .stroke('#CBD5E1');
      y += 10;

      doc
        .fillColor('#1F2421')
        .font(F_BOLD)
        .fontSize(11)
        .text('Tổng thanh toán', sumX, y);
      doc
        .fillColor('#2F6B4F')
        .font(F_BOLD)
        .fontSize(12)
        .text(formatVnd(order.total), sumX, y - 1, {
          width: sumW,
          align: 'right',
        });

      y += 34;

      if (order.escrow && order.escrow.refundedAmount > 0) {
        doc
          .fillColor('#B91C1C')
          .font(F_BOLD)
          .fontSize(9)
          .text(
            `Đã hoàn tiền về ví người mua: ${formatVnd(order.escrow.refundedAmount)}`,
            sumX,
            y - 12,
            { width: sumW, align: 'right' },
          );
      }

      // Escrow terms
      y = Math.max(y + 12, 470);
      doc.roundedRect(44, y, pageW, 92, 6).fillAndStroke('#FAFAF7', '#E2DDD2');
      doc
        .fillColor('#2F6B4F')
        .font(F_BOLD)
        .fontSize(9.5)
        .text('ĐIỀU KHOẢN BẢO VỆ KÝ QUỸ (ESCROW)', 60, y + 12);
      doc
        .fillColor('#475569')
        .font(F_REG)
        .fontSize(8.2)
        .text(
          '1. Toàn bộ số tiền thanh toán của người mua được giữ an toàn tại tài khoản trung gian ký quỹ ReLoop Escrow.\n' +
            '2. Người bán có 48 giờ kể từ khi thanh toán để giao hàng. Quá hạn hệ thống tự động hủy đơn và hoàn tiền 100%.\n' +
            '3. Sau khi giao hàng thành công, người mua có 72 giờ để kiểm tra sản phẩm và mở khiếu nại nếu có sai lệch.\n' +
            '4. Sau khi người mua xác nhận hài lòng hoặc hết 72 giờ không khiếu nại, tiền được giải ngân vào ví người bán.',
          60,
          y + 30,
          { width: pageW - 32, lineGap: 3 },
        );

      // Footer QR Verification section
      y += 116;
      doc.rect(44, y, pageW, 108).stroke('#E2DDD2');
      doc.image(qrBuffer, 58, y + 14, { width: 80, height: 80 });

      doc
        .fillColor('#1F2421')
        .font(F_BOLD)
        .fontSize(10)
        .text('XÁC THỰC CHỨNG TỪ ĐIỆN TỬ', 154, y + 16);
      doc
        .fillColor('#475569')
        .font(F_REG)
        .fontSize(8.5)
        .text(
          'Quét mã QR bên cạnh hoặc truy cập đường dẫn xác thực để kiểm tra tính toàn vẹn của biên lai này (được ký bằng HMAC-SHA256).',
          154,
          y + 34,
          { width: pageW - 126, lineGap: 2 },
        );
      doc
        .fillColor('#2F6B4F')
        .font(F_BOLD)
        .fontSize(10.5)
        .text(`Mã xác thực: ${verifyCode}`, 154, y + 66);
      doc
        .fillColor('#64748B')
        .font(F_REG)
        .fontSize(7.5)
        .text(verifyUrl, 154, y + 84, { width: pageW - 126, ellipsis: true });

      doc
        .fillColor('#94A3B8')
        .font(F_REG)
        .fontSize(7.5)
        .text(
          `Chứng từ được xuất tự động bởi hệ thống ReLoop lúc ${formatDateVN(new Date())} (GMT+7).`,
          44,
          doc.page.height - 52,
          { width: pageW, align: 'center' },
        );

      doc.end();
    });

    return {
      buffer,
      filename: `reloop-receipt-${order.code}.pdf`,
      verifyCode,
    };
  }

  async getHandoverQr(orderCode: string, userId: number, role: string) {
    const order = await this.prisma.order.findUnique({
      where: { code: orderCode },
      include: { shipment: true },
    });

    if (!order) {
      throw new NotFoundException({
        code: 'ORDER_NOT_FOUND',
        message: 'Không tìm thấy đơn hàng',
      });
    }

    if (order.sellerId !== userId && role !== 'ADMIN') {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Chỉ người bán mới có thể lấy mã QR bàn giao đơn hàng',
      });
    }

    if (!order.shipment) {
      throw new NotFoundException({
        code: 'SHIPMENT_NOT_FOUND',
        message: 'Đơn hàng chưa có thông tin vận chuyển',
      });
    }

    const handoverUrl = `${this.getWebUrl()}/tai-khoan/don-mua/${order.code}?handover=${encodeURIComponent(order.shipment.handoverToken)}`;
    const qrDataUrl = await QRCode.toDataURL(handoverUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#1E3A2F', light: '#FFFFFF' },
    });

    return {
      orderCode: order.code,
      carrier: order.shipment.carrier,
      trackingCode: order.shipment.trackingCode,
      handoverToken: order.shipment.handoverToken,
      handoverUrl,
      qrDataUrl,
      deliveredAt: order.shipment.deliveredAt,
    };
  }

  async verifyReceipt(code: string, orderCodeHint?: string) {
    const normalizedCode = code.trim().toUpperCase();
    const checkedAt = new Date().toISOString();

    if (!normalizedCode || normalizedCode.length < 8) {
      return {
        valid: false,
        message: 'Mã xác thực không hợp lệ',
        verifyCode: normalizedCode,
        checkedAt,
        receipt: null,
      };
    }

    let matchedOrderId: number | null = null;

    if (orderCodeHint && orderCodeHint.trim()) {
      const hintOrder = await this.prisma.order.findUnique({
        where: { code: orderCodeHint.trim() },
        select: {
          id: true,
          code: true,
          total: true,
          status: true,
          payment: { select: { paidAt: true } },
        },
      });
      if (
        hintOrder?.payment.paidAt &&
        hintOrder.status !== OrderStatus.PENDING_PAYMENT &&
        hintOrder.status !== OrderStatus.CANCELLED
      ) {
        const expected = computeReceiptVerifyCode(
          hintOrder.code,
          hintOrder.total,
          hintOrder.payment.paidAt,
        );
        if (safeEqualCode(expected, normalizedCode)) {
          matchedOrderId = hintOrder.id;
        }
      }
    } else {
      const candidates = await this.prisma.order.findMany({
        where: {
          status: {
            notIn: [OrderStatus.PENDING_PAYMENT, OrderStatus.CANCELLED],
          },
          payment: {
            paidAt: { not: null },
          },
        },
        select: {
          id: true,
          code: true,
          total: true,
          payment: { select: { paidAt: true } },
        },
      });

      for (const c of candidates) {
        if (!c.payment.paidAt) continue;
        const expected = computeReceiptVerifyCode(
          c.code,
          c.total,
          c.payment.paidAt,
        );
        if (safeEqualCode(expected, normalizedCode)) {
          matchedOrderId = c.id;
          break;
        }
      }
    }

    if (matchedOrderId === null) {
      return {
        valid: false,
        message:
          'Chứng từ không hợp lệ hoặc không tồn tại trên hệ thống ReLoop',
        verifyCode: normalizedCode,
        checkedAt,
        receipt: null,
      };
    }

    const order = await this.prisma.order.findUnique({
      where: { id: matchedOrderId },
      include: {
        buyer: { select: { fullName: true } },
        seller: { select: { fullName: true } },
        payment: { select: { provider: true, paidAt: true } },
        escrow: { select: { status: true, amountHeld: true, refundedAmount: true } },
        _count: { select: { items: true } },
      },
    });

    if (!order) {
      return {
        valid: false,
        message: 'Không tìm thấy chứng từ',
        verifyCode: normalizedCode,
        checkedAt,
        receipt: null,
      };
    }

    return {
      valid: true,
      message: 'Chứng từ hợp lệ — Đã xác thực toàn vẹn bởi ReLoop HMAC-SHA256',
      verifyCode: normalizedCode,
      checkedAt,
      receipt: {
        orderCode: order.code,
        orderStatus: order.status,
        orderStatusLabel:
          ORDER_STATUS_LABELS[order.status as SharedOrderStatus]?.label ||
          order.status,
        escrowStatus: order.escrow?.status ?? null,
        escrowStatusLabel: order.escrow
          ? ESCROW_STATUS_VI[order.escrow.status]
          : null,
        amountHeld: order.escrow?.amountHeld ?? order.total,
        refundedAmount: order.escrow?.refundedAmount ?? 0,
        subtotal: order.subtotal,
        shippingFee: order.shippingFee,
        protectionFee: order.protectionFee,
        discount: order.discount,
        total: order.total,
        provider: order.payment.provider,
        paidAt: order.payment.paidAt,
        buyerName: order.buyer.fullName,
        sellerName: order.seller.fullName,
        itemCount: order._count.items,
      },
    };
  }
}

