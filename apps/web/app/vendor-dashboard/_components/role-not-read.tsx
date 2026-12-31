import { PartPage } from './set-two/parts';
import { ReadFailedBody } from './set-two/read-failed';

/**
 * The person's role in this shop could not be read, so nothing of the client was read either (`clientMoneyAnswer`). Said
 * as that: never "your role doesn't", an empty client, or a jump to another page.
 */
export function RoleNotRead({ inside = false }: { /** Drawn inside a page that has its own frame (the chat, Clients). */ inside?: boolean }) {
  const body = <ReadFailedBody mark="role">We couldn&rsquo;t load this just now. Reload in a moment. Nothing was lost.</ReadFailedBody>;
  if (inside) return <div className="px-4 py-6" data-role-not-read="">{body}</div>;
  return (
    <PartPage column="mx-auto w-full tab:max-w-3xl" mark="role-not-read">
      {body}
    </PartPage>
  );
}
