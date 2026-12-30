# Benchmark M0–M3 (cùng ngữ cảnh, cùng dữ liệu)

Theo mục 6 của [`docs/yeu-cau-do-an.md`](../docs/yeu-cau-do-an.md).

1. **Baseline**: workflow **Benchmark baseline** áp dụng [`cases.json`](cases.json) lên `master` (bỏ `pnpm.overrides`, ghim phiên bản có lỗ hổng), chạy `pnpm install`, quét Trivy, chạy test/build và commit vào nhánh `benchmark/baseline`. Danh sách lỗ hổng thực tế: [`baseline-findings.md`](baseline-findings.md) (sinh tự động).
2. **M3 – Autopatching**: `gh workflow run autopatch.yml --ref master -f base_ref=benchmark/baseline -f skip_deploy=true` (chỉ quét npm, không quét image).
3. **M1 – Dependabot / M2 – Snyk**: chạy trên repo riêng `hoacangio/recipes-hub-benchmark`, nhánh mặc định là bản sao của `benchmark/baseline` (Dependabot security updates và Snyk chỉ mở PR trên nhánh mặc định).
4. **M0 – Thủ công**: kỹ sư vá baseline theo quy trình chuẩn, ghi thời gian bắt đầu/kết thúc.
5. **Số liệu**: `recipes-hub/scripts/collect-metrics.js` cho từng repo.
