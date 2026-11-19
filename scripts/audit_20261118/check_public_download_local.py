"""Fetch signed firmware from this PC. Capability stays in memory only."""
import hashlib
import http.client
import json
import subprocess
import time
from urllib.parse import urlsplit

remote = '''import os,sys,json,time
from urllib.parse import urlencode
os.chdir('C:/backend'); sys.path.insert(0,'C:/backend')
from dotenv import load_dotenv
load_dotenv('.env')
from firmware_ota import signature
image='0f1312f61222c855240635f98cdc7da2062fe7df0c6b78bee4cd4975578b595a'
expires=int(time.time())+180
url=os.getenv('OTA_PUBLIC_BASE_URL','').rstrip('/')+'/firmware/files/'+image+'.bin?'+urlencode({'expires':expires,'sig':signature(image,expires)})
print(json.dumps({'url':url,'sha256':image}))
'''
process = subprocess.run(['rtk', 'proxy', 'ssh', '-o', 'BatchMode=yes', '-o', 'ConnectTimeout=15', 'vps-tomato', 'C:/backend/.venv/Scripts/python.exe -'], input=remote.encode(), capture_output=True, timeout=25)
if process.returncode:
    print(json.dumps({'error': 'remote_signing_unavailable'}))
    raise SystemExit(1)
capability = json.loads(process.stdout)
parsed = urlsplit(capability['url'])
result = {'path': 'public_from_pc'}
connection = None
started = time.monotonic()
try:
    connection = http.client.HTTPSConnection(parsed.hostname, parsed.port, timeout=25)
    connection._http_vsn = 10
    connection._http_vsn_str = 'HTTP/1.0'
    connection.request('GET', parsed.path+'?'+parsed.query, headers={'Host':parsed.netloc, 'User-Agent':'ESP32HTTPClient', 'Connection':'close'})
    response = connection.getresponse()
    digest = hashlib.sha256()
    count = 0
    while True:
        chunk = response.read(1024)
        if not chunk:
            break
        count += len(chunk)
        digest.update(chunk)
    result.update(status=response.status, bytes=count, content_length=response.getheader('Content-Length'), sha256_matches=digest.hexdigest()==capability['sha256'], server=response.getheader('Server'))
except Exception as exc:
    result['error'] = type(exc).__name__
finally:
    if connection:
        connection.close()
result['seconds'] = round(time.monotonic()-started,3)
print(json.dumps(result))
