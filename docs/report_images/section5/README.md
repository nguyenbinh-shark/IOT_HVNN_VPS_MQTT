# Hình chỉ dẫn cho phần 5

Bộ này gồm 25 hình có đánh số, dùng trong 22 mục chức năng của `docs/BAO_CAO_KY_THUAT_WEB.md`. Mở `index.html` để xem cả bộ và bấm từng hình để xem ảnh lớn.

Các hình gồm ảnh chụp giao diện với lớp chú thích được dựng bằng HTML/CSS. Ảnh gốc không bị sửa nội dung. `figures.json` ghi nguồn ảnh, vùng cắt và vị trí các số đánh dấu.

- Ảnh đã có: `web-hmi/src/assets/guide/`; nguồn cắt ban đầu được ghi trong `provenance.json` ở thư mục đó.
- Ảnh bổ sung: thư mục `source/`, chụp từ giao diện chạy cục bộ ở Demo hoặc phiên chưa kết nối máy chủ. `source/capture.json` ghi điều kiện chụp. Danh sách sao lưu trống là dữ liệu minh họa cục bộ.
- Không gửi lệnh xuống trạm thật, không dùng tài khoản hoặc mật khẩu thực để chụp.
- Không dùng ảnh cảnh báo mất dòng hoặc minh họa phát hiện tắc ống. Tình huống cảnh báo được dùng là bồn cạn; lượng nước là giá trị ước tính từ định mức và thời gian tưới.

Để dựng lại từ thư mục gốc dự án, dùng Chrome và Puppeteer có sẵn trong bộ nhớ đệm npm:

```powershell
rtk npm --prefix web-hmi run dev -- --host 127.0.0.1 --port 4177
# Trong cửa sổ lệnh khác:
rtk node scripts/capture_section5_sources.mjs
rtk node scripts/generate_section5_figures.mjs
```

Hai script không sửa mã web hay cấu hình của trạm. Script chụp chặn các yêu cầu ra ngoài máy cục bộ và không gửi yêu cầu ghi tới máy chủ.
