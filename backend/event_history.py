"""Present device events without changing their original audit records."""
import json
import unicodedata
from datetime import datetime, timedelta, timezone

from sqlalchemy import desc

from db import Command, EventLog, User


COMMAND_WINDOW_SECONDS = 120
STATE_CANCEL_REASON = "huy dot do trang thai khoa/huy"
COMPLETION_REASONS = {
    "target_volume": "Tự động dừng do đạt lượng nước đặt.",
    "soil_high": "Tự động dừng do đạt ngưỡng độ ẩm trên.",
    "max_time": "Tự động dừng do đạt giới hạn thời gian tưới.",
}
MANUAL_ACTIONS = {
    "manual_start": "start", "manual_stop": "stop",
    "pump_on": "pump_on", "pump_off": "pump_off", "estop": "estop",
}


def _utc(value):
    try:
        if isinstance(value, str):
            value = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if not isinstance(value, datetime):
            return None
        return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)
    except (ValueError, TypeError):
        return None


def _plain(value):
    value = str(value or "").lower().replace("đ", "d")
    return " ".join(unicodedata.normalize("NFD", value).encode("ascii", "ignore").decode().split())


def _detail(value):
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except (ValueError, TypeError):
            return {"reason": value}
    return value if isinstance(value, dict) else {"reason": str(value)} if value is not None else {}


def _completion_before_cancel(db, event):
    # Only the immediately preceding event for this row can explain this stop.
    previous = db.query(EventLog).filter(
        EventLog.device_id == event.device_id, EventLog.row == event.row,
        EventLog.id < event.id,
    ).order_by(desc(EventLog.id)).first()
    if previous is None or previous.type not in COMPLETION_REASONS:
        return None
    received, prior_received = _utc(event.received_at), _utc(previous.received_at)
    recorded, prior_recorded = _utc(event.recorded_at), _utc(previous.recorded_at)
    if not all((received, prior_received, recorded, prior_recorded)):
        return None
    if not (0 <= (received - prior_received).total_seconds() <= 30
            and 0 <= (recorded - prior_recorded).total_seconds() <= 3):
        return None
    if event.liters is not None and previous.liters is not None and abs(event.liters - previous.liters) > 0.001:
        return None
    return previous.type


def _command_performer(db, event, reason):
    action = MANUAL_ACTIONS.get(event.type)
    if event.type == "manual_stop" and not event.row and "e-stop" in _plain(reason):
        action = "estop"
    # Explicit automatic/interlock messages must never borrow an operator name.
    text = _plain(reason)
    if not action or any(marker in text for marker in ("auto", "safety interlock", "tat ca van", "tat ca cac van")):
        return None
    received = _utc(event.received_at)
    if received is None:
        return None
    candidates = db.query(Command, User.name, User.email).outerjoin(
        User, Command.performer_id == User.id,
    ).filter(
        Command.device_id == event.device_id,
        Command.performer_id.isnot(None),
        Command.created_at >= received - timedelta(seconds=COMMAND_WINDOW_SECONDS),
        Command.created_at <= received,
        Command.status.in_(("published_mqtt", "published", "acked")),
    ).order_by(desc(Command.created_at)).all()
    for command, name, email in candidates:
        if (command.action or "").strip().lower() != action:
            continue
        if action in ("start", "stop"):
            try:
                row = json.loads(command.params_json or "{}").get("row")
                if not event.row or int(row) != event.row:
                    continue
            except (ValueError, TypeError, AttributeError):
                continue
        return name or email
    return None


def present_event(db, event):
    """Shared REST/realtime view; never update or delete the stored event."""
    detail = _detail(event.detail_json)
    reason = detail.get("reason")
    event_type = event.type
    performer = None
    if event_type == "manual_stop" and _plain(reason) == STATE_CANCEL_REASON:
        completion = _completion_before_cancel(db, event)
        event_type = "auto_stop" if completion else "cycle_cancelled"
        reason = COMPLETION_REASONS[completion] if completion else "Đợt tưới kết thúc do trạng thái khóa/hủy."
    elif event_type == "reset_water":
        # This audit event is created by the authenticated backend endpoint.
        performer = detail.get("performer_name")
    else:
        # Re-evaluate legacy names too: the old writer used unbounded commands.
        performer = _command_performer(db, event, reason)
    return {
        "id": event.id, "recorded_at": event.recorded_at, "row": event.row,
        "type": event_type, "liters": event.liters, "reason": reason,
        "performer_name": performer,
        "source_type": event.type, "source_reason": detail.get("reason"),
    }
