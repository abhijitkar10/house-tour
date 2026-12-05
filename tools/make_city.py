"""Generic surroundings: a made-up town around the flat, so the public site shows no real place.

A slightly turned grid of roads (arterials, collectors, lanes), blocks of mid-rise flats, a few tower clusters,
open plots, parks, lakes and one winding canal, in the format js/city.js draws (assets/city/city.json):
  buildings: [height, tint 0-4, x0, z0, x1, z1, ...]   roads, streams: [width, x0, z0, ...]   water, green: [x0, z0, ...]
Metres, x = plan right, z = plan down, origin = the flat's plan origin. Seeded: the same town every run.
tools/fetch_city.py makes the real one from OpenStreetMap instead (kept private).
Usage: python3 -I tools/make_city.py
"""
import json, math, os, random

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'assets', 'city', 'city.json')
R = 1800                       # metres around the flat, as the real data
S = 130                        # grid spacing
TURN = math.radians(14)        # the grid isn't square to the flat
CLEAR_R = 150                  # the compound and its plot stay open around this point
rng = random.Random(2026)

c, s = math.cos(TURN), math.sin(TURN)
world = lambda x, z: (x * c - z * s, x * s + z * c)        # grid frame -> tour coordinates
CX, CZ = (-10 * c + 20 * s, 10 * s + 20 * c)               # the compound's middle (-10, 20), in the grid frame
flat = lambda pts: [round(v, 1) for p in pts for v in world(*p)]
canal_z = lambda x: 1105 + 30 * math.sin(x / 170)          # a winding canal across the grid, ~1.1 km out


def road_lines():
    out, top = [], R + 60
    for k in range(-15, 16):
        v = (k + 0.5) * S
        if abs(v) >= top:
            continue
        w = 12 if k % 4 == 0 else 7.5 if k % 2 == 0 else 5
        half = math.sqrt(top * top - v * v)
        for axis in 'xz':                                   # x = v (runs along z), then z = v (runs along x)
            cv, cu = (CX, CZ) if axis == 'x' else (CZ, CX)
            spans = [(-half, half)]
            if abs(v - cv) < CLEAR_R:                       # stop short of the compound
                d = math.sqrt(CLEAR_R ** 2 - (v - cv) ** 2)
                spans = [(-half, cu - d), (cu + d, half)]
            for a, b in spans:
                if b - a < 20:
                    continue
                pts = [(v, a), (v, b)] if axis == 'x' else [(a, v), (b, v)]
                out.append([w] + flat(pts))
    return out


def rect(x0, z0, x1, z1):
    return [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]


def blob(x, z, rx, rz, n=28):
    return [(x + rx * (1 + 0.12 * math.sin(3 * a + 1) + 0.08 * rng.uniform(-1, 1)) * math.cos(a),
             z + rz * (1 + 0.12 * math.cos(2 * a) + 0.08 * rng.uniform(-1, 1)) * math.sin(a))
            for a in (2 * math.pi * i / n for i in range(n))]


def main():
    buildings, green, water = [], [], []
    add = lambda h, pts: buildings.append([round(h, 1), rng.randrange(5)] + flat(pts))
    for i in range(-14, 14):
        for j in range(-14, 14):
            x0, x1, z0, z1 = i * S + 0.5 * S, (i + 1) * S + 0.5 * S, j * S + 0.5 * S, (j + 1) * S + 0.5 * S
            bx, bz = (x0 + x1) / 2, (z0 + z1) / 2
            r = math.hypot(*world(bx, bz))
            if r > R - 40 or math.hypot(bx - CX, bz - CZ) < CLEAR_R + 50:
                continue
            x0, x1, z0, z1 = x0 + 12, x1 - 12, z0 + 12, z1 - 12      # half a road + a setback
            if min(abs(canal_z(x) - z) for x in (x0, bx, x1) for z in (z0 - 20, bz, z1 + 20)) < S / 2 + 20:
                if rng.random() < 0.6:
                    green.append(flat(rect(x0, z0, x1, z1)))         # green banks along the canal
                continue
            roll, near = rng.random(), r < 450                       # nearer the site: more open plots
            if roll < 0.07:
                green.append(flat(rect(x0 + 2, z0 + 2, x1 - 2, z1 - 2)))
            elif roll < 0.10:
                water.append(flat(blob(bx, bz, (x1 - x0) * 0.42, (z1 - z0) * 0.38)))
            elif roll < (0.42 if near else 0.22):                    # an empty plot: half of them grassed, with trees
                if rng.random() < 0.5:
                    green.append(flat(rect(x0 + 4, z0 + 4, x1 - 4, z1 - 4)))
            elif roll < (0.52 if near else 0.34):                    # a cluster of towers
                n = rng.choice([2, 3, 4])
                for k in range(n):
                    w = rng.uniform(22, 30)
                    tx = x0 + 8 + (k % 2) * ((x1 - x0) - w - 16)
                    tz = z0 + 8 + (k // 2) * ((z1 - z0) - w - 16)
                    add(rng.randint(15, 26) * 3.1 + 2, rect(tx, tz, tx + w, tz + w))
            else:                                                    # rows of mid-rise flats, or houses far out
                small = r > 1200 and rng.random() < 0.35
                z = z0
                while True:
                    d = rng.uniform(9, 12) if small else rng.uniform(12, 18)
                    if z + d > z1:
                        break
                    x = x0
                    while True:
                        l = rng.uniform(10, 14) if small else rng.uniform(24, 46)
                        if x + l > x1:
                            break
                        if rng.random() > 0.15:
                            floors = rng.choice([2, 2, 3]) if small else rng.choice([4, 4, 5, 5, 6, 7, 8])
                            add(floors * 3.1 + 0.6, rect(x, z, x + l, z + d))
                        x += l + (rng.uniform(5, 8) if small else rng.uniform(10, 16))
                    z += d + (rng.uniform(6, 10) if small else rng.uniform(14, 20))
    xs = [x / 2 for x in range(-2 * (R + 200), 2 * (R + 200) + 1, 120)]
    canal = [18] + flat([(x, canal_z(x)) for x in xs if math.hypot(*world(x, canal_z(x))) < R + 150])
    out = {'source': 'generic town, tools/make_city.py', 'buildings': buildings, 'roads': road_lines(),
           'water': water, 'green': green, 'streams': [canal]}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    print(f"{len(buildings)} buildings, {len(out['roads'])} roads, {len(green)} greens, {len(water)} lakes -> {OUT}")


if __name__ == '__main__':
    main()
