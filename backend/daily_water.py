"""
Tổng hợp lượng nước tưới theo từng ngày (múi giờ UTC+7) cho 3 hàng (A, B, C).
Xử lý chính xác cả trường hợp:
  - Bộ đếm trên STM32 chưa reset ngay lúc 00:00 (carryover qua nửa đêm)
  - Bộ đếm bị reset giữa ngày (reboot mạch hoặc lệnh reset_water)
"""

import json
import math
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from db import TelemetryLog

VN_TZ = timezone(timedelta(hours=7))


def _extract_vn_date(recorded_at: Optional[str], received_at: Optional[datetime]) -> Optional[str]:
    """Trích xuất ngày YYYY-MM-DD theo múi giờ Việt Nam (UTC+7)."""
    if isinstance(recorded_at, str) and recorded_at.strip():
        raw = recorded_at.strip()
        try:
            iso = raw.replace("Z", "+00:00")
            dt = datetime.fromisoformat(iso)
            if dt.tzinfo is not None:
                return dt.astimezone(VN_TZ).date().isoformat()
            # Chuỗi naive trong DB/firmware được quy ước là giờ địa phương (UTC+7)
            return dt.date().isoformat()
        except ValueError:
            if len(raw) >= 10 and raw[4] == "-" and raw[7] == "-":
                return raw[:10]

    if received_at is not None:
        dt_rec = received_at
        if dt_rec.tzinfo is None:
            dt_rec = dt_rec.replace(tzinfo=timezone.utc)
        return dt_rec.astimezone(VN_TZ).date().isoformat()

    return None


def _parse_row_liters(rows_json: Optional[str]) -> Tuple[float, float, float]:
    """Đọc lượng nước tích lũy (daily_l) của 3 hàng [A, B, C] từ rows_json."""
    if not rows_json:
        return (0.0, 0.0, 0.0)
    try:
        parsed = json.loads(rows_json)
    except Exception:
        return (0.0, 0.0, 0.0)
    if not isinstance(parsed, list):
        return (0.0, 0.0, 0.0)

    by_id: Dict[int, float] = {}
    positional: List[float] = [0.0, 0.0, 0.0]

    for idx, item in enumerate(parsed):
        if not isinstance(item, dict):
            continue
        raw_val = item.get("daily_l")
        val = 0.0
        if isinstance(raw_val, (int, float)) and not isinstance(raw_val, bool) and math.isfinite(raw_val):
            val = max(0.0, float(raw_val))

        if idx < 3:
            positional[idx] = val
        rid = item.get("id")
        if isinstance(rid, int) and rid in (1, 2, 3):
            by_id[rid] = val

    return (
        by_id.get(1, positional[0]),
        by_id.get(2, positional[1]),
        by_id.get(3, positional[2]),
    )


def get_daily_water_summary(
    db: Session,
    device_id: str,
    days: int = 7,
    now_utc: Optional[datetime] = None,
) -> Dict[str, Any]:
    """Tính tổng lượng nước tưới mỗi ngày theo từng hàng (A, B, C) trong N ngày gần nhất."""
    clamped_days = max(1, min(int(days), 90))
    now = now_utc or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)

    # Lấy dư 1 ngày ở DB để xử lý lệch múi giờ UTC+7 và phát hiện carryover lúc 00:00
    cutoff_utc = now - timedelta(days=clamped_days + 1)
    cutoff_naive_utc = cutoff_utc.replace(tzinfo=None)
    cutoff_vn_date = (now.astimezone(VN_TZ).date() - timedelta(days=clamped_days - 1)).isoformat()

    query = (
        db.query(TelemetryLog.recorded_at, TelemetryLog.received_at, TelemetryLog.rows_json)
        .filter(TelemetryLog.device_id == device_id)
        .filter(TelemetryLog.received_at >= cutoff_naive_utc)
        .order_by(TelemetryLog.id.asc())
        .yield_per(5000)
    )

    day_state: Dict[str, Dict[str, Any]] = {}
    last_seen_vals: Optional[List[float]] = None
    prev_date_str: Optional[str] = None
    prev_rows_json: Optional[str] = None

    for recorded_at, received_at, rows_json in query:
        date_str = _extract_vn_date(recorded_at, received_at)
        if not date_str:
            continue

        # Fast path: nếu cùng ngày và chuỗi rows_json giống hệt bản ghi liền trước -> bỏ qua parse JSON
        if date_str == prev_date_str and rows_json == prev_rows_json and date_str in day_state:
            day_state[date_str]["samples"] += 1
            continue

        vals = list(_parse_row_liters(rows_json))
        prev_date_str = date_str
        prev_rows_json = rows_json

        if date_str not in day_state:
            acc = [0.0, 0.0, 0.0]
            for i in range(3):
                # Nếu giá trị đầu ngày mới khớp với giá trị cuối ngày hôm trước -> carryover qua nửa đêm
                if last_seen_vals is not None and vals[i] > 0.0 and abs(vals[i] - last_seen_vals[i]) <= 0.005:
                    acc[i] = 0.0
                else:
                    acc[i] = vals[i]
            day_state[date_str] = {
                "acc": acc,
                "prev": list(vals),
                "samples": 1,
                "reset_detected": False,
            }
        else:
            st = day_state[date_str]
            prev_vals = st["prev"]
            for i in range(3):
                if vals[i] >= prev_vals[i]:
                    st["acc"][i] += vals[i] - prev_vals[i]
                elif vals[i] < prev_vals[i] - 0.01:
                    # Reset bộ đếm giữa ngày (reboot hoặc reset_water)
                    st["acc"][i] += vals[i]
                    st["reset_detected"] = True
                prev_vals[i] = vals[i]
            st["samples"] += 1

        last_seen_vals = list(day_state[date_str]["prev"])

    days_list: List[Dict[str, Any]] = []
    sum_a = 0.0
    sum_b = 0.0
    sum_c = 0.0

    for d in sorted(day_state.keys()):
        if d < cutoff_vn_date:
            continue
        st = day_state[d]
        a, b, c = st["acc"]
        a_r = round(a, 2)
        b_r = round(b, 2)
        c_r = round(c, 2)
        tot_r = round(a + b + c, 2)
        sum_a += a
        sum_b += b
        sum_c += c
        days_list.append(
            {
                "date": d,
                "row_a_l": a_r,
                "row_b_l": b_r,
                "row_c_l": c_r,
                "total_l": tot_r,
                "samples": st["samples"],
                "reset_detected": st["reset_detected"],
            }
        )

    return {
        "device_id": device_id,
        "days_requested": clamped_days,
        "timezone": "+07:00",
        "days": days_list,
        "summary": {
            "total_a_l": round(sum_a, 2),
            "total_b_l": round(sum_b, 2),
            "total_c_l": round(sum_c, 2),
            "total_l": round(sum_a + sum_b + sum_c, 2),
            "days_with_data": len(days_list),
        },
    }
