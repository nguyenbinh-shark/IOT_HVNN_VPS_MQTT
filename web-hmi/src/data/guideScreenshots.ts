import overview from "../assets/guide/overview.webp";
import monitor from "../assets/guide/monitor.webp";
import manual from "../assets/guide/manual.webp";
import confirm from "../assets/guide/confirm.webp";
import auto from "../assets/guide/auto.webp";
import settings from "../assets/guide/settings.webp";
import dripper from "../assets/guide/dripper.webp";
import dripGrid from "../assets/guide/drip-grid.webp";
import accounts from "../assets/guide/accounts.webp";
import logs from "../assets/guide/logs.webp";
import csv from "../assets/guide/csv.webp";
import weather from "../assets/guide/weather.webp";
import summary from "../assets/guide/summary.webp";
import fault from "../assets/guide/fault.webp";
import comparison from "../assets/guide/comparison.webp";
import type { GuideText } from "./userGuide";

export interface ScreenshotCallout {
  x: number;
  y: number;
  title: GuideText;
  description: GuideText;
}

export interface GuideScreenshot {
  id: string;
  src: string;
  width: number;
  height: number;
  title: GuideText;
  note?: GuideText;
  callouts: ScreenshotCallout[];
}

// Percent coordinates refer to lossless crops of the real UI screenshots in
// docs/report_images. assets/guide/provenance.json records the original bounds.
export const guideScreenshots: Record<string, GuideScreenshot[]> = {
  start: [{
    id: "overview", src: overview, width: 1680, height: 1035,
    title: ["Màn hình Giám sát & Điều khiển: nhận diện nút và khu vực", "Monitor & Control: find the controls and main areas"],
    callouts: [
      { x: 2, y: 3, title: ["Chọn trạm", "Select a station"], description: ["Danh sách ở góc trái thanh trên chọn thiết bị đang theo dõi. Kiểm tra đúng tên trạm trước khi thao tác.", "The selector at the left of the top toolbar chooses the monitored device. Check the station before operating it."] },
      { x: 20, y: 3, title: ["Trạng thái thiết bị", "Device status"], description: ["Đọc Đã kết nối / Mất kết nối và chỉ báo sóng bên cạnh. Đối chiếu thêm thời điểm gói tin trong Cài đặt.", "Read Connected / Disconnected and the adjacent signal badge. Also check the latest packet time in Settings."] },
      { x: 53, y: 3, title: ["Tóm tắt nhanh & Làm mới", "Quick Summary & Refresh"], description: ["Tóm tắt nhanh mở báo cáo tổng quan; Làm mới yêu cầu tải lại dữ liệu máy chủ.", "Quick Summary opens an overview report; Refresh requests updated server data."] },
      { x: 92, y: 3, title: ["Dừng khẩn cấp (E-STOP)", "Emergency stop (E-STOP)"], description: ["Nút đỏ ở góc phải mở xác nhận gửi lệnh dừng toàn bộ qua mạng. Kiểm tra phản hồi của trạm sau khi gửi.", "The red top-right button opens confirmation for a network stop request. Verify station feedback after sending it."] },
      { x: 59, y: 11.5, title: ["AUTO / THỦ CÔNG", "AUTO / MANUAL"], description: ["Bộ chọn nằm ngay trên sơ đồ. Chuyển THỦ CÔNG trước khi tự mở van và bật bơm.", "The mode selector is above the schematic. Select MANUAL before opening valves and starting the pump yourself."] },
    ],
  }],
  roles: [{
    id: "accounts", src: accounts, width: 1183, height: 187,
    title: ["Khối Quản lý tài khoản trong tab Cài đặt", "Account management in Settings"],
    note: ["Khối này dành cho Admin. Guest không thấy tab Cài đặt; User không được sửa quyền tài khoản.", "This panel is for Admins. Guests cannot access Settings; Users cannot change account roles."],
    callouts: [
      { x: 3, y: 62, title: ["Thông tin tài khoản mới", "New account fields"], description: ["Điền Tên đăng nhập, Tên hiển thị và Mật khẩu trong hàng Tạo tài khoản mới.", "Fill Username, Display name and Password in the Create account row."] },
      { x: 66, y: 83, title: ["Chọn bậc tài khoản", "Choose an account role"], description: ["Danh sách trước nút thêm chọn Admin, User hoặc Guest. Chỉ cấp đúng quyền người dùng cần.", "The dropdown before the add button selects Admin, User or Guest. Assign the access the person needs."] },
      { x: 94, y: 63, title: ["+ Thêm tài khoản", "+ Add account"], description: ["Kiểm tra thông tin rồi bấm + Thêm tài khoản. Trong danh sách bên dưới, Admin có thể đổi bậc hoặc thao tác trên tài khoản theo quyền được phép.", "Review the fields, then select + Add account. In the list below, Admins can change roles and perform permitted account actions."] },
    ],
  }],
  monitor: [{
    id: "monitor", src: monitor, width: 1200, height: 925,
    title: ["Sơ đồ thật: bồn, bơm, van và cảm biến của 12 chậu", "Actual schematic: tank, pump, valves and sensors for 12 pots"],
    callouts: [
      { x: 7, y: 35, title: ["Bồn nước & phao", "Water tank & float"], description: ["Đọc Phao: OK và BỒN: ĐỦ hoặc cảnh báo bồn cạn trước khi chạy bơm.", "Read Float: OK and Tank: FULL, or the empty-tank alert, before starting the pump."] },
      { x: 7, y: 77, title: ["Bơm & nhãn trạng thái", "Pump & state label"], description: ["Biểu tượng bơm và nhãn BƠM: DỪNG / CHẠY cho biết trạng thái nhận được. Bấm bơm để thao tác khi có quyền và đang THỦ CÔNG.", "The pump icon and STOPPED / RUNNING label show the reported state. Click the pump to operate it when permitted in MANUAL."] },
      { x: 30, y: 34, title: ["Van từng hàng", "Row valves"], description: ["Ba van nằm ở đầu nhánh A, B, C. Số L bên dưới là bộ đếm nước của hàng; biểu tượng đặt lại ở cạnh dùng để reset bộ đếm.", "The three valves sit at the start of branches A, B and C. The L value below is the row water counter; the adjacent reset icon resets it."] },
      { x: 46, y: 59, title: ["Đầu nhỏ giọt 2L/h ✎", "Dripper rate 2L/h ✎"], description: ["Bấm ô định mức trên chậu để mở chi tiết và nhập lưu lượng đầu nhỏ giọt. Chậu khác có thể hiện định mức khác 2 L/h.", "Click the rate above a pot to open its details and enter its dripper rate. Other pots may show a rate other than 2 L/h."] },
      { x: 77, y: 65, title: ["Cảm biến đất trên chậu", "Soil sensor at the pot"], description: ["B-1, B-3, C-1, C-3 có cảm biến đất. Bấm biểu tượng cảm biến để xem chi tiết; dấu chấm ở chậu khác không phải phép đo bằng 0%.", "B-1, B-3, C-1 and C-3 have soil sensors. Click a sensor for details; a dot at another pot does not mean a measured 0%."] },
    ],
  }, {
    id: "comparison", src: comparison, width: 1232, height: 195,
    title: ["Khối So sánh lượng nước tiêu thụ theo phương pháp tưới", "Water consumption comparison panel"],
    note: ["Ảnh ghi số liệu Demo. Tỷ lệ ở đây chỉ so lượng nước với hàng A; không tự chứng minh cây sinh trưởng tốt hơn hoặc các hàng nhận mức tưới tương đương.", "The screenshot uses Demo readings. The percentage only compares water with row A; it does not establish better growth or equivalent watering outcomes."],
    callouts: [
      { x: 3, y: 50, title: ["Hàng A làm mốc so sánh", "Row A is the comparison baseline"], description: ["Mốc 0% nghĩa là lượng nước hàng A được dùng làm đối chứng. Cần đối chiếu các bộ đếm trên cùng khoảng tích lũy.", "The 0% baseline means row A is the reference volume. Compare counters over the same accumulation period."] },
      { x: 63, y: 50, title: ["Tỷ lệ Tiết kiệm của B / C", "B / C saving percentage"], description: ["Với B, tỷ lệ = (nước A − nước B) / nước A × 100%. Ví dụ 4,80 L và 3,41 L cho khoảng 29%. A bằng 0 thì không có mốc hợp lệ để tính; tỷ lệ âm nghĩa là hàng đó dùng nhiều nước hơn A.", "For B, saving = (A water − B water) / A water × 100%. For example, 4.80 L and 3.41 L give about 29%. With A = 0 there is no valid baseline; a negative value means more water than A."] },
    ],
  }],
  manual: [
    {
      id: "manual", src: manual, width: 1200, height: 935,
      title: ["Tưới hàng B trên giao diện: mở van trước, bật bơm sau", "Watering row B in the UI: valve first, then pump"],
      note: ["Ảnh này ghi lại thao tác trong Demo. Màu dòng nước và số liệu là ví dụ mô phỏng.", "This screenshot records Demo operation. Water animation and readings are simulated examples."],
      callouts: [
        { x: 78, y: 4, title: ["1 · Chọn THỦ CÔNG", "1 · Select MANUAL"], description: ["Bấm THỦ CÔNG ở bộ chọn trên góc phải sơ đồ. Kiểm tra lại trạm và bồn nước.", "Select MANUAL at the schematic's top right. Recheck the station and tank."] },
        { x: 29, y: 58, title: ["2 · Bấm van B để mở", "2 · Open valve B"], description: ["Van B nằm ở đầu nhánh giữa. Có thể dùng nút Mở van trong thẻ Hàng B phía dưới sơ đồ.", "Valve B is at the start of the middle branch. You can also use Open valve in the Row B card below the schematic."] },
        { x: 7, y: 77, title: ["3 · Bấm biểu tượng bơm", "3 · Click the pump"], description: ["Khi đã có van mở, bấm bơm để yêu cầu chạy. Đợi dữ liệu mới rồi kiểm tra nhãn BƠM: CHẠY và nước ra.", "After a valve is open, click the pump to request a start. Wait for fresh readings, then check RUNNING and actual water delivery."] },
        { x: 51, y: 62, title: ["4 · Đọc trạng thái nhánh", "4 · Read the branch state"], description: ["Đường xanh cho biết trạng thái tưới được hiển thị. Khi kết thúc, tắt bơm rồi đóng van B; xác nhận lại bằng gói dữ liệu mới.", "The blue path shows the displayed watering state. To finish, stop the pump and close B; verify with fresh telemetry."] },
      ],
    },
    {
      id: "confirm", src: confirm, width: 449, height: 211,
      title: ["Cửa sổ Xác nhận mở van Hàng B", "Confirm opening Row B valve"],
      callouts: [
        { x: 4, y: 27, title: ["Đọc tác động của lệnh", "Read the command effect"], description: ["Nội dung ghi rõ mở van không tự bật bơm. Kiểm tra đúng hàng trước khi xác nhận.", "The message explains that opening the valve does not start the pump. Check the row before confirming."] },
        { x: 82, y: 82, title: ["Xác nhận gửi lệnh / Hủy bỏ", "Confirm command / Cancel"], description: ["Chọn Xác nhận gửi lệnh để gửi hoặc Hủy bỏ để quay lại. Ô Không hỏi lại thay đổi tùy chọn hỏi xác nhận trên trình duyệt.", "Select Confirm command to send or Cancel to return. Don't ask again changes the browser confirmation preference."] },
      ],
    },
  ],
  auto: [{
    id: "auto", src: auto, width: 1232, height: 227,
    title: ["Ba thẻ A / B / C bên dưới sơ đồ giám sát", "The three A / B / C cards below the monitoring schematic"],
    callouts: [
      { x: 2, y: 10, title: ["Hàng A — Hẹn giờ cố định", "Row A — Fixed schedule"], description: ["Dòng dưới tên hàng hiển thị số lần/ngày, các giờ tưới và mục tiêu. Chế độ lịch ghi thể tích hoặc số giây mỗi lần theo cấu hình.", "The subtitle shows daily cycle count, watering times and target. Schedule mode displays volume or seconds per cycle according to settings."] },
      { x: 35, y: 10, title: ["Hàng B — Theo độ ẩm đất", "Row B — Soil moisture"], description: ["Đọc Low/High, Max L, hai cảm biến B-1/B-3 và độ ẩm trung bình. Trạng thái van và nút Mở/Đóng van nằm ở cuối thẻ.", "Read Low/High, maximum liters, B-1/B-3 and average moisture. Valve state and Open/Close controls are at the bottom."] },
      { x: 68, y: 10, title: ["Hàng C — Đa cảm biến (VPD)", "Row C — Multi-sensor (VPD)"], description: ["Đọc ngưỡng cơ sở, mức bù, VPD kích hoạt bù và trung bình C-1/C-3. Bật AUTO ở bộ chọn trên sơ đồ để thiết bị thực hiện logic tự động.", "Read base thresholds, boost, VPD trigger and C-1/C-3 average. Enable AUTO above the schematic to request automatic device operation."] },
    ],
  }],
  settings: [{
    id: "settings", src: settings, width: 1200, height: 435,
    title: ["Ảnh bố cục Cài đặt trước đây — bản hiện tại đặt lịch tưới ở trên, cấu hình kỹ thuật thu gọn bên dưới", "Previous Settings layout — the current version places schedules first and collapses technical settings below"],
    callouts: [
      { x: 3, y: 31, title: ["Lịch & tiêu chí dừng của A", "A schedule & stop criterion"], description: ["Chọn số lần tưới/ngày (1–24) rồi đặt giờ riêng từng lần. Chọn Tiêu chí đóng van theo lịch, rồi đặt thể tích V hoặc thời gian N và giới hạn mở van tối đa.", "Choose daily cycle count (1–24), then set each time. Choose the schedule stop criterion, then set volume V or duration N and maximum valve-open time."] },
      { x: 35, y: 31, title: ["Low / High & nghỉ ngấm của B", "B Low / High & soak"], description: ["Nhập Ngưỡng bật Low, Ngưỡng ngắt High, thể tích tối đa mỗi đợt, khoảng nghỉ giữa hai lần tưới và giới hạn giây.", "Enter Low start, High stop, per-cycle volume limit, soak interval and time limit."] },
      { x: 68, y: 31, title: ["Ngưỡng & bù VPD của C", "C thresholds & VPD boost"], description: ["Phân biệt Bù ngưỡng ẩm (+%) là điểm phần trăm và Hệ số tăng nước là hệ số nhân bổ sung; ví dụ 0,35 nghĩa là tăng 35%.", "Threshold boost (+%) uses percentage points; the volume boost is an additional multiplier, so 0.35 means 35% extra."] },
      { x: 97, y: 6, title: ["Lưu & Gửi thông số", "Save & Send settings"], description: ["Admin bấm nút này sau khi kiểm tra các giá trị. Đồng bộ giờ DS3231 và Mặc định nằm bên trái. Mặc định mới đưa giá trị về giao diện, cần gửi để yêu cầu áp dụng.", "An Admin selects this after reviewing values. Sync DS3231 and Defaults are on its left. Defaults changes the UI fields; sending requests application."] },
    ],
  }],
  calibration: [
    {
      id: "dripper", src: dripper, width: 449, height: 408,
      title: ["Cửa sổ Đầu nhỏ giọt Chậu B-1", "Pot B-1 dripper detail"],
      callouts: [
        { x: 5, y: 27, title: ["Kiểm tra đúng chậu", "Check the pot"], description: ["Đối chiếu tiêu đề và Vị trí để biết đang sửa đầu nhỏ giọt của chậu nào.", "Check the title and Location to identify the dripper being edited."] },
        { x: 5, y: 55, title: ["Nhập định mức L/h", "Enter the L/h rate"], description: ["Nhập số đo bằng dụng cụ đong đã quy đổi sang lít/giờ; không nhập số lít thu được trực tiếp nếu chưa chia theo thời gian.", "Enter the measured rate converted to liters/hour, rather than the collected volume without accounting for time."] },
        { x: 94, y: 58, title: ["Lưu", "Save"], description: ["Bấm Lưu để yêu cầu cập nhật định mức khi có quyền. Việc nhập định mức không đo trực tiếp lưu lượng tức thời của chậu.", "Select Save to request a rate update when permitted. Entering a rate is not a direct measurement of current pot flow."] },
      ],
    },
    {
      id: "drip-grid", src: dripGrid, width: 1183, height: 193,
      title: ["Bảng 12 vòi — mở Cài đặt → Cấu hình kỹ thuật → Calib lưu lượng từng vòi", "12-dripper grid — open Settings → Technical settings → Per-dripper flow calibration"],
      callouts: [
        { x: 3, y: 45, title: ["Đúng hàng, đúng mã chậu", "Correct row and pot code"], description: ["Các ô A-1…C-4 chia thành ba nhóm. Tổng ở góc mỗi nhóm là tổng L/h của bốn chậu.", "Fields A-1…C-4 are grouped by row. The total in each group is the combined L/h of its four pots."] },
        { x: 52, y: 75, title: ["Chỉnh theo phép đo thực tế", "Use measured values"], description: ["Ví dụ 100 mL trong 180 giây tương đương 2 L/h. Sau khi chỉnh bảng, bấm Lưu & Gửi thông số ở đầu khối cài đặt.", "For example, 100 mL in 180 seconds equals 2 L/h. After editing the grid, select Save & Send at the top of the settings panel."] },
      ],
    },
  ],
  logs: [{
    id: "logs", src: logs, width: 1232, height: 1002,
    title: ["Nhật ký & Cảnh báo: đọc sự kiện và lịch sử lệnh", "Logs & Alerts: reading events and command history"],
    callouts: [
      { x: 97, y: 4, title: ["Lọc tin nhắn MQTT thô", "Filter raw MQTT messages"], description: ["Admin ở Live chọn Tất cả topic hoặc /data, /events, /status. Khối trống trong ảnh là trạng thái tại lúc chụp, không phải xác nhận thiết bị chưa từng gửi tin.", "An Admin in Live can select all topics or /data, /events, /status. The empty panel reflects capture time, not proof that the device never sent messages."] },
      { x: 97, y: 21, title: ["Gửi lệnh Xóa lỗi (clear_fault)", "Send Clear fault"], description: ["Chỉ xóa lỗi sau khi xử lý nguyên nhân, rồi đợi dữ liệu mới để xác nhận tình trạng.", "Clear a fault after fixing its cause, then wait for fresh data to verify the state."] },
      { x: 62, y: 36, title: ["Lọc Nhật ký sự kiện tưới", "Filter watering events"], description: ["Chọn Tất cả 3 hàng hoặc A/B/C; đọc loại sự kiện, hàng, thời gian và lý do.", "Choose all rows or A/B/C; read event type, row, time and reason."] },
      { x: 98, y: 42, title: ["Lịch sử lệnh điều khiển", "Command history"], description: ["Đối chiếu lệnh, người thực hiện và trạng thái published_mqtt. Đã phát lệnh chưa chứng minh bơm hoặc van thực tế đã thi hành.", "Compare the command, performer and published_mqtt status. Publication alone does not prove physical execution."] },
    ],
  }],
  data: [{
    id: "csv", src: csv, width: 512, height: 683,
    title: ["Cửa sổ Xuất dữ liệu CSV theo khoảng thời gian", "Export CSV for a time range"],
    note: ["Mã trạm, số bản ghi và ngày giờ trong ảnh là ví dụ lúc chụp. Khi thao tác, chọn đúng trạm của bạn; sim Python hiện dùng sim_stm32_local_01.", "The station ID, record count and times are captured examples. Select your own station; the Python simulator now uses sim_stm32_local_01."],
    callouts: [
      { x: 3, y: 19, title: ["Chọn thiết bị / Trạm tưới", "Select a device / station"], description: ["Kiểm tra lại thiết bị trong chính cửa sổ xuất, kể cả khi đã chọn trạm ở thanh trên.", "Recheck the station inside this dialog, even if it was selected in the toolbar."] },
      { x: 3, y: 39, title: ["Chọn khoảng thời gian", "Choose a time range"], description: ["Dùng Hôm nay, 24 giờ qua, 3 ngày qua, 7 ngày qua, Toàn bộ hoặc nhập Từ ngày & giờ / Đến ngày & giờ.", "Use Today, Last 24 hours, 3 days, 7 days, All, or enter From / To date and time."] },
      { x: 3, y: 48, title: ["Bước 1: Xác thực kiểm tra dữ liệu", "Step 1: Check available data"], description: ["Bấm nút và đọc kết quả, số lượng bản ghi, thời điểm sớm nhất/muộn nhất. Nếu rỗng, kiểm tra lại trạm và thời gian.", "Select the button and read the result, record count and earliest/latest times. If empty, recheck station and range."] },
      { x: 94, y: 94, title: ["Bước 2: Tải file CSV về máy", "Step 2: Download CSV"], description: ["Tải tệp rồi mở để kiểm tra cột thời gian và số liệu. Tên hoặc số lượng bản ghi trong ảnh không phải kết quả hiện tại của bạn.", "Download and open the file to check timestamps and columns. The captured name or record count is not your current result."] },
    ],
  }],
  weather: [
    {
      id: "weather", src: weather, width: 1232, height: 474,
      title: ["Thẻ Thời gian thực & Dự báo thời tiết khu vực", "Real-time clock & regional weather card"],
      callouts: [
        { x: 78, y: 9, title: ["Đổi khu vực / GPS / Làm mới", "Change area / GPS / Refresh"], description: ["Đổi khu vực để chọn địa danh; GPS lấy vị trí khi được cấp quyền; Làm mới tải lại dự báo.", "Change area selects a place; GPS uses location when permitted; Refresh reloads the forecast."] },
        { x: 36, y: 47, title: ["RTC DS3231 (STM32)", "RTC DS3231 (STM32)"], description: ["Đồng bộ ở ô RTC gửi giờ xuống trạm. Giờ trình duyệt ở trên và giờ RTC thiết bị có thể khác nhau.", "Sync in the RTC panel sends time to the station. Browser time above and device RTC time can differ."] },
        { x: 43, y: 24, title: ["Dự báo 4 ngày tới", "Four-day forecast"], description: ["Nhiệt độ, mưa và biểu tượng ở các thẻ ngày là dự báo khu vực; không phải phép đo cảm biến tại chậu.", "Daily temperature, rain and weather icons are regional forecasts, not measurements at the pots."] },
        { x: 3, y: 90, title: ["Không khí tại vườn", "Garden air"], description: ["Dòng riêng dưới thẻ thời tiết hiển thị số đo nhiệt/RH/VPD từ trạm. Đổi địa danh dự báo không thay đổi các số đo này.", "The separate row below the weather panel shows station temperature/RH/VPD. Changing the forecast place does not change those readings."] },
      ],
    },
    {
      id: "summary", src: summary, width: 672, height: 590,
      title: ["Cửa sổ Tóm tắt khi bạn vắng mặt", "Summary after an absence"],
      callouts: [
        { x: 4, y: 23, title: ["Đọc phần báo cáo", "Read the report"], description: ["Xem tổng nước và độ ẩm từ dữ liệu đã nhận. Nội dung phụ thuộc lịch sử khả dụng, cần đối chiếu gói mới để biết tình trạng hiện tại.", "Review water total and moisture from received data. The report depends on available history; compare fresh packets for current status."] },
        { x: 4, y: 60, title: ["Đối chiếu các thẻ trạng thái", "Compare status cards"], description: ["Các thẻ Bơm & Bồn, Không khí, Độ ẩm đất TB và Tổng nước giúp đọc nhanh; số liệu trong ảnh là ví dụ.", "Pump & Tank, Air, Average soil and Total water cards provide a quick review; captured values are examples."] },
        { x: 95, y: 93, title: ["Vào sơ đồ giám sát", "Go to monitoring"], description: ["Bấm nút để đóng bảng tóm tắt và quay về sơ đồ; có thể đóng bằng dấu × ở góc trên.", "Select the button to close the summary and return to the schematic, or use × at the top."] },
      ],
    },
  ],
  troubleshooting: [{
    id: "fault", src: fault, width: 430, height: 126,
    title: ["Cảnh báo ERROR_NO_FLOW được thử trong Demo", "ERROR_NO_FLOW alert tested in Demo"],
    note: ["Đây là cảnh báo mô phỏng trong ảnh, không phải thông báo lỗi hiện tại của trạm thật.", "This is a captured simulated alert, not a current fault report from the physical station."],
    callouts: [
      { x: 3, y: 17, title: ["Đọc mã lỗi & hàng", "Read the fault code & row"], description: ["ERROR_NO_FLOW mô tả hàng B mở van nhưng chưa ghi nhận dòng nước. Kiểm tra bồn, bơm, lọc và đường ống trước khi chạy lại.", "ERROR_NO_FLOW describes B with an open valve but no recorded flow. Inspect tank, pump, filter and tubing before resuming."] },
      { x: 93, y: 73, title: ["Xem Nhật ký / Xóa lỗi trên STM32", "View logs / Clear STM32 fault"], description: ["Xem Nhật ký để đọc sự kiện liên quan. Sau khi xử lý nguyên nhân, Xóa lỗi trên STM32 gửi yêu cầu xóa cờ lỗi; tiếp tục kiểm tra phản hồi mới.", "View logs for related events. After resolving the cause, Clear STM32 fault requests clearing the fault flag; verify fresh feedback."] },
    ],
  }],
};

export const guideScreenshotCount = Object.values(guideScreenshots).reduce((total, items) => total + items.length, 0);
