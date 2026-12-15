import { RoomState } from '../store/types';

export interface RoomPreset {
  id: string;
  title: string;
  subtitle: string;
  emoji: string;
  state: RoomState;
}

const Q = Math.PI / 2;

export const ROOM_PRESETS: RoomPreset[] = [
  {
    id: 'cozy_living',
    title: 'Cozy Living Room',
    subtitle: 'Teal sofa, glowing fairy lights & warm oak',
    emoji: '🛋️',
    state: {
      name: 'Cozy Living Room',
      dimensions: { width: 5.6, depth: 5.6, height: 3.15 },
      surfaces: {
        floorId: 'honey_oak',
        wallNorthId: 'plaster',
        wallWestId: 'plaster',
        wallColorNorth: '#F3ECE0',
        wallColorWest: '#EFE7D9',
        trimColor: '#FAF6EF',
      },
      mood: 'morning',
      items: [
        // Cream fringed rug centered under coffee table
        { uid: 'lr_rug', catalogId: 'rug_fringed', x: 0.25, y: 0, z: 0.35, rotation: 0, colors: {} },
        // Teal sofa along West (-X) wall facing +X
        { uid: 'lr_sofa', catalogId: 'sofa_cozy', x: -2.22, y: 0, z: -0.05, rotation: Q, colors: {} },
        // Cozy floor lamp in front-left corner
        { uid: 'lr_lamp', catalogId: 'floor_lamp', x: -2.35, y: 0, z: 1.55, rotation: 0, colors: {}, active: true },
        // Lush monstera in back corner
        { uid: 'lr_plant', catalogId: 'monstera_plant', x: -2.12, y: 0, z: -2.05, rotation: 0.4, colors: {} },
        // Coffee table on the rug
        { uid: 'lr_table', catalogId: 'coffee_table', x: 0.25, y: 0, z: 0.35, rotation: Q, colors: {} },
        // Book stack & coffee mug stacked ON the coffee table!
        { uid: 'lr_books', catalogId: 'book_stack', x: 0.25, y: 0.44, z: 0.62, rotation: 0.2, colors: {}, parentUid: 'lr_table' },
        { uid: 'lr_mug', catalogId: 'coffee_mug', x: 0.26, y: 0.44, z: 0.08, rotation: -0.4, colors: {}, parentUid: 'lr_table' },
        // Teal mid-century armchair facing coffee table
        { uid: 'lr_chair', catalogId: 'armchair_cozy', x: 0.35, y: 0, z: -1.65, rotation: -0.35, colors: {} },
        // Tall warm oak bookcase along North (-Z) wall
        { uid: 'lr_bookcase', catalogId: 'bookcase', x: 1.85, y: 0, z: -2.48, rotation: 0, colors: {} },
        // Adorable sleeping ginger cat on the rug corner!
        { uid: 'lr_cat', catalogId: 'cozy_cat', x: 1.02, y: 0.025, z: 0.95, rotation: -0.6, colors: {} },
        // Framed gallery wall on West wall (above sofa)
        { uid: 'lr_art1', catalogId: 'wall_art_large', x: 0, y: 1.48, z: 0, rotation: Q, wall: 'west', wallPos: 2.35, colors: {} },
        { uid: 'lr_art2', catalogId: 'wall_art_large', x: 0, y: 1.48, z: 0, rotation: Q, wall: 'west', wallPos: 3.12, colors: { art_accent1: '#669F9B', art_accent2: '#E5936A' } },
        { uid: 'lr_art3', catalogId: 'wall_art_small', x: 0, y: 1.85, z: 0, rotation: Q, wall: 'west', wallPos: 1.65, colors: {} },
        { uid: 'lr_art4', catalogId: 'wall_art_small', x: 0, y: 1.32, z: 0, rotation: Q, wall: 'west', wallPos: 1.65, colors: { art_accent2: '#E5936A' } },
        // Classic 4-pane recessed window on North wall!
        { uid: 'lr_win', catalogId: 'window_classic', x: 0, y: 1.05, z: 0, rotation: 0, wall: 'north', wallPos: 2.65, colors: {}, active: false },
        // Glowing fairy string lights draped across both walls
        { uid: 'lr_lights_w', catalogId: 'string_lights', x: 0, y: 2.42, z: 0, rotation: Q, wall: 'west', wallPos: 2.45, colors: {}, active: true },
        { uid: 'lr_lights_n', catalogId: 'string_lights', x: 0, y: 2.42, z: 0, rotation: 0, wall: 'north', wallPos: 1.75, colors: {}, active: true },
      ],
    },
  },
  {
    id: 'dream_bedroom',
    title: 'Dream Bedroom',
    subtitle: 'Fluffy duvet, arched window & glowing bedside lamp',
    emoji: '🛏️',
    state: {
      name: 'Dream Bedroom',
      dimensions: { width: 5.4, depth: 5.4, height: 3.1 },
      surfaces: {
        floorId: 'scandi_birch',
        wallNorthId: 'shiplap',
        wallWestId: 'plaster',
        wallColorNorth: '#EED9D3',
        wallColorWest: '#F3ECE0',
        trimColor: '#FAF6EF',
      },
      mood: 'golden',
      items: [
        { uid: 'br_rug', catalogId: 'rug_round', x: 0.45, y: 0, z: 0.65, rotation: 0, colors: { rug_main: '#F3E9D7', rug_trim: '#D49A9A' } },
        { uid: 'br_bed', catalogId: 'cozy_bed', x: -0.75, y: 0, z: -1.48, rotation: 0, colors: { fabric_main: '#D49A9A', fabric_accent: '#F7F2E9' } },
        { uid: 'br_side', catalogId: 'side_table', x: -2.05, y: 0, z: -2.18, rotation: 0, colors: {} },
        { uid: 'br_tlamp', catalogId: 'table_lamp', x: -2.05, y: 0.545, z: -2.18, rotation: 0, colors: {}, active: true, parentUid: 'br_side' },
        { uid: 'br_dresser', catalogId: 'dresser', x: -2.30, y: 0, z: 0.70, rotation: Q, colors: {} },
        { uid: 'br_vinyl', catalogId: 'vinyl_player', x: -2.30, y: 0.84, z: 0.55, rotation: Q, colors: {}, parentUid: 'br_dresser' },
        { uid: 'br_succ', catalogId: 'mini_succulent', x: -2.28, y: 0.84, z: 1.02, rotation: 0, colors: {}, parentUid: 'br_dresser' },
        { uid: 'br_beanbag', catalogId: 'beanbag', x: 1.55, y: 0, z: 0.85, rotation: -0.7, colors: { fabric_main: '#DBA855' } },
        { uid: 'br_plant', catalogId: 'monstera_plant', x: 2.0, y: 0, z: -2.0, rotation: 0.2, colors: {} },
        { uid: 'br_cat', catalogId: 'cozy_cat', x: -0.45, y: 0.59, z: -0.92, rotation: 0.4, colors: { cat_fur: '#F4EFE8' }, parentUid: 'br_bed' },
        { uid: 'br_win', catalogId: 'window_arch', x: 0, y: 0.92, z: 0, rotation: 0, wall: 'north', wallPos: 3.75, colors: {}, active: false },
        { uid: 'br_mirror', catalogId: 'arch_mirror', x: 0, y: 1.25, z: 0, rotation: Q, wall: 'west', wallPos: 3.45, colors: {} },
        { uid: 'br_lights', catalogId: 'string_lights', x: 0, y: 2.40, z: 0, rotation: 0, wall: 'north', wallPos: 1.95, colors: {}, active: true },
      ],
    },
  },
  {
    id: 'sunny_kitchen',
    title: 'Kitchen Diner',
    subtitle: 'Open-plan kitchen island, bar stools, dining table & retro appliances',
    emoji: '🍳',
    state: {
      name: 'Kitchen Diner',
      dimensions: { width: 6.4, depth: 5.8, height: 3.15 },
      surfaces: {
        floorId: 'sage_checker',
        wallNorthId: 'plaster',
        wallWestId: 'brick',
        wallColorNorth: '#F5E7C6',
        wallColorWest: '#F3ECE0',
        trimColor: '#FAF6EF',
      },
      mood: 'morning',
      items: [
        { uid: 'kt_fridge', catalogId: 'retro_fridge', x: -2.60, y: 0, z: -2.42, rotation: 0, colors: { appliance_main: '#9CC4B8' } },
        { uid: 'kt_sink', catalogId: 'kitchen_sink', x: -1.32, y: 0, z: -2.48, rotation: 0, colors: {} },
        { uid: 'kt_stove', catalogId: 'kitchen_stove', x: -0.22, y: 0, z: -2.48, rotation: 0, colors: {} },
        { uid: 'kt_counter', catalogId: 'kitchen_counter', x: 0.90, y: 0, z: -2.48, rotation: 0, colors: {} },
        { uid: 'kt_espresso', catalogId: 'espresso_machine', x: 0.62, y: 0.88, z: -2.48, rotation: 0, colors: { appliance_main: '#9CC4B8' }, parentUid: 'kt_counter' },
        { uid: 'kt_toaster', catalogId: 'toaster_retro', x: 1.18, y: 0.88, z: -2.48, rotation: 0, colors: { appliance_main: '#E8A58C' }, parentUid: 'kt_counter' },
        { uid: 'kt_island', catalogId: 'kitchen_island', x: -0.95, y: 0, z: -0.55, rotation: 0, colors: {} },
        { uid: 'kt_micro', catalogId: 'microwave_retro', x: -1.35, y: 0.88, z: -0.58, rotation: 0, colors: { appliance_main: '#9CC4B8' }, parentUid: 'kt_island' },
        { uid: 'kt_mug', catalogId: 'coffee_mug', x: -0.45, y: 0.88, z: -0.45, rotation: 0.3, colors: { ceramic: '#C47451' }, parentUid: 'kt_island' },
        { uid: 'kt_stool1', catalogId: 'bar_stool', x: -1.25, y: 0, z: 0.16, rotation: 0, colors: { fabric_main: '#7FA384' } },
        { uid: 'kt_stool2', catalogId: 'bar_stool', x: -0.62, y: 0, z: 0.16, rotation: 0, colors: { fabric_main: '#7FA384' } },
        { uid: 'kt_dtable', catalogId: 'dining_table', x: 1.25, y: 0, z: 1.05, rotation: 0, colors: {} },
        { uid: 'kt_c1', catalogId: 'dining_chair', x: 0.85, y: 0, z: 0.48, rotation: 0, colors: { fabric_main: '#DBA855' } },
        { uid: 'kt_c2', catalogId: 'dining_chair', x: 1.65, y: 0, z: 0.48, rotation: 0, colors: { fabric_main: '#DBA855' } },
        { uid: 'kt_c3', catalogId: 'dining_chair', x: 0.85, y: 0, z: 1.62, rotation: Math.PI, colors: { fabric_main: '#DBA855' } },
        { uid: 'kt_c4', catalogId: 'dining_chair', x: 1.65, y: 0, z: 1.62, rotation: Math.PI, colors: { fabric_main: '#DBA855' } },
        { uid: 'kt_fish', catalogId: 'fishbowl', x: 1.25, y: 0.76, z: 1.05, rotation: 0, colors: {}, parentUid: 'kt_dtable' },
        { uid: 'kt_rad', catalogId: 'radiator_vintage', x: 2.38, y: 0, z: -2.68, rotation: 0, colors: {} },
        { uid: 'kt_win', catalogId: 'window_wide', x: 0, y: 1.25, z: 0, rotation: 0, wall: 'north', wallPos: 2.55, colors: {}, active: false },
        { uid: 'kt_door', catalogId: 'door_patio', x: 0, y: 0.0, z: 0, rotation: Q, wall: 'west', wallPos: 3.65, colors: {}, active: false },
        { uid: 'kt_clock', catalogId: 'wall_clock', x: 0, y: 2.02, z: 0, rotation: 0, wall: 'north', wallPos: 5.25, colors: {} },
      ],
    },
  },
  {
    id: 'creative_studio',
    title: 'Cozy Home Office',
    subtitle: 'L-shaped computer desk, desktop PC, gaming chair & night glow',
    emoji: '🖥️',
    state: {
      name: 'Cozy Home Office',
      dimensions: { width: 5.6, depth: 5.6, height: 3.15 },
      surfaces: {
        floorId: 'walnut_herringbone',
        wallNorthId: 'plaster',
        wallWestId: 'stripe',
        wallColorNorth: '#54667B',
        wallColorWest: '#D3DFD1',
        trimColor: '#FAF6EF',
      },
      mood: 'night',
      items: [
        { uid: 'st_rug', catalogId: 'rug_checker', x: 0.15, y: 0, z: 0.55, rotation: 0, colors: { rug_main: '#EDE3D2', fabric_main: '#5E8D93' } },
        { uid: 'st_desk', catalogId: 'computer_desk', x: 0.25, y: 0, z: -1.92, rotation: 0, colors: { wood_main: '#A5754A' } },
        { uid: 'st_pc', catalogId: 'desktop_pc', x: 0.08, y: 0.77, z: -2.14, rotation: 0, colors: {}, active: true, parentUid: 'st_desk' },
        { uid: 'st_lamp', catalogId: 'desk_lamp', x: -0.52, y: 0.77, z: -2.22, rotation: 0.4, colors: { fabric_main: '#E8BC66' }, active: true, parentUid: 'st_desk' },
        { uid: 'st_mug', catalogId: 'coffee_mug', x: 0.72, y: 0.77, z: -1.65, rotation: 0, colors: { ceramic: '#ECCB7C' }, parentUid: 'st_desk' },
        { uid: 'st_chair', catalogId: 'gaming_chair', x: -0.05, y: 0, z: -1.32, rotation: Math.PI, colors: { fabric_main: '#58979A', fabric_accent: '#F3E9D7' } },
        { uid: 'st_console', catalogId: 'tv_console', x: -2.38, y: 0, z: 0.25, rotation: Q, colors: {} },
        { uid: 'st_printer', catalogId: 'printer_desk', x: -2.38, y: 0.52, z: -0.05, rotation: Q, colors: {}, parentUid: 'st_console' },
        { uid: 'st_vinyl', catalogId: 'vinyl_player', x: -2.38, y: 0.52, z: 0.58, rotation: Q, colors: {}, parentUid: 'st_console' },
        { uid: 'st_flamp', catalogId: 'floor_lamp', x: -2.28, y: 0, z: 1.65, rotation: 0, colors: {}, active: true },
        { uid: 'st_petbed', catalogId: 'pet_bed', x: 1.45, y: 0, z: 1.15, rotation: 0, colors: { fabric_main: '#CE7D60' } },
        { uid: 'st_cat', catalogId: 'cozy_cat', x: 1.45, y: 0.085, z: 1.15, rotation: -0.4, colors: { cat_fur: '#45474D' }, parentUid: 'st_petbed' },
        { uid: 'st_plant', catalogId: 'monstera_plant', x: 2.12, y: 0, z: -2.05, rotation: 0, colors: {} },
        { uid: 'st_shelf', catalogId: 'wall_shelf', x: 0, y: 1.72, z: 0, rotation: 0, wall: 'north', wallPos: 2.95, colors: {} },
        { uid: 'st_win', catalogId: 'window_classic', x: 0, y: 1.05, z: 0, rotation: Q, wall: 'west', wallPos: 3.10, colors: {}, active: false },
        { uid: 'st_lights', catalogId: 'string_lights', x: 0, y: 2.48, z: 0, rotation: 0, wall: 'north', wallPos: 2.85, colors: {}, active: true },
      ],
    },
  },
  {
    id: 'skyline_penthouse',
    title: 'Skyline Penthouse',
    subtitle: 'High-rise tower, sun-deck loungers & Manhattan skyline',
    emoji: '🌆',
    state: {
      name: 'Skyline Penthouse',
      dimensions: { width: 6.0, depth: 5.8, height: 3.3 },
      surfaces: {
        floorId: 'honey_oak',
        wallNorthId: 'plaster',
        wallWestId: 'plaster',
        wallColorNorth: '#D7D3CC',
        wallColorWest: '#CFCBC3',
        trimColor: '#ECE8E1',
      },
      mood: 'golden',
      setting: 'penthouse',
      items: [
        { uid: 'ph_rug', catalogId: 'rug_fringed', x: -0.15, y: 0, z: 0.25, rotation: 0, colors: { rug_main: '#ECE4D8', rug_trim: '#C8B9A6' } },
        { uid: 'ph_sofa', catalogId: 'sectional_sofa', x: -1.65, y: 0, z: 0.15, rotation: Q, colors: { fabric_main: '#E5DDD0', fabric_accent: '#C9BBAE' } },
        { uid: 'ph_table', catalogId: 'coffee_table', x: -0.05, y: 0, z: 0.28, rotation: Q, colors: { wood_main: '#EDE7DE' } },
        { uid: 'ph_books', catalogId: 'book_stack', x: -0.05, y: 0.44, z: 0.12, rotation: 0.18, colors: {}, parentUid: 'ph_table' },
        { uid: 'ph_mug', catalogId: 'coffee_mug', x: -0.02, y: 0.44, z: 0.48, rotation: 0, colors: { ceramic: '#F5EFE6' }, parentUid: 'ph_table' },
        { uid: 'ph_chair', catalogId: 'armchair_cozy', x: 1.25, y: 0, z: 0.12, rotation: -Q * 0.72, colors: { fabric_main: '#EAE2D6', wood_main: '#9C734B' } },
        { uid: 'ph_bookcase', catalogId: 'bookcase', x: 0.65, y: 0, z: -2.56, rotation: 0, colors: { wood_main: '#7D583B' } },
        { uid: 'ph_console', catalogId: 'tv_console', x: 2.02, y: 0, z: -2.42, rotation: 0, colors: { wood_main: '#8A6242' } },
        { uid: 'ph_plant', catalogId: 'monstera_plant', x: -0.42, y: 0, z: -2.28, rotation: 0.3, colors: { pot: '#EFEBE4' } },
        { uid: 'ph_flamp', catalogId: 'floor_lamp', x: 2.48, y: 0, z: -1.45, rotation: 0, colors: { fabric_main: '#F4EDE0' }, active: true },
        { uid: 'ph_art_n', catalogId: 'wall_art_large', x: 0, y: 1.56, z: 0, rotation: 0, wall: 'north', wallPos: 4.95, colors: { art_accent1: '#C97B4B', art_accent2: '#3B424E' } },
        { uid: 'ph_art_w', catalogId: 'wall_art_large', x: 0, y: 1.56, z: 0, rotation: Q, wall: 'west', wallPos: 1.45, colors: { art_accent1: '#D8A27A', art_accent2: '#465466' } },
        { uid: 'ph_win_w', catalogId: 'window_wide', x: 0, y: 0.92, z: 0, rotation: Q, wall: 'west', wallPos: 3.55, colors: { frame: '#2E343D' }, active: false },
        { uid: 'ph_win_n', catalogId: 'window_wide', x: 0, y: 0.92, z: 0, rotation: 0, wall: 'north', wallPos: 1.65, colors: { frame: '#2E343D' }, active: false },
      ],
    },
  },
  {
    id: 'blank_canvas',
    title: 'Blank Canvas',
    subtitle: 'Empty sunlit room — design from scratch!',
    emoji: '✨',
    state: {
      name: 'My Dream Room',
      dimensions: { width: 6.0, depth: 6.0, height: 3.2 },
      surfaces: {
        floorId: 'honey_oak',
        wallNorthId: 'plaster',
        wallWestId: 'plaster',
        wallColorNorth: '#F3ECE0',
        wallColorWest: '#EFE7D9',
        trimColor: '#FAF6EF',
      },
      mood: 'morning',
      items: [
        { uid: 'bc_win', catalogId: 'window_classic', x: 0, y: 1.05, z: 0, rotation: 0, wall: 'north', wallPos: 3.0, colors: {}, active: false },
      ],
    },
  },
];
