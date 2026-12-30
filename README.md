# recipes-hub-benchmark

Bản sao của nhánh `benchmark/baseline` trong repo đồ án `hoacangio/he-thong-phat-hien-vuln-tu-dong`, dùng để chạy **M1 – Dependabot security updates** và **M2 – Snyk Fix PR** trên cùng bộ dữ liệu với M3 (Autopatching). Danh sách lỗ hổng đo được: [`benchmark/baseline-findings.md`](benchmark/baseline-findings.md).

- Không merge PR nào nếu chưa ghi nhận số liệu.
- CI: `.github/workflows/bench-ci.yml` (test, build, E2E Docker, Trivy gate) chạy trên mọi PR.
