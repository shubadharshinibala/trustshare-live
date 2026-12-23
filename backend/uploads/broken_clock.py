import sys

SEGMENTS = {
    0: "abcdef", 1: "bc", 2: "abdeg", 3: "abcdg", 4: "bcfg",
    5: "acdfg", 6: "acdefg", 7: "abc", 8: "abcdefg", 9: "abcdfg",
}

NORMAL, ALTERNATE, RECOVERY = 0, 1, 2
MAPS = [
    [0, 1, 2, 9, 4, 5, 6, 7, 3, 0],  # Normal
    [8, 7, 3, 5, 6, 9, 4, 1, 0, 2],  # Alternate
    [6, 1, 5, 3, 0, 8, 2, 9, 4, 7],  # Recovery
]
ADJUST = [(2, 3), (7, 1), (4, 6), (9, 0)]  # H1, H2, M1, M2


def main():
    data = sys.stdin.read().split()
    hh, mm = data[0].split(":")
    cur = int(hh) * 60 + int(mm)
    T = int(data[1])
    broken = set(x for x in data[2:] if x in "abcdefg")

    faulty = [any(s in broken for s in SEGMENTS[d]) for d in range(10)]

    # Precompute (result digit, substitution count) for each mode and digit.
    chain = []
    for mp in MAPS:
        row = []
        for d0 in range(10):
            d, cnt, seen = d0, 0, {d0}
            if faulty[d0]:
                while True:
                    d = mp[d]
                    cnt += 1
                    if not faulty[d] or d in seen:
                        break
                    seen.add(d)
            row.append((d, cnt))
        chain.append(row)

    baseline = NORMAL
    pending = False
    prev = None
    total = 0
    disp = None
    for k in range(1, T + 1):
        if k % 10 == 0:
            baseline ^= 1
        cur = (cur + 1) % 1440
        h, m = divmod(cur, 60)
        digits = (h // 10, h % 10, m // 10, m % 10)
        recovery = (k % 30 == 0) or pending
        pending = False

        out = []
        mode = RECOVERY if recovery else baseline
        for pos in range(4):
            d, cnt = chain[mode][digits[pos]]
            total += cnt
            src, dst = ADJUST[pos]
            if d == src:
                d = dst
            out.append(d)
            if not recovery:
                mode = baseline ^ 1 if cnt >= 1 else baseline
        disp = tuple(out)
        if prev is not None and disp == prev:
            pending = True
        prev = disp

    sys.stdout.write("%d\n%d%d:%d%d" % ((total,) + disp))
    sys.stdout.flush()


if __name__ == "__main__":
    main()
