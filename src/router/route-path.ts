/**
 * Derives the route identity used by path policy and dispatch from URL.pathname.
 *
 * Dispatch historically removes one trailing slash before matching, while the
 * route regex accepts one more. Keeping that single removal here preserves the
 * established alias boundary without repeated normalization widening it.
 */
export function toRoutePath(pathname: string): string {
  if (pathname.endsWith("/") && pathname.length > 1) {
    return pathname.slice(0, -1);
  }
  return pathname;
}
