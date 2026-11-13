"""Repair the known Windows CSV double-CR/double-BOM issue, preserving every cell."""
import csv
import io
import json
import sys
from pathlib import Path

BOM = b'\xef\xbb\xbf'


def clean_csv(content):
    plain = content
    while plain.startswith(BOM):
        plain = plain[len(BOM):]
    clean = BOM + plain.replace(b'\r\r\n', b'\r\n')
    old_rows = [row for row in csv.reader(io.StringIO(plain.decode('utf-8'), newline='')) if row]
    new_rows = list(csv.reader(io.StringIO(clean.decode('utf-8-sig'), newline='')))
    if old_rows != new_rows:
        raise ValueError('Repair would change CSV cells; file was not overwritten.')
    if any(not row for row in new_rows):
        raise ValueError('Unexpected remaining blank row; file was not overwritten.')
    return clean, len(new_rows) - 1


if __name__ == '__main__':
    source, target = Path(sys.argv[1]), Path(sys.argv[2])
    if source.resolve() == target.resolve():
        raise SystemExit('Use a separate output file to preserve the original.')
    original = source.read_bytes()
    clean, records = clean_csv(original)
    target.write_bytes(clean)
    assert target.read_bytes() == clean
    print(json.dumps({'output': str(target), 'records_preserved': records,
                      'removed_double_cr': original.count(b'\r\r\n'), 'bytes': len(clean)}, ensure_ascii=False))
