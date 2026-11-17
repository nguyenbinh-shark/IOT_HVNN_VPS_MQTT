// Each pair is Vietnamese / English. Examples are illustrative, not live settings.
export type GuideText = readonly [string, string];
export interface GuideSection {
  id: string;
  title: GuideText;
  summary: GuideText;
  steps: GuideText[];
  example?: GuideText;
  note?: GuideText;
}

export const guideSections: GuideSection[] = [
  {
    id: "start",
    title: ["Bắt đầu & chọn đúng trạm", "Getting started & selecting a station"],
    summary: ["Đọc trạng thái trước khi vận hành hệ thống thực.", "Check status before operating the physical system."],
    steps: [
      ["Chọn Live trong thanh bên để theo dõi hệ thống thực. Demo là mô phỏng tại trình duyệt; thao tác mô phỏng van, bơm và thông số không gửi xuống thiết bị thật.", "Select Live in the sidebar to monitor the physical system. Demo simulates valves, pump and settings in the browser without sending those control actions to hardware."],
      ["Dùng danh sách trạm ở đầu trang để chọn đúng thiết bị. Đối chiếu cả tên hiển thị và mã ID trước khi gửi lệnh; mọi số liệu trên màn hình giám sát gắn với trạm đang chọn.", "Use the station selector at the top. Check both display name and device ID before sending commands; the monitoring data belongs to the selected station."],
      ["Kiểm tra trạng thái thiết bị, thời điểm gói tin gần nhất, bồn nước, van và bơm. Số liệu cũ vẫn có thể còn trên màn hình khi thiết bị mất mạng.", "Check device status, latest packet time, tank, valves and pump. Old readings can remain on screen after a device disconnects."],
      ["Bấm Đăng nhập khi cần vận hành. Sau đăng nhập, kiểm tra lại chế độ Live, trạm và quyền tài khoản. Bấm Làm mới để yêu cầu tải lại dữ liệu từ máy chủ.", "Sign in to operate the system. Recheck Live mode, station and account role after signing in. Refresh requests updated data from the server."],
      ["Để luyện thao tác trên web, bấm Demo ở thanh bên. Dải Công cụ thử tình huống (Demo) có Giả lập bồn cạn, Làm khô đất (test AUTO), Trời nóng khô (VPD cao) và Giả lập tắc ống. Đây là mô phỏng trong trình duyệt; chương trình sim STM32 qua MQTT là công cụ riêng và hiện dùng ID sim_stm32_local_01.", "To practice in the web interface, select Demo in the sidebar. The Demo tools offer Empty tank, Dry soil (test AUTO), Hot/dry weather (high VPD) and Blocked pipe. This browser simulation is separate from the STM32 MQTT simulator, which now uses sim_stm32_local_01."],
    ],
    example: ["Bạn có hai trạm cùng tên: dùng mã ID để xác định đúng trạm. Đổi tên hiển thị không đổi mã ID hoặc khóa lịch sử của thiết bị.", "If two stations share a name, use their IDs to identify them. Renaming a station does not change its ID or history key."],
  },
  {
    id: "roles",
    title: ["Tài khoản & quyền truy cập", "Accounts & access roles"],
    summary: ["Vì sao một số nút bị khóa hoặc một số tab không xuất hiện?", "Why are some buttons disabled or tabs hidden?"],
    steps: [
      ["Khách (Guest): xem Giám sát & Điều khiển và Hướng dẫn sử dụng; không được gửi lệnh. Đăng ký mới tạo tài khoản Guest, cần Admin cấp quyền vận hành.", "Guest: view monitoring and the user guide without sending commands. New registrations receive Guest access; an Admin must grant operating access."],
      ["Vận hành (User): điều khiển van, bơm, AUTO/THỦ CÔNG, E-STOP, xóa lỗi và đồng bộ RTC; xem nhật ký và thông số nhưng không sửa cấu hình điều khiển STM32.", "Operator (User): control valves, pump, AUTO/MANUAL, E-STOP, clear faults and sync RTC; view logs and settings without changing STM32 control parameters."],
      ["Quản trị (Admin): có quyền vận hành, chỉnh và gửi thông số, quản lý tài khoản. Tin nhắn MQTT thô của thiết bị chỉ hiện cho Admin trong Live.", "Admin: operate the system, edit and send settings, and manage accounts. Raw device MQTT messages are visible only to Admins in Live mode."],
      ["Trong Demo, chọn Quyền Demo để thử giao diện từng vai trò. Đổi quyền Demo chỉ đổi vai trò mô phỏng, không cấp quyền cho tài khoản Live.", "In Demo, use Demo Role to explore each role. This changes only the simulated role and does not grant Live account permissions."],
    ],
  },
  {
    id: "monitor",
    title: ["Đọc sơ đồ, cảm biến & biểu đồ", "Reading the schematic, sensors & charts"],
    summary: ["Hiểu số liệu của 12 chậu và sự khác nhau giữa trạng thái với phép đo.", "Understand the 12 pots and distinguish reported states from measurements."],
    steps: [
      ["Sơ đồ có bồn, bơm và ba nhánh A/B/C, mỗi nhánh bốn chậu. A-1 là chậu 1 hàng A. Bốn cảm biến đất đặt tại B-1, B-3, C-1, C-3; không có phép đo độ ẩm đất riêng cho cả 12 chậu.", "The schematic shows the tank, pump and three branches A/B/C, each with four pots. A-1 means pot 1 in row A. Soil sensors are at B-1, B-3, C-1 and C-3; soil moisture is not individually measured at all 12 pots."],
      ["Bấm biểu tượng cảm biến đất hoặc không khí để xem chi tiết, vị trí và ngưỡng. Độ ẩm đất trung bình hàng B/C lấy từ hai cảm biến tương ứng; nhiệt độ và RH là số đo không khí tại vườn.", "Click a soil or air sensor for details, location and thresholds. Row B/C average soil moisture uses the corresponding sensor pair; temperature and RH describe garden air."],
      ["Bấm đầu nhỏ giọt để xem định mức L/h của chậu; bấm vị trí lưu lượng của hàng để xem tổng định mức và nước tích lũy. Định mức nhập tay là thông số tính toán, không phải cảm biến đo độc lập ở từng chậu.", "Click a dripper for its configured L/h rate, or the row flow position for total configured rate and accumulated water. A manually entered rate is a calculation parameter, not a separate flow sensor at each pot."],
      ["Đọc biểu đồ cùng đơn vị và trục thời gian. Biểu đồ tổng nước so sánh ba hàng A/B/C trên cùng thang đo; độ dốc lớn hơn biểu thị nước tích lũy tăng nhanh hơn trong khoảng đang xem.", "Read charts with their units and time axis. The water chart compares A/B/C on one scale; a steeper line indicates faster accumulation over the displayed interval."],
      ["Dấu — hoặc Chưa có dữ liệu nghĩa là thiếu số đo, không phải bằng 0. Hình bơm quay hoặc van đổi màu phản ánh trạng thái phần mềm nhận được; cần đối chiếu lưu lượng và quan sát thực tế khi kiểm tra vận hành.", "A dash or No data means a missing reading, not zero. Pump animation and valve colors represent received software states; compare flow readings and physical observations when checking operation."],
    ],
  },
  {
    id: "manual",
    title: ["Tưới thủ công & dừng khẩn cấp", "Manual watering & emergency stop"],
    summary: ["Trình tự mở van, bật bơm, dừng tưới và kiểm tra phản hồi.", "Open valves, start the pump, stop watering and verify feedback."],
    steps: [
      ["Đăng nhập quyền User hoặc Admin, chọn đúng trạm Live, kiểm tra bồn còn nước rồi chuyển sang THỦ CÔNG. Giao diện chặn thao tác van/bơm thủ công khi đang AUTO.", "Sign in as User or Admin, select the correct Live station, check water availability and switch to MANUAL. Manual valve/pump actions are blocked while AUTO is active."],
      ["Bấm van trên sơ đồ hoặc nút Mở van trong thẻ của hàng cần tưới; đọc cửa sổ Xác nhận mở van và bấm Xác nhận gửi lệnh nếu có. Sau đó bấm biểu tượng bơm đang ghi BƠM: DỪNG để yêu cầu chạy. Giao diện yêu cầu có ít nhất một van mở trước khi cho bật bơm.", "Click the required schematic valve or Open valve in its row card; read the confirmation and select Confirm command when prompted. Then click the pump showing STOPPED to request a start. The interface requires at least one open valve first."],
      ["Đợi gói dữ liệu mới, theo dõi trạng thái bơm/van và lượng nước. Nếu lệnh chưa phản ánh lên thiết bị, xem thời điểm nhận dữ liệu và lịch sử lệnh trước khi thử lại.", "Wait for fresh telemetry and watch pump/valve states and water volume. If a command is not reflected on the device, check packet time and command history before retrying."],
      ["Khi kết thúc, bấm bơm đang ghi BƠM: CHẠY để yêu cầu dừng, rồi bấm van hoặc nút Đóng van của hàng. Lệnh tắt bơm riêng giữ nguyên các van; cần kiểm tra cả bơm lẫn van sau khi dừng. Biểu tượng đặt lại cạnh số L hoặc Đặt lại ở Tổng nước tưới chỉ đặt lại bộ đếm đã chọn.", "To finish, click the pump showing RUNNING to request a stop, then the valve or Close valve in the row card. Pump off alone leaves valves unchanged; verify both. Reset beside the L counter or Reset in Total water only resets the chosen counter."],
      ["Khi cần dừng toàn bộ, bấm Dừng khẩn cấp (E-STOP) và xác nhận để gửi lệnh ngắt bơm, đóng ba van. Đây là lệnh qua mạng; khi có sự cố tại vườn, dùng ngắt nguồn vật lý tại chỗ theo quy trình vận hành.", "To stop everything, select E-STOP and confirm the command to stop the pump and close all three valves. This is a network command; for a physical emergency, use the local power disconnect according to the operating procedure."],
    ],
    example: ["Chỉ tưới hàng B: THỦ CÔNG → mở van B → bật bơm → kiểm tra dữ liệu mới và nước ra → tắt bơm → đóng van B.", "Water row B only: MANUAL → open B → start pump → verify fresh readings and water delivery → stop pump → close B."],
  },
  {
    id: "auto",
    title: ["AUTO: ba cách tưới A / B / C", "AUTO: three watering strategies A / B / C"],
    summary: ["Lịch cố định, phản hồi độ ẩm đất và bù nhu cầu bốc hơi.", "Fixed schedule, soil moisture feedback and VPD compensation."],
    steps: [
      ["Hàng A — Hẹn giờ: chọn 1–24 lần tưới/ngày và đặt giờ riêng từng lần theo đồng hồ RTC của thiết bị. Chọn dừng theo thể tích mỗi đợt (L) hoặc thời lượng (giây), kèm giới hạn thời gian tối đa. Lịch chạy khi ở AUTO; thiết bị cần firmware hỗ trợ nhiều mốc giờ.", "Row A — Schedule: choose 1–24 daily cycles and set each time using the device RTC. Choose a per-cycle volume target (L) or duration (seconds), with a maximum time limit. Schedules run in AUTO and require firmware supporting multiple slots."],
      ["Hàng B — Độ ẩm đất: khi độ ẩm trung bình B-1/B-3 thấp hơn Low và hàng đủ điều kiện, hệ thống bắt đầu tưới. Dừng khi đạt High, đủ thể tích đợt hoặc chạm giới hạn thời gian; sau đó nghỉ ngấm trước khi đánh giá đợt mới.", "Row B — Soil moisture: watering starts when average B-1/B-3 moisture is below Low and the row is eligible. It stops on High, cycle volume or time limit, then waits through the soak interval before another cycle."],
      ["Hàng C — Đa cảm biến: dùng độ ẩm trung bình C-1/C-3 và VPD tính từ nhiệt độ/RH tại vườn. Khi VPD đạt ngưỡng nóng khô, cộng mức bù vào ngưỡng độ ẩm và tăng thể tích theo hệ số đã đặt.", "Row C — Multi-sensor: uses average C-1/C-3 moisture and VPD calculated from local temperature/RH. When VPD reaches the hot/dry threshold, the configured boost is added to moisture thresholds and cycle volume is multiplied accordingly."],
      ["Trước khi bật AUTO, kiểm tra giờ RTC, cấu hình, cảm biến, nước bồn và lỗi đang có. Sau khi chuyển chế độ, theo dõi dữ liệu mới và nhật ký để biết hàng nào thực sự bắt đầu hoặc kết thúc tưới.", "Before enabling AUTO, check RTC time, settings, sensors, tank and active faults. After switching, use fresh telemetry and events to see which row actually starts or finishes watering."],
    ],
    example: ["Minh họa B: Low 35%, High 55%, tối đa 2 L/đợt, nghỉ 1.800 giây. Độ ẩm 32% có thể kích hoạt tưới; nếu đủ 2 L trước khi đạt 55% thì vẫn dừng và nghỉ 30 phút. Minh họa C: ngưỡng 38/58% cộng 8 điểm thành 46/66%; thể tích 2 L × (1 + 0,35) = 2,7 L khi VPD đạt ngưỡng bù.", "Example B: Low 35%, High 55%, 2 L/cycle, soak 1,800 s. At 32%, watering can start; reaching 2 L before 55% still stops the cycle for a 30-minute soak. Example C: 38/58% plus 8 percentage points becomes 46/66%; 2 L × (1 + 0.35) = 2.7 L when the VPD boost applies."],
    note: ["Các con số là ví dụ giải thích logic, không phải bộ thông số khuyến nghị cho mọi loại đất hoặc cây. Hành vi Live còn phụ thuộc firmware đang nạp và phản hồi từ thiết bị.", "These numbers illustrate the logic, not universal crop or soil settings. Live behavior also depends on installed firmware and device feedback."],
  },
  {
    id: "settings",
    title: ["Cài đặt thông số & đồng bộ giờ", "Settings & clock synchronization"],
    summary: ["Phân biệt chỉnh trên giao diện, gửi cấu hình và thiết bị áp dụng.", "Distinguish editing, sending settings and device application."],
    steps: [
      ["Mở Cài đặt bằng tài khoản User/Admin. Admin mới được sửa thông số STM32. Kiểm tra trạm trước khi chỉnh lịch A, ngưỡng B/C, thể tích, thời gian tối đa và nghỉ thấm.", "Open Settings as User/Admin. Only Admin can edit STM32 parameters. Check the station before editing A schedules, B/C thresholds, volumes, maximum times and soak intervals."],
      ["Giữ Low nhỏ hơn High trong khoảng độ ẩm 0–100%. Kiểm tra đơn vị từng ô: L là thể tích, giây là thời gian, kPa là VPD. Mức bù ngưỡng là điểm phần trăm; hệ số tăng nước 0,35 tương ứng tăng 35%.", "Keep Low below High within 0–100% moisture. Check each unit: L for volume, seconds for time, kPa for VPD. A threshold boost uses percentage points; a volume boost of 0.35 means 35% extra."],
      ["Bấm Lưu & Gửi thông số sau khi kiểm tra. Chỉnh ô hoặc bấm Mặc định mới thay đổi bộ giá trị trên giao diện; cần gửi để yêu cầu áp dụng. Thông báo gửi thành công không tự chứng minh thiết bị đã nhận hoặc lưu bền vững.", "Select Save & Send after reviewing. Editing fields or choosing Defaults changes the UI values; sending is required to request application. A successful send does not itself prove the device received or persistently saved the settings."],
      ["Bấm Đồng bộ giờ DS3231 để gửi thời gian xuống thiết bị, sau đó đối chiếu RTC nhận về. Đồng hồ ở thanh bên là giờ trình duyệt; lịch hàng A dựa trên RTC thiết bị. Kiểm tra giờ máy và múi giờ trước khi đồng bộ.", "Use Sync DS3231 to send time to the device, then compare the returned RTC time. The sidebar clock is browser time; row A follows the device RTC. Check your computer clock and timezone before syncing."],
      ["Tùy chọn Hỏi xác nhận trước khi bật/tắt Van & Bơm kiểm soát cửa sổ xác nhận trên trình duyệt. Đổi tên thiết bị giúp nhận diện trạm; không thay thế mã ID. Quản lý tài khoản dùng để cấp đúng vai trò cho người vận hành.", "The confirmation option controls valve/pump prompts in the browser. Device display names help identify stations without replacing their IDs. Account management assigns the appropriate operating role."],
    ],
  },
  {
    id: "calibration",
    title: ["Định mức nhỏ giọt, phao & hiệu chuẩn", "Drip rates, float switch & calibration"],
    summary: ["Nhập đúng số đo thực tế và hiểu giới hạn của lượng nước hiển thị.", "Enter measured values and understand displayed water estimates."],
    steps: [
      ["Đo từng đầu nhỏ giọt bằng dụng cụ đong trong một khoảng thời gian xác định. Trong Cài đặt, nhập L/h tại đúng mã chậu A-1…C-4 rồi Lưu & Gửi thông số. Có thể mở chi tiết đầu nhỏ giọt trên sơ đồ để xem hoặc chỉnh khi có quyền.", "Measure each dripper with a graduated container over a known time. In Settings, enter L/h for the correct pot A-1…C-4, then Save & Send. The schematic dripper detail also allows viewing or editing when permitted."],
      ["Quy đổi: L/h = số lít thu được × 3.600 / số giây đo. Tổng định mức một hàng là tổng bốn chậu; chia 60 để đổi từ L/h sang L/phút.", "Convert with L/h = collected liters × 3,600 / measurement seconds. A row rate is the sum of its four pots; divide by 60 to convert L/h to L/min."],
      ["Phao bồn báo còn nước/cạn. Mục Mức logic khi bồn cạn phải khớp cách đấu thực tế (LOW hoặc HIGH); thử trạng thái phao trước khi vận hành, không đảo mức chỉ để làm mất cảnh báo.", "The float switch reports tank water availability. Its empty-state logic (LOW or HIGH) must match physical wiring; verify the float before operation rather than reversing polarity to hide an alert."],
      ["Trễ kiểm tra mất dòng cho phép chờ lúc bơm mới mồi trước khi kiểm tra lỗi không có dòng. Đây là thời gian chờ kiểm tra, không phải thời lượng tưới hoặc thời gian nghỉ ngấm.", "No-flow delay allows an initial priming interval before the no-flow check. It is a detection delay, not watering duration or soak time."],
      ["ADC Khô/Ướt trong chi tiết cảm biến đất là hai mốc quy đổi tín hiệu thành %. Phần trăm này phụ thuộc hiệu chuẩn, loại đất và vị trí cắm. Lượng nước hiển thị phụ thuộc nguồn số liệu/thuật toán trên firmware; cần so với lượng đong thực tế để đánh giá độ chính xác.", "Dry/Wet ADC values in soil sensor details are conversion endpoints for the displayed percentage. That percentage depends on calibration, soil and placement. Displayed water volume depends on firmware data/calculation sources; compare it with measured water to assess accuracy."],
    ],
    example: ["Đong 100 mL trong 180 giây: 0,1 × 3.600 / 180 = 2 L/h. Bốn chậu cùng 2 L/h tạo tổng định mức 8 L/h ≈ 0,133 L/phút; chạy 15 phút tương ứng khoảng 2 L nếu lưu lượng ổn định.", "Collecting 100 mL in 180 seconds gives 0.1 × 3,600 / 180 = 2 L/h. Four pots at 2 L/h total 8 L/h ≈ 0.133 L/min; 15 minutes corresponds to about 2 L at a steady rate."],
  },
  {
    id: "logs",
    title: ["Nhật ký, lệnh & cảnh báo", "Logs, commands & alerts"],
    summary: ["Tìm nguyên nhân tưới/dừng và xác định lệnh đã đến đâu.", "Find watering/stop reasons and follow command progress."],
    steps: [
      ["Mở Nhật ký & Cảnh báo bằng User/Admin. Lọc sự kiện theo hàng để xem thời điểm bắt đầu/dừng, nguyên nhân và số lít được ghi trong sự kiện. Xem cả nội dung lý do khi cần phân biệt đạt thể tích với giới hạn thời gian.", "Open Logs & Alerts as User/Admin. Filter events by row to inspect start/stop time, reason and recorded liters. Read the reason text to distinguish volume completion from time limits."],
      ["Lịch sử lệnh ghi hành động, người thực hiện, thời gian và trạng thái. published_mqtt nghĩa là máy chủ đã phát lệnh; queued_offline nghĩa là lệnh được ghi nhận khi chưa phát được. Cả hai không chứng minh van/bơm thực tế đã đổi trạng thái.", "Command history records action, performer, time and status. published_mqtt means the server published the command; queued_offline means it was recorded without successful publication. Neither proves the physical valve/pump changed state."],
      ["Trong Live, Admin xem Tin nhắn MQTT thiết bị gửi lên và lọc /data, /events, /status. Kiểm tra thời gian nhận, topic và payload khi cần chẩn đoán. Tin nhắn thô có thể chứa dữ liệu chưa phân tích được nên không đồng nghĩa đã tạo bản ghi cảm biến hợp lệ.", "In Live, Admins can view raw device MQTT messages and filter /data, /events or /status. Check receive time, topic and payload for diagnosis. Raw messages may contain unparseable data and do not necessarily produce valid sensor records."],
      ["Xử lý nguyên nhân phần cứng trước khi bấm Xóa lỗi. Sau đó theo dõi gói tin và sự kiện mới để xác nhận lỗi đã hết. Xóa cảnh báo không tự sửa bơm, van hoặc cảm biến.", "Resolve the physical cause before selecting Clear fault. Then verify fresh packets and events. Clearing an alert does not repair a pump, valve or sensor."],
    ],
  },
  {
    id: "data",
    title: ["Xuất CSV & sao lưu dữ liệu", "CSV export & data backup"],
    summary: ["Chọn trạm, khoảng thời gian và kiểm tra tệp sau khi tải.", "Choose a station, time range and verify the downloaded file."],
    steps: [
      ["Trong Giám sát & Điều khiển, bấm Xuất file CSV. Chọn lại trạm trong cửa sổ xuất; chọn Hôm nay, 24 giờ qua, 3 ngày, 7 ngày, Toàn bộ hoặc nhập thời gian bắt đầu/kết thúc.", "In Monitor & Control, choose Export CSV. Confirm the station in the export dialog; choose Today, Last 24 hours, 3 days, 7 days, All, or enter start/end times."],
      ["Dùng nút Bước 1 để kiểm tra dữ liệu trong khoảng đã chọn, sau đó Bước 2 để tải CSV. Nếu không có bản ghi, kiểm tra đúng trạm và thời gian; không diễn giải tệp trống thành thiết bị không tưới.", "Use Step 1 to check records in the selected range, then Step 2 to download CSV. If there are no records, verify station and range; an empty file does not prove that watering did not occur."],
      ["Mở CSV bằng Excel hoặc công cụ phân tích; kiểm tra cột thời gian, nhiệt độ, RH, VPD, độ ẩm đất, bơm, van, nước và sóng. Dữ liệu xuất là dữ liệu máy chủ có trong khoảng chọn, không tự khôi phục những gói thiết bị chưa gửi lên.", "Open the CSV in Excel or an analysis tool; check time, temperature, RH, VPD, soil, pump, valve, water and signal columns. Export includes available server records and cannot reconstruct packets never received."],
      ["Trong Cài đặt, phần sao lưu có nút Sao lưu dữ liệu hôm nay ngay, Làm mới danh sách và Tải về. Kiểm tra tệp tạo được, tên trạm và khoảng dữ liệu. Liên kết Mở thư mục Drive chỉ mở thư mục; cần kiểm tra tệp trên Drive để xác nhận bản sao đã lên đó.", "The Settings backup panel offers Backup today now, Refresh list and Download. Verify the generated file, station and data range. Open Drive folder only opens the folder; inspect the file there to confirm it was uploaded."],
    ],
    note: ["Demo mô phỏng điều khiển tại chỗ; chức năng CSV/sao lưu vẫn cần dữ liệu và dịch vụ máy chủ phù hợp. Không coi bản sao CSV là bản khôi phục toàn bộ hệ thống.", "Demo simulates control locally; CSV/backup features still require suitable server data and services. A CSV copy is not a complete system recovery backup."],
  },
  {
    id: "weather",
    title: ["Thời tiết, tóm tắt & tùy chọn giao diện", "Weather, summary & display options"],
    summary: ["Phân biệt dự báo khu vực với cảm biến đo ngay tại vườn.", "Distinguish regional forecasts from measurements in the garden."],
    steps: [
      ["Bấm ô thời gian/thời tiết trên thanh bên hoặc đến thẻ dự báo trong Giám sát. Tìm địa danh hoặc dùng GPS và cho phép định vị; kiểm tra đúng khu vực trước khi đọc dự báo.", "Click the sidebar time/weather card or find the forecast in monitoring. Search a place or use GPS with location permission; check the selected region."],
      ["Nhiệt độ, mưa và dự báo khu vực lấy từ dịch vụ thời tiết. Số đo cảm biến không khí tại vườn là nguồn riêng; thay đổi vị trí dự báo không đổi vị trí thiết bị hay trực tiếp đổi đầu vào VPD của hàng C.", "Regional temperature, rain and forecasts come from a weather service. Garden air sensors are a separate source; changing the forecast location does not move the device or directly change row C VPD inputs."],
      ["Tóm tắt nhanh giúp xem các thông tin vận hành đang có. Nó cũng có thể tự mở khi quay lại sau thời gian vắng mặt; đối chiếu dữ liệu mới nếu cần kết luận về tình trạng hiện tại.", "Quick Summary reviews available operating information. It may also open when you return after an absence; compare fresh readings before judging current status."],
      ["Nút Sáng/Tối đổi giao diện; VI/EN đổi ngôn ngữ các phần được hỗ trợ, gồm hướng dẫn này. Lựa chọn giao diện được lưu trên trình duyệt đang dùng; tab và vị trí cuộn được nhớ trong phiên của thẻ trình duyệt.", "Light/Dark changes appearance; VI/EN switches supported interface text, including this guide. Display preferences are saved in the current browser; selected tab and scroll position are remembered for the browser tab session."],
    ],
  },
  {
    id: "troubleshooting",
    title: ["Tình huống thường gặp & cách xử lý", "Common issues & what to check"],
    summary: ["Kiểm tra theo triệu chứng và xác nhận lại bằng dữ liệu mới.", "Check the symptom and verify the result using fresh data."],
    steps: [
      ["Không bấm được van/bơm: kiểm tra quyền tài khoản, chế độ THỦ CÔNG, trạng thái bận và bồn nước. Muốn bật bơm cần mở ít nhất một van trước.", "Valve/pump buttons unavailable: check account role, MANUAL mode, busy state and tank. Open at least one valve before starting the pump."],
      ["Đã nối Backend nhưng thiết bị Offline: WebSocket là kết nối trình duyệt ↔ máy chủ. Kiểm tra thời điểm gói tin thiết bị, nguồn trạm, SIM/4G và kết nối MQTT; làm mới trang không tự nối lại modem của trạm.", "Backend connected but device Offline: WebSocket connects browser ↔ server. Check device packet time, station power, SIM/4G and MQTT; refreshing the page does not reconnect the station modem."],
      ["AUTO chưa tưới: kiểm tra giờ RTC/lịch A; độ ẩm đã dưới Low chưa; B/C có đang nghỉ ngấm hoặc bị khóa lỗi không; bồn và cảm biến có hợp lệ không. AUTO không có nghĩa là cả ba hàng luôn mở cùng lúc.", "AUTO not watering: check RTC/A schedule, whether moisture is below Low, whether B/C are soaking or fault-locked, and whether tank/sensor readings are valid. AUTO does not mean all three rows stay open together."],
      ["Bồn cạn (tank_empty): bổ sung nước, kiểm tra phao và mức logic. Không có dòng (ERROR_NO_FLOW): kiểm tra nước, bơm, lọc và tắc đường ống. Van đóng còn dòng (ERROR_VALVE_LEAK): kiểm tra rò rỉ/kẹt van và số đo dòng.", "tank_empty: refill and check float/polarity. ERROR_NO_FLOW: check water, pump, filter and blocked tubing. ERROR_VALVE_LEAK: check leaks, stuck valves and flow readings."],
      ["Quá thời gian (max_time): so giới hạn giây với định mức và thể tích mục tiêu; kiểm tra nước ra trước khi tăng giới hạn. Cảm biến bất thường (sensor_fault): kiểm tra dây, vị trí và hiệu chuẩn. Sau xử lý, xóa lỗi rồi kiểm tra dữ liệu mới.", "max_time: compare time limit with rate and volume target; inspect water delivery before increasing the limit. sensor_fault: check wiring, placement and calibration. Clear faults after resolving the cause and verify new data."],
    ],
    example: ["Một hàng có tổng định mức 8 L/h cần khoảng 900 giây để cấp 2 L. Nếu đặt tối đa 300 giây, giới hạn thời gian sẽ đến trước mục tiêu thể tích khi lưu lượng thực tương đương định mức.", "At 8 L/h, a row needs about 900 seconds for 2 L. With a 300-second limit, the time limit arrives before the target if actual flow matches that rate."],
  },
];

export const guideGlossary: { term: string; meaning: GuideText }[] = [
  { term: "AUTO / MANUAL", meaning: ["Tự động theo thuật toán / thủ công do người vận hành gửi lệnh. Đây là chế độ điều khiển, không phải trạng thái kết nối.", "Algorithm-driven automatic operation / operator commands. These are control modes, not connection states."] },
  { term: "Live / Demo", meaning: ["Live làm việc với máy chủ và thiết bị thực; Demo mô phỏng điều khiển trong trình duyệt.", "Live works with the server and physical device; Demo simulates control in the browser."] },
  { term: "VPD (Vapor Pressure Deficit) · kPa", meaning: ["Độ thiếu hụt áp suất hơi nước: chênh lệch giữa áp suất hơi bão hòa và áp suất hơi thực tế, tính từ nhiệt độ và RH. VPD lớn biểu thị không khí có xu hướng nhận thêm hơi nước mạnh hơn; không phải số lít nước cây đã mất.", "Vapor pressure deficit: saturation vapor pressure minus actual vapor pressure, calculated from temperature and RH. Higher VPD indicates greater atmospheric drying demand, not measured liters lost by a plant."] },
  { term: "RH (Relative Humidity) · %", meaning: ["Độ ẩm tương đối của không khí so với mức bão hòa tại nhiệt độ hiện tại. Khác với độ ẩm đất.", "Air relative humidity compared with saturation at the current temperature. It differs from soil moisture."] },
  { term: "Soil moisture · Độ ẩm đất · %", meaning: ["Giá trị quy đổi từ cảm biến đất theo các mốc hiệu chuẩn. Không mặc nhiên là phần trăm thể tích nước tuyệt đối trong đất.", "A soil sensor reading scaled using calibration endpoints. It is not automatically absolute volumetric soil water content."] },
  { term: "Low / High · Ngưỡng bật / ngắt", meaning: ["Low là ngưỡng thấp để bắt đầu tưới; High là ngưỡng cao để dừng theo độ ẩm. Các giới hạn thể tích/thời gian vẫn có thể dừng đợt trước khi đạt High.", "Low starts watering on dry soil; High stops it on moisture. Volume/time limits can stop a cycle before High is reached."] },
  { term: "Hysteresis · Dải trễ", meaning: ["Khoảng cách giữa ngưỡng bật và ngắt giúp tránh đóng/mở liên tục quanh một giá trị. Ví dụ Low 35%, High 55% có dải 20 điểm phần trăm.", "The gap between start and stop thresholds prevents rapid switching near one value. Low 35%, High 55% gives a 20-percentage-point band."] },
  { term: "Soak / Soaking · Nghỉ ngấm", meaning: ["Khoảng nghỉ sau một đợt tưới để nước phân bố trong đất trước khi cho đánh giá tưới tiếp. 1.800 giây = 30 phút.", "A pause after a watering cycle to let water spread through the soil before another cycle is evaluated. 1,800 seconds = 30 minutes."] },
  { term: "Target volume · L", meaning: ["Thể tích mục tiêu/giới hạn cho một đợt của hàng. Khác với tổng nước tích lũy trong ngày.", "A row's per-cycle target/limit volume, distinct from the daily accumulated total."] },
  { term: "Flow rate · L/h, L/min", meaning: ["Lưu lượng là thể tích mỗi đơn vị thời gian. 60 L/h = 1 L/phút. Thể tích (L) = lưu lượng (L/phút) × thời gian (phút) nếu dòng ổn định.", "Flow rate is volume per unit time. 60 L/h = 1 L/min. Volume (L) = flow (L/min) × time (min) for steady flow."] },
  { term: "Drip rate · Định mức nhỏ giọt", meaning: ["Lưu lượng nhập cho từng đầu nhỏ giọt, thường tính bằng L/h. Là thông số ước tính theo phép đo hiệu chuẩn, không chứng minh chậu đang nhận đúng lượng đó.", "A configured rate per dripper, usually L/h. It is an estimate based on calibration and does not prove current delivery to that pot."] },
  { term: "VPD boost · Bù ngưỡng / tăng nước", meaning: ["Bù ngưỡng +8 từ 38% thành 46% là tăng 8 điểm phần trăm. Hệ số tăng nước 0,35 nghĩa là nhân thể tích cơ sở với 1,35.", "A +8 boost changes 38% to 46%, an increase of 8 percentage points. A volume boost of 0.35 multiplies the base volume by 1.35."] },
  { term: "ADC · Analog-to-Digital Converter", meaning: ["Bộ chuyển tín hiệu điện áp tương tự thành số. ADC 12 bit có mã 0–4.095; hai mốc Khô/Ướt giúp đổi số đọc thành độ ẩm tương đối đã hiệu chuẩn.", "Converts an analog voltage to a number. A 12-bit ADC has codes 0–4,095; Dry/Wet endpoints map readings to a calibrated relative moisture value."] },
  { term: "Calibration · Hiệu chuẩn", meaning: ["Đối chiếu thiết bị với giá trị tham chiếu đã biết để xác lập hệ số hoặc mốc quy đổi. Cần kiểm tra lại sau thay cảm biến hoặc thay điều kiện đo.", "Comparing a device against known reference values to establish scaling or conversion endpoints. Recheck after sensor or measurement-condition changes."] },
  { term: "RTC / DS3231", meaning: ["Đồng hồ thời gian thực của thiết bị / module đồng hồ. Dùng giữ giờ cho lịch tưới; khác đồng hồ hiển thị của trình duyệt.", "Device real-time clock / clock module. Keeps schedule time and differs from the browser display clock."] },
  { term: "STM32 / Firmware", meaning: ["Vi điều khiển tại trạm / chương trình nạp trên vi điều khiển. Firmware đọc cảm biến và thực hiện logic điều khiển tại thiết bị.", "The station microcontroller / its installed program. Firmware reads sensors and executes device control logic."] },
  { term: "Flash / NVS", meaning: ["Bộ nhớ hoặc cơ chế lưu dữ liệu không mất khi ngắt nguồn. Việc lưu và khôi phục cấu hình phải được firmware hỗ trợ và kiểm tra.", "Non-volatile memory or storage mechanism. Persistent configuration save/restore requires firmware support and verification."] },
  { term: "Phao / LOW / HIGH", meaning: ["Phao là công tắc báo mức nước. LOW/HIGH là mức logic điện, không phải ngưỡng Low/High độ ẩm đất; phải chọn đúng cực tính khi đấu dây.", "The float is a water-level switch. LOW/HIGH are electrical logic levels, distinct from soil Low/High thresholds; polarity must match wiring."] },
  { term: "No-flow delay", meaning: ["Thời gian chờ trước khi kiểm tra mất dòng lúc bắt đầu chạy. Khác với thời gian mở van tối đa và nghỉ ngấm.", "A startup delay before checking for no flow, distinct from maximum valve-open time and soak interval."] },
  { term: "E-STOP · Emergency stop", meaning: ["Lệnh yêu cầu dừng khẩn cấp. Trên web, lệnh đi qua mạng nên có thể chậm hoặc không tới khi mất kết nối; cần phân biệt với ngắt nguồn vật lý tại chỗ.", "An emergency stop request. A web command travels over the network and may be delayed or fail during disconnection; distinguish it from a physical local power disconnect."] },
  { term: "MQTT / Broker / EMQX", meaning: ["Giao thức gửi/nhận theo kênh / máy chủ trung gian chuyển tin / một nền tảng broker. Trạm và backend trao đổi tin qua broker.", "Publish/subscribe messaging protocol / message relay server / a broker platform. The station and backend exchange messages through the broker."] },
  { term: "Topic / Payload / JSON", meaning: ["Topic là tên kênh, ví dụ đuôi /data; payload là nội dung tin; JSON là dạng dữ liệu văn bản có cấu trúc. Có tin thô chưa chắc có dữ liệu hợp lệ.", "Topic is a channel name, such as one ending /data; payload is its content; JSON is a structured text format. Raw message receipt does not guarantee valid parsed data."] },
  { term: "Telemetry / Timestamp / seq", meaning: ["Dữ liệu đo/trạng thái thiết bị gửi lên / dấu thời gian / số thứ tự gói. Phân biệt thời gian ghi tại trạm và thời gian máy chủ nhận khi kiểm tra độ mới dữ liệu.", "Device measurements/states / time marker / packet sequence number. Distinguish station recording time from server receive time when assessing freshness."] },
  { term: "ACK / published_mqtt / queued_offline", meaning: ["ACK là phản hồi xác nhận; published_mqtt là đã phát lên MQTT; queued_offline là ghi nhận khi chưa phát được. Không suy ra thiết bị đã thi hành từ trạng thái phát lệnh; cần phản hồi và dữ liệu mới.", "ACK is an acknowledgment; published_mqtt means published to MQTT; queued_offline means recorded without successful publication. Verify feedback and fresh data rather than inferring execution from publication."] },
  { term: "Backend / API / WebSocket", meaning: ["Máy chủ xử lý và lưu dữ liệu / giao diện để web gọi dịch vụ / kênh cập nhật liên tục trình duyệt ↔ máy chủ. WebSocket đã nối không xác nhận thiết bị đang trực tuyến.", "Data processing/storage server / service interface / continuous browser ↔ server update channel. A connected WebSocket does not confirm an online device."] },
  { term: "RSSI / dBm / LTE (4G)", meaning: ["Cường độ tín hiệu thu / đơn vị mức công suất / mạng di động. Với cùng kiểu phép đo, -65 dBm mạnh hơn -90 dBm; sóng mạnh vẫn chưa đủ để kết luận MQTT đang hoạt động.", "Received signal strength / power-level unit / mobile network. For the same measurement type, -65 dBm is stronger than -90 dBm; strong signal alone does not prove MQTT connectivity."] },
  { term: "TLS", meaning: ["Giao thức bảo vệ kết nối truyền dữ liệu bằng mã hóa và xác thực theo cấu hình. Không đồng nghĩa toàn bộ thiết bị hoặc dữ liệu lưu trữ đã được bảo vệ.", "A protocol providing encrypted transport and authentication as configured. It does not imply all devices or stored data are protected."] },
  { term: "CSV / Backup / Google Drive", meaning: ["Tệp bảng văn bản phân cách cột / bản sao dữ liệu / nơi lưu tệp đám mây. Xuất CSV, tạo bản sao trên máy chủ và tải lên Drive là các bước khác nhau.", "Delimited text table / data copy / cloud file storage. CSV export, creating a server backup and uploading it to Drive are separate steps."] },
];
