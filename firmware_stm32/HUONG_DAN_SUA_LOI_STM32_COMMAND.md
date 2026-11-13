# Hướng dẫn sửa lỗi STM32 không phản hồi Command & không xuất áp ra chân Relay

Tài liệu này tổng hợp **nguyên nhân cốt lõi** và **toàn bộ các bước chỉnh sửa code** trên firmware STM32 để khắc phục triệt để lỗi không nhận lệnh điều khiển van/bơm qua MQTT.

---

## 1. Nguyên nhân phân tích từ Log thực tế

Dựa trên 2 đoạn log UART:
```text
[EC600N RX] +QMTRECV: 1,2,"iot/devices/stm32_hvnn_test_01/command","{"action":"start","row":1}"
[EC600N RX] +QMTRECV: 1,3,"iot/devices/stm32_hvnn_test_01/command","{"action":"pump_on"}"
[EC600N RX] +QMTRECV: 1,4,"iot/devices/stm32_hvnn_test_01/command","{"action":"pump_off"}"
```

### 🔴 Nguyên nhân 1: Thứ tự gọi hàm Init xóa sạch Callback nhận tin (`recv_cb = NULL`)
Đây là nguyên nhân trực tiếp khiến dù bạn gửi JSON 1 dòng compact chuẩn, STM32 vẫn không hề có phản ứng:
- Trong `firmware_stm32/Core/Src/main.c`:
  ```c
  void ec600n_system_init(void)
  {
      EC600N_SetMQTTRecvCallback(on_mqtt_message_received); // (1) Đăng ký callback
      ...
      EC600N_Init();                                       // (2) Khởi động
  }
  ```
- Nhưng bên trong `EC600N_Init()` (file `ec600n.c`), nó lại gọi:
  ```c
  ec600n_mqtt_init();
  ```
- Và hàm `ec600n_mqtt_init()` lại thực hiện:
  ```c
  memset(&g_ec600n_mqtt, 0, sizeof(ec600n_mqtt_ctx_t)); // Xóa sạch bộ nhớ!
  ```
- **Hậu quả**: Con trỏ `recv_cb` vừa được gán vào bị `memset` xóa về `NULL`. Khi có gói tin `+QMTRECV:` đẩy xuống, hàm kiểm tra `if (g_ec600n_mqtt.recv_cb)` thấy `NULL` nên **bỏ qua hoàn toàn**, hàm `on_mqtt_message_received()` không bao giờ được gọi.

### 🔴 Nguyên nhân 2: Parser AT bị ngắt dòng (`\r\n`) khi gặp Pretty-print JSON
- Nếu hệ thống hoặc tool gửi JSON có xuống dòng `\r\n`, bộ tách dòng UART `ec600n_parser_process()` cắt dòng ngay tại dấu `{`.
- Khi đó hàm xử lý tìm dấu ngoặc kép đóng `"` không thấy $\rightarrow$ Gói tin bị coi là lỗi cú pháp và bị vứt bỏ.

### 🔴 Nguyên nhân 3: Gói Config Retain dài gây tràn bộ đệm
- Gói tin cấu hình ban đầu gửi xuống có độ dài lớn, nếu buffer UART và line buffer nhỏ (1024 bytes) sẽ dễ gây rác ký tự hoặc ngắt kết nối.

---

## 2. Toàn bộ các bước chỉnh sửa trong Firmware STM32

### Bước 1: Sửa thứ tự gọi hàm trong `Core/Src/main.c` (QUAN TRỌNG NHẤT)
*File:* `firmware_stm32/Core/Src/main.c` (dòng 184)

Đổi lại hàm `ec600n_system_init()`: **Gọi `EC600N_Init()` trước, sau đó mới đăng ký callback**:

```c
void ec600n_system_init(void)
{
  /* 1. Khởi tạo modem và bộ thư viện MQTT trước */
  EC600N_Init();

  /* 2. Đăng ký các Callback SAU KHI INIT để không bị memset xóa mất */
  EC600N_SetMQTTRecvCallback(on_mqtt_message_received);
  ec600n_set_sms_recv_cb(&g_ec600n_dev, on_sms_received);

  /* 3. Đăng ký các topic cần Subscribe */
  EC600N_Subscribe(EC600N_TOPIC_COMMAND, 1);
  EC600N_Subscribe(EC600N_TOPIC_CONFIG, 1);
}
```

---

### Bước 2: Nâng cấp hàm bóc tách `on_urc_qmtrecv` trong `Drivers/EC600N/Src/ec600n_mqtt.c`
*File:* `firmware_stm32/Drivers/EC600N/Src/ec600n_mqtt.c` (dòng 117)

Hỗ trợ bóc tách linh hoạt payload JSON theo cặp `{` và `}` hoặc theo format ngoặc kép chuẩn:

```c
static void on_urc_qmtrecv(const char *line, void *user_data)
{
    (void)user_data;
    char topic[128] = {0};
    const char *first_quote = strchr(line, '\"');
    if (!first_quote) return;

    const char *second_quote = strchr(first_quote + 1, '\"');
    if (!second_quote) return;

    size_t topic_len = second_quote - (first_quote + 1);
    if (topic_len >= sizeof(topic)) topic_len = sizeof(topic) - 1;
    strncpy(topic, first_quote + 1, topic_len);
    topic[topic_len] = '\0';

    /* Ưu tiên 1: Tìm payload JSON bắt đầu bằng '{' và kết thúc bằng '}' */
    const char *json_start = strchr(second_quote + 1, '{');
    const char *json_end = strrchr(second_quote + 1, '}');
    if (json_start && json_end && json_end >= json_start) {
        size_t payload_len = (json_end - json_start) + 1;
        if (g_ec600n_mqtt.recv_cb) {
            g_ec600n_mqtt.recv_cb(topic, (const uint8_t *)json_start, (uint16_t)payload_len);
        }
        return;
    }

    /* Ưu tiên 2: Bóc tách theo cặp dấu ngoặc kép '"' bao quanh payload */
    const char *remainder = second_quote + 1;
    const char *third_quote = strchr(remainder, '\"');
    if (third_quote) {
        const char *fourth_quote = strrchr(third_quote + 1, '\"');
        if (fourth_quote && fourth_quote > third_quote) {
            size_t payload_len = fourth_quote - (third_quote + 1);
            if (g_ec600n_mqtt.recv_cb) {
                g_ec600n_mqtt.recv_cb(topic, (const uint8_t *)(third_quote + 1), (uint16_t)payload_len);
            }
            return;
        }
    }

    /* Ưu tiên 3: Trường hợp có tham số length: +QMTRECV: <id>,<msgid>,"<topic>",<len>,"<payload>" */
    const char *comma = strchr(remainder, ',');
    if (comma) {
        uint16_t plen = (uint16_t)atoi(comma + 1);
        const char *p_quote = strchr(comma + 1, '\"');
        if (p_quote && g_ec600n_mqtt.recv_cb) {
            g_ec600n_mqtt.recv_cb(topic, (const uint8_t *)(p_quote + 1), plen);
        }
    }
}
```

---

### Bước 3: Hỗ trợ Gom dòng Multiline JSON trong `Drivers/EC600N/Src/ec600n_parser.c`
*File:* `firmware_stm32/Drivers/EC600N/Src/ec600n_parser.c` (dòng 178)

Thay thế hàm `ec600n_parser_process(void)` để nếu payload JSON bị xuống dòng (`\n`), STM32 vẫn gom trọn vẹn toàn bộ JSON trước khi gọi xử lý:

```c
void ec600n_parser_process(void)
{
    uint8_t b;
    static bool s_in_qmtrecv = false;

    while (ec600n_uart_pop(&b)) {
        /* Prompt '>' detection for data entry commands (no newline) */
        if (b == '>' && g_ec600n_parser.waiting_response &&
            g_ec600n_parser.expected_resp &&
            strcmp(g_ec600n_parser.expected_resp, ">") == 0) {
            g_ec600n_parser.cmd_status = EC600N_OK;
            g_ec600n_parser.waiting_response = false;
            g_ec600n_parser.line_len = 0;
            s_in_qmtrecv = false;
            continue;
        }

        if (b == '\r') {
            continue; /* Bỏ qua ký tự carriage return */
        }

        if (b == '\n') {
            if (g_ec600n_parser.line_len > 0) {
                g_ec600n_parser.line_buf[g_ec600n_parser.line_len] = '\0';

                /* Kiểm tra nếu đây là dòng bắt đầu nhận MQTT */
                if (strncmp(g_ec600n_parser.line_buf, "+QMTRECV:", 9) == 0) {
                    /* Kiểm tra xem dòng đã đóng ngoặc nhọn '}' hoặc ngoặc kép cuối chưa */
                    const char *has_brace_open = strchr(g_ec600n_parser.line_buf, '{');
                    const char *has_brace_close = strrchr(g_ec600n_parser.line_buf, '}');
                    
                    if (has_brace_open && !has_brace_close) {
                        /* JSON bị ngắt dòng -> giữ lại buffer, tiếp tục gom */
                        s_in_qmtrecv = true;
                    } else {
                        handle_parsed_line(g_ec600n_parser.line_buf);
                        g_ec600n_parser.line_len = 0;
                        s_in_qmtrecv = false;
                    }
                } else if (s_in_qmtrecv) {
                    /* Đang trong quá trình gom multiline JSON */
                    const char *has_brace_close = strrchr(g_ec600n_parser.line_buf, '}');
                    if (has_brace_close) {
                        handle_parsed_line(g_ec600n_parser.line_buf);
                        g_ec600n_parser.line_len = 0;
                        s_in_qmtrecv = false;
                    }
                } else {
                    handle_parsed_line(g_ec600n_parser.line_buf);
                    g_ec600n_parser.line_len = 0;
                }
            }
        } else {
            if (g_ec600n_parser.line_len < EC600N_LINE_BUFFER_SIZE - 1) {
                g_ec600n_parser.line_buf[g_ec600n_parser.line_len++] = (char)b;
            } else {
                /* Chống tràn buffer */
                g_ec600n_parser.line_buf[g_ec600n_parser.line_len] = '\0';
                handle_parsed_line(g_ec600n_parser.line_buf);
                g_ec600n_parser.line_len = 0;
                s_in_qmtrecv = false;
            }
        }
    }
}
```

---

### Bước 4: Tăng kích thước bộ đệm trong `Drivers/EC600N/Inc/ec600n_config.h`
*File:* `firmware_stm32/Drivers/EC600N/Inc/ec600n_config.h` (dòng 80)

Tăng buffer để không bao giờ bị rác khi Broker đẩy các bản tin dài:

```c
#define EC600N_DMA_RX_BUFFER_SIZE       2048    /* Tăng từ 1024 lên 2048 */
#define EC600N_RING_BUFFER_SIZE         4096    /* Tăng từ 2048 lên 4096 */
#define EC600N_LINE_BUFFER_SIZE         2048    /* Tăng từ 1024 lên 2048 */
```

---

## 3. Kết quả mong đợi sau khi nạp code

Khi gửi lệnh:
`{"action":"start","row":1}`

1. Trên màn hình Debug UART của STM32 sẽ xuất hiện dòng:
   ```text
   [APP] MQTT Recv on topic 'iot/devices/stm32_hvnn_test_01/command': {"action":"start","row":1}
   [IRRIGATION CMD] Action: 'start'
   [IRRIGATION] Row 1 Valve -> OPEN (flow: 0.0 L/min)
   ```
2. Chân **PB5** (Van 1) đo đồng hồ sẽ nhảy lên **3.3V**.
3. Khi tiếp tục gửi `{"action":"pump_on"}`, chân **PB4** (Bơm) sẽ nhảy lên **3.3V**.
