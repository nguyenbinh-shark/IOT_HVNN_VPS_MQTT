# Cài lại hệ thống tưới khi VPS bị xóa sạch

Gói này phục hồi **ứng dụng trên Windows x64**: backend FastAPI, SQLite, web đã build, cấu hình và chương trình Mosquitto/cloudflared. Không cần Node.js để chạy web đã build. Cần nhà cung cấp tạo lại Windows và cấp quyền Administrator trước; ZIP không chứa hệ điều hành hay tài khoản quản trị của nhà cung cấp.

## Thành phần đã đóng gói

| Thư mục/tệp | Công dụng |
|---|---|
| `payload/backend/` | Bản thực tế lấy từ `C:\backend`, gồm `.env`, SQLite, web, CSV và tài liệu |
| `payload/infra/` | Cấu hình Mosquitto, token Cloudflare Tunnel và XML tác vụ cũ |
| `binaries/` | Executable/DLL thực tế của Mosquitto 2.1.2 và cloudflared 2026.10.7 |
| `runtime/` | Bộ cài Python 3.12.10 x64 và Visual C++ Runtime x64 từ nguồn chính thức |
| `wheelhouse/` | Các gói Python để cài offline trên Python 3.12 x64 |
| `requirements-vps-lock.txt` | 28 thư viện được khóa theo phiên bản trên VPS lúc sao lưu |
| `environment.json` | Phiên bản môi trường cũ và bản tham chiếu quy tắc firewall |
| `SHA256-MANIFEST.json` | Checksum từng tệp trong gói |

VPS cũ dùng Python 3.12.8. Bộ cài phục hồi dùng 3.12.10 cùng nhánh 3.12 vì chứng thư của bộ cài 3.12.8 đã bị thu hồi. Các thư viện ứng dụng vẫn giữ phiên bản của VPS. Đây là môi trường phục hồi theo bản sao hiện tại; các lần nâng phiên bản sau cần kiểm thử riêng.

**ZIP chứa `.env`, token tunnel và dữ liệu tài khoản.** Giữ ở nơi riêng tư, không đưa vào Git hoặc thư mục web. Sao chép thêm ZIP và tệp checksum sang một ổ lưu trữ khác. Database chỉ có dữ liệu tới thời điểm chụp; dữ liệu mới sau đó cần bản sao mới.

## 1. Kiểm tra gói

Sau khi chép ZIP tới máy mới, kiểm tra SHA-256 so với tệp `.zip.sha256.txt` đi kèm, rồi giải nén toàn bộ vào `C:\VPS-Restore`.

```powershell
Get-FileHash .\IOT_HVNN_VPS_KHOI_PHUC_DAY_DU_2026-11-14.zip -Algorithm SHA256
cd C:\VPS-Restore
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Verify-Package.ps1
```

Không chạy script khi còn mở bên trong cửa sổ ZIP. Script kiểm tra checksum và dừng nếu thiếu hoặc sai tệp.

## 2. Thử ở máy local

Mở PowerShell trong thư mục đã giải nén:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Install-Environment.ps1 -Mode Local
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Start-Local.ps1
```

Mở `http://127.0.0.1:10001`; dừng bằng Ctrl+C. Script tạo Python riêng và `local-backend/`, cài thư viện từ `wheelhouse/`, sao chép database, tạo `.env` dành cho local và cách ly MQTT/Cloudflare. Tài khoản trong database được giữ nguyên. Nếu thư mục local đã tồn tại, script dừng để bạn đổi tên/cất bản thử cũ trước khi chạy lại.

Có thể kiểm tra tự động khi đã cài xong:

```powershell
.\local-backend\.venv\Scripts\python.exe .\smoke_test.py .\local-backend
```

## 3. Cài môi trường trên VPS Windows mới

1. Dùng console/RDP của nhà cung cấp để vào Windows x64 mới (Windows Server 2019/2022 hoặc Windows 10/11 x64). Cập nhật Windows, kiểm tra giờ và dung lượng đĩa.
2. Chép và giải nén gói vào `C:\VPS-Restore`. Mở **Windows PowerShell bằng Run as Administrator**.
3. Chạy:

```powershell
cd C:\VPS-Restore
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Install-Environment.ps1 -Mode VPS
```

Script sẽ thực hiện:

- Cài Python vào `C:\TomatoRuntime\Python312`, tạo `C:\backend\.venv` và cài thư viện offline.
- Phục hồi backend/web/database vào `C:\backend`; kiểm tra SQLite và phụ thuộc Python.
- Cài Visual C++ Runtime, khôi phục Mosquitto/cloudflared, token tunnel và hạn chế quyền đọc các khóa chính.
- Đăng ký dịch vụ `mosquitto`, `Cloudflared` ở chế độ Manual, tạo tác vụ `TomatoBackend` chạy bằng SYSTEM lúc khởi động rồi tạm vô hiệu hóa tác vụ.

Script dành cho máy mới: nếu `C:\backend` hoặc thư mục dịch vụ đã có, nó dừng để tránh ghi đè. Nếu quá trình cài lỗi giữa chừng, đọc thông báo và xử lý bước lỗi trước; không chạy đè hoặc xóa các thư mục đang có dữ liệu mà chưa kiểm tra.

Các bộ cài và thư viện có sẵn trong ZIP; việc cài môi trường không cần tải gói Python từ Internet. Windows có thể cần mạng để xác thực chữ ký hoặc cập nhật hệ thống. Hoạt động thật của Cloudflare và MQTT cần mạng.

## 4. Kiểm tra tham số trước khi bật hệ thống

Mở `C:\backend\.env` trực tiếp trên VPS. Không gửi nội dung file vào chat/log.

- Kiểm tra `DATABASE_URL`: database phục hồi nằm tại `C:\backend\tomato_mqtt.db`. Các đường dẫn tuyệt đối phải trỏ đúng máy mới.
- Kiểm tra MQTT broker/cổng/TLS, tài khoản, tên thiết bị và cấu hình đồng bộ Cloudflare. Nếu broker là dịch vụ bên ngoài, cần giữ tài khoản/dịch vụ đó; ZIP chỉ khôi phục dữ liệu và cấu hình nằm trên VPS.
- Giữ nguyên các secret đã phục hồi khi chúng vẫn còn hiệu lực. Nếu token/tài khoản đã bị thu hồi hoặc đổi, cập nhật giá trị mới từ dịch vụ tương ứng.
- Trong Cloudflare, kiểm tra tunnel còn tồn tại và public hostname vẫn trỏ tới `http://localhost:10000`. Token trong gói giúp máy mới kết nối lại tunnel cũ khi tunnel/account vẫn còn hiệu lực.
- Nếu thiết bị kết nối trực tiếp IP VPS hoặc domain kiểu A/AAAA, cập nhật IP mới ở DNS/cấu hình thiết bị. Domain qua tunnel được quản lý trong Cloudflare. Không thể khôi phục cấu hình account Cloudflare đã bị xóa chỉ bằng ZIP này.
- Windows Firewall và firewall nhà cung cấp là hai lớp riêng. Bản cũ có Mosquitto listener 21501 cho phép anonymous; không mở cổng này ra Internet trước khi thiết lập xác thực phù hợp. Web qua tunnel không cần mở public cổng 10000.

## 5. Bật backend và tunnel

Sau khi kiểm tra cấu hình:

```powershell
cd C:\VPS-Restore
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\Enable-Services.ps1
```

Script bật tác vụ backend, chờ `/health` trên cổng 10000 thành công rồi khởi động dịch vụ tunnel và cấu hình tự chạy cùng Windows. Nếu ứng dụng cần Mosquitto **trên VPS này**, thêm `-StartMosquitto`; nếu dùng broker bên ngoài thì không cần bật broker local.

XML tác vụ `MosquittoMQTT` cũ được lưu để tham khảo. Gói mới dùng dịch vụ Mosquitto khi cần; tránh khởi động thêm tác vụ Mosquitto cũ cùng lúc vì có thể tranh cổng.

Kiểm tra:

```powershell
Invoke-RestMethod http://127.0.0.1:10000/health
Get-Service Cloudflared,mosquitto
Get-ScheduledTask -TaskName TomatoBackend
```

Tiếp theo mở HTTPS công khai, đăng nhập, kiểm tra dữ liệu cũ và chờ bản ghi mới từ thiết bị. `healthy` chưa đủ chứng minh thiết bị đã kết nối: cần `mqtt_connected=true`, thời gian dữ liệu mới và xác nhận tại thiết bị. Chỉ thử điều khiển tưới khi người vận hành sẵn sàng quan sát phần cứng.

Cuối cùng reboot VPS và kiểm tra lại web, tunnel và dữ liệu mới để xác nhận tự khởi động. Cất bản ZIP gốc ra khỏi thư mục ứng dụng, giữ quyền truy cập riêng cho thư mục phục hồi.

## 6. Khi không vào được VPS bằng SSH cũ

Alias `vps-tomato` trên máy cá nhân không tự cài SSH cho Windows mới. Trước tiên dùng console/RDP của nhà cung cấp; sau đó cài lại OpenSSH Server hoặc cơ chế truy cập riêng đã dùng, khôi phục khóa công khai được phép đăng nhập và cấu hình firewall. Không vô hiệu hóa kiểm tra host key. Khi hệ điều hành được cài lại, xác minh host key mới qua console trước khi cập nhật bản ghi trên máy cá nhân.

## 7. Phạm vi kiểm chứng

Bản chụp SQLite đã kiểm tra toàn vẹn; bản sao ứng dụng đã chạy thử local, tắt MQTT/Cloudflare, và các đường dẫn `/health`, `/`, `/docs` trả HTTP 200. Kết quả kiểm tra môi trường offline được ghi trong `VALIDATION.json` nếu có. Chưa dựng một VPS Windows trắng hoặc thử reboot/thiết bị thật bằng gói này; bước đó phải kiểm tra sau phục hồi thực tế.

Nguồn chính thức cho các bộ cài và hành vi dịch vụ:

- Python 3.12.10: https://www.python.org/downloads/release/python-31210/
- Thông báo chứng thư 3.12.8: https://www.python.org/downloads/release/python-3128/
- Visual C++ Runtime: https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist
- Mosquitto: https://mosquitto.org/download/ và `payload/infra/C/Program Files/mosquitto/README-windows.txt` trong gói.
- Cloudflare Tunnel trên Windows: https://developers.cloudflare.com/tunnel/features/locally-managed-tunnels/as-a-service/windows/
