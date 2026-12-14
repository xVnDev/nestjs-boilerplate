# Gửi mail giao dịch: deliverability

> Phase 3.13 của [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> Tài liệu này mô tả cách đưa mail xác minh, đặt lại mật khẩu, magic link và
> cảnh báo bảo mật tới hộp thư thay vì thư rác, và cách theo dõi khi tỉ lệ
> bounce hoặc complaint tăng.

## 1. Phạm vi

App chỉ gửi **mail giao dịch** (transactional): người nhận không đăng ký nhận
tin, nội dung là kết quả của một hành động trên tài khoản. Vì vậy:

- Không có tracking pixel, ảnh từ xa hay redirect quảng cáo trong template
  (`src/mail/templates/`); bước 3.12 giữ điều này bằng snapshot test.
- Không có link huỷ nhận tin cho mail giao dịch; footer nói rõ đây là thông
  báo tài khoản. Nếu sau này thêm mail marketing, nó phải đi kênh riêng, có
  `List-Unsubscribe` và tuân thủ quy định địa phương.
- Địa chỉ gửi lấy từ `MAIL_FROM`, mặc định
  `nestjs-boilerplate <no-reply@example.com>`. Production phải đặt một địa chỉ
  thuộc domain đã xác thực, không dùng `example.com`.

## 2. Đường đi của một mail

```
HTTP request → handler → Mailer.send(MailClass, { to, data, locale })
  → render template HTML + text
  → MailTransport (file | log | smtp | resend)
  → nhà cung cấp / SMTP relay
  → DNS của domain người gửi (SPF, DKIM, DMARC)
  → hộp thư người nhận
```

Chọn transport bằng `MAIL_TRANSPORT` (`src/config/mail.config.ts`):

| Giá trị  | Dùng khi            | Ghi chú                                              |
| -------- | ------------------- | ---------------------------------------------------- |
| `file`   | Development, test   | Ghi `.eml` vào `MAIL_DIRECTORY`; không gửi ra ngoài. |
| `log`    | Demo                | Log envelope và body; không gửi.                     |
| `smtp`   | Tự vận hành relay   | Cần `SMTP_URL`; pool kết nối, STARTTLS/TLS.          |
| `resend` | Production mặc định | Cần `RESEND_API_KEY`; provider lo DKIM/bounce.       |

`MAIL_RETRY_ENABLED` (mặc định bật) thử lại lỗi tạm thời với backoff có jitter;
`MAIL_RETRY_ATTEMPTS`, `MAIL_RETRY_DELAY_MS`, `MAIL_RETRY_MAX_DELAY_MS` chỉnh
số lần và thời gian chờ. Không thử lại lỗi vĩnh viễn (5xx của provider, địa
chỉ không tồn tại).

Mail cảnh báo bảo mật còn có cooldown riêng để không biến hộp thư thành nơi
bị spam: `NEW_SIGN_IN_COOLDOWN_MS` (24 giờ cho mỗi tài khoản + thiết bị) và
`ACCOUNT_LOCKED_COOLDOWN_MS` (1 giờ cho mỗi tài khoản), xem
`src/modules/auth/services/security-notifications.service.ts`.

## 3. Xác thực domain: SPF, DKIM, DMARC

Cả ba bản ghi phải nằm trên **domain trong địa chỉ `MAIL_FROM`** (sau dấu `@`),
không chỉ trên domain của provider. Domain gửi nên tách khỏi domain website,
ví dụ `mail.example.com`, để sự cố danh tiếng không kéo theo domain chính.

### 3.1 SPF

SPF (RFC 7208) liệt kê server được phép gửi thay domain, qua bản ghi TXT:

```dns
mail.example.com.  TXT  "v=spf1 include:_spf.provider.example -all"
```

- Chỉ một bản ghi `v=spf1` cho mỗi domain; nhiều bản ghi làm SPF trả
  `permerror`.
- Dùng `-all` khi đã liệt kê đủ nguồn gửi, `~all` trong giai đoạn chuyển tiếp.
- Giữ tổng số lần lookup (include, a, mx, ptr, exists) dưới 10; vượt giới hạn
  cũng là `permerror`.
- Nếu dùng provider, copy đúng include của provider và kiểm tra lại khi họ đổi
  hạ tầng.

### 3.2 DKIM

DKIM (RFC 6376) ký từng message bằng private key; public key nằm ở selector:

```dns
provider-selector._domainkey.mail.example.com.  TXT
  "v=DKIM1; k=rsa; p=MIIBIjANBgkqh..."
```

- Bật ký DKIM ở provider (hoặc cấu hình `SmtpTransport` nếu relay tự ký).
- Dùng key 2048-bit; xoay key định kỳ (6–12 tháng) bằng cách thêm selector mới,
  cho DNS lan truyền, rồi đổi provider sang selector mới trước khi xoá key cũ.
- Không đặt private key trong repo hay biến môi trường chia sẻ; provider giữ
  key, app chỉ gửi qua API/relay.

### 3.3 DMARC

DMARC (RFC 7489) nói hộp thư phải làm gì khi SPF/DKIM không khớp và domain
gửi có khớp domain `From` hay không (alignment):

```dns
_dmarc.mail.example.com.  TXT
  "v=DMARC1; p=none; rua=mailto:dmarc@example.com; ruf=mailto:dmarc@example.com; fo=1; adkim=s; aspf=s"
```

Lộ trình khuyến nghị:

1. `p=none` ít nhất 2 tuần, đọc báo cáo `rua` để tìm nguồn gửi hợp lệ chưa
   xác thực.
2. Chuyển `p=quarantine` với `pct=25`, tăng dần 25 → 50 → 100 nếu tỉ lệ khớp
   vẫn cao.
3. Chuyển `p=reject` khi mọi nguồn gửi đã có SPF + DKIM alignment; giữ
   `rua` để tiếp tục theo dõi.
4. `adkim=s`/`aspf=s` (strict alignment) chỉ bật khi `From` và envelope/domain
   ký trùng khớp hoàn toàn; nếu provider dùng subdomain riêng, dùng `r` trước.

Báo cáo DMARC là kênh phát hiện sớm nhất khi ai đó mạo danh domain hoặc khi
một nguồn gửi bị bỏ sót.

## 4. Return-Path và địa chỉ bounce

- `From` là địa chỉ người nhận thấy, phải thuộc domain đã xác thực.
- `Return-Path` (envelope sender) là nơi bounce quay về; provider thường đặt
  nó thành địa chỉ bounce riêng của họ. Với SMTP relay tự vận hành, đặt
  envelope sender trên một subdomain như `bounce.example.com` để tách bounce
  khỏi hộp thư người thật, và tạo `postmaster@`/`abuse@` cho domain đó.
- Không đặt `Reply-To` trỏ tới địa chỉ không tồn tại. Mail giao dịch có thể bỏ
  trống `Reply-To` hoặc trỏ tới kênh hỗ trợ có người đọc.
- Bounce phải được xử lý, không chỉ nhận:
  - **Hard bounce** (5xx, địa chỉ không tồn tại): thêm vào suppression list,
    không gửi lại.
  - **Soft bounce** (4xx, hộp thư đầy, thử lại sau): để retry có giới hạn; sau
    nhiều lần liên tiếp coi như hard bounce.
  - **Complaint** (người nhận bấm spam): thêm vào suppression list và xem lại
    nội dung/tần suất gửi.
- Nếu provider có webhook bounce/complaint, nối webhook vào app (một module
  riêng) và lưu trạng thái suppression; đừng dựa vào việc đọc hộp thư thủ
  công. Khi chưa có webhook, kiểm tra dashboard provider hằng tuần.

## 5. Giới hạn tốc độ gửi

Có ba tầng giới hạn, không thay thế nhau:

1. **Rate limit theo người dùng/route** (`@nestjs/throttler`, Phase 4.7): chặn
   một client kích hoạt hàng loạt mail quên mật khẩu.
2. **Cooldown theo tài khoản** (mục 2): chặn cảnh báo lặp lại.
3. **Giới hạn của provider**: ví dụ trần mail/ngày, mail/giây, tỉ lệ bounce.
   Đọc hạn mức của provider và đặt cảnh báo khi đạt 70–80%.

Với traffic lớn, đưa việc gửi vào queue (`@nestjs/bullmq`) thay vì gửi trong
request: request trả về nhanh, retry không giữ kết nối, và có thể giãn tốc độ
theo domain người nhận. Khi đó mail vẫn phải chịu cùng cooldown và
idempotency key để một job retry không gửi hai lần.

## 6. Theo dõi và ngưỡng cảnh báo

Theo dõi trên dashboard provider và trong Observe:

| Chỉ số               | Ngưỡng cảnh báo             | Hành động                                      |
| -------------------- | --------------------------- | ---------------------------------------------- |
| Hard bounce rate     | > 2%                        | Làm sạch danh sách, kiểm tra form đăng ký.     |
| Complaint rate       | > 0,1%                      | Xem lại nội dung/tần suất, thêm suppression.   |
| Tỉ lệ DMARC pass     | < 99% trong 24 giờ          | Tìm nguồn gửi chưa xác thực, kiểm tra DNS.     |
| SPF/DKIM fail        | bất kỳ đỉnh bất thường      | Kiểm tra selector/key và include của provider. |
| Queue backlog        | > 5 phút hoặc tăng liên tục | Kiểm tra provider, tăng worker, giảm tốc độ.   |
| `MailEvents` lỗi gửi | > 1% trong 15 phút          | Đọc lỗi, phân biệt 4xx (retry) và 5xx (dừng).  |

Ghi log **không** chứa token, mã magic link hay nội dung mail đầy đủ. Chỉ log
mail class, idempotency key, mã lỗi provider và thời gian.

## 7. Checklist trước khi mở production

- [ ] `MAIL_FROM` dùng domain thật, đã xác thực; không còn `example.com`.
- [ ] SPF `-all`, DKIM 2048-bit, DMARC bắt đầu `p=none` có `rua`.
- [ ] Gửi thử tới Gmail, Outlook, Yahoo, một hộp thư công ty; kiểm tra
      `Authentication-Results` có `spf=pass`, `dkim=pass`, `dmarc=pass`.
- [ ] Kiểm tra cả HTML và text: link đúng, expiry đúng, không có ảnh/tracking.
- [ ] Bounce/complaint webhook (nếu có) đã nối và có suppression list.
- [ ] Retry chỉ cho lỗi tạm thời; lỗi vĩnh viễn không lặp vô hạn.
- [ ] Rate limit và cooldown cảnh báo bảo mật đã bật.
- [ ] Có người theo dõi dashboard provider và báo cáo DMARC trong 2 tuần đầu.
- [ ] Runbook: khi bounce tăng, khi provider đổi IP, khi xoay DKIM key.

## 8. Runbook ngắn

**Bounce/complaint tăng đột ngột**

1. Lọc theo domain người nhận và mail class trong log/Observe.
2. Kiểm tra một message gần nhất: `Authentication-Results`, `Return-Path`,
   nội dung có link lạ không.
3. Nếu do một chiến dịch/route cụ thể: tạm dừng route đó, sửa nội dung, rồi
   mở lại cho một nhóm nhỏ.
4. Làm sạch suppression list và xác nhận lại địa chỉ trước khi gửi tiếp.

**DMARC fail**

1. Đọc báo cáo `rua`/`ruf`, xác định domain/IP gửi.
2. Nếu là nguồn hợp lệ: thêm vào SPF include hoặc bật DKIM cho nguồn đó.
3. Nếu là giả mạo: giữ `p=reject`, chuyển báo cáo cho đội bảo mật, cân nhắc
   chặn IP/domain ở gateway.

**Provider sự cố**

1. Chuyển `MAIL_TRANSPORT` sang relay dự phòng đã xác thực DNS.
2. Giữ nguyên `MAIL_FROM` và nội dung; chỉ đổi đường gửi.
3. Theo dõi retry/backlog; mail giao dịch ưu tiên hơn cảnh báo không khẩn cấp.

## 9. Tham chiếu

- SPF: RFC 7208.
- DKIM: RFC 6376.
- DMARC: RFC 7489 và `https://dmarc.org`.
- SMTP: RFC 5321; định dạng message: RFC 5322.
- Yêu cầu của Google/Yahoo cho người gửi số lượng lớn (2024): SPF/DKIM/DMARC,
  một-click unsubscribe cho mail marketing, giữ complaint rate thấp.
- M3AAWG sender best practices: `https://www.m3aawg.org`.
