export const siteKeys = ['siteMode', 'allowed', 'paused'];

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

export function siteEnabled(sites, host) {
  const name = hostname(host);
  if (!name) return false;
  return sites.siteMode === 'only' ? (sites.allowed ?? []).includes(name) : !(sites.paused ?? []).includes(name);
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
