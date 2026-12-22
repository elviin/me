export const siteKeys = ['siteMode', 'allowed', 'paused'];

// Keep ME's own examples intact, even when the user explicitly allows GitHub.
export function isProjectPage({ hostname, pathname }) {
  const host = hostname.replace(/\.$/, '');
  if (host === 'elviin.github.io') {
    // The review fixture has no scanner of its own. Only this exact page opts in.
    return /^\/me(?:\/|$)/.test(pathname) && !/^\/me\/review\/(?:index\.html)?$/.test(pathname);
  }
  if (host === 'api.github.com') {
    if (!pathname.startsWith('/repos/')) return false;
    pathname = pathname.slice('/repos'.length);
  } else if (!['github.com', 'www.github.com', 'raw.githubusercontent.com'].includes(host)) {
    return false;
  }
  const [, owner, repo] = pathname.split(/\/+/, 3);
  if (!owner || !repo) return false;
  try {
    return decodeURIComponent(owner).toLowerCase() === 'elviin' && decodeURIComponent(repo).toLowerCase() === 'me';
  } catch {
    return false;
  }
}

export function hostname(input) {
  const value = input.trim();
  if (!value || /[\s*\\]/.test(value)) return null;
  try {
    const url = new URL(value.includes('://') ? value : 'https://' + value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return null;
    return url.hostname.replace(/\.$/, '') || null;
  } catch {
    return null;
  }
}

export function siteEnabled(sites, host, embeddedHost) {
  const name = hostname(host);
  if (!name) return false;
  if (sites.siteMode === 'only') return (sites.allowed ?? []).includes(name);
  return !sites.paused?.includes(name) && !(embeddedHost && sites.paused?.includes(embeddedHost));
}

export async function setSiteEnabled(host, enabled, storage = chrome.storage.local) {
  const name = hostname(host);
  if (!name) throw Error('Invalid hostname');
  const sites = await storage.get(siteKeys);
  const only = sites.siteMode === 'only';
  const key = only ? 'allowed' : 'paused';
  const list = new Set(sites[key]);
  if (enabled === only) list.add(name);
  else list.delete(name);
  await storage.set({ [key]: [...list].sort() });
}
