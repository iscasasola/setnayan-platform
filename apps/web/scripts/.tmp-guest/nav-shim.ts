export const useSearchParams = () => new URLSearchParams(location.search); export const useRouter = () => ({ push(){}, replace(){} }); export const usePathname = () => location.pathname;
