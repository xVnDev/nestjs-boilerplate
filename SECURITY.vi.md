# Chính sách bảo mật

## Phạm vi

Chính sách này áp dụng cho backend NestJS trong repository: HTTP API, luồng
xác thực/phiên/MFA/API key, cấu hình và kiểm soát chuỗi cung ứng trong CI. Hãy
báo cáo các vấn đề trong code, dependency, workflow hoặc tài liệu ảnh hưởng đến
những thành phần này.

Ngoài phạm vi của maintainer repository này:

- Hạ tầng triển khai, WAF/CDN, terminating TLS, máy chủ PostgreSQL/Redis, nhà
  cung cấp mail và vận hành on-call (hãy liên hệ đơn vị vận hành).
- Dịch vụ bên thứ ba và lỗ hổng độc lập của họ.
- Kỹ thuật xã hội, an ninh vật lý và các vấn đề cần truy cập vào tài khoản hoặc
  dữ liệu production của người khác.

Nếu không chắc có thuộc phạm vi hay không, hãy gửi báo cáo riêng tư; chúng tôi
sẽ phân loại lại.

## Phiên bản được hỗ trợ

Bản vá bảo mật được áp dụng cho code mới nhất trên nhánh mặc định và bản release
mới nhất. Các bản cũ và fork không được hỗ trợ.

| Phiên bản       | Được hỗ trợ |
| --------------- | ----------- |
| Mới nhất (v2.x) | Có          |
| Các bản cũ      | Không       |

Khi báo cáo, hãy kèm phiên bản/commit SHA đã kiểm tra nếu có.

## Báo cáo lỗ hổng

Không báo cáo lỗ hổng qua GitHub issue, discussion hoặc pull request công khai.

Gửi báo cáo riêng tư tới [hi@vndev.top](mailto:hi@vndev.top) kèm:

- Mô tả lỗ hổng và endpoint/thành phần bị ảnh hưởng.
- Các bước tái hiện hoặc proof-of-concept tối thiểu.
- Tác động tiềm ẩn (ví dụ: chiếm tài khoản, lộ dữ liệu, bypass kiểm soát).
- Đề xuất cách sửa nếu có.
- Phiên bản/commit SHA và môi trường (development/staging/production).

Không đưa credential, token hoặc dữ liệu cá nhân thật vào báo cáo. Dừng kiểm tra
khi đã chứng minh được tác động, không truy cập hoặc chỉnh sửa dữ liệu của người
khác. Chúng tôi không thực hiện hành động pháp lý với nghiên cứu thiện chí tuân
theo chính sách này.

## Mục tiêu phản hồi

Đây là mục tiêu cho báo cáo qua kênh riêng tư, không phải cam kết. Thời gian phụ
thuộc vào mức độ nghiêm trọng và độ phức tạp.

| Giai đoạn                            | Mục tiêu                                       |
| ------------------------------------ | ---------------------------------------------- |
| Xác nhận đã nhận                     | Trong 3 ngày làm việc                          |
| Xác nhận/từ chối và phân loại mức độ | Trong 5 ngày làm việc                          |
| Giảm thiểu/công cụ tạm thời          | SEV-1: 1 ngày làm việc; SEV-2: 5 ngày làm việc |
| Sửa và phát hành                     | SEV-1: 7 ngày; SEV-2: 30 ngày; SEV-3: 90 ngày  |
| Cập nhật tiến độ khi còn mở          | Ít nhất mỗi 7 ngày                             |

Sự cố nghiêm trọng nội bộ tuân theo [runbook ứng phó sự cố](./docs/security/incident-response.md).
Trường hợp xác nhận xâm phạm tài khoản/dữ liệu được thông báo cho người dùng bị
ảnh hưởng theo runbook. Công bố công khai được phối hợp sau khi có bản vá hoặc
giảm thiểu; vui lòng cho chúng tôi thời gian hợp lý trước khi công bố.

## Kiểm tra tự động

Mọi pull request tới `dev` hoặc `master`, và mọi push tới hai nhánh này, chạy các
quét trong [`.github/workflows/ci.yml`](./.github/workflows/ci.yml):

- **CodeQL** phân tích TypeScript và file workflow.
- **Dependency review** chặn lỗ hổng high severity ở dependency runtime và dev,
  áp dụng allow-list license, kiểm tra OpenSSF Scorecard của dependency mới.
- **SBOM CycloneDX** được tạo từ `package-lock.json` và tải lên dưới dạng artifact
  CI để phục vụ rà soát chuỗi cung ứng.
- **SonarQube Cloud** phân tích code, dùng lại báo cáo coverage/test của CI và áp
  quality gate.
- **Dependabot** cập nhật npm package và GitHub Action được pin SHA.

`npm audit` cũng chạy ở mọi pipeline như kiểm tra tham khảo, không chặn PR.

## Tài liệu liên quan

- [Runbook ứng phó sự cố](./docs/security/incident-response.md)
- [Lưu giữ và xóa dữ liệu](./docs/security/data-retention.md)
- [Rà soát truy cập đặc quyền](./docs/security/access-review.md)
- [Ma trận OWASP ASVS L2](./docs/compliance/owasp-asvs-l2.md)
- [Chỉ mục bằng chứng](./docs/compliance/evidence-index.vi.md)
