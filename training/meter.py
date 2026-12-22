"""教学进程自身的峰值工作集，不累计子进程或整机占用。"""

import ctypes as c
from pathlib import Path
import json
import sys
import time


def peak_bytes():
    if sys.platform != "win32":
        return None

    class Counters(c.Structure):
        _fields_ = [
            ("size", c.c_uint32),
            ("faults", c.c_uint32),
            ("peak_working_set", c.c_size_t),
            ("remaining", c.c_size_t * 7),
        ]

    kernel = c.WinDLL("kernel32", use_last_error=True)
    current = kernel.GetCurrentProcess
    current.restype = c.c_void_p
    query = kernel.K32GetProcessMemoryInfo
    query.argtypes = [c.c_void_p, c.POINTER(Counters), c.c_uint32]
    query.restype = c.c_int
    counters = Counters()
    counters.size = c.sizeof(counters)
    if not query(current(), c.byref(counters), counters.size):
        raise c.WinError(c.get_last_error())
    return counters.peak_working_set


def save(name, start, results):
    data = {"python": sys.version.split()[0], "ms": round((time.perf_counter() - start) * 1000, 3),
            "peakBytes": peak_bytes(), "results": results}
    folder = Path(".local")
    folder.mkdir(exist_ok=True)
    (folder / (name + ".json")).write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print("ms", data["ms"], "peakBytes", data["peakBytes"])
