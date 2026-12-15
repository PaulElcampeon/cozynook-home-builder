import { CategoryId, LightingMood, RoomState } from '../store/types';

export type BuyerGoalAction =
  | { kind: 'room_drawer' }
  | { kind: 'category'; category: CategoryId }
  | { kind: 'mood'; mood: LightingMood }
  | { kind: 'select_clutter' }
  | { kind: 'select_window' };

export interface BuyerGoalDef {
  id: string;
  label: string;
  action?: BuyerGoalAction;
  check: (state: RoomState) => boolean;
}

export interface BuyerProfile {
  id: string;
  name: string;
  title: string;
  emoji: string;
  quote: string;
  baseValue: number;
  maxValue: number;
  fixerUpper: RoomState;
  goals: BuyerGoalDef[];
}

export interface BuyerEvaluation {
  goals: { id: string; label: string; done: boolean; action?: BuyerGoalAction }[];
  doneCount: number;
  totalCount: number;
  percent: number;
  stars: number;
  offerValue: number;
  reaction: string;
}

export interface SoldRecord {
  buyerId: string;
  stars: number;
  offerValue: number;
  soldAt: number;
}

const SOLD_STORAGE_KEY = 'cozynook_sold_buyers_v1';
const Q = Math.PI / 2;

const hasItem = (s: RoomState, id: string) => s.items.some((i) => i.catalogId === id);
const countItems = (s: RoomState, ids: string[]) => s.items.filter((i) => ids.includes(i.catalogId)).length;
const hasStacked = (s: RoomState, ids: string[]) =>
  s.items.some((i) => ids.includes(i.catalogId) && Boolean(i.parentUid));
const hasLooseFloorClutter = (s: RoomState) =>
  s.items.some((i) => ['coffee_mug', 'book_stack', 'laptop'].includes(i.catalogId) && !i.parentUid && i.y < 0.1);
const hasLitLight = (s: RoomState, ids?: string[]) =>
  s.items.some(
    (i) =>
      (ids ? ids.includes(i.catalogId) : ['floor_lamp', 'table_lamp', 'string_lights'].includes(i.catalogId)) &&
      i.active !== false
  );
const hasOpenWindow = (s: RoomState, ids?: string[]) =>
  s.items.some(
    (i) =>
      (ids ? ids.includes(i.catalogId) : i.catalogId.startsWith('window_')) && !i.active
  );

export const BUYER_PROFILES: BuyerProfile[] = [
  {
    id: 'maya_mochi',
    name: 'Maya & Mochi',
    title: 'Cozy Cat Lover',
    emoji: '🐱',
    quote: '“Turn this dusty room into a warm, sunlit living room with plants, fairy lights, a cozy sofa, and a spot for my cat Mochi!”',
    baseValue: 185000,
    maxValue: 295000,
    fixerUpper: {
      name: "Maya's Fixer-Upper",
      dimensions: { width: 5.6, depth: 5.6, height: 3.15 },
      surfaces: {
        floorId: 'oatmeal_carpet',
        wallNorthId: 'brick',
        wallWestId: 'brick',
        wallColorNorth: '#DFD8E8',
        wallColorWest: '#DFD8E8',
        trimColor: '#4B4B4E',
      },
      mood: 'morning',
      items: [
        // Messy crooked chairs, loose floor clutter, blinds closed, lamp off!
        { uid: 'fx1_chair', catalogId: 'dining_chair', x: -1.4, y: 0, z: 0.7, rotation: 0.65, colors: {} },
        { uid: 'fx1_table', catalogId: 'coffee_table', x: 1.1, y: 0, z: -0.9, rotation: -0.3, colors: { wood_main: '#4D382B' } },
        { uid: 'fx1_mug1', catalogId: 'coffee_mug', x: -0.4, y: 0.025, z: 1.4, rotation: 0, colors: {} },
        { uid: 'fx1_books1', catalogId: 'book_stack', x: 0.6, y: 0.025, z: 1.1, rotation: 0.5, colors: {} },
        { uid: 'fx1_lamp', catalogId: 'floor_lamp', x: 1.9, y: 0, z: 1.6, rotation: 0, colors: {}, active: false },
        { uid: 'fx1_win', catalogId: 'window_classic', x: 0, y: 1.05, z: 0, rotation: 0, wall: 'north', wallPos: 2.8, colors: {}, active: true },
      ],
    },
    goals: [
      { id: 'tidy', label: 'Tidy loose mugs/books off the floor (stack or delete)', action: { kind: 'select_clutter' }, check: (s) => !hasLooseFloorClutter(s) },
      {
        id: 'wood_floor',
        label: 'Install warm wood flooring (Oak, Birch, or Walnut)',
        action: { kind: 'room_drawer' },
        check: (s) => ['honey_oak', 'scandi_birch', 'walnut_herringbone'].includes(s.surfaces.floorId),
      },
      { id: 'sofa_rug', label: 'Place a Cozy Sofa and a soft Rug', action: { kind: 'category', category: 'seating' }, check: (s) => hasItem(s, 'sofa_cozy') && countItems(s, ['rug_fringed', 'rug_round']) >= 1 },
      { id: 'plants', label: 'Add at least 2 Plants (Monstera or Succulent)', action: { kind: 'category', category: 'plants' }, check: (s) => countItems(s, ['monstera_plant', 'mini_succulent']) >= 2 },
      { id: 'lights_sun', label: 'Hang glowing Fairy Lights & open Window Blinds', action: { kind: 'category', category: 'lighting' }, check: (s) => hasLitLight(s, ['string_lights']) && hasOpenWindow(s) },
      { id: 'cat', label: 'Add a Cozy Cat for Mochi!', action: { kind: 'category', category: 'plants' }, check: (s) => hasItem(s, 'cozy_cat') },
    ],
  },
  {
    id: 'chef_leo',
    name: 'Chef Leo',
    title: 'Sunny Foodie',
    emoji: '🍳',
    quote: '“I dream of a cheerful tiled kitchen with a retro fridge, stove, sink, dining table, chairs, and an espresso mug ready to go!”',
    baseValue: 210000,
    maxValue: 335000,
    fixerUpper: {
      name: "Leo's Empty Kitchen Shell",
      dimensions: { width: 5.8, depth: 5.4, height: 3.15 },
      surfaces: {
        floorId: 'oatmeal_carpet',
        wallNorthId: 'plaster',
        wallWestId: 'plaster',
        wallColorNorth: '#54667B',
        wallColorWest: '#54667B',
        trimColor: '#4B4B4E',
      },
      mood: 'morning',
      items: [
        { uid: 'fx2_mug', catalogId: 'coffee_mug', x: 0.2, y: 0.025, z: 0.8, rotation: 0, colors: {} },
        { uid: 'fx2_chair', catalogId: 'dining_chair', x: -1.6, y: 0, z: -1.2, rotation: 1.1, colors: {} },
        { uid: 'fx2_win', catalogId: 'window_wide', x: 0, y: 1.2, z: 0, rotation: 0, wall: 'north', wallPos: 2.5, colors: {}, active: true },
      ],
    },
    goals: [
      {
        id: 'tile',
        label: 'Lay tile flooring (Sage Checker, Terracotta, or Terrazzo)',
        action: { kind: 'room_drawer' },
        check: (s) => ['sage_checker', 'terracotta_tile', 'cream_terrazzo'].includes(s.surfaces.floorId),
      },
      {
        id: 'bright_walls',
        label: 'Paint walls a bright, sunny shade & open blinds',
        action: { kind: 'room_drawer' },
        check: (s) => !['#54667B', '#566E5E'].includes(s.surfaces.wallColorNorth) && hasOpenWindow(s),
      },
      {
        id: 'appliances',
        label: 'Install Retro Fridge, Farmhouse Stove & Sink Counter',
        action: { kind: 'category', category: 'kitchen' },
        check: (s) => hasItem(s, 'retro_fridge') && hasItem(s, 'kitchen_stove') && hasItem(s, 'kitchen_sink'),
      },
      {
        id: 'dining',
        label: 'Set up a Dining Table with at least 2 Wood Chairs',
        action: { kind: 'category', category: 'tables' },
        check: (s) => hasItem(s, 'dining_table') && countItems(s, ['dining_chair']) >= 2,
      },
      {
        id: 'espresso',
        label: 'Stack a Coffee Mug onto a table or counter',
        action: { kind: 'category', category: 'clutter' },
        check: (s) => hasStacked(s, ['coffee_mug']) && !hasLooseFloorClutter(s),
      },
    ],
  },
  {
    id: 'sam_lofi',
    name: 'Sam',
    title: 'Lo-Fi Night Owl',
    emoji: '🎧',
    quote: '“Need a chill late-night music studio—rich wood floors, desk + laptop, record player, warm glowing lamp, and Cozy Night vibes!”',
    baseValue: 195000,
    maxValue: 310000,
    fixerUpper: {
      name: "Sam's Blank Studio",
      dimensions: { width: 5.4, depth: 5.4, height: 3.15 },
      surfaces: {
        floorId: 'sage_checker',
        wallNorthId: 'plaster',
        wallWestId: 'plaster',
        wallColorNorth: '#F5E7C6',
        wallColorWest: '#F5E7C6',
        trimColor: '#FAF6EF',
      },
      mood: 'morning',
      items: [
        { uid: 'fx3_books', catalogId: 'book_stack', x: -0.9, y: 0.025, z: 0.4, rotation: 0.4, colors: {} },
        { uid: 'fx3_win', catalogId: 'window_classic', x: 0, y: 1.05, z: 0, rotation: Q, wall: 'west', wallPos: 2.7, colors: {}, active: false },
      ],
    },
    goals: [
      { id: 'night', label: 'Switch lighting mood to Cozy Night 🌙', action: { kind: 'mood', mood: 'night' }, check: (s) => s.mood === 'night' },
      {
        id: 'wood',
        label: 'Lay Walnut Herringbone or Honey Oak flooring',
        action: { kind: 'room_drawer' },
        check: (s) => ['walnut_herringbone', 'honey_oak'].includes(s.surfaces.floorId),
      },
      {
        id: 'desk_laptop',
        label: 'Place a Study Desk with a Laptop stacked on top',
        action: { kind: 'category', category: 'tables' },
        check: (s) => hasItem(s, 'study_desk') && hasStacked(s, ['laptop']),
      },
      { id: 'vinyl', label: 'Add a Record Player for vinyl sessions', action: { kind: 'category', category: 'clutter' }, check: (s) => hasItem(s, 'vinyl_player') },
      { id: 'glow', label: 'Turn on at least 1 glowing Lamp or Fairy Lights', action: { kind: 'category', category: 'lighting' }, check: (s) => hasLitLight(s) },
      {
        id: 'lounge',
        label: 'Add cozy lounge seating (Beanbag, Pouf, or Armchair) + Rug',
        action: { kind: 'category', category: 'seating' },
        check: (s) => countItems(s, ['beanbag', 'pouf_ottoman', 'armchair_cozy', 'sofa_cozy']) >= 1 && countItems(s, ['rug_fringed', 'rug_round']) >= 1,
      },
    ],
  },
  {
    id: 'clara_botanical',
    name: 'Clara',
    title: 'Botanical Dreamer',
    emoji: '🌿',
    quote: '“Create a dreamy Golden Hour bedroom with a cozy bed, arched window, mirror, soft rug, and lush greenery!”',
    baseValue: 205000,
    maxValue: 325000,
    fixerUpper: {
      name: "Clara's Spare Room",
      dimensions: { width: 5.4, depth: 5.4, height: 3.1 },
      surfaces: {
        floorId: 'terracotta_tile',
        wallNorthId: 'brick',
        wallWestId: 'brick',
        wallColorNorth: '#54667B',
        wallColorWest: '#54667B',
        trimColor: '#4B4B4E',
      },
      mood: 'morning',
      items: [
        { uid: 'fx4_dresser', catalogId: 'dresser', x: 0.4, y: 0, z: 0.5, rotation: 0.7, colors: {} },
        { uid: 'fx4_mug', catalogId: 'coffee_mug', x: -1.1, y: 0.025, z: -0.6, rotation: 0, colors: {} },
      ],
    },
    goals: [
      { id: 'golden', label: 'Set lighting mood to Golden Hour 🌅', action: { kind: 'mood', mood: 'golden' }, check: (s) => s.mood === 'golden' },
      { id: 'bed_rug', label: 'Add a Cozy Bed and a soft Rug', action: { kind: 'category', category: 'bedroom' }, check: (s) => hasItem(s, 'cozy_bed') && countItems(s, ['rug_fringed', 'rug_round']) >= 1 },
      { id: 'arch_win', label: 'Carve an Arched Window (with blinds open)', action: { kind: 'category', category: 'openings' }, check: (s) => hasOpenWindow(s, ['window_arch']) },
      { id: 'mirror', label: 'Hang an Arch Mirror on either wall', action: { kind: 'category', category: 'wall_art' }, check: (s) => hasItem(s, 'arch_mirror') },
      { id: 'greenery', label: 'Place at least 2 Plants & tidy floor clutter', action: { kind: 'category', category: 'plants' }, check: (s) => countItems(s, ['monstera_plant', 'mini_succulent']) >= 2 && !hasLooseFloorClutter(s) },
      { id: 'warm_lamp', label: 'Add a glowing Table Lamp or Fairy Lights', action: { kind: 'category', category: 'lighting' }, check: (s) => hasLitLight(s, ['table_lamp', 'string_lights', 'floor_lamp']) },
    ],
  },
  {
    id: 'arthur_books',
    name: 'Grandpa Arthur',
    title: 'Classic Bookworm',
    emoji: '📚',
    quote: '“All I need is a quiet oak-floored reading nook—a tall bookcase, armchair, floor lamp, coffee table with books, and framed art.”',
    baseValue: 190000,
    maxValue: 305000,
    fixerUpper: {
      name: "Arthur's Dusty Study",
      dimensions: { width: 5.2, depth: 5.2, height: 3.15 },
      surfaces: {
        floorId: 'sage_checker',
        wallNorthId: 'terrazzo_wall',
        wallWestId: 'terrazzo_wall',
        wallColorNorth: '#EED9D3',
        wallColorWest: '#EED9D3',
        trimColor: '#FAF6EF',
      },
      mood: 'morning',
      items: [
        { uid: 'fx5_books', catalogId: 'book_stack', x: 0.1, y: 0.025, z: 0.2, rotation: 0.2, colors: {} },
        { uid: 'fx5_win', catalogId: 'window_classic', x: 0, y: 1.05, z: 0, rotation: 0, wall: 'north', wallPos: 2.6, colors: {}, active: true },
      ],
    },
    goals: [
      {
        id: 'oak',
        label: 'Lay Honey Oak or Walnut Herringbone floor',
        action: { kind: 'room_drawer' },
        check: (s) => ['honey_oak', 'walnut_herringbone'].includes(s.surfaces.floorId),
      },
      { id: 'reading_set', label: 'Place a Bookcase, Armchair & Coffee Table', action: { kind: 'category', category: 'storage' }, check: (s) => hasItem(s, 'bookcase') && hasItem(s, 'armchair_cozy') && hasItem(s, 'coffee_table') },
      { id: 'books_stacked', label: 'Stack a Book Stack neatly onto a table', action: { kind: 'category', category: 'clutter' }, check: (s) => hasStacked(s, ['book_stack']) && !hasLooseFloorClutter(s) },
      { id: 'lamp_sun', label: 'Turn on a Floor Lamp & open Window Blinds', action: { kind: 'category', category: 'lighting' }, check: (s) => hasLitLight(s, ['floor_lamp']) && hasOpenWindow(s) },
      { id: 'wall_decor', label: 'Hang framed Wall Art or a Wall Clock', action: { kind: 'category', category: 'wall_art' }, check: (s) => countItems(s, ['wall_art_large', 'wall_art_small', 'wall_clock']) >= 1 },
    ],
  },
];

export function evaluateBuyer(buyer: BuyerProfile, state: RoomState): BuyerEvaluation {
  const goals = buyer.goals.map((g) => ({
    id: g.id,
    label: g.label,
    done: g.check(state),
    action: g.action,
  }));
  const doneCount = goals.filter((g) => g.done).length;
  const totalCount = goals.length;
  const percent = totalCount === 0 ? 100 : Math.round((doneCount / totalCount) * 100);
  const stars =
    percent >= 100 ? 5 : percent >= 80 ? 4 : percent >= 60 ? 3 : percent >= 35 ? 2 : 1;

  // Fun cozy offer calculation (purely celebratory score!)
  const extraCozyBonus = Math.min(12000, Math.max(0, state.items.length - 5) * 1000);
  const offerValue =
    Math.round((buyer.baseValue + ((buyer.maxValue - buyer.baseValue) * percent) / 100 + (percent >= 60 ? extraCozyBonus : 0)) / 1000) *
    1000;

  const reaction =
    stars === 5
      ? `“Oh wow—you nailed EVERY single detail! It feels like home already. Sold!”`
      : stars === 4
      ? `“I love how cozy and thoughtful this feels! Almost everything on my wishlist—let’s make a deal!”`
      : stars === 3
      ? `“Really charming progress! It’s already looking so much warmer than before.”`
      : `“Nice start! Check a couple more items on my wishlist to boost my offer!”`;

  return { goals, doneCount, totalCount, percent, stars, offerValue, reaction };
}

export function getSoldRecords(): Record<string, SoldRecord> {
  try {
    const raw = localStorage.getItem(SOLD_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, SoldRecord>) : {};
  } catch {
    return {};
  }
}

export function saveSoldRecord(record: SoldRecord): Record<string, SoldRecord> {
  const all = getSoldRecords();
  const prev = all[record.buyerId];
  if (!prev || record.stars >= prev.stars) {
    all[record.buyerId] = record;
  }
  try {
    localStorage.setItem(SOLD_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
  return all;
}
