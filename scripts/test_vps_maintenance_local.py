"""Start an isolated copy of the captured VPS app and probe read-only routes."""
import json
import os
import shutil
import sys
from pathlib import Path

archive_root = Path(sys.argv[1])
source = archive_root / "recovery" / "backend"
target = archive_root / "local-test" / "backend"
if target.exists():
    shutil.rmtree(target)
shutil.copytree(source, target, ignore=shutil.ignore_patterns(".env", "*.pyc", "__pycache__"))
os.chdir(target)
os.environ["DATABASE_URL"] = "sqlite:///./tomato_mqtt.db"
os.environ["MQTT_BROKER"] = ""
os.environ["MQTT_USERNAME"] = ""
os.environ["MQTT_PASSWORD"] = ""
os.environ["CF_SYNC_ENABLED"] = "false"
os.environ["ADMIN_PASSWORD"] = "local-test-only"
os.environ["USER_PASSWORD"] = "local-test-only"
os.environ["GUEST_PASSWORD"] = "local-test-only"
sys.path.insert(0, str(target))
from fastapi.testclient import TestClient
from main import app

with TestClient(app) as client:
    results = {}
    for route in ("/health", "/", "/docs"):
        response = client.get(route)
        results[route] = {"status": response.status_code, "bytes": len(response.content)}
        if route == "/health":
            data = response.json()
            results[route]["app_status"] = data.get("status")
            results[route].update({k: data.get(k) for k in ("database", "web_ui_bundled", "mqtt_configured", "mqtt_connected")})
    if any(v["status"] != 200 for v in results.values()):
        raise SystemExit(json.dumps(results))
    print(json.dumps(results))
sys.exit(0)
