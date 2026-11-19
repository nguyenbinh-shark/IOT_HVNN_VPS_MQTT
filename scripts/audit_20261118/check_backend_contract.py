"""Isolated contract probes; temporary upload storage and mocked MQTT only."""
import logging
import sys
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'backend'))
from test_firmware_ota import FirmwareOtaTests
from api import ConfigPublishRequest

logging.getLogger('httpx').setLevel(logging.ERROR)
case=FirmwareOtaTests()
case.setUp()
try:
    case.admin()
    case.image += bytes(128*1024+8-len(case.image))
    result=case.client.post('/firmware/upload',files={'file':('over-app-region.bin',case.image)})
    print('upload_bytes=',len(case.image),'http_status=',result.status_code,'mqtt_calls=',case.publish.call_count)
    cfg=ConfigPublishRequest(device_id='test',config={'autoSliceSeconds':1,'targetL':[-1,2,2]})
    print('invalid_controller_config_backend_accepted=',cfg.config)
finally:
    case.tearDown()
