"""Read-only checks for the deployed Tomato web; never sends irrigation commands."""
import json
import re
import subprocess
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

root = Path(r"C:\backend")
report = {}
for label, url in [("local", "http://127.0.0.1:10000/health"), ("https", "https://plantwatering.dpdns.org/health")]:
    try:
        request = Request(url, headers={"User-Agent": "TomatoVpsDiagnostics/1.0", "Accept": "application/json"})
        with urlopen(request, timeout=15) as response:
            health = json.load(response)
        report[label] = {key: health.get(key) for key in ["status", "web_ui_bundled", "mqtt_connected", "cloudflare_sync_enabled"]}
    except HTTPError as exc:
        report[label] = {"error_type": "HTTPError", "http_status": exc.code}
    except Exception as exc:
        report[label] = {"error_type": type(exc).__name__}
index = root / "static/index.html"
assets = re.findall(r'/assets/[^"\s>]+', index.read_text(encoding="utf-8")) if index.exists() else []
report["static"] = {"index_exists": index.exists(), "assets": assets,
                    "all_assets_exist": bool(assets) and all((root / "static" / asset.lstrip("/")).is_file() for asset in assets)}
task = subprocess.run(["schtasks", "/Query", "/TN", "TomatoBackend"], capture_output=True)
report["scheduled_task_exists"] = task.returncode == 0
report["database_file_exists"] = (root / "tomato_mqtt.db").is_file()
report["local_checks_passed"] = report.get("local", {}).get("status") == "healthy" and report["static"]["all_assets_exist"]
report["https_check_passed"] = report.get("https", {}).get("status") == "healthy"
print(json.dumps(report, ensure_ascii=True, indent=2))
raise SystemExit(0 if report["local_checks_passed"] and report["https_check_passed"] else 1)
