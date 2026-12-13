import type { GuideBlock, GuideRun } from '@/lib/maintenance-guide';

// A maintenance guide (docs/maintenance/<id>.md) drawn from plain blocks (lib/maintenance-guide.ts). Every run is a
// React text node, so nothing in a guide can become HTML. Server component: no state, no script.

const REPO_FILE = 'https://github.com/iscasasola/setnayan-platform/blob/main/';

function Runs({ runs }: { runs: GuideRun[] }) {
  return (
    <>
      {runs.map((r, i) =>
        r.kind === 'code' ? (
          <code key={i} className="break-words rounded-md bg-ink/5 px-1 font-mono text-sn-md">
            {r.text}
          </code>
        ) : r.kind === 'bold' ? (
          <b key={i}>{r.text}</b>
        ) : (
          <span key={i}>{r.text}</span>
        ),
      )}
    </>
  );
}

export function MaintenanceGuide({
  read,
}: {
  read: { ok: true; blocks: GuideBlock[] } | { ok: false; file: string };
}) {
  if (!read.ok) {
    return (
      <p role="alert" className="text-sn-base text-danger-700" data-guide-unread="">
        Couldn&rsquo;t read this guide here.{' '}
        <a href={`${REPO_FILE}${read.file}`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
          Open {read.file} on GitHub
        </a>
        .
      </p>
    );
  }
  return (
    <div className="space-y-2 text-sn-base text-ink" data-maintenance-guide="">
      {read.blocks.map((b, i) => {
        if (b.kind === 'heading') return <h3 key={i} className="pt-2 text-sn-lg font-semibold">{b.text}</h3>;
        if (b.kind === 'code') {
          return (
            <pre key={i} className="overflow-x-auto whitespace-pre rounded-md bg-ink/5 p-sn-3 font-mono text-sn-md">
              <code>{b.text}</code>
            </pre>
          );
        }
        if (b.kind === 'para') {
          return (
            <p key={i}>
              <Runs runs={b.runs} />
            </p>
          );
        }
        const List = b.kind === 'ol' ? 'ol' : 'ul';
        return (
          <List key={i} className={`${b.kind === 'ol' ? 'list-decimal' : 'list-disc'} space-y-1 pl-5`}>
            {b.items.map((item, j) => (
              <li key={j}>
                <Runs runs={item} />
              </li>
            ))}
          </List>
        );
      })}
    </div>
  );
}
