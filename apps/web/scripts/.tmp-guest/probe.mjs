import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: process.env.CHROME });
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
await p.goto('file://' + process.argv[2]);
const r = await p.evaluate(() => {
  const el = [...document.querySelectorAll('section')].find((s) => s.textContent.includes('Until we say'));
  const out = [];
  for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); out.push(`${e.tagName}.${(e.className||'').toString().slice(0,50)} hidden=${e.hidden} disp=${cs.display} op=${cs.opacity} vis=${cs.visibility} h=${e.getBoundingClientRect().height|0}`); }
  return out.slice(0, 12);
});
console.log(r.join('\n')); await b.close();
