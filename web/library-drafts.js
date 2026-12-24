// Drafts in the Library. A draft is an asset whose "status" is "draft": Display only; ready items are untouched. Used by library.js: the Drafts chip, the Draft chip on a card, and the draft's detail (its variations and its Lab link).
import { esc } from './library-ui.js';

export const isDraft = (a) => a?.status === 'draft';
export const DRAFT_TIP = 'A draft: kept here so you can see it, and kept out of New scene until you say it is ready.';

/** the small Draft chip on a card (a material's own card already carries one) */
export function draftChip(card) {
  const bd = card.querySelector('.lbadges'); if (!bd || [...bd.querySelectorAll('.lbadge')].some((b) => /^draft$/i.test(b.textContent.trim()))) return;
  bd.insertAdjacentHTML('beforeend', `<b class="lbadge draft" title="${esc(DRAFT_TIP)}">Draft</b>`);
}

const labPage = (a) => [a.source?.page, ...(a.usedBy ?? []).map((u) => u.page)].find((p) => /^experiments\/[\w-]+\/index\.html$/.test(p ?? '')) ?? null;
/** a part of the coral world is shown alone by ?solo=<graph id>[&v=<variation>]; the graph id is the asset id without its kind */
const soloOf = (a, page) => (/coral-world/.test(page) ? (a.kind === 'component' ? a.id.replace(/^component-/, '') : 'all') : null);
const url = (page, solo, v) => '/' + page + (solo ? '?solo=' + encodeURIComponent(solo) + (v ? '&v=' + encodeURIComponent(v) : '') : '');

/** the detail section of a draft: its variations (each opens alone in the Lab) and the Lab link; '' for anything else */
export function draftSec(a) {
  if (!isDraft(a)) return '';
  const page = labPage(a), solo = page ? soloOf(a, page) : null, vs = a.variations && typeof a.variations === 'object' ? Object.entries(a.variations) : [];
  const vars = vs.length ? `<div class="dsec"><span class="lcap">Variations</span><div class="links">${vs.map(([n, v]) => page && a.kind === 'component' ? `<a href="${esc(url(page, solo, n))}" target="_blank" rel="noopener" title="${esc(v?.about ?? n)}">${esc(n)}</a>` : `<span class="mchip" title="${esc(v?.about ?? n)}">${esc(n)}</span>`).join('')}</div></div>` : '';
  const lab = page ? `<div class="dacts"><a href="${esc(url(page, solo))}" target="_blank" rel="noopener">Open in the Lab</a></div>` : '';
  return vars + lab;
}

// ---- MARK READY: a draft says when it is ready. A small form asks for the name and words; the scene server flips the status (POST /recipes/ready) and the item joins Add, the menu and the planner. "Back to draft" undoes it. `A` is the Library api (A.post).
export const READY_TIP = 'Ready: it joins Add, New scene and the planner. Back to draft takes it off again.';
export async function setReady(A, id, ready, o = {}) {
  let r = null; try { r = await A.post('/recipes/ready', { id, ready, ...o }); } catch (e) { r = { saved: false, error: /not found/i.test(e.message) ? 'The app server needs a restart for this' : e.message }; }
  if (r?.saved) dispatchEvent(new CustomEvent('library-changed', { detail: { id } }));
  return r ?? { saved: false, error: 'no answer' };
}
/** the name and words form, under `host`; resolves { name, words } on Mark ready, null on cancel */
export function askReady(host, { name = '', words = '', label = 'Mark ready' } = {}) {
  return new Promise((done) => {
    const f = Object.assign(document.createElement('form'), { className: 'rdyform' });
    f.innerHTML = `<style>.rdyform{display:grid;gap:6px;margin:8px 0;padding:10px;border:1px solid var(--hair2,#444);border-radius:10px;background:rgba(255,255,255,.04)}.rdyform input,.rdyform textarea{font:inherit;color:inherit;background:rgba(0,0,0,.25);border:1px solid var(--hair,#333);border-radius:7px;padding:6px 8px}.rdyform .row{display:flex;gap:8px;justify-content:flex-end;align-items:center}.rdyform .err{margin-right:auto;color:#e8a07a;font-size:12px}</style>
      <input name="n" value="${esc(name)}" maxlength="80" aria-label="Name" placeholder="Name"><textarea name="w" rows="2" aria-label="Words" placeholder="In words, for search and the planner">${esc(words)}</textarea>
      <div class="row"><span class="err" role="status"></span><button type="button" class="ui-btn lbtn" data-x>Cancel</button><button type="submit" class="ui-btn is-primary lbtn pri">${esc(label)}</button></div>`;
    host.append(f); f.n.focus(); f.n.select();
    f.querySelector('[data-x]').onclick = () => { f.remove(); done(null); };
    f.onsubmit = (e) => { e.preventDefault(); const n = f.n.value.trim(); if (!n) { f.querySelector('.err').textContent = 'It needs a name'; return; } f.remove(); done({ name: n, words: f.w.value.trim() }); };
  });
}
/** the Mark ready / Back to draft button of a card or detail; `after(r)` runs once the server answers */
export function readyButton(A, a, host, after) {
  const draft = isDraft(a), b = Object.assign(document.createElement('button'), { type: 'button', className: 'lbtn' + (draft ? ' pri' : ''), textContent: draft ? 'Mark ready' : 'Back to draft', title: draft ? READY_TIP : 'Take it off Add, New scene and the planner again' });
  b.onclick = async (e) => {
    e.stopPropagation(); let o = {};
    if (draft) { o = await askReady(host, { name: a.name, words: a.description ?? '' }); if (!o) return; }
    b.disabled = true; const r = await setReady(A, a.id, draft, o); b.disabled = false;
    if (!r.saved) { const m = host.querySelector('.rdymsg') ?? host.appendChild(Object.assign(document.createElement('span'), { className: 'rdymsg' })); m.textContent = r.error ?? 'Not saved'; return; }
    after?.(r);
  };
  return b;
}
