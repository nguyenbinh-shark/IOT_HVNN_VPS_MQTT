"""Compile/link supplied source using its recorded compile database in a temp dir.
This smoke build is not a replacement release image and never uploads hardware.
"""
import json
import shlex
import subprocess
import tempfile
from pathlib import Path

fw=Path(__file__).resolve().parents[3]/'IOT_HVNN_OTA_fix_94a7292/firmware_stm32'
gcc=next(Path('C:/ST').rglob('arm-none-eabi-gcc.exe'))
entries=json.loads((fw/'build/Debug/compile_commands.json').read_text())
old='C:/Users/nguye/OneDrive/Desktop/IOT_HVNN_VPS_MQTT/firmware_stm32'
with tempfile.TemporaryDirectory(prefix='stm32-audit-build-') as td:
    out=Path(td)
    objects=[]
    for i,entry in enumerate(entries):
        args=shlex.split(entry['command'].replace('\\','/').replace(old,fw.as_posix()))
        args[0]=str(gcc)
        obj=out/f'{i}.o'
        args[args.index('-o')+1]=str(obj)
        subprocess.run(['rtk',*args],cwd=out,check=True)
        objects.append(str(obj))
    subprocess.run(['rtk',str(gcc),'-mcpu=cortex-m4','-mfpu=fpv4-sp-d16','-mfloat-abi=hard',
                    '-T',str(fw/'STM32F401XX_FLASH.ld'),'--specs=nano.specs',
                    '-u','_printf_float','-Wl,--gc-sections','-Wl,--print-memory-usage',
                    *objects,'-lm','-o',str(out/'audit.elf')],cwd=out,check=True)
    print(f'STM32 ARM smoke compile/link passed: {len(objects)} translation units; GCC={gcc.parent.parent.name}')
