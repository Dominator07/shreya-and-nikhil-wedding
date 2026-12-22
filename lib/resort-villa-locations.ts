// Positions on the original resort map, expressed as percentages of its width
// and height. These mark the cottage illustrations on the supplied map.
const numberedVillas: Record<string, { x: number; y: number }> = {
  "300": { x: 61.2, y: 74.2 },
  "301": { x: 65.3, y: 68.0 },
  "302": { x: 60.3, y: 67.1 },
  "303": { x: 36.3, y: 64.2 },
  "304": { x: 39.4, y: 64.2 },
  "305": { x: 51.7, y: 52.0 },
  "307": { x: 60.8, y: 43.0 },
  "308": { x: 46.0, y: 44.3 },
  "309": { x: 46.2, y: 40.3 },
  "310": { x: 10.1, y: 43.3 },
  "311": { x: 20.1, y: 29.3 },
  "312": { x: 50.0, y: 41.5 },
  "313": { x: 44.7, y: 48.2 },
  "314": { x: 83.8, y: 15.2 },
  "315": { x: 65.0, y: 50.8 },
  "316": { x: 88.5, y: 35.6 },
  "317": { x: 88.5, y: 37.0 },
  "319": { x: 91.2, y: 24.8 },
  "324": { x: 42.5, y: 64.2 },
  "328": { x: 11.2, y: 56.7 },
  "329": { x: 93.7, y: 41.5 },
  "330": { x: 94.8, y: 32.9 },
  "331": { x: 94.2, y: 18.6 },
  "332": { x: 52.7, y: 67.3 },
  "333": { x: 56.7, y: 67.3 },
  "334": { x: 42.1, y: 69.7 },
  "335": { x: 52.5, y: 41.9 },
  "336": { x: 78.3, y: 24.8 },
  "337": { x: 78.3, y: 19.7 },
  "338": { x: 61.9, y: 35.1 },
  "339": { x: 49.0, y: 67.3 },
  "340": { x: 52.5, y: 45.9 },
  "341": { x: 85.0, y: 43.7 },
  "342": { x: 20.8, y: 52.0 },
  "343": { x: 24.8, y: 52.0 },
  "344": { x: 67.9, y: 35.9 },
  "345": { x: 43.2, y: 36.2 },
};

export function resortVillaLocation(name: string) {
  // Accept "303", "Villa 303" and "Villa Number 303" from the master list.
  const match = name.trim().match(/^(?:villa\s*(?:(?:number|no\.?|#)\s*)?)?(\d{3})$/i);
  return match ? numberedVillas[match[1]] ?? null : null;
}
