import { Suspense, type ComponentType, type ReactNode } from 'react';
import type { PanelModules, PanelPageProps } from './panel-modules';
import { pageOrMissing } from './page-or-missing';
import { PanelMissing } from './panel-missing';

/** A shipped page module's default export: an (async) server component, called as Next would render it. */
type PageFn = (props: PanelPageProps) => ReactNode | Promise<ReactNode>;

/**
 * The page, run inside its panel: a `notFound()` it throws is the panel's own "not part of this event", never the root
 * not-found over the whole tab (walk of #8833, 8 Dec: Nikah on a wedding without it took Today over).
 * 🔒 app/_components/panels/a-missing-page-stays-in-its-panel.test.ts
 */
async function PageInPanel({ page, ...props }: PanelPageProps & { page: PageFn }) {
  return pageOrMissing<ReactNode>(() => page(props), () => <PanelMissing />);
}

/**
 * The same, for the panels that keep an intercept folder (`@panel/(.)<route>/page.tsx`): their page is the shipped
 * page's own module, run inside the panel. `export default staysInPanel(Page);`
 */
export function staysInPanel(page: unknown) {
  return function PanelOfThePage(props: PanelPageProps) {
    return <PageInPanel page={page as PageFn} {...props} />;
  };
}

/**
 * 🗂 THE SHIPPED PAGE, MOUNTED IN A PANEL (server). Its own module renders with the params and search its address would
 * have given it, inside its own skeleton and (when it has one that gates or adds to the page) its own layout — the
 * same three parts Next would have drawn for the address. Nothing of the page is copied.
 */
export async function PanelPage({
  modules,
  params,
  search,
}: {
  modules: PanelModules;
  params: Record<string, string>;
  search: Record<string, string>;
}) {
  const [page, loading, layout] = await Promise.all([modules.page(), modules.loading?.(), modules.layout?.()]);
  const Loading = loading?.default as ComponentType | undefined;
  const Layout = layout?.default as ComponentType<{ children: ReactNode; params: Promise<Record<string, string>> }> | undefined;
  const routeParams = Promise.resolve(params);
  const body = (
    <Suspense fallback={Loading ? <Loading /> : null}>
      <PageInPanel page={page.default as PageFn} params={routeParams} searchParams={Promise.resolve(search)} />
    </Suspense>
  );
  return Layout ? <Layout params={routeParams}>{body}</Layout> : body;
}
