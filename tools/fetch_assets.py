"""Download CC0 textures, models and HDRIs from Poly Haven into ../assets.

Re-runnable: skips files that already exist. Usage: python3 -I tools/fetch_assets.py
"""
import json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
API = 'https://api.polyhaven.com/files/'
UA = {'User-Agent': 'house-tour-asset-fetch/1.0'}

TEXTURES = """large_floor_tiles_02 marble_tiles marble_01 laminate_floor_02 wood_floor herringbone_parquet
floor_tiles_06 square_tiles_03 wood_floor_deck patio_tiles painted_plaster_wall white_plaster_02
long_white_tiles square_tiled_wall rounded_square_tiled_wall beige_wall_001 oak_veneer_01 walnut_veneer
white_oak_veneer kitchen_wood wood_table_001 fabric_pattern_07 wool_boucle rough_linen velour_velvet
cotton_jersey poly_wool_herringbone hessian_230 quatrefoil_jacquard_fabric leather_white brown_leather
granite_tile grey_cartago_02 leafy_grass""".split()

MODELS = """Sofa_01 sofa_02 sofa_03 ArmChair_01 modern_arm_chair_01 mid_century_lounge_chair Ottoman_01
CoffeeTable_01 modern_coffee_table_01 modern_coffee_table_02 coffee_table_round_01 side_table_01
side_table_tall_01 dining_chair_02 gallinera_chair gallinera_table modern_wooden_cabinet drawer_cabinet
ClassicNightstand_01 painted_wooden_nightstand wooden_display_shelves_01 ceiling_fan modern_ceiling_lamp_01
desk_lamp_arm_01 potted_plant_01 potted_plant_02 potted_plant_04 pachira_aquatica_01 calathea_orbifolia_01
anthurium_botany_01 planter_box_01 planter_box_02 ceramic_vase_01 ceramic_vase_02 ceramic_vase_03
ceramic_vase_04 decorative_book_set_01 book_encyclopedia_set_01 hanging_picture_frame_01
hanging_picture_frame_02 hanging_picture_frame_03 fancy_picture_frame_01 brass_diya_lantern brass_vase_01
outdoor_table_chair_set_01 grass_medium_01 fern_02 exterior_aircon_unit mantel_clock_01
vintage_electric_kettle jug_01 brass_pot_01 carved_wooden_plate""".split()

HDRIS = ['bloem_hill_01', 'castel_st_angelo_roof']

TEX_MAPS = {'diff': 'Diffuse', 'nor': 'nor_gl', 'rough': 'Rough'}


def get(url, dest):
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        return 0
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=120) as r, open(dest + '.part', 'wb') as f:
        f.write(r.read())
    os.replace(dest + '.part', dest)
    return os.path.getsize(dest)


def files(asset):
    req = urllib.request.Request(API + asset, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def texture(tid):
    fs = files(tid)
    for short, key in TEX_MAPS.items():
        if key in fs:
            get(fs[key]['1k']['jpg']['url'], f'{ROOT}/tex/{tid}/{short}.jpg')
    return tid


def model(mid):
    g = files(mid)['gltf']['1k']['gltf']
    base = f'{ROOT}/models/{mid}'
    get(g['url'], f'{base}/{mid}.gltf')
    for rel, info in g.get('include', {}).items():
        get(info['url'], os.path.join(base, rel))
    return mid


def hdri(hid):
    fs = files(hid)
    get(fs['hdri']['1k']['hdr']['url'], f'{ROOT}/hdri/{hid}_1k.hdr')
    get(fs['tonemapped']['url'], f'{ROOT}/hdri/{hid}_tonemapped.jpg')
    return hid


def run(fn, items):
    with ThreadPoolExecutor(8) as ex:
        for it, fut in [(i, ex.submit(fn, i)) for i in items]:
            try:
                print('ok', fut.result(), flush=True)
            except Exception as e:  # keep going; a missing asset falls back to procedural/colour
                print('FAIL', it, e, flush=True)


if __name__ == '__main__':
    run(hdri, HDRIS)
    run(texture, TEXTURES)
    run(model, MODELS)
    print('done', flush=True)
