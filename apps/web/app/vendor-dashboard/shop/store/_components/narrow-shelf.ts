/** Narrow every `[data-store-row]` under `[data-store-list]` by its words and its `data-store-show` tags. */
export function narrow(words: string, show: string, sort: string, countWord: string | null, chip = 'all', installed = false) {
  const needle = words.trim().toLowerCase();
  let shown = 0;
  for (const list of document.querySelectorAll<HTMLElement>('[data-store-list]')) {
    const rows = [...list.querySelectorAll<HTMLElement>('[data-store-row]')];
    const names = rows.map((r) => r.dataset.storeName ?? '').sort();
    // Sort · Name: CSS order inside the rows' own list, so no node moves.
    const box = rows[0]?.parentElement;
    if (box && sort === 'name') {
      box.style.display = 'flex';
      box.style.flexDirection = box.tagName === 'UL' && box.closest('[data-store-shelf]') ? 'row' : 'column';
    }
    let hits = 0;
    for (const r of rows) {
      const tags = (r.dataset.storeShow ?? '').split(' ');
      const hit = (!needle || (r.textContent ?? '').toLowerCase().includes(needle)) && (show === 'all' || tags.includes(show)) && (chip === 'all' || tags.includes(chip)) && (!installed || tags.includes('installed'));
      r.style.display = hit ? '' : 'none';
      r.style.order = sort === 'name' ? String(names.indexOf(r.dataset.storeName ?? '')) : '';
      if (hit) hits += 1;
    }
    const block = list.closest<HTMLElement>('[data-store-block]');
    if (block) block.style.display = hits > 0 ? '' : 'none';
    shown += hits;
  }
  // A heading with no row left under it goes with its rows; a section that holds anything else keeps its place.
  for (const section of document.querySelectorAll<HTMLElement>('section[data-tool-section]')) {
    const [, ...under] = [...section.children] as HTMLElement[];
    if (under.length === 0 || !under.every((e) => e.matches('[data-store-block]'))) continue;
    section.style.display = under.some((e) => e.style.display !== 'none') ? '' : 'none';
  }
  const sub = document.querySelector<HTMLElement>('[data-store-sub]');
  if (sub) {
    sub.dataset.storeSubRest ??= sub.textContent ?? '';
    sub.textContent =
      needle && countWord ? `${shown} ${shown === 1 ? countWord : `${countWord}s`} match “${words.trim()}”.` : (sub.dataset.storeSubRest ?? '');
  }
  const none = document.querySelector<HTMLElement>('[data-store-none]');
  if (none) none.hidden = shown > 0;
}
