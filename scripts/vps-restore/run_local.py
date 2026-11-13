"""Run only the local copy, with external MQTT and Cloudflare sync disabled."""
import os
import sys
from pathlib import Path

target = Path(sys.argv[1]).resolve()
os.chdir(target)
sys.path.insert(0, str(target))
os.environ.update(MQTT_BROKER='', MQTT_USERNAME='', MQTT_PASSWORD='', CF_SYNC_ENABLED='false', DATABASE_URL='sqlite:///./tomato_mqtt.db')
import uvicorn

uvicorn.run('main:app', host='127.0.0.1', port=int(sys.argv[2]))
