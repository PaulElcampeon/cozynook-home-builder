import { LightingMood } from '../store/types';

export interface FloorPreset {
  id: string;
  name: string;
  kind: 'oak' | 'birch' | 'walnut_herringbone' | 'terracotta' | 'sage_checker' | 'terrazzo' | 'carpet';
  previewColor: string;
  accentColor: string;
}

export interface WallPatternPreset {
  id: string;
  name: string;
  kind: 'plaster' | 'shiplap' | 'stripe' | 'brick' | 'terrazzo_wall';
}

export const FLOOR_PRESETS: FloorPreset[] = [
  { id: 'honey_oak', name: 'Honey Oak', kind: 'oak', previewColor: '#D6AC7B', accentColor: '#BD8F5D' },
  { id: 'scandi_birch', name: 'Pale Birch', kind: 'birch', previewColor: '#E8D5B8', accentColor: '#D7BF9B' },
  { id: 'walnut_herringbone', name: 'Walnut Herringbone', kind: 'walnut_herringbone', previewColor: '#9D714B', accentColor: '#7D5434' },
  { id: 'terracotta_tile', name: 'Terracotta Tile', kind: 'terracotta', previewColor: '#C97B59', accentColor: '#E5D5C3' },
  { id: 'sage_checker', name: 'Sage Checker', kind: 'sage_checker', previewColor: '#98B4A0', accentColor: '#F2EAE0' },
  { id: 'cream_terrazzo', name: 'Cream Terrazzo', kind: 'terrazzo', previewColor: '#EDE5D8', accentColor: '#C59A76' },
  { id: 'oatmeal_carpet', name: 'Plush Oatmeal', kind: 'carpet', previewColor: '#DFD6C7', accentColor: '#CFC4B2' },
];

export const WALL_PATTERNS: WallPatternPreset[] = [
  { id: 'plaster', name: 'Warm Plaster', kind: 'plaster' },
  { id: 'shiplap', name: 'Cozy Shiplap', kind: 'shiplap' },
  { id: 'stripe', name: 'Soft Stripe', kind: 'stripe' },
  { id: 'brick', name: 'Painted Brick', kind: 'brick' },
  { id: 'terrazzo_wall', name: 'Speckle Wall', kind: 'terrazzo_wall' },
];

export const WALL_COLORS = [
  { name: 'Warm Cream', hex: '#F3ECE0' },
  { name: 'Soft Linen', hex: '#EBE3D3' },
  { name: 'Sage Mist', hex: '#D3DFD1' },
  { name: 'Dusty Blush', hex: '#EED9D3' },
  { name: 'Buttercream', hex: '#F5E7C6' },
  { name: 'Powder Sky', hex: '#D4E3EB' },
  { name: 'Clay Peach', hex: '#E6C2AC' },
  { name: 'Lavender Fog', hex: '#DFD8E8' },
  { name: 'Slate Navy', hex: '#54667B' },
  { name: 'Forest Pine', hex: '#566E5E' },
];

export const TRIM_COLORS = [
  { name: 'Crisp Cream', hex: '#FAF6EF' },
  { name: 'Warm Oak', hex: '#C29362' },
  { name: 'Rich Walnut', hex: '#7F5638' },
  { name: 'Sage Trim', hex: '#9FB5A2' },
  { name: 'Charcoal', hex: '#4B4B4E' },
];

export const COLOR_PALETTES: Record<string, { name: string; hex: string }[]> = {
  fabric: [
    { name: 'Cozy Teal', hex: '#62A8A8' },
    { name: 'Sage Leaf', hex: '#7FA384' },
    { name: 'Terracotta', hex: '#CE7D60' },
    { name: 'Mustard Gold', hex: '#DBA855' },
    { name: 'Dusty Rose', hex: '#D49A9A' },
    { name: 'Oatmeal Cream', hex: '#EDE3D2' },
    { name: 'Denim Blue', hex: '#6889A8' },
    { name: 'Plum Berry', hex: '#8E6D86' },
    { name: 'Charcoal Knit', hex: '#565A62' },
  ],
  wood: [
    { name: 'Honey Oak', hex: '#B8895A' },
    { name: 'Pale Birch', hex: '#DEC199' },
    { name: 'Rich Walnut', hex: '#7D5434' },
    { name: 'Warm Cherry', hex: '#A46444' },
    { name: 'Whitewashed', hex: '#EFE9DE' },
    { name: 'Espresso', hex: '#4D382B' },
    { name: 'Sage Painted', hex: '#8FA893' },
  ],
  accent: [
    { name: 'Warm Cream', hex: '#F3E9D7' },
    { name: 'Sunburst', hex: '#E8BC66' },
    { name: 'Coral Clay', hex: '#DB8367' },
    { name: 'Seafoam', hex: '#86B8B3' },
    { name: 'Blush Pink', hex: '#E8B6B4' },
    { name: 'Sky Pastel', hex: '#9DC4DB' },
    { name: 'Warm Taupe', hex: '#C4B29B' },
  ],
  ceramic: [
    { name: 'Cream Glaze', hex: '#F7F2E9' },
    { name: 'Terracotta', hex: '#C47451' },
    { name: 'Speckled Sage', hex: '#9AB59E' },
    { name: 'Cobalt Blue', hex: '#5D82A8' },
    { name: 'Butter Yellow', hex: '#ECCB7C' },
    { name: 'Blush Matte', hex: '#E4B1AB' },
    { name: 'Matte Ink', hex: '#43454A' },
  ],
  plant: [
    { name: 'Monstera Green', hex: '#5E9254' },
    { name: 'Olive Sage', hex: '#7B996B' },
    { name: 'Emerald Lush', hex: '#437A4B' },
    { name: 'Spring Fern', hex: '#7BAE5E' },
    { name: 'Autumn Rust', hex: '#BD7448' },
  ],
  cat: [
    { name: 'Ginger Tabby', hex: '#E3A466' },
    { name: 'Tuxedo Ink', hex: '#45474D' },
    { name: 'Cloud White', hex: '#F4EFE8' },
    { name: 'Russian Blue', hex: '#87939F' },
    { name: 'Mocha Siamese', hex: '#A98567' },
  ],
  appliance: [
    { name: 'Retro Mint', hex: '#9CC4B8' },
    { name: 'Cream Retro', hex: '#F3EAD9' },
    { name: 'Pastel Blush', hex: '#E8B8B4' },
    { name: 'Sky Blue', hex: '#9BC1D9' },
    { name: 'Buttercup', hex: '#EBD083' },
    { name: 'Cherry Red', hex: '#C9635B' },
    { name: 'Slate Steel', hex: '#7D8791' },
  ],
  frame: [
    { name: 'Warm Oak', hex: '#BC8A5A' },
    { name: 'Brushed Brass', hex: '#D6B16A' },
    { name: 'Matte Black', hex: '#3E3C3B' },
    { name: 'Crisp White', hex: '#F7F3EB' },
    { name: 'Walnut', hex: '#7E5638' },
  ],
};

export interface MoodConfig {
  id: LightingMood;
  label: string;
  bgColor: string;
  gridColor: string;
  skyColor: string;
  ambientColor: string;
  ambientIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  fillColor: string;
  fillIntensity: number;
  lampMultiplier: number;
}

export const MOOD_CONFIGS: Record<LightingMood, MoodConfig> = {
  morning: {
    id: 'morning',
    label: 'Morning',
    bgColor: '#F5EFE5',
    gridColor: '#E5DBCC',
    skyColor: '#B8DCF2',
    ambientColor: '#FFF7EA',
    ambientIntensity: 0.55,
    hemiSky: '#FFFDF7',
    hemiGround: '#D9C2A5',
    hemiIntensity: 0.72,
    sunColor: '#FFF4DF',
    sunIntensity: 1.42,
    sunPos: [8.5, 13.0, 9.5],
    fillColor: '#D4E6FA',
    fillIntensity: 0.42,
    lampMultiplier: 0.45,
  },
  golden: {
    id: 'golden',
    label: 'Golden Hour',
    bgColor: '#F1E1CE',
    gridColor: '#DEC9B0',
    skyColor: '#F5B582',
    ambientColor: '#FFDDB5',
    ambientIntensity: 0.48,
    hemiSky: '#FFE0B8',
    hemiGround: '#B68868',
    hemiIntensity: 0.58,
    sunColor: '#FFB870',
    sunIntensity: 1.55,
    sunPos: [11.0, 7.5, 8.0],
    fillColor: '#B59ED1',
    fillIntensity: 0.40,
    lampMultiplier: 1.0,
  },
  night: {
    id: 'night',
    label: 'Cozy Night',
    bgColor: '#1E2233',
    gridColor: '#2B3047',
    skyColor: '#19223B',
    ambientColor: '#5B6A9C',
    ambientIntensity: 0.36,
    hemiSky: '#4B5B8C',
    hemiGround: '#2D2532',
    hemiIntensity: 0.34,
    sunColor: '#8CA8E8',
    sunIntensity: 0.44,
    sunPos: [7.0, 12.0, 9.0],
    fillColor: '#4E5B88',
    fillIntensity: 0.25,
    lampMultiplier: 1.65,
  },
};
