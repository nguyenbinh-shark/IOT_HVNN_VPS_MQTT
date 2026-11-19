"""Read public HTML/assets and health only. Never sends a device command."""
import hashlib
import json
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

base='https://plantwatering.dpdns.org'
def get(url):
    request=urllib.request.Request(url,headers={'User-Agent':'ESP32FirmwareDiagnostic/1.0','Cache-Control':'no-cache'})
    with urllib.request.urlopen(request,timeout=30) as response:return response.read()
class Assets(HTMLParser):
    def __init__(self):super().__init__();self.paths=[]
    def handle_starttag(self,tag,attrs):
        for key,value in attrs:
            if key in ('src','href') and value and value.startswith('/assets/') and value.endswith(('.js','.css')):self.paths.append(value)
parser=Assets();parser.feed(get(base+'/').decode())
root=Path(__file__).resolve().parents[1]
assert parser.paths,'No app assets in public HTML'
for asset in parser.paths:
    remote=get(base+asset)
    local=(root/'backend/static'/asset.lstrip('/')).read_bytes()
    assert hashlib.sha256(remote).digest()==hashlib.sha256(local).digest(),asset
health=json.loads(get(base+'/health'))
assert health['status']=='healthy' and health['mqtt_connected']
print(json.dumps({'public_assets_verified':parser.paths,'health':health['status'],'mqtt_connected':health['mqtt_connected']}))
