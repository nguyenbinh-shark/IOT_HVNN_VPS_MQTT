"""Read-only signed firmware GETs. Never print signed URLs or send MQTT."""
import os
import sys
import json
import time
import hashlib
import http.client
from pathlib import Path
from urllib.parse import urlsplit, urlencode
os.chdir('C:/backend')
sys.path.insert(0, 'C:/backend')
from dotenv import load_dotenv
load_dotenv('.env')
from firmware_ota import signature, storage_dir

image_id = '0f1312f61222c855240635f98cdc7da2062fe7df0c6b78bee4cd4975578b595a'
expires = int(time.time()) + 300
route = '/firmware/files/' + image_id + '.bin?' + urlencode({'expires': expires, 'sig': signature(image_id, expires)})
results = []
for label, base in [('origin', 'http://127.0.0.1:10000'), ('public', os.getenv('OTA_PUBLIC_BASE_URL', '').rstrip('/'))]:
    parsed = urlsplit(base)
    started = time.monotonic()
    result = {'path': label}
    connection = None
    try:
        connection = (http.client.HTTPSConnection if parsed.scheme == 'https' else http.client.HTTPConnection)(parsed.hostname, parsed.port, timeout=25)
        connection._http_vsn = 10
        connection._http_vsn_str = 'HTTP/1.0'
        connection.request('GET', parsed.path.rstrip('/') + route, headers={'Host': parsed.netloc, 'User-Agent': 'ESP32HTTPClient', 'Connection': 'close'})
        response = connection.getresponse()
        result.update(status=response.status, content_length=response.getheader('Content-Length'), transfer_encoding=response.getheader('Transfer-Encoding'), server=response.getheader('Server'), cf_mitigated=response.getheader('cf-mitigated'))
        digest = hashlib.sha256()
        count = 0
        preview = bytearray()
        while True:
            chunk = response.read(1024)
            if not chunk:
                break
            digest.update(chunk)
            count += len(chunk)
            if len(preview) < 512:
                preview.extend(chunk[:512-len(preview)])
        result.update(bytes=count, sha256_matches=digest.hexdigest() == image_id)
        if response.status != 200:
            text = bytes(preview).decode('utf-8', errors='replace').lower()
            result['error_kind'] = 'signature_expired_or_invalid' if 'hết hạn' in text or 'không hợp lệ' in text else 'cloudflare' if 'cloudflare' in text else 'other'
    except Exception as exc:
        result['error'] = type(exc).__name__
    finally:
        if connection:
            connection.close()
    result['seconds'] = round(time.monotonic() - started, 3)
    results.append(result)
print(json.dumps(results))
