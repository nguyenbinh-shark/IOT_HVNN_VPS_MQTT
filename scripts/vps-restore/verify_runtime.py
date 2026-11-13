import struct
import sys

if sys.version_info[:2] != (3, 12) or struct.calcsize('P') != 8:
    raise SystemExit('Requires Python 3.12 x64')
print('Python runtime:', sys.version.split()[0], 'x64')
