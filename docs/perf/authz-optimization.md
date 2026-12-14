# Tối ưu đường authorization

> Phase 4 của [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> Baseline và quyết định hướng cache nằm ở
> [`authz-baseline.md`](./authz-baseline.md) (Phase 0). File này ghi cách đo
> lại, hướng đã chốt, index của query nóng và kết quả trước/sau.

## 1. Đo thời gian guard → handler (4.1)

Một request đã đăng nhập đi qua hai guard trước khi tới handler:

```
middleware → ThrottlerGuard → AuthenticationGuard → AuthorizationGuard → interceptor → handler
```

`ObserveInstrument` đã tự đặt span cho guard và handler khi app được link với
Observe, nên trace trên dashboard có đủ `AuthenticationGuard`,
`AuthorizationGuard` và method của controller. Bước 4.1 thêm một cách đọc
**không cần dashboard**, dùng được cả khi collector đang rate-limit (trạng thái
của 0.4):

- `src/common/middleware/request-id.middleware.ts` ghi
  `requestStartedAt` ngay khi request vào app, trước mọi guard.
- `src/common/interceptors/timing.interceptor.ts` là interceptor toàn cục,
  mặc định chỉ chuyển tiếp. Khi request gửi header `x-authz-timing: 1`, nó đo:
  - `auth` = từ `requestStartedAt` tới lúc interceptor chạy, tức toàn bộ guard
    (throttle, xác thực, phân quyền) và pipe;
  - `handler` = thời gian handler chạy xong;
  - `total` = cả hai, tới lúc response hoàn tất.

Kết quả nằm ở hai nơi:

```bash
curl -s -D - -o /dev/null \
  -H 'x-authz-timing: 1' \
  -H "Cookie: sid=$SESSION" \
  http://localhost:3000/me

# Server-Timing: auth;dur=0.42, handler;dur=1.87
```

và một dòng debug:

```
GET /me auth=0.42ms handler=1.87ms total=2.31ms requestId=...
```

Header `Server-Timing` là chuẩn của trình duyệt, nên Network panel hiện cùng
con số mà không cần đọc log. Khi không có header, interceptor không log, không
đặt header và không đo gì thêm.

Dùng cùng một cookie và chạy lặp để lấy phân bố:

```bash
for i in $(seq 1 20); do
  curl -s -o /dev/null -D - \
    -H 'x-authz-timing: 1' \
    -H "Cookie: sid=$SESSION" \
    http://localhost:3000/me | grep -i '^server-timing'
done
```

Trong test hoặc môi trường không mount `requestIdMiddleware`, phần `auth` là
`0` và chỉ `handler` có nghĩa.

### Đọc số

- `auth` chiếm phần lớn `total` → thời gian nằm ở session lookup, policy hoặc
  query user của guard; xem 4.6 trước khi nghĩ tới cache.
- `handler` chiếm phần lớn → tối ưu query của chính handler, không phải guard.
- `auth` gần `0` nhưng `total` lớn → thời gian ở serialize response hoặc
  transport, không phải authz.

Số baseline để so: `GET /me` p95 17 ms ở 10 rps và 31 ms ở 50 rps (mục 2 của
`authz-baseline.md`). Interceptor đo một request, còn `scripts/bench-auth.sh`
đo phân bố tải; dùng cả hai: interceptor chỉ ra chặng nào, benchmark chỉ ra
p95 có đổi không.

## 2. Hướng đã chốt và staleness (4.2)

<!-- Điền ở bước 4.2. -->

## 3. Index và query nóng (4.6)

<!-- Điền ở bước 4.6. -->

## 4. Đo lại trước/sau (4.8)

<!-- Điền ở bước 4.8. -->
