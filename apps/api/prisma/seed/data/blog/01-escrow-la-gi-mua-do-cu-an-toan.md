---
slug: escrow-la-gi-mua-do-cu-an-toan
title: "Cơ chế Ký quỹ (Escrow) là gì? Giải pháp mua bán đồ cũ không còn nỗi lo lừa đảo"
excerpt: "Hiểu rõ cơ chế ký quỹ Escrow trên ReLoop giúp người mua nhận đúng hàng mới trả tiền, còn người bán yên tâm không bị bom hàng hay khiếu nại vô cớ."
tags: ["escrow", "an-toan", "mua-ban-do-cu"]
metaTitle: "Escrow là gì? Cách ReLoop bảo vệ giao dịch đồ cũ C2C"
metaDescription: "Tìm hiểu cơ chế ký quỹ (Escrow) trên sàn đồ cũ ReLoop: tiền giữ hộ 72 giờ kiểm hàng, phòng chống lừa đảo và giải quyết tranh chấp minh bạch."
---

# Cơ chế Ký quỹ (Escrow) là gì? Giải pháp mua bán đồ cũ không còn nỗi lo lừa đảo

Trong giao dịch mua bán đồ cũ giữa cá nhân với cá nhân (C2C), rào cản lớn nhất chưa bao giờ là giá cả hay mẫu mã mà là **niềm tin**. Người mua lo lắng chuyển khoản trước sẽ bị chặn liên lạc hoặc nhận về món đồ khác xa ảnh chụp; trong khi người bán lại ngại tình trạng đặt cho vui, "bom hàng" hoặc khiếu nại vô căn cứ. Cơ chế **ký quỹ (Escrow)** chính là lời giải chuẩn mực nhất cho bài toán hai chiều này.

## Ký quỹ (Escrow) hoạt động như thế nào trong TMĐT?

Escrow là mô hình thanh toán qua **bên thứ ba trung lập và đáng tin cậy** — ở đây là sàn ReLoop. Thay vì tiền chạy thẳng từ ví người mua sang tài khoản người bán ngay khi đặt hàng, dòng tiền được đi qua 3 chặng minh bạch:

1. **Tạm giữ tiền (Hold):** Sau khi người mua thanh toán qua VNPay hoặc VietQR, số tiền được ghi nhận vào tài khoản ký quỹ của sàn (`ESCROW_HOLDING`) và khóa an toàn. Trạng thái đơn chuyển sang `PAID_HELD`.
2. **Giao nhận & Kiểm hàng 72 giờ:** Người bán có **48 giờ** để đóng gói và gửi hàng (có mã vận đơn hoặc mã QR bàn giao trực tiếp). Khi đơn chuyển sang `DELIVERED`, đồng hồ kiểm hàng **72 giờ** bắt đầu đếm ngược.
3. **Giải ngân hoặc Phân xử:** Nếu người mua bấm "Đã nhận – Hài lòng" hoặc hết 72 giờ không phát sinh khiếu nại, hệ thống tự động giải ngân số tiền (sau khi trừ hoa hồng sàn 8%, hoặc 5% với người bán mới trong 30 ngày đầu) vào ví người bán.

## Vì sao ReLoop không hỗ trợ thanh toán khi nhận hàng (COD)?

Nhiều người dùng mới thường thắc mắc tại sao sàn không bật COD cho quen thuộc. Thực tế, COD làm **phá vỡ nguyên lý bảo vệ hai chiều của Escrow**:

- Với người bán: rủi ro khách đổi ý không nhận hàng rất cao, tốn phí vận chuyển 2 chiều và làm đóng băng món đồ cũ vốn chỉ có **số lượng 1**.
- Với người mua: shipper không thể đứng chờ bạn đo lại từng thông số vai, eo hay kiểm tra chi tiết nhãn mác trong vài phút. Escrow cho bạn trọn vẹn **72 giờ** kiểm tra kỹ tại nhà trong khi tiền vẫn nằm an toàn ở sàn.

## Quyền lợi song phương của người mua và người bán

### Đối với người mua
- Mọi đơn hàng đều kèm **Biên nhận ký quỹ PDF có mã xác thực HMAC và QR Code** tra cứu công khai.
- Nếu hàng hư hỏng, sai tình trạng mô tả hoặc nghi hàng giả, bạn có quyền mở khiếu nại kèm ảnh/video bằng chứng ngay trong 72 giờ. Dòng tiền tiếp tục bị đóng băng cho đến khi đội ngũ Admin phân xử xong.

### Đối với người bán
- Chỉ đóng gói gửi hàng khi đơn đã hiện `PAID_HELD` — chắc chắn người mua đã thanh toán trước 100%.
- Khiếu nại bắt buộc có bằng chứng rõ ràng, Admin phân xử theo SLA 5 ngày dựa trên hình ảnh tin đăng ban đầu, bảng số đo và lịch sử chat.

## 3 lưu ý vàng để luôn được Escrow bảo vệ

1. **Không giao dịch ngoài sàn:** Các tin nhắn chứa số điện thoại, số tài khoản ngân hàng hoặc đường dẫn Zalo/Facebook sẽ được hệ thống cảnh báo. Giao dịch ngoài sàn không được bảo vệ bởi Escrow.
2. **Quay video mở hộp (unboxing):** Một đoạn clip 30–60 giây mở gói hàng rõ mã vận đơn là bằng chứng thuyết phục nhất nếu có tranh chấp.
3. **Đọc kỹ phân loại tình trạng (`Condition Grade`):** Kiểm tra ảnh lỗi (nếu có) và bảng số đo trước khi bấm thanh toán.

*Tham khảo thêm về quy trình ký quỹ và chuẩn thương mại điện tử C2C tại hệ thống ReLoop – nơi tiền được giữ hộ và hàng luôn đúng mô tả.*

