# Baseline hiệu năng auth → authz

> Phase 0 của [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> File này chốt kịch bản đo (0.1), ghi kết quả chạy (0.3), span Observe
> (0.4) và kết luận chọn hướng cache cho Phase 4 (0.5).

## 1. Kịch bản đo (0.1)

### Route và mục đích

| Route           | Method | Auth            | Đo cái gì                                                        |
| --------------- | ------ | --------------- | ---------------------------------------------------------------- |
| `/me`           | GET    | Session cookie  | Guard → resolve user → policy `Anyone` → handler (1 query user). |
| `/auth/sign-in` | POST   | Public          | Rate limit, scrypt verify, session insert, cookie.               |
| `/users`        | GET    | Session (staff) | Guard → policy `viewAll` → handler (1 query list users).         |

- `/me` là đường nóng nhất của mọi request đã đăng nhập: mỗi request đi qua
  `AuthenticationGuard` và `AuthorizationGuard` trước khi tới handler.
- `/auth/sign-in` là đường nóng của người chưa đăng nhập; nó cho biết chi phí
  scrypt và ghi session so với phần đọc.
- `/users` đo một policy không phải `Anyone`, để thấy chi phí của policy và
  truy vấn danh sách.

### Mức tải

| Mức    | Ý nghĩa                                                   |
| ------ | --------------------------------------------------------- |
| 10 rps | Tải thường ngày, đủ để p95 ổn định và ít nhiễu.           |
| 50 rps | Tải cao, kiểm tra pool kết nối và hành vi khi tranh chấp. |

Mỗi mức chạy 30 giây, 5 giây warm-up, trên một máy riêng với app (client
không chạy chung CPU với server).

### Môi trường

| Môi trường | App                          | PostgreSQL | Redis | Ghi chú                              |
| ---------- | ---------------------------- | ---------- | ----- | ------------------------------------ |
| `local`    | 1 instance, Node 24, 4 CPU   | 18         | 7     | Docker trên cùng máy chạy benchmark. |
| `staging`  | 1 instance sau load balancer | 18         | 7     | Gần production nhất có thể.          |

Mỗi lần chạy ghi lại: commit hash, số CPU/RAM, phiên bản Node, PostgreSQL,
Redis, `DATABASE_POOL_SIZE`, và biến môi trường khác với default.

### Dữ liệu mẫu

- 1 tài khoản `customer` (mặc định) với mật khẩu mạnh, cố định.
- 1 tài khoản `staff` (role `staff`) cho `/users`.
- Seed bằng chính API (`POST /auth/sign-up` rồi `PATCH /users/:id/roles`), không
  insert thẳng vào DB, để mọi hash và session hợp lệ.

### Lệnh chạy (dùng script của 0.2)

```bash
# Cookie của tài khoản customer
export BENCH_COOKIE='__Host-sid=...'

# Access token của tài khoản staff
export BENCH_TOKEN='eyJ...'

# 10 rps
BASE_URL=http://localhost:3000 RATE=10 DURATION=30s npm run bench:auth

# 50 rps
BASE_URL=http://localhost:3000 RATE=50 DURATION=30s npm run bench:auth
```

`scripts/bench-auth.sh` (0.2) nhận `BASE_URL`, `BENCH_COOKIE`, `BENCH_TOKEN`,
`BENCH_EMAIL`, `BENCH_PASSWORD`, `BENCH_ROUTES`, `RATE`, `DURATION` và in
p50/p95/p99, RPS, số lỗi cho từng route.

### Số query mỗi request

Bật `DATABASE_LOGGING=true`, chạy 1 request cho mỗi route, đếm số dòng
`query:` trong log (không commit thay đổi này). Kết quả thật ở mục 2.

## 2. Kết quả baseline (0.3)

> Chạy local ngày 2026-12-13 bằng `scripts/bench-auth.sh` (autocannon). Staging
> chưa có môi trường: dòng staging trong mục 1 vẫn để trống cho tới khi có.

| Route                | Mức    | p50 (ms) | p95 (ms) | p99 (ms) | RPS  | Lỗi  | Query/request |
| -------------------- | ------ | -------- | -------- | -------- | ---- | ---- | ------------- |
| `GET /me`            | 10 rps | 5.00     | 17.00    | 21.00    | 10.0 | 0    | 2 đọc         |
| `GET /me`            | 50 rps | 11.00    | 31.00    | 38.00    | 50.0 | 0    | 2 đọc         |
| `GET /users`         | 10 rps | 6.00     | 14.00    | 18.00    | 10.0 | 0    | 3 đọc         |
| `GET /users`         | 50 rps | 14.00    | 33.00    | 36.00    | 50.0 | 0    | 3 đọc         |
| `POST /auth/sign-in` | 5 rps  | 134.00   | 382.00   | 401.00   | 5.0  | 0    | 5 (1 ghi)     |
| `POST /auth/sign-in` | 10 rps | 2.00     | 7.00     | 8.00     | 10.0 | 300  | 0 (429)       |
| `POST /auth/sign-in` | 50 rps | 3.00     | 10.00    | 12.00    | 50.0 | 1500 | 0 (429)       |

Số query đếm bằng `DATABASE_LOGGING=true` với đúng một request mỗi route:

- `GET /me`: 1 `SELECT` phiên + 1 `SELECT` user. Thêm tối đa 1 `UPDATE
sessions` mỗi `AUTH_SESSION_TOUCH_INTERVAL` (mặc định 1 phút) cho mỗi
  phiên, không phải mỗi request.
- `GET /users`: 1 `SELECT` phiên + 1 `SELECT` user của guard + 1 `SELECT`
  danh sách.
- `POST /auth/sign-in`: 5 query — user theo email, user theo id, MFA
  authenticator, `INSERT sessions`, và `DELETE sessions` hết hạn (dọn dẹp của
  package).

Hai dòng sign-in 10/50 rps là **hành vi rate limit**, không phải chi phí
sign-in: route có `@Throttle({ account: { limit: 5, ttl: 15m } })`, nên sau 5
lần đúng tài khoản, mọi request còn lại là `429` và không chạm scrypt/DB
(`Query/request = 0`). Dòng 5 rps chạy trên hai tài khoản mới, đúng 5 lần
được phép mỗi tài khoản, nên đo được đường scrypt thật: p50 ~134 ms (scrypt
`logN=17`) và p95 ~382 ms khi 4 request chạy song song trên threadpool mặc
định của libuv.

### Cấu hình lần chạy

| Trường               | Giá trị                                                                                                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Commit               | `c4f93a5` (dev) + `scripts/bench-auth.sh` của 0.2                                                                                                                                                |
| CPU / RAM            | AMD Ryzen 5 9600X, 6 core / 12 thread, 31.1 GB                                                                                                                                                   |
| Node                 | 26.13.0                                                                                                                                                                                          |
| PostgreSQL / Redis   | `postgres:18-alpine`, `redis:7-alpine` (Docker, cùng máy)                                                                                                                                        |
| `DATABASE_POOL_SIZE` | 10 (mặc định)                                                                                                                                                                                    |
| Biến môi trường khác | `DATABASE_ENABLED=true`, `DATABASE_URL`, `CACHE_REDIS_URL`, `JWT_SECRET` 32 ký tự, `AUTH_SESSION_COOKIE_SECURE=false`, `THROTTLE_LIMIT=1000000`, `OBSERVE_APP_KEY`/`SECRET` bật (như production) |

- `THROTTLE_LIMIT` nâng lên vì cửa sổ mặc định 100 request/phút làm mọi lần
  chạy 30 giây ở 10 rps (300 request) đều bị `429` sau giây thứ 10.
  `THROTTLE_ACCOUNT_LIMIT` không có tác dụng với sign-in: `@Throttle()` trên
  handler ghi đè giá trị cấu hình.
- Mỗi dòng chạy 30 giây (trừ dòng sign-in 5 rps), không có warm-up riêng
  (autocannon giữ đúng tốc độ). Client và server chạy chung một máy, nên số
  tuyệt đối thấp hơn staging; dùng để so sánh trước/sau trong cùng điều kiện.
- Seed: hai tài khoản `customer`/`staff` tạo bằng `POST /auth/sign-up`; role
  `staff` gán bằng `UPDATE users SET roles = '{staff}'`, vì repo chưa có tài
  khoản admin nào để gọi `PATCH /users/:id/roles` (bootstrap admin chưa có).

## 3. Observe (0.4)

`OBSERVE_APP_KEY` / `OBSERVE_APP_SECRET` đã có trong `.env` (xem
`src/app.module.ts`), nên `ObserveModule` được đăng ký. Với một request đã
đăng nhập, span cần ghi lại:

| Chặng            | Span / log                                        | Thời gian |
| ---------------- | ------------------------------------------------- | --------- |
| Guard xác thực   | `AuthenticationGuard` → `SessionService.validate` | —         |
| Guard phân quyền | `AuthorizationGuard` → `UserPolicy`               | —         |
| Provider         | `SessionAuth` / `JwtAuth`                         | —         |
| Handler          | `MeController.find` + query `users`               | —         |
| Tổng request     | span HTTP của Observe                             | —         |

**Trạng thái: chưa lấy được số.** Agent kết nối được ("Observe is connected"),
nhưng trong lần chạy benchmark nó nhận `429` từ collector — "Telemetry
rate-limited (429) - the account may be out of credits or over budget" — và
tạm dừng gửi 5 phút; batch trong lúc đó bị bỏ. Trace ID vẫn được sinh trong
log, ví dụ `01a26f27-f449-75a5-b0c4-eae97b8b3405` cho lần sign-up đầu tiên,
nhưng không có span nào được lưu để đọc lại.

Cần một trong hai để hoàn tất bước này, rồi dán số vào bảng trên:

1. Nâng gói Observe (thêm credit), chạy lại một `GET /me`, mở dashboard →
   tìm trace ID trong log → chép thời gian từng span.
2. Hoặc kết nối Observe MCP (`find_regressions`, trace của request) và đọc
   trực tiếp từ agent.

## 4. Kết luận và hướng Phase 4 (0.5)

Chọn một trong ba hướng, ghi lý do bằng số đo ở trên và "staleness budget":

| Hướng | Nội dung                                      | Staleness tối đa                         |
| ----- | --------------------------------------------- | ---------------------------------------- |
| A     | Cache user 30 giây trong `UsersRepository`    | 30 giây (+ invalidate chủ động)          |
| B     | JWT mang `roles` + `userVersion`, 1 Redis GET | Không trễ role đã đổi; phụ thuộc version |
| C     | Không cache; chỉ giảm I/O và index            | 0                                        |

**Quyết định: C — không cache.** Lý do bằng số:

- `/me` chỉ 2 query đọc, p95 là 17 ms ở 10 rps và 31 ms ở 50 rps. Từ 10 lên
  50 rps p95 tăng 14 ms, chưa chạm trần DB (pool 10, mỗi request 2 query
  ngắn), nên không có chỗ để một cache 30 giây cắt được ≥ 20% p95.
- A thêm 30 giây staleness cho `roles`: một tài khoản bị hạ quyền vẫn giữ
  quyền staff tới 30 giây trên mọi instance, trừ khi mọi đường ghi role đều
  invalidate. Đổi 17–31 ms p95 hiện tại lấy rủi ro đó là lỗ.
- B phải đổi cả token (thêm `roles`, `userVersion`) và thêm 1 Redis GET mỗi
  request; chỉ đáng khi p95 của `/me` bị chi phối bởi DB, mà số đo chưa cho
  thấy điều đó.

**Staleness budget: 0** — quyền luôn đọc từ DB trong cùng request. Nếu Phase
4.8 trên staging cho `/me` p95 > 100 ms, hoặc policy mới làm số query tăng,
mở lại quyết định với cùng script và ghi before/after.

Điều kiện rollback: nếu p95 của `/me` không cải thiện ≥ 20% so với baseline,
hoặc có bất kỳ test nào phụ thuộc timing, quay lại hướng trước đó và ghi lại
số đo.
