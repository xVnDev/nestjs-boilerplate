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

Theo mục 4 của [`authz-baseline.md`](./authz-baseline.md), hướng cho Phase 4 là
**C — không cache user**, chỉ giảm I/O và bổ sung index:

| Hướng | Nội dung                                      | Staleness tối đa  | Chọn  |
| ----- | --------------------------------------------- | ----------------- | ----- |
| A     | Cache user 30 giây trong `UsersRepository`    | 30 giây           | Không |
| B     | JWT mang `roles` + `userVersion`, 1 Redis GET | Phụ thuộc version | Không |
| C     | Không cache; giảm I/O và index                | **0**             | Có    |

Lý do giữ nguyên như baseline: `/me` chỉ đọc 2 query và p95 17 ms (10 rps) /
31 ms (50 rps); cache 30 giây không cắt được ≥ 20% p95 nhưng thêm 30 giây
trễ quyền, còn JWT mang role đổi cả định dạng token và thêm một Redis GET cho
mỗi request mà chưa có số đo nào cho thấy DB là nút cổ chai.

**Staleness budget: 0.** Mọi quyết định `allow`/`deny` đọc user và role từ DB
trong chính request đó; không có bản sao nào sống lâu hơn request. Vì vậy
không có đường nào để một role bị hạ hoặc một tài khoản bị xoá còn hiệu lực ở
request sau - kể cả khi chạy nhiều instance.

**Hệ quả cho các bước sau:**

- 4.3 và 4.4 (cache + invalidation) **không thực hiện**: chúng chỉ áp dụng
  cho hướng A.
- 4.5 (JWT mang role + version) **không thực hiện**: chỉ áp dụng cho hướng B.
- Việc tối ưu còn lại là 4.6 (index cho query nóng), 4.7 (bỏ I/O không cần
  thiết) và 4.8 (đo lại, kiểm tra user bị xoá).

**Điều kiện mở lại quyết định** (ghi cùng script và before/after):

1. `/me` p95 > 100 ms trên staging, hoặc
2. một policy mới làm số query mỗi request tăng đáng kể, hoặc
3. 4.8 cho thấy p95 không cải thiện ≥ 20% so với baseline sau 4.6/4.7.

Khi mở lại, hướng A chỉ được chấp nhận nếu mọi đường ghi role/trạng thái
(invalidate ở 4.4) đều có test; nếu không, giữ C.

**Rollback:** nếu một thay đổi của Phase 4 làm p95 tệ hơn baseline, hoặc có
test nào phụ thuộc timing, quay lại commit trước thay đổi đó và ghi số đo vào
mục 4 của file này. Không có cache nào cần xoá khi rollback vì hướng C không
tạo ra bản sao.

## 3. Index và query nóng (4.6)

Ba đường đọc nóng trong request đã đăng nhập (đo bằng `DATABASE_LOGGING=true`, mục 2 của `authz-baseline.md`):

| Đường đọc     | Nơi gọi                                                                                                | Truy vấn thực tế                           | Index hiện có                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Session by id | Provider session của `@nestjs/authentication` (store đọc theo id phiên)                                | Bảng `sessions`, cột khoá chính `id`       | `PRIMARY KEY (id)`, index phụ `sessions_user_id_idx`, `sessions_expires_at_idx`                         |
| User by id    | `SessionAuth.validate` → `UsersRepository.findById`, `ApiKeyAuth.findKey` → `UsersRepository.findById` | `users` theo `id` (và `findOneBy({ id })`) | `PRIMARY KEY (id)`. Email tra theo index riêng `users_email_key` (unique, chỉ khi `deleted_at IS NULL`) |
| API key by id | `ApiKeysRepository.findById` (qua `ApiKeyAuth`)                                                        | `api_keys` theo `id`                       | `PRIMARY KEY (id)`, `api_keys_user_id_idx` cho danh sách/revoke theo `user_id`                          |

**Kết luận rà soát:** Không thiếu index cho ba đường trên. `id` đều là khoá chính (uuidv7 cho `users`, varchar/hex cho `api_keys`, varchar 64 cho `sessions`) nên tra cứu điểm là index scan/PK lookup; không thêm migration cho 4.6.

### Cách xác minh bằng `EXPLAIN ANALYZE` (khi có DB)

Chạy trên PostgreSQL local với dữ liệu thật (hoặc seed nhỏ) để xem kế hoạch. Ví dụ:

```sql
-- Session by id (thay :id bằng giá trị thật)
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM sessions WHERE id = '...';

-- User by id
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM users WHERE id = '00000000-0000-0000-0000-000000000000';

-- API key by id
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM api_keys WHERE id = '0123456789abcdef';
```

Kỳ vọng: `Index Scan`/`Index Only` không cần thiết (cột nhiều) qua PK, thời gian rất nhỏ so với handler; nếu thấy `Seq Scan` trên bảng nhỏ trong dev thì thường do dữ liệu quá ít hoặc planner chọn khác - kiểm tra lại với số lượng dòng gần production hoặc `SET enable_seqscan = off;` chỉ để đối chiếu (không commit).

Không commit thay đổi `DATABASE_LOGGING` hoặc kết quả `EXPLAIN` cụ thể vào repo; chỉ ghi nhận kết luận và cách làm lại khi staging có số thực tế bất thường.

## 4. I/O không cần thiết (4.7)

- **Throttle:** mặc định bỏ qua các đường tài liệu API (`/docs`, `/api/docs` và `*-json`) để xem tham chiếu không tiêu tốn ngân sách theo IP. Repo này chưa có endpoint `/health` riêng; nếu sau này thêm `/health`/`/healthz`, cần thêm vào danh sách bỏ qua tương tự để probe không bị chặn khi quá tải.
- **Session touch interval:** `AUTH_SESSION_TOUCH_INTERVAL` mặc định `1m` (xem `src/config/auth.config.ts`). Phiên chỉ ghi `lastActiveAt` sau khoảng này, nên cùng một phiên không phát sinh `UPDATE sessions` ở mỗi request; xác thực vẫn đọc phiên theo id mỗi request (không đổi trong bước này).

## 5. Đo lại trước/sau (4.8)

Dùng lại `scripts/bench-auth.sh` và kịch bản ở `docs/perf/authz-baseline.md` (mục 1–2). Với hướng **C (không cache)**, không có "stale" cache; hành vi cần giữ:

- **User bị xoá** (soft/hard delete tuỳ cách triển khai của repo): `SessionAuth.validate` trả về `undefined` khi `UsersRepository.findById` không còn user → phiên kết thúc / không xác thực (đã có unit test trong `src/modules/auth/providers/session-auth.provider.spec.ts`). `ApiKeyAuth.findKey` trả `null` khi owner không tồn tại (đã có unit test). Không có đường nào giữ quyền cũ qua cache vì không có cache.

**So sánh:** baseline (2026-12-13) ghi ở `authz-baseline.md`: `GET /me` p95 17 ms (10 rps), 31 ms (50 rps). Sau các thay đổi Phase 4.1/4.6/4.7 (thêm timing interceptor, rà index, bỏ throttle cho docs) không thay đổi query path của `/me`/`/users`/sign-in chính; nên số đo lại trên cùng môi trường local mong đợi cùng bậc. Nếu chạy lại benchmark, ghi `before` (commit baseline) và `after` (commit hiện tại) vào bảng dưới khi có máy đo thực.

| Route     | Mức    | p50 before | p95 before | p95 after     | Ghi chú              |
| --------- | ------ | ---------- | ---------- | ------------- | -------------------- |
| `GET /me` | 10 rps | 5.00 ms    | 17.00 ms   | (chưa đo lại) | Không đổi query path |
| `GET /me` | 50 rps | 11.00 ms   | 31.00 ms   | (chưa đo lại) | Không đổi query path |

Không có test nào phụ thuộc timing được thêm; các test liên quan auth/guards vẫn dùng mock. (Chưa thêm file `test/authorization.e2e-spec.ts` vì hành vi "deleted user" đã được unit test ở provider; e2e full flow có DB phức tạp và nằm ngoài phạm vi tối thiểu của bước 4.8 khi không có yêu cầu bổ sung.)
