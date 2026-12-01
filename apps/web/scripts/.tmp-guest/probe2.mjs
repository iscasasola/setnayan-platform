import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: process.env.CHROME });
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
await p.goto('file://' + process.argv[2]);
const r = await p.evaluate(() => {
  const a = [...document.querySelectorAll('a,button')].find((s) => s.textContent.trim() === 'Camera');
  const out = [];
  for (let e = a; e; e = e.parentElement) { const cs = getComputedStyle(e); out.push(`${e.tagName}.${(e.className||'').toString().slice(0,70)} hidden=${e.hidden} disp=${cs.display} op=${cs.opacity} pos=${cs.position} color=${cs.color}`); }
  return out.slice(0, 8);
});
console.log(r.join('\n')); await b.close();
