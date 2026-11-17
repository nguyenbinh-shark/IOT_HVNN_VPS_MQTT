"""Compile the real controller against host substitutes; never access hardware."""
from pathlib import Path
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
host = root / "tests" / "host"
with tempfile.TemporaryDirectory(prefix="row-a-schedule-") as temp:
    binary = Path(temp) / "row_a_schedule.exe"
    subprocess.run(["gcc", "-std=c11", "-Wall", "-Wextra", "-Wno-format",
                    "-include", str(host / "hardware_stubs.h"), "-I", str(host),
                    "-I", str(root / "Core" / "Inc"), str(host / "test_row_a_schedule.c"),
                    str(root / "Core" / "Src" / "irrigation_ctrl.c"), "-lm", "-o", str(binary)], check=True)
    subprocess.run([str(binary)], check=True)
