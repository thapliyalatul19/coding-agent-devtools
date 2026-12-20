"""Wall time of the installed router hook, started the way Claude Code starts it: a new process per prompt,
exec form, the prompt JSON on stdin. Run it alone (no probe run in parallel) for a number worth quoting.

usage: python benchmarks/hook_time.py --router DIR --prompts FILE [--n 100] [--mode normal|inherit] [--out FILE]

--mode normal  : on Windows, start each hook at NORMAL priority and take this timer out of power throttling
                 (what a machine gives a hook when Claude Code itself runs at normal priority)
--mode inherit : start each hook at whatever priority this process has (some machines run background shells
                 below normal; the hook then inherits that)
Also prints the pieces: interpreter start, index load from the cache, and scoring, so a slow machine shows where
the time goes.
"""
import argparse
import json
import os
import statistics
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from too_many_skills import install  # noqa: E402


def no_throttle() -> str:
    """Windows only: normal priority and no power throttling for THIS process (the timer, not the hook)."""
    if sys.platform != "win32":
        return "not windows"
    try:
        import ctypes
        from ctypes import wintypes

        class PPT(ctypes.Structure):
            _fields_ = [("Version", wintypes.ULONG), ("ControlMask", wintypes.ULONG), ("StateMask", wintypes.ULONG)]
        k = ctypes.WinDLL("kernel32", use_last_error=True)
        k.GetCurrentProcess.restype = wintypes.HANDLE
        k.SetProcessInformation.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
        k.SetProcessInformation.restype = wintypes.BOOL
        k.SetPriorityClass.argtypes = [wintypes.HANDLE, wintypes.DWORD]
        k.SetPriorityClass.restype = wintypes.BOOL
        h = k.GetCurrentProcess()
        st = PPT(1, 0x1 | 0x4, 0)
        a = k.SetProcessInformation(h, 4, ctypes.byref(st), ctypes.sizeof(st))
        b = k.SetPriorityClass(h, 0x20)
        return f"throttling off {bool(a)}, normal priority {bool(b)}"
    except Exception as e:  # pragma: no cover
        return f"not applied: {type(e).__name__}"


def pct(ms: list, q: float) -> float:
    ms = sorted(ms)
    return round(ms[int(q * (len(ms) - 1))], 1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--router", required=True, help="the installed router folder (holds router_hook.py)")
    ap.add_argument("--prompts", required=True, help="JSONL with a 'prompt' field")
    ap.add_argument("--n", type=int, default=100)
    ap.add_argument("--mode", choices=("normal", "inherit"), default="normal")
    ap.add_argument("--out")
    a = ap.parse_args()
    note = no_throttle() if a.mode == "normal" else "inherited"
    flags = getattr(subprocess, "NORMAL_PRIORITY_CLASS", 0) if a.mode == "normal" else 0
    prompts = [json.loads(l)["prompt"] for l in open(a.prompts, encoding="utf-8") if l.strip()]
    prompts = (prompts * (a.n // max(len(prompts), 1) + 1))[: a.n]
    hook = os.path.join(a.router, "router_hook.py")
    e = install.hook_entry(sys.executable, hook)

    def spawn(args, inp=""):
        t0 = time.perf_counter()
        r = subprocess.run(args, input=inp, capture_output=True, text=True, creationflags=flags)
        return (time.perf_counter() - t0) * 1000, r

    start = [spawn([sys.executable, "-I", "-S", "-c", "pass"])[0] for _ in range(min(a.n, 40))]
    whole, hinted = [], 0
    for p in prompts:
        ms, r = spawn([e["command"]] + e["args"], json.dumps({"prompt": p}))
        whole.append(ms)
        hinted += bool(r.stdout.strip())
    sys.path.insert(0, a.router)
    import router_hook  # the installed copy
    import score
    t0 = time.perf_counter()
    idx, model = router_hook.load_index(a.router)
    load_ms = (time.perf_counter() - t0) * 1000
    sc = []
    for p in prompts:
        t0 = time.perf_counter()
        score.pick(idx, p, model)
        sc.append((time.perf_counter() - t0) * 1000)
    res = {"mode": a.mode, "timer": note, "python": sys.version.split()[0], "platform": sys.platform,
           "n": len(whole), "hinted": hinted, "meaning_arm": model is not None,
           "whole_hook_ms": {"p50": round(statistics.median(whole), 1), "p95": pct(whole, 0.95), "max": round(max(whole), 1)},
           "python_start_ms": {"p50": round(statistics.median(start), 1), "p95": pct(start, 0.95)},
           "index_load_in_process_ms": round(load_ms, 1),
           "scoring_ms": {"p50": round(statistics.median(sc), 2), "p95": pct(sc, 0.95)}}
    print(json.dumps(res, indent=1))
    if a.out:
        with open(a.out, "w", encoding="utf-8") as f:
            json.dump(res, f, indent=1)


if __name__ == "__main__":
    main()
