export type Coord = [number, number];

const CACHE_KEY = 'ft-geocode-v1';
const MIN_GAP_MS = 1100;

let cache: Record<string, Coord | null> | null = null;
let queue: Promise<unknown> = Promise.resolve();

function readCache() {
  if (cache) return cache;
  try {
    cache = JSON.parse(window.localStorage.getItem(CACHE_KEY) ?? '{}');
  } catch {
    cache = {};
  }
  return cache!;
}

function persist() {
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(readCache()));
  } catch {
    /* storage unavailable: keep the in-memory cache only */
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Resolves a place name to coordinates using OpenStreetMap search. Requests are spaced to respect the usage policy. */
export function geocode(place: string): Promise<Coord | null> {
  const key = place.trim().toLowerCase();
  if (!key) return Promise.resolve(null);

  const known = readCache()[key];
  if (known !== undefined) return Promise.resolve(known);

  const run = queue.then(async () => {
    const again = readCache()[key];
    if (again !== undefined) return again;

    let coord: Coord | null = null;
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(place)}`;
      const response = await fetch(url, { headers: { 'Accept-Language': 'en' } });
      if (!response.ok) return null;
      const data = (await response.json()) as { lat: string; lon: string }[];
      if (Array.isArray(data) && data[0]) coord = [Number(data[0].lat), Number(data[0].lon)];
    } catch {
      return null;
    }

    readCache()[key] = coord;
    persist();
    await sleep(MIN_GAP_MS);
    return coord;
  });

  queue = run.catch(() => null);
  return run as Promise<Coord | null>;
}
