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
`RATE`, `DURATION` và in p50/p95/p99, RPS, số lỗi cho từng route.

### Số query mỗi request

Bật tạm `DATABASE_LOGGING=true`, chạy 1 request cho mỗi route, đếm số dòng
`query:` trong log (không commit thay đổi này). Ghi vào bảng kết quả:

- `/me` dự kiến 1 query (`users` by id) + 1 lần session touch (có thể gộp).
- `/auth/sign-in` dự kiến 1 query credentials + 1 insert session.
- `/users` dự kiến 1 query list.

## 2. Kết quả baseline (0.3)

> Chờ chạy trên PostgreSQL 18 + Redis 7 thật. Không điền số ước lượng.

| Route                | Mức    | p50 (ms) | p95 (ms) | p99 (ms) | RPS | Lỗi | Query/request |
| -------------------- | ------ | -------- | -------- | -------- | --- | --- | ------------- |
| `GET /me`            | 10 rps | —        | —        | —        | —   | —   | —             |
| `GET /me`            | 50 rps | —        | —        | —        | —   | —   | —             |
| `POST /auth/sign-in` | 10 rps | —        | —        | —        | —   | —   | —             |
| `POST /auth/sign-in` | 50 rps | —        | —        | —        | —   | —   | —             |
| `GET /users`         | 10 rps | —        | —        | —        | —   | —   | —             |
| `GET /users`         | 50 rps | —        | —        | —        | —   | —   | —             |

### Cấu hình lần chạy

| Trường               | Giá trị |
| -------------------- | ------- |
| Commit               | —       |
| CPU / RAM            | —       |
| Node                 | —       |
| PostgreSQL / Redis   | —       |
| `DATABASE_POOL_SIZE` | —       |
| Biến môi trường khác | —       |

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

Dán ảnh hoặc text span vào mục này sau khi chạy 0.4.

## 4. Kết luận và hướng Phase 4 (0.5)

Chọn một trong ba hướng, ghi lý do bằng số đo ở trên và "staleness budget":

| Hướng | Nội dung                                      | Staleness tối đa                         |
| ----- | --------------------------------------------- | ---------------------------------------- |
| A     | Cache user 30 giây trong `UsersRepository`    | 30 giây (+ invalidate chủ động)          |
| B     | JWT mang `roles` + `userVersion`, 1 Redis GET | Không trễ role đã đổi; phụ thuộc version |
| C     | Không cache; chỉ giảm I/O và index            | 0                                        |

**Quyết định:** chưa chốt — chờ số của 0.3.

Điều kiện rollback: nếu p95 của `/me` không cải thiện ≥ 20% so với baseline,
hoặc có bất kỳ test nào phụ thuộc timing, quay lại hướng trước đó và ghi lại
số đo.
