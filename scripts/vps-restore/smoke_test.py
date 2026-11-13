import json
import os
import re
import sys
from pathlib import Path

target = Path(sys.argv[1]).resolve()
os.chdir(target)
sys.path.insert(0, str(target))
os.environ.update(MQTT_BROKER='', MQTT_USERNAME='', MQTT_PASSWORD='', CF_SYNC_ENABLED='false', DATABASE_URL='sqlite:///./tomato_mqtt.db')
from fastapi.testclient import TestClient
from main import app

results = {}
with TestClient(app) as client:
    for path in ('/health', '/', '/docs'):
        response = client.get(path)
        results[path] = {'http_status': response.status_code, 'bytes': len(response.content)}
        assert response.status_code == 200, path
        if path == '/health':
            health = response.json()
            assert health['status'] == 'healthy'
            assert health['mqtt_connected'] is False
            results[path].update({k: health.get(k) for k in ('status', 'database', 'mqtt_connected', 'web_ui_bundled')})
        if path == '/':
            for asset in re.findall(r'(?:src|href)="(/assets/[^\"]+)"', response.text):
                asset_response = client.get(asset)
                assert asset_response.status_code == 200, asset
                results[asset] = {'http_status': asset_response.status_code, 'bytes': len(asset_response.content)}
print(json.dumps(results))
