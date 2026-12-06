import { Suspense, type ComponentType, type ReactNode } from 'react';
import type { PanelModules, PanelPageProps } from './panel-modules';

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
  const Page = page.default as ComponentType<PanelPageProps>;
  const Loading = loading?.default as ComponentType | undefined;
  const Layout = layout?.default as ComponentType<{ children: ReactNode; params: Promise<Record<string, string>> }> | undefined;
  const routeParams = Promise.resolve(params);
  const body = (
    <Suspense fallback={Loading ? <Loading /> : null}>
      <Page params={routeParams} searchParams={Promise.resolve(search)} />
    </Suspense>
  );
  return Layout ? <Layout params={routeParams}>{body}</Layout> : body;
}
