/**
 * Email domains that belong to the company. A referee using one of these domains is not
 * independent by default, so the request needs an explicit confirmation from the user.
 * Other internal-looking domains found in the codebase (seed/dev admin accounts only):
 * ilc.com, cpdgroup.com. They are deliberately not listed here.
 */
export const COMPANY_EMAIL_DOMAINS: readonly string[] = ['letscareall.org.uk'];

export function emailDomain(email: string | null | undefined): string {
  const value = (email || '').trim().toLowerCase();
  const at = value.lastIndexOf('@');
  return at >= 0 ? value.slice(at + 1) : '';
}

export function isCompanyEmail(email: string | null | undefined): boolean {
  const domain = emailDomain(email);
  if (!domain) return false;
  return COMPANY_EMAIL_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`));
}
