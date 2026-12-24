// build-palettes-user.js: YOUR PALETTES. A palette saved from a colour section is a Library item of the palette kind. At load the page adds yours to the one palette list (sdk/src/shading/palette.js palettes(): the same object every list reads), so it shows in every palette dropdown, the Brush's colours and House colours at once. loadUserPalettes() -> Promise<number> GET /palettes, added to palettes(); 'lens:palettes' fires on window when the list changed savePalette({ name, base, swatches, fresh?, update? }) -> Promise<{ id, version, saved }> POST /palettes/save, then the list again paletteName(id) -> its name or null paletteList() -> [{ id, name }] every palette: the names a new one never takes
import { palettes, palette } from '/sdk/src/shading/palette.js';
const SAVE = '/_saves';
let loading = null;
export function loadUserPalettes(force = false) {
  if (loading && !force) return loading;
  return (loading = fetch(SAVE + '/palettes', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => {
    const P = palettes(); let n = 0; for (const p of j?.palettes ?? []) if (p?.id && p.growth) { P[p.id] = { id: p.id, name: p.name, spread: p.spread, theme: p.theme, walls: p.walls ?? [], trims: p.trims ?? [], growth: p.growth, mine: true }; n++; }
    if (n) dispatchEvent(new CustomEvent('lens:palettes', { detail: { n } })); return n;
  }).catch(() => 0));
}
export async function savePalette({ name, base = null, swatches, fresh = false, update = null }) {
  const r = await fetch(SAVE + '/palettes/save', { method: 'POST', body: JSON.stringify({ name, base, swatches, fresh, update }) }); const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error ?? 'the save server did not take it'); await loadUserPalettes(true); return j;
}
export const paletteName = (id) => palette(id)?.name ?? null;
/* a new one never takes one of them */
export const paletteList = () => Object.values(palettes()).filter((p) => p?.name).map((p) => ({ id: p.id, name: String(p.name) }));
loadUserPalettes();
