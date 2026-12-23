import os
import signal
import sys
import time

TERM_WAIT = 5.0
KILL_WAIT = 1.0
POLL = 0.2


def proc_stat(pid):
    try:
        data = open(f"/proc/{pid}/stat", "rb").read()
    except OSError:
        return None
    end = data.rfind(b")")
    if end < 0:
        return None
    fields = data[end + 2 :].split()
    try:
        return int(fields[1]), int(fields[2]), int(fields[19])
    except (IndexError, ValueError):
        return None


def start_time(pid):
    stat = proc_stat(pid)
    return None if stat is None else stat[2]


def target_snapshot(pgid, tracked=None):
    stats = {}
    for entry in os.listdir("/proc"):
        if not entry.isdigit():
            continue
        pid = int(entry)
        stat = proc_stat(pid)
        if stat is not None:
            stats[pid] = stat
    children = {}
    for pid, (ppid, _, _) in stats.items():
        children.setdefault(ppid, []).append(pid)
    seeds = {pid for pid, (_, pgrp, _) in stats.items() if pgrp == pgid}
    if tracked:
        seeds.update(pid for pid, started in tracked.items() if stats.get(pid, (0, 0, -1))[2] == started)
    found = set()
    stack = list(seeds)
    while stack:
        pid = stack.pop()
        if pid in found:
            continue
        found.add(pid)
        stack.extend(children.get(pid, []))
    found.discard(os.getpid())
    found.discard(1)
    return {pid: stats[pid][2] for pid in found if pid in stats}


def scrub(tracked):
    for pid, started in list(tracked.items()):
        if start_time(pid) != started:
            tracked.pop(pid)


def signal_targets(targets, sig):
    for pid, started in targets.items():
        if start_time(pid) == started:
            try:
                os.kill(pid, sig)
            except OSError:
                pass


def wait_until_gone(tracked, until):
    while time.time() < until:
        scrub(tracked)
        if not tracked:
            return True
        time.sleep(POLL)
    scrub(tracked)
    return not tracked


def main():
    pgid = int(sys.argv[1])
    tracked = target_snapshot(pgid)
    signal_targets(tracked, signal.SIGTERM)
    until = time.time() + TERM_WAIT
    while time.time() < until:
        scrub(tracked)
        tracked.update(target_snapshot(pgid, tracked))
        if not tracked:
            return 0
        time.sleep(POLL)
    scrub(tracked)
    tracked.update(target_snapshot(pgid, tracked))
    signal_targets(tracked, signal.SIGKILL)
    wait_until_gone(tracked, time.time() + KILL_WAIT)
    return 0


if __name__ == "__main__":
    sys.exit(main())
