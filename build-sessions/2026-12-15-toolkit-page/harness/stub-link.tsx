import { forwardRef } from 'react';
import { useRouter } from './navigation';
const Link = forwardRef<HTMLAnchorElement, any>(function Link({ href, prefetch, replace, scroll, onClick, ...p }, ref) {
  const h = typeof href === 'string' ? href : href?.pathname ?? '#';
  const r = useRouter();
  return <a ref={ref} href={h} {...p} onClick={(e) => { onClick?.(e); if (e.defaultPrevented) return; e.preventDefault(); r.push(h); }} />;
});
export default Link;
