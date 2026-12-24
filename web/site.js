// site.js: the two helpers every page shares
/** true when this browser can draw the tools */
export async function canDraw() { try { return !!(await navigator.gpu?.requestAdapter()); } catch { return false; } }
/** a calm full-page message with one way on */
export function notice(title, line, link) {
  const el = Object.assign(document.createElement('div'), { className: 'notice full' }); el.setAttribute('role', 'alert');
  el.append(Object.assign(document.createElement('h1'), { textContent: title }), Object.assign(document.createElement('p'), { textContent: line }));
  if (link) el.append(Object.assign(document.createElement('a'), { href: link.href, textContent: link.label })); return el;
}
