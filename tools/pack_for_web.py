"""Pack binary assets as base64 .txt so the artifact host will serve them.

The host serves only known types (no .gltf/.bin/.hdr), so each model's glTF + .bin
becomes one GLB (textures stay as JPGs beside it) and the sky HDR is copied as-is;
both are base64-encoded into <name>.txt. main.js decodes them.
Re-run after fetch_assets.py. Usage: python3 -I tools/pack_for_web.py
"""
import base64, glob, json, os, struct

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')


def glb(gltf_path):
    j = json.load(open(gltf_path))
    (buf,) = j['buffers']  # every Poly Haven model here has exactly one buffer
    data = open(os.path.join(os.path.dirname(gltf_path), buf.pop('uri')), 'rb').read()
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    data += b'\0' * (-len(data) % 4)
    head = struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(data))
    return head + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(data), 0x004E4942) + data


def write(path, raw):
    with open(path, 'w') as f:
        f.write(base64.b64encode(raw).decode())


if __name__ == '__main__':
    for g in glob.glob(f'{ROOT}/models/*/*.gltf'):
        write(g[:-5] + '.glb.txt', glb(g))
    write(f'{ROOT}/hdri/sky_1k.hdr.txt', open(f'{ROOT}/hdri/sky_1k.hdr', 'rb').read())
    print('packed')
