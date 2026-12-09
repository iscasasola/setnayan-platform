// Stand-in for `next/font/*` in lib/guest-hub-speed.harness.ts (its own process only): fonts are a build step.
const font = () => ({ className: 'font', variable: '--font', style: { fontFamily: 'serif' } });
module.exports = new Proxy({ __esModule: true, default: font }, { get: (t, k) => (k in t ? t[k] : font) });
