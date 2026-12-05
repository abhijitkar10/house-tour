"""Real surroundings for the tour from OpenStreetMap (© OpenStreetMap contributors, ODbL).

Downloads buildings, roads, water and green areas around the site (cached in tools/.cache)
and writes assets/city/city_real.json (private) in tour world coordinates: metres, x = plan right, z = plan down,
origin = the flat's plan origin. Usage: python3 -I tools/fetch_city.py
"""
import json, math, os, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, '.cache', 'osm_area.json')
OUT = os.path.join(HERE, '..', 'assets', 'city', 'city_real.json')  # private: not in the public repo

# Site: the developer's map pin sits on the road edge; the tower is put ~60 m E / 50 m N of it, inside the cleared
# plot seen on satellite images (approximate). The pin and the download box live in tools/site.json, which is kept
# out of the public repo: {"pin": [lat, lon], "bbox": [south, west, north, east]}.
with open(os.path.join(HERE, 'site.json')) as f:
    _site = json.load(f)
PIN = tuple(_site['pin'])
SITE = (PIN[0] + 50 / 110540, PIN[1] + 60 / (111320 * math.cos(math.radians(PIN[0]))))
UP_BEARING = -20     # compass bearing of plan-up: the working drawing's north arrow is 20° clockwise of plan-up
RADIUS = 1800        # metres of real data around the site; filler beyond
FLOOR_H = 3.1
BBOX = tuple(_site['bbox'])

QUERY = """[out:json][timeout:160];(
way["building"]({b});relation["building"]({b});way["highway"]({b});
way["natural"="water"]({b});relation["natural"="water"]({b});way["waterway"]({b});
way["landuse"]({b});way["leisure"]({b});relation["leisure"]({b});way["natural"~"wood|scrub|grassland|wetland"]({b});
);out geom tags;"""

ROAD_W = {'trunk': 12, 'primary': 12, 'secondary': 10, 'tertiary': 9, 'unclassified': 6, 'residential': 5,
          'living_street': 4.5, 'service': 3.5, 'primary_link': 6, 'secondary_link': 6, 'tertiary_link': 6, 'track': 3}
GREEN = {('leisure', 'park'), ('leisure', 'garden'), ('leisure', 'pitch'), ('leisure', 'recreation_ground'),
         ('landuse', 'grass'), ('landuse', 'flowerbed'), ('landuse', 'recreation_ground'), ('landuse', 'farmland'),
         ('natural', 'grassland'), ('natural', 'wood'), ('natural', 'scrub'), ('natural', 'wetland'), ('leisure', 'playground')}


def fetch():
    if not os.path.exists(CACHE):
        os.makedirs(os.path.dirname(CACHE), exist_ok=True)
        b = ','.join(map(str, BBOX))
        body = urllib.parse.urlencode({'data': QUERY.format(b=b)}).encode()
        req = urllib.request.Request('https://overpass-api.de/api/interpreter', body, {'User-Agent': 'house-tour/1.0'})
        with urllib.request.urlopen(req, timeout=200) as r, open(CACHE, 'wb') as f:
            f.write(r.read())
    return json.load(open(CACHE))['elements']


def to_world():
    up = math.radians(UP_BEARING)
    north = (-math.sin(up), -math.cos(up))   # plan-up has bearing UP_BEARING, so north = plan-up turned back by it
    east = (-north[1], north[0])
    kx = 111320 * math.cos(math.radians(SITE[0]))

    def f(p):
        e, n = (p['lon'] - SITE[1]) * kx, (p['lat'] - SITE[0]) * 110540
        return (round(e * east[0] + n * north[0], 1), round(e * east[1] + n * north[1], 1))
    return f


def area(pts):
    return abs(sum(pts[i][0] * pts[i - 1][1] - pts[i - 1][0] * pts[i][1] for i in range(len(pts)))) / 2


def height(tags, a, oid):
    """Real levels/height when mapped; otherwise a footprint-based estimate (seeded per building)."""
    if 'height' in tags:
        try: return float(tags['height'].split()[0])
        except ValueError: pass
    if 'building:levels' in tags:
        try: return max(1, float(tags['building:levels'])) * FLOOR_H + 1
        except ValueError: pass
    r = ((oid * 2654435761) % 1000) / 1000
    kind = tags.get('building')
    if kind == 'construction': return 6 + r * 18
    if a < 120: return (1 + round(r * 2)) * FLOOR_H          # village houses: G to G+2
    if a < 400: return (3 + round(r * 2)) * FLOOR_H          # G+2..G+4 walk-ups
    if a < 1500: return ((12 + round(r * 6)) if kind == 'apartments' else (4 + round(r * 6))) * FLOOR_H
    return (5 + round(r * 5)) * FLOOR_H                      # IT parks, malls, institutions


def main():
    w = to_world()
    out = {'source': '© OpenStreetMap contributors (ODbL)', 'buildings': [], 'roads': [], 'water': [], 'green': [], 'streams': []}
    for e in fetch():
        t, g = e.get('tags', {}), e.get('geometry')
        if not g:
            continue
        pts = [w(p) for p in g]
        if min(math.hypot(*p) for p in pts) > RADIUS:
            continue
        flat = [c for p in pts for c in p]
        closed = len(pts) > 3 and pts[0] == pts[-1]
        if 'building' in t and closed:
            if min(math.hypot(*p) for p in pts) < 60:   # our own tower stands here
                continue
            a = area(pts)
            out['buildings'].append([round(height(t, a, e['id']), 1), e['id'] % 5] + flat[:-2])
        elif t.get('highway') in ROAD_W:
            out['roads'].append([ROAD_W[t['highway']] * (0.75 if t.get('oneway') == 'yes' else 1)] + flat)
        elif t.get('natural') == 'water' and closed:
            out['water'].append(flat[:-2])
        elif t.get('waterway') in ('canal', 'stream', 'river', 'drain'):
            out['streams'].append([12 if t['waterway'] in ('canal', 'river') else 3] + flat)
        elif closed and any((k, t.get(k)) in GREEN for k in ('leisure', 'landuse', 'natural')):
            out['green'].append(flat[:-2])
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(out, open(OUT, 'w'), separators=(',', ':'))
    print({k: len(v) for k, v in out.items() if isinstance(v, list)}, round(os.path.getsize(OUT) / 1024), 'KB')


if __name__ == '__main__':
    main()
