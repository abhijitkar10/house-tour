# Flat A walkthrough

A first-person 3D tour of a 4 BHK flat (Flat A), built from the developer's published floor plan.
Three.js in the browser, no build step.

Live: https://abhijitkar10.github.io/house-tour/

## Run

```bash
python3 -m http.server 8765 --directory ~/house-tour
```

Then open http://localhost:8765. Once it has loaded, choose **Scroll tour** or **Walk around**; the switch at the top of the panel changes between them any time.

In Walk around you walk as a 1.74 m person, seen from over the shoulder; press V (or the panel button) for first person at their eye height. Click the view and the mouse steers, as in a game; Esc lets go. Where the pointer can't be locked, drag to look instead. Walk with WASD or the arrow keys, hold Shift to run, scroll to zoom the camera, and click the floor or the minimap to jump.

Doors take care of themselves. The person collides as a circle, so clipping a jamb slides you into the opening. Heading into a doorway also nudges you toward its centre line. The camera moves in behind your head before a door, so it follows you through the opening instead of catching the wall beside it.

Doors, wardrobes, curtains, fans, TVs and lights can be switched: aim at one with the centre dot and press E, or click it. L switches the lights of the room you're standing in.

The person can also use things. Aim at one and press E, or click it:
- Sofas, dining and balcony chairs, and toilets: sit down.
- Beds: lie down.
- Basins: wash your hands, with the tap running.
- Showers and the hob: turn them on or off.

Moving, or pressing E again, stands him back up. While seated you can still reach a TV across the room. Seat heights are worked out from his body: thighs rest on the seat, shins are upright and feet sit flat on the floor. The toilet seat is 49 cm, just above his 47 cm knee, so his thighs stay almost level.

Mirrors are real reflections and show the person even in first person:
- the round mirror in each bathroom
- one full-length mirror door on every wardrobe
- the mirror above the shoe cabinet at the entrance

Each one renders the scene a second time, so only the nearest mirror in view (within 4.5 m) reflects. The rest show a plain metal pane.

**Scroll tour** turns the page into a scrolling walkthrough. Scrolling moves the camera along a walkable route through ten stops (`STORY` in `js/plan.js`), and a card shows each room's size from the drawing. The route is found on a 10 cm grid around everything solid. The card also has a slider for the whole tour and a **Play** button. Play walks the route on its own at 1.1 m/s and pauses 2.5 s at each stop, about 76 s in all. Scrolling, the slider or a room button takes over from it. Moving and turning are both eased twice, so starts, stops and corners glide. Click a room to jump to its stop, and **Walk around** to carry on on foot from where you are.

## Layout

- `js/plan.js`: everything placed from the developer's plan, in plan pixels. It covers walls, openings, floors, baths, false ceilings, accent walls, furniture, lights, viewpoints and the scroll tour's stops.
- `js/main.js`: the scene, building shell, the two towers, lighting, the person and camera, the switchable things, the minimap and the scroll tour.
- `js/furniture.js`: procedural furniture builders. Each one returns a group in metres with its front facing +Z.
- `js/materials.js`: the PBR material library and the colour palette.
- `js/city.js`: the surroundings (buildings, roads, water, greens, trees), drawn from `assets/city/city.json`.

## Tools

- `tools/fetch_assets.py`: downloads Poly Haven textures and models into `assets/`.
- `tools/pack_for_web.py`: packs each glTF and its bin into a base64 `.glb.txt`, plus the HDRI. The artifact host only serves text and image types. Run it again after you add or change a model.
- `tools/make_city.py`: makes the generic town in `assets/city/city.json`. It is seeded, so every run gives the same town.
- `tools/fetch_city.py`: pulls the real OpenStreetMap neighbourhood instead, into `assets/city/city_real.json`. It reads the map pin from `tools/site.json`. Neither file is in the repo, so the public site never shows the real place.

## Design notes

- The palette follows the 60-30-10 rule: 60% warm-white walls and ivory floor, 30% wood plus oatmeal or camel upholstery, and 10% one earth-tone accent per room plus brass. Because the walls are warm, the secondary colours stay warm too (olive, rust, camel).
- The living room and all four baths follow the user's inspiration photo:
  - a whitewashed ledgestone feature wall (procedural texture that doubles as its own bump map)
  - a charred-wood beam console
  - ivory boucle sofas facing each other
  - a layered pale oak coffee table
  - silver-grey velvet drapes and blue-grey cushions
  - matte black fittings
- The baths are modern:
  - 600×1200 mm porcelain slabs, floor to ceiling, and a greige version on the floor
  - a floating fluted pale-oak vanity with a quartz top, a vessel basin and a wall mixer
  - a round mirror with a glow behind it
  - a wall-hung WC with a black flush plate
  - a walk-in shower with a glossy sage stack-tile wall (75×300 mm) and a lit niche
  - frameless glass, a linear drain, a ceiling rain head and a hand shower on a rail
- The kitchen:
  - pale-oak wall cabinets run up to the ceiling, with the hood boxed in to match
  - handleless charcoal base units with black gola channels and a white quartz top
  - a white stack-tile backsplash, cut around the window
  - the floor is the same greige porcelain as the baths
- Procedural tiles (`slabTile`, `stackTile` in `js/materials.js`) draw on a canvas, so they need no downloads. Wall-mounted bath parts sit 12 mm out to clear the wall tile.
- False ceilings are a 0.6 m gypsum band, 0.3 m deep, with a 35 mm profile light set into it.

## Sources and accuracy

- The floor plan comes from the developer's published plan and the flat's working drawing.
- Textures, models and the HDRI are from Poly Haven (CC0).
- The surroundings are a made-up town, not the real neighbourhood.
- The position of the second tower is approximate.
