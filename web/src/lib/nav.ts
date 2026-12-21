/** Whether a nav link is the current page. The Feed (`/`) also owns the job pages. */
export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/" || pathname.startsWith("/jobs/");
  return pathname === href || pathname.startsWith(`${href}/`);
}
