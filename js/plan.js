// Flat A (4 BHK), on an even floor.
// Traced from the developer's "Tower 1 typical floors" plan. All coordinates are pixels in
// assets/plan/flatA.png (crop of that plan); 14.45 px = 1 ft (checked against the room labels).
export const PX = 0.3048 / 14.45;          // metres per plan pixel
export const ORIGIN = [116, 11];            // plan pixel that maps to world (0, 0)
export const H = 2.9;                       // floor-to-ceiling (m)
export const DOOR_H = 2.1;

// Solid walls, full height: [x0, y0, x1, y1] in plan px (auto-extracted from the drawing, then checked by eye)
export const WALLS = [
  [116, 11, 132, 257], [349, 11, 378, 20], [454, 11, 572, 25], [132, 12, 167, 18], [210, 12, 260, 18],
  [378, 12, 411, 18], [349, 21, 353, 64], [369, 21, 378, 64], [353, 21, 369, 58], [558, 26, 572, 40], [565, 40, 572, 53],
  [254, 57, 260, 140], [260, 58, 300, 64], [329, 58, 349, 64], [353, 58, 369, 64], [374, 65, 378, 140],
  [257, 136, 338, 140], [566, 138, 572, 197], [132, 183, 254, 187], [325, 183, 565, 187], [455, 188, 565, 197],
  [494, 197, 501, 217], [116, 309, 122, 415], [494, 331, 501, 350], [501, 343, 572, 350], [355, 345, 494, 349],
  [565, 350, 572, 373], [355, 392, 359, 518], [566, 474, 572, 534], [116, 481, 122, 531], [122, 496, 210, 513],
  [444, 499, 565, 513], [210, 508, 301, 512], [359, 508, 444, 513], [439, 513, 443, 550], [245, 548, 249, 588],
  [116, 560, 122, 617], [249, 560, 254, 564], [296, 560, 391, 564], [565, 563, 572, 621], [387, 565, 391, 778],
  [297, 566, 301, 607], [122, 584, 245, 588], [439, 585, 565, 589], [297, 647, 301, 778], [337, 650, 387, 654],
  [116, 660, 132, 797], [565, 721, 572, 778], [558, 750, 565, 778], [471, 764, 558, 778], [391, 770, 428, 777],
  [132, 771, 160, 778], [272, 771, 297, 778], [301, 771, 310, 777], [344, 771, 387, 777],
];

// Openings. type: window | vent | slider | grill | door | arch | main
// door/main: hinge = plan px of the hinge, dir = direction the leaf points from the hinge ([dx,dy] unit, plan axes)
export const OPENINGS = [
  { type: 'main',   r: [116, 257, 132, 309], hinge: [124, 258], dir: [0, 1] },            // entrance (closed)
  { type: 'window', r: [167, 11, 210, 18] },                                               // kitchen, over the sink
  { type: 'grill',  r: [260, 11, 349, 18] },                                               // utility
  { type: 'window', r: [411, 11, 454, 18] },                                               // bedroom 1
  { type: 'slider', r: [565, 53, 572, 138] },                                              // bedroom 1 -> 4' balcony
  { type: 'vent',   r: [300, 58, 329, 64] },                                               // toilet 1 -> utility
  { type: 'slider', r: [494, 217, 501, 331] },                                             // dining -> 5' balcony
  { type: 'window', r: [565, 373, 572, 474], sill: 0.6 },                                  // bedroom 2
  { type: 'vent',   r: [565, 534, 572, 563] },                                             // toilet 3
  { type: 'window', r: [565, 621, 572, 721], sill: 0.6 },                                  // bedroom 4 (east)
  { type: 'window', r: [428, 771, 471, 778] },                                             // bedroom 4 (south)
  { type: 'vent',   r: [310, 771, 344, 777] },                                             // toilet 4
  { type: 'window', r: [160, 771, 272, 778], sill: 0.6 },                                  // bedroom 3 (south)
  { type: 'window', r: [116, 617, 122, 660] },                                             // bedroom 3 (west)
  { type: 'vent',   r: [116, 531, 122, 560] },                                             // toilet 2
  { type: 'window', r: [116, 415, 122, 481] },                                             // living
  { type: 'door',   r: [254, 18, 260, 57],   hinge: [257, 18],  dir: [-1, 0] },            // kitchen -> utility
  { type: 'door',   r: [254, 140, 260, 183], hinge: [257, 182], dir: [-1, 0] },           // kitchen -> lobby (drawn)
  { type: 'arch',   r: [254, 183, 325, 187] },                                             // living -> kitchen lobby
  { type: 'door',   r: [338, 136, 374, 140], hinge: [370, 138], dir: [0, -1] },            // toilet 1
  { type: 'door',   r: [374, 140, 378, 183], hinge: [376, 141], dir: [-1, 0] },            // bedroom 1
  { type: 'door',   r: [355, 349, 359, 392], hinge: [357, 350], dir: [1, 0] },             // bedroom 2
  { type: 'door',   r: [245, 513, 249, 548], hinge: [247, 514], dir: [-1, 0] },            // toilet 2
  { type: 'door',   r: [355, 518, 359, 560], hinge: [357, 519], dir: [1, 0] },             // hall -> bedroom 4 suite
  { type: 'door',   r: [254, 560, 296, 564], hinge: [295, 562], dir: [0, 1] },             // bedroom 3
  { type: 'arch',   r: [297, 607, 301, 647] },                                             // bedroom 3 -> dress
  { type: 'door',   r: [301, 650, 337, 654], hinge: [303, 652], dir: [0, 1] },             // toilet 4
  { type: 'door',   r: [439, 550, 443, 585], hinge: [441, 584], dir: [1, 0] },             // toilet 3
  { type: 'arch',   r: [391, 585, 439, 589] },                                             // bedroom 4 entry
];

// Floors laid over the base tile slab. [x0,y0,x1,y1], material
export const FLOORS = [
  { r: [132, 18, 254, 183], mat: 'porcelainFloor' },   // kitchen
  { r: [260, 18, 349, 58],  mat: 'porcelainFloor' },   // utility
  { r: [378, 18, 565, 183], mat: 'floorWood' },   // bedroom 1
  { r: [359, 349, 565, 499], mat: 'floorWood' },  // bedroom 2
  { r: [122, 588, 297, 771], mat: 'floorWood' },  // bedroom 3
  { r: [254, 564, 297, 588], mat: 'floorWood' },  // bedroom 3 entry nook
  { r: [301, 564, 387, 650], mat: 'floorWood' },  // dress
  { r: [391, 589, 565, 771], mat: 'floorWood' },  // bedroom 4
];

// Toilets: tiled floor + wall tiles to 2.1 m on the inside faces
export const BATHS = [
  [260, 64, 374, 136],   // toilet 1
  [122, 513, 245, 584],  // toilet 2
  [443, 513, 565, 585],  // toilet 3
  [301, 654, 387, 771],  // toilet 4
];

// Outdoor: balconies + the double-height sky garden (even floors)
export const OUTDOOR = [
  { r: [572, 12, 630, 150],  mat: 'deck',  rails: ['top', 'right', 'bottom'], ceiling: 1 },  // 4' balcony
  { r: [501, 197, 572, 343], mat: 'deck',  rails: [], ceiling: 1 },                          // 5' balcony
  { r: [572, 183, 630, 350], mat: 'grass', rails: ['top', 'right', 'bottom'], ceiling: 2 },  // sky garden
];

// Rooms: label + spot to stand (plan px) + yaw to face (deg, 0 = looking toward plan-top)
export const ROOMS = [
  { name: 'Entrance',   at: [205, 283], look: 90 },   // a step in, so the third-person camera has room
  { name: 'Living',     at: [330, 470], look: -35 },
  { name: 'Dining',     at: [330, 230], look: 95 },
  { name: 'Kitchen',    at: [215, 150], look: -20 },
  { name: 'Bedroom 1 (mandir)', at: [548, 132], look: -40 },
  { name: 'Bedroom 2',  at: [420, 380], look: 120 },
  { name: 'Master bedroom', at: [270, 620], look: -120 },
  { name: 'Bedroom 4',  at: [420, 620], look: 140 },
  { name: 'Balcony + sky garden', at: [530, 270], look: 90 },
  { name: '4′ balcony', at: [598, 70], look: 150 },  // between the two chairs: one chair and the view
];

// The scroll tour: stops in walking order (names from ROOMS), sizes as printed on the drawing.
export const STORY = [
  { name: 'Entrance', text: 'In through the main door. The living room, dining area and kitchen all open off the foyer.' },
  { name: 'Living', size: '22′3″ × 16′1″', text: 'Two ivory sofas in an L around a square oak coffee table, the TV on a whitewashed stone wall.' },
  { name: 'Dining', size: '11′0″ × 9′8″', text: 'A 2.4 m table that seats eight, with a sliding door out to the balcony.' },
  { name: 'Balcony + sky garden', size: '5′ wide', text: 'The balcony off the dining area opens onto the double-height sky garden that even floors get.' },
  { name: 'Kitchen', size: '11′5″ × 8′2″', text: 'Counters on two walls with the hob and the sink, and the utility area through the far door.' },
  { name: 'Bedroom 1 (mandir)', size: '11′5″ × 13′0″', text: 'The bed and a wide mandir unit along one wall, an oak wardrobe opposite, the 4′ balcony through the slider.' },
  { name: '4′ balcony', size: '4′ wide', text: 'Two lounge chairs facing the view.' },
  { name: 'Bedroom 2', size: '11′0″ × 14′3″', text: 'A bed, a white wardrobe and a TV unit across from the bed.' },
  { name: 'Bedroom 4', size: '12′7″ × 12′1″', text: 'A bed, a white wardrobe and a TV unit across from the bed.' },
  { name: 'Master bedroom', size: '12′8″ × 12′1″', text: 'A walnut wardrobe, a TV across from the bed, and a dressing area that leads to its own toilet.' },
];

// Furniture. b = builder in furniture.js, glb = Poly Haven model id. at = plan px (centre),
// rot = deg (0 = front faces plan-down / +Z, 90 = faces plan-right), y = lift (m), o = builder options
export const FURNITURE = [
  // living + foyer, placed as in the working drawing: an L of two 2.2 m sofas in the corner by the window and the end
  // wall, side table in that corner, square coffee table, TV unit on the kitchen wall, AC on the end wall.
  // Finishes after the inspiration photo: whitewashed ledgestone TV wall (ACCENTS), charred-wood console, ivory boucle.
  { b: 'tvUnit', at: [215, 197], o: { w: 1.65, h: 0.3, mat: 'charredWood' } },
  { b: 'tv', at: [215, 190], y: 0.95, o: { w: 1.45 } },
  { b: 'sofa', at: [147, 390], rot: 90, o: { w: 2.2, d: 0.8, mat: 'fabricIvory', accent: 'velvetMist' } },
  { b: 'sofa', at: [216, 460], rot: 180, o: { w: 2.2, d: 0.8, mat: 'fabricIvory', accent: 'velvetMist' } },
  { b: 'rug', at: [198, 391], o: { w: 2.95, l: 2.13, mat: 'rug' } },
  { b: 'coffeeTable', at: [217, 394], o: { w: 1.0, d: 1.0, style: 'oak' } },
  { glb: 'ceramic_vase_04', at: [217, 394], y: 0.4 },
  { b: 'sideTable', at: [144, 462], o: { style: 'dark' } },
  { glb: 'potted_plant_04', at: [144, 462], y: 0.55 },
  { glb: 'ceramic_vase_02', at: [185, 197], y: 0.52 },
  { glb: 'book_encyclopedia_set_01', at: [244, 197], y: 0.52, rot: 180 },
  { b: 'curtains', at: [126, 448], rot: 90, o: { w: 1.7, mat: 'velvetSilver' } },
  { b: 'splitAC', at: [269, 503], rot: 180 },
  { b: 'canvasArt', at: [186, 495], rot: 180, y: 1.2, o: { w: 1.0, h: 0.8 } },
  { b: 'shoeCabinet', at: [141, 222], rot: 90, o: { w: 1.0, glass: true } },
  { glb: 'brass_diya_lantern', at: [141, 212], y: 0.9 },
  { glb: 'ceiling_fan', at: [217, 394], ceil: true },
  { b: 'ceilingLight', at: [230, 440] },
  { b: 'ceilingLight', at: [172, 250] },
  // dining, placed as in the working drawing (table centre, console on the end wall, AC over the slider).
  // 8 seats as asked (the drawing shows 6): 2.4 m table, four a side, ends left free so the balcony slider stays clear.
  { b: 'diningTable', at: [408, 268], o: { w: 2.4, d: 1.0 } },
  { glb: 'dining_chair_02', at: [365, 233], rot: 0 },
  { glb: 'dining_chair_02', at: [394, 233], rot: 0 },
  { glb: 'dining_chair_02', at: [422, 233], rot: 0 },
  { glb: 'dining_chair_02', at: [451, 233], rot: 0 },
  { glb: 'dining_chair_02', at: [365, 303], rot: 180 },
  { glb: 'dining_chair_02', at: [394, 303], rot: 180 },
  { glb: 'dining_chair_02', at: [422, 303], rot: 180 },
  { glb: 'dining_chair_02', at: [451, 303], rot: 180 },
  { b: 'pendant', at: [388, 268] },
  { b: 'pendant', at: [428, 268] },
  { glb: 'ceramic_vase_01', at: [408, 268], y: 0.76 },
  { b: 'sideboard', at: [423, 338], rot: 180, o: { w: 1.15, d: 0.3 } },
  { glb: 'ceramic_vase_04', at: [405, 338], y: 0.82 },
  { glb: 'fancy_picture_frame_01', at: [424, 344], rot: 180, y: 1.6, wall: true },
  { b: 'curtains', at: [480, 274], rot: -90, o: { w: 2.5, mat: 'velvetSilver' } },  // ceiling track, in front of the AC
  { b: 'splitAC', at: [489, 263], rot: -90 },
  // kitchen + utility
  { b: 'counterRun', at: [146, 100], rot: 90, o: { w: 3.48, hobAt: -0.32 } },
  { b: 'counterRun', at: [191, 32], rot: 0, o: { w: 1.3, sinkAt: 0.08, win: [-0.51, 0.4] } },  // window x 167-210 behind
  { b: 'upperCabinets', at: [140, 58], rot: 90, o: { w: 1.7 } },
  { b: 'upperCabinets', at: [140, 160], rot: 90, o: { w: 0.95 } },
  { b: 'chimney', at: [144, 115], rot: 90 },
  { b: 'fridge', at: [238, 109], rot: -90 },
  { glb: 'vintage_electric_kettle', at: [146, 62], y: 0.89, rot: 90 },
  { glb: 'brass_pot_01', at: [146, 150], y: 0.89 },
  { glb: 'jug_01', at: [215, 30], y: 0.89 },
  { b: 'ceilingLight', at: [193, 100] },
  { b: 'washingMachine', at: [334, 35], rot: -90 },
  // bedroom 1 (mandir), as in the working drawing: bed along the north wall with its head toward the mandir, a wide
  // mandir unit further along the same wall, wardrobe on the opposite wall, AC over the balcony slider. No TV drawn.
  { b: 'bed', at: [425, 61], rot: -90, o: { w: 1.5, l: 1.95, mat: 'fabricOatmeal', accent: 'velvetOchre' } },
  { b: 'mandir', at: [517, 37], o: { w: 1.7, d: 0.5 } },
  { glb: 'brass_diya_lantern', at: [505, 41], y: 0.77 },
  { b: 'rug', at: [425, 120], o: { w: 2.0, l: 0.9, mat: 'rug' } },
  { b: 'wardrobe', at: [518, 168], rot: 180, o: { glass: true, w: 1.7, style: 'oak' } },
  { b: 'splitAC', at: [560, 103], rot: -90 },
  { b: 'curtains', at: [432, 19], o: { w: 1.3 } },
  { b: 'curtains', at: [551, 97], rot: -90, o: { w: 2.0 } },  // ceiling track, in front of the AC
  { glb: 'hanging_picture_frame_01', at: [379, 61], rot: 90, y: 1.6, wall: true },
  { b: 'ceilingFan', at: [470, 100] },
  // 4' balcony
  // two lounge chairs facing the view, either side of the slider's open half (a bistro set filled the 1.2 m width)
  { glb: 'gallinera_chair', at: [600, 32], rot: 90 },
  { glb: 'gallinera_chair', at: [600, 108], rot: 90 },
  { glb: 'planter_box_01', at: [600, 138] },
  // dining balcony + sky garden
  // chairs out at the sky-garden edge facing the view; the open half of the slider (y 217-274) stays clear
  { glb: 'gallinera_chair', at: [588, 245], rot: 90 },
  { glb: 'gallinera_chair', at: [588, 295], rot: 90 },
  { glb: 'planter_box_02', at: [540, 335] },
  { b: 'planterBox', at: [601, 192], o: { w: 1.1, d: 0.4 } },
  { b: 'planterBox', at: [601, 341], o: { w: 1.1, d: 0.4 } },
  { glb: 'potted_plant_01', at: [618, 216] },
  { glb: 'potted_plant_02', at: [618, 320] },
  // bedroom 2, as in the working drawing
  { b: 'bed', at: [489, 454], rot: 180, o: { w: 1.5, l: 1.9, mat: 'fabricOatmeal', accent: 'velvetOlive' } },
  { b: 'nightstand', at: [444, 489], rot: 180, o: { w: 0.4 } },
  { b: 'nightstand', at: [534, 489], rot: 180, o: { w: 0.4 } },
  { b: 'tableLamp', at: [444, 489], y: 0.5 },
  { b: 'tableLamp', at: [534, 489], y: 0.5 },
  { b: 'wardrobe', at: [373, 463], rot: 90, o: { glass: true, w: 1.5, style: 'white' } },
  { b: 'tvUnit', at: [487, 357], o: { w: 1.5, d: 0.3 } },
  { b: 'tv', at: [487, 354], y: 0.95, o: { w: 1.1 } },
  { b: 'curtains', at: [552, 423], rot: -90, o: { w: 2.3 } },  // ceiling track, in front of the AC
  { b: 'rug', at: [489, 440], o: { w: 2.3, l: 1.6, mat: 'rug2' } },
  { b: 'splitAC', at: [558, 419], rot: -90 },
  { b: 'ceilingFan', at: [470, 424] },
  // master bedroom (bedroom 3) + dress + toilet 4, as in the working drawing
  { b: 'bed', at: [177, 707], rot: 90, o: { w: 1.5, l: 1.9, mat: 'fabricCamel', accent: 'velvetRust' } },
  { b: 'nightstand', at: [142, 662], rot: 90, o: { w: 0.4 } },
  { b: 'nightstand', at: [142, 752], rot: 90, o: { w: 0.4 } },
  { b: 'tableLamp', at: [142, 662], y: 0.5 },
  { b: 'tableLamp', at: [142, 752], y: 0.5 },
  { b: 'rug', at: [190, 707], o: { w: 2.0, l: 2.6, mat: 'rug' } },
  { b: 'wardrobe', at: [164, 602], o: { glass: true, w: 1.6, style: 'walnut' } },
  { b: 'tvUnit', at: [288, 702], rot: -90, o: { w: 1.5 } },
  { b: 'tv', at: [295, 702], rot: -90, y: 0.95, o: { w: 1.25 } },
  { b: 'curtains', at: [216, 756], rot: 180, o: { w: 2.5 } },  // ceiling track, in front of the AC
  { b: 'curtains', at: [123, 638], rot: 90, o: { w: 1.0 } },
  { b: 'splitAC', at: [215, 764], rot: 180 },
  { glb: 'hanging_picture_frame_03', at: [133, 707], rot: 90, y: 1.6, wall: true },
  { b: 'ceilingFan', at: [210, 690] },
  { b: 'wardrobe', at: [372, 607], rot: -90, o: { glass: true, w: 1.7, d: 0.6, style: 'oak' } },
  { b: 'ceilingLight', at: [344, 610] },
  { b: 'vanity', at: [376, 673], rot: -90, o: { w: 0.6 } },
  { b: 'wc', at: [373, 712], rot: -90 },
  { b: 'shower', at: [366, 750], rot: 180, o: { w: 0.9, d: 0.9 } },
  { b: 'geyser', at: [379, 748], rot: -90 },
  // toilet 1
  { b: 'wc', at: [321, 78], rot: 0 },
  { b: 'vanity', at: [354, 75], rot: 0, o: { w: 0.6 } },
  { b: 'shower', at: [280, 100], o: { w: 0.85, d: 1.5 } },
  { b: 'geyser', at: [280, 76.5] },
  // toilet 2
  { b: 'wc', at: [185, 570], rot: 180 },
  { b: 'vanity', at: [223, 575], rot: 180, o: { w: 0.6 } },
  { b: 'shower', at: [144, 548], o: { w: 0.9, d: 1.5 } },
  { b: 'geyser', at: [144, 525.5] },
  // toilet 3
  { b: 'vanity', at: [460, 524], o: { w: 0.6 } },
  { b: 'wc', at: [493, 527], rot: 0 },
  { b: 'shower', at: [543, 549], rot: -90, o: { w: 1.5, d: 0.95 } },
  { b: 'geyser', at: [520, 522] },
  // bedroom 4, as in the working drawing (no bedside tables drawn)
  { b: 'bed', at: [507, 719], rot: 180, o: { w: 1.5, l: 1.9, mat: 'fabricOatmeal', accent: 'velvetTeal' } },
  { b: 'wardrobe', at: [405, 727], rot: 90, o: { glass: true, w: 1.7, style: 'white' } },
  { b: 'tvUnit', at: [495, 597], o: { w: 1.5, d: 0.3 } },
  { b: 'tv', at: [495, 594], y: 0.95, o: { w: 1.1 } },
  { b: 'curtains', at: [552, 671], rot: -90, o: { w: 2.2 } },  // ceiling track, in front of the AC
  { b: 'curtains', at: [449, 770], rot: 180, o: { w: 1.0 } },
  { b: 'rug', at: [507, 700], o: { w: 2.2, l: 1.6, mat: 'rug2' } },
  { b: 'splitAC', at: [560, 661], rot: -90 },
  { b: 'ceilingFan', at: [480, 680] },
  // halls
  { b: 'ceilingLight', at: [320, 160] },
  { b: 'ceilingLight', at: [300, 536] },
  { b: 'ceilingLight', at: [397, 548] },
];

// Gypsum false ceiling: 0.6 m perimeter band dropped 0.3 m, centre open to the slab, profile-light loop in the band
export const CEILINGS = [
  [122, 187, 355, 496],  // living
  [355, 187, 494, 345],  // dining
  [378, 18, 565, 183],   // bedroom 1
  [359, 349, 565, 499],  // bedroom 2
  [122, 588, 297, 771],  // master bedroom
  [391, 589, 565, 771],  // bedroom 4
];

// Accent paint on the headboard wall (thin skin on the wall face): [x0, y0, x1, y1], material
export const ACCENTS = [{ r: [132, 187, 254, 187.6], mat: 'stoneWhite' }, 
  { r: [444, 498.5, 565, 499], mat: 'paintSage' },  // bedroom 2: sage with olive accents
  { r: [132, 660, 132.5, 771], mat: 'paintClay' },  // master: clay with rust accents
];

// Warm interior lights: [plan x, plan y, intensity]
export const LIGHTS = [
  [230, 300, 9], [230, 440, 9], [408, 268, 8], [193, 100, 7], [300, 150, 4],
  [470, 100, 7], [470, 424, 7], [210, 690, 8], [480, 680, 7], [340, 545, 5],
  [317, 100, 3], [183, 548, 3], [500, 549, 3], [344, 700, 4],
];
