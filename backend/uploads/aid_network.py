import sys


def main():
    lines = sys.stdin.read().splitlines()
    idx = 0

    def next_line():
        nonlocal idx
        while idx < len(lines):
            ln = lines[idx]
            idx += 1
            return ln.split()
        return None

    n, q, risk_limit, cooldown = map(int, next_line())
    parent = [0] * (n + 1)
    if n > 1:
        # parents line (may be empty only when n == 1)
        p = next_line()
        while not p:
            p = next_line()
        for i in range(2, n + 1):
            parent[i] = int(p[i - 2])
    else:
        # line 2 may be empty or missing; peek and skip only if empty
        if idx < len(lines) and not lines[idx].split():
            idx += 1

    def read_vals():
        v = next_line()
        while v is not None and not v:
            v = next_line()
        return [0] + list(map(int, v))

    cap = read_vals()
    risk = read_vals()
    units = read_vals()

    cmds = []
    while True:
        v = next_line()
        if v is None:
            break
        if v:
            cmds.append(v)

    # depth and ancestor chains
    depth = [0] * (n + 1)

    def get_depth(z):
        d = 0
        while z != 1:
            z = parent[z]
            d += 1
        return d

    for z in range(1, n + 1):
        depth[z] = get_depth(z)

    def chain(z):  # z, parent(z), ..., 1
        res = [z]
        while z != 1:
            z = parent[z]
            res.append(z)
        return res

    def subtree(z):
        return [y for y in range(1, n + 1) if z in chain(y)]

    def route(a, b):
        ca = chain(a)
        cb = chain(b)
        sb = set(cb)
        lca = next(x for x in ca if x in sb)
        up = ca[:ca.index(lca) + 1]
        down = cb[:cb.index(lca)]
        return up + down[::-1]

    reserved_cap = [0] * (n + 1)
    reserved_units = [0] * (n + 1)
    direct = [False] * (n + 1)
    block_token = [0] * (n + 1)
    in_cd = [False] * (n + 1)

    def is_open(z):
        return not any(direct[x] for x in chain(z))

    # events: (time, type, key, seq, payload)
    # types: 1 weather, 2 completion, 3 reopen, 4 cooldown end, 5 expiration
    events = []
    seq = 0

    def schedule(t, typ, key, payload):
        nonlocal seq
        seq += 1
        events.append((t, typ, key, seq, payload))

    reqs = {}  # id -> dict
    next_id = 0
    now = 0
    score = 0

    for c in cmds:
        op = c[0]
        a = list(map(int, c[1:]))

        if op == 'A':
            src, dst, demand, need, prio, deadline = a
            next_id += 1
            rid = next_id
            if deadline < now:
                continue  # discarded
            reqs[rid] = dict(src=src, dst=dst, demand=demand, need=need,
                             prio=prio, deadline=deadline, created=now,
                             state='W', fails=0)
            schedule(deadline + 1, 5, rid, None)

        elif op == 'D':
            waiting = [(-r['prio'], r['deadline'], r['created'], rid)
                       for rid, r in reqs.items() if r['state'] == 'W']
            if not waiting:
                continue
            rid = min(waiting)[3]
            r = reqs[rid]
            rt = route(r['src'], r['dst'])
            ok = all(is_open(z) for z in rt)
            if ok and sum(risk[z] for z in rt) > risk_limit:
                ok = False
            if ok and r['demand'] > 0:
                if min(cap[z] - reserved_cap[z] for z in rt) < r['demand']:
                    ok = False
            esc = None
            if ok:
                for z in chain(r['src']):
                    if in_cd[z] or not is_open(z):
                        continue
                    if units[z] - reserved_units[z] >= r['need']:
                        esc = z
                        break
                if esc is None:
                    ok = False
            if ok:
                r['state'] = 'A'
                r['route'] = rt
                r['esc'] = esc
                if r['demand'] > 0:
                    for z in rt:
                        reserved_cap[z] += r['demand']
                reserved_units[esc] += r['need']
                in_cd[esc] = True
                schedule(now + cooldown, 4, esc, None)
                schedule(now + len(rt), 2, rid, None)  # distance + 1 = len(route)
            else:
                r['fails'] += 1
                if r['fails'] >= 3:
                    r['state'] = 'F'
                elif r['prio'] > 0:
                    r['prio'] -= 1

        elif op == 'T':
            now += a[0]
            due = sorted(e for e in events if e[0] <= now)
            events = [e for e in events if e[0] > now]
            for t, typ, key, _, payload in due:
                if typ == 1:
                    for y in subtree(key):
                        risk[y] += payload
                elif typ == 2:
                    r = reqs[key]
                    if r['state'] == 'A':
                        r['state'] = 'C'
                        if r['demand'] > 0:
                            for z in r['route']:
                                reserved_cap[z] -= r['demand']
                        reserved_units[r['esc']] -= r['need']
                        score += (r['demand'] * len(r['route']) +
                                  r['need'] * (depth[r['src']] - depth[r['esc']]))
                elif typ == 3:
                    if payload == block_token[key]:
                        direct[key] = False
                elif typ == 4:
                    in_cd[key] = False
                elif typ == 5:
                    r = reqs[key]
                    if r['state'] == 'W':
                        r['state'] = 'E'

        elif op == 'B':
            z, dur = a
            if not direct[z]:
                direct[z] = True
                block_token[z] += 1
                schedule(now + dur, 3, z, block_token[z])

        elif op == 'R':
            z = a[0]
            if direct[z]:
                direct[z] = False
                block_token[z] += 1  # cancels pending reopening

        elif op == 'W':
            z, change, delay = a
            schedule(now + delay, 1, z, change)

        elif op == 'S':
            z, ci, ui = a
            cap[z] += ci
            units[z] += ui

        elif op == 'C':
            rid = a[0]
            r = reqs.get(rid)
            if r is None:
                continue
            if r['state'] == 'W':
                r['state'] = 'X'
            elif r['state'] == 'A':
                r['state'] = 'X'
                if r['demand'] > 0:
                    for z in r['route']:
                        reserved_cap[z] -= r['demand']
                reserved_units[r['esc']] -= r['need']

    sys.stdout.write(str(score))


main()
