// library-play-pick.js: THE PLAYGROUND'S ITEM PICKER. A button at the top of the playground shows the item on the stage; it opens a searchable list, grouped, with each item's picture. A pick calls onPick(id): the page switches the stage's element in place (the camera's heading and the light stay). playItems(elements) -> [{ id, name, category: its Library folder, inside: [{ name, about }] }] elements: coral/index.js CORAL_ELEMENTS mountPicker({ bar, A, elements, canPlay, onPick }) -> { set(id, name), refresh() }
import { glyph, insideOf, insideLine } from './library-tools.js';
const SKY_INSIDE = ['Fair-weather cumulus', 'Towering cumulus', 'Mackerel sky', 'Cirrus', 'Overcast', 'Storm with anvils', 'Golden-hour cumulus', 'Onyro pastel cumulus', 'Cotton candy'].map((name) => ({ name, about: 'a preset of the Clouds tool' }));
/* the elements with a stage of their own, each with what it holds (its presets and embedded components); the Tools page lists them in the one Library browser */
export const playItems = (elements) => [...Object.entries(elements).map(([id, el]) => ({ id, name: el.meta.name, category: el.meta.kind ?? 'component', inside: insideOf(el) })), { id: 'cloud-cumulus', name: 'Clouds', category: 'recipe-family', inside: SKY_INSIDE }];

/*
 * the bar's item switcher is gone. Its items are the Tools home's Elements section (web/tools.html, from playItems above); the bar shows the item's name as a plain title, a link to its Library page.
 * mountPicker keeps its name and api so every stage's call stays as it is.
 */
export function mountPicker({ bar, elements = {} }) {
  const a = Object.assign(document.createElement('a'), { className: 'ttl', textContent: '' }); a.setAttribute('aria-label', 'The item on the stage: open its page in the Library');
  const home = bar.querySelector('.home'); if (home) home.after(a); else bar.prepend(a);
  return { set(id, name) { name = elements[id]?.meta?.name || name; a.textContent = name || id; a.removeAttribute('href'); a.title = (name || id) + ' (opens its page in the Library)'; }, refresh() {} };
}
