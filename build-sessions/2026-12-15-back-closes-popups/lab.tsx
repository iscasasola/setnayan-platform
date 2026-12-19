import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Sheet } from '@/app/_components/sheet';
import { ConfirmDialog } from '@/app/_components/confirm-dialog';
import { DateSheet } from '@/app/_components/date-sheet';
import { SidePanel } from '@/app/_components/side-panel';

function Lab() {
  const [sheet, setSheet] = useState(false);
  const [confirm, setConfirm] = useState(() => new URLSearchParams(location.search).has('auto'));
  const [confirmIn, setConfirmIn] = useState(false);
  const [date, setDate] = useState(false);
  const [dateIn, setDateIn] = useState(false);
  const [side, setSide] = useState(false);
  const [said, setSaid] = useState('');
  return (
    <main style={{ padding: 16, minHeight: 2400 }}>
      <p id="said">{said}</p>
      <button id="open-confirm" onClick={() => setConfirm(true)}>confirm</button>
      <button id="open-date" onClick={() => setDate(true)}>date</button>
      <button id="open-side" onClick={() => setSide(true)}>side</button>
      <button id="open-sheet" onClick={() => setSheet(true)}>sheet</button>
      <ConfirmDialog open={confirm} title="Remove it?" body="x" confirmLabel="Remove" onConfirm={() => { setConfirm(false); setSaid('yes'); }} onCancel={() => { setConfirm(false); setSaid('no'); }} />
      {date ? <DateSheet title="Pick a day" value={null} today="2026-12-15" onSet={() => setDate(false)} onCancel={() => setDate(false)} /> : null}
      <SidePanel open={side} onClose={() => setSide(false)} title="Side"><p id="side-body">side body</p></SidePanel>
      {/* 16 Dec 2026: the same sheet opened from far down a scrolled page (✕ jumped the page to the top). */}
      <div style={{ height: 1500 }} />
      <button id="open-sheet-low" onClick={() => setSheet(true)}>sheet, low on the page</button>
      <Sheet open={sheet} onClose={() => setSheet(false)} labelledById="sh" title="Outer sheet">
        <h2 id="sh">Outer</h2>
        <button id="sheet-done" onClick={() => setSheet(false)}>done (the caller closes it)</button>
        <button id="in-confirm" onClick={() => setConfirmIn(true)}>confirm in sheet</button>
        <button id="in-date" onClick={() => setDateIn(true)}>date in sheet</button>
        <ConfirmDialog open={confirmIn} title="Swap?" body="y" onConfirm={() => setConfirmIn(false)} onCancel={() => setConfirmIn(false)} />
        {dateIn ? <DateSheet title="Inner day" value={null} today="2026-12-15" onSet={() => setDateIn(false)} onCancel={() => setDateIn(false)} /> : null}
      </Sheet>
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<Lab />);
