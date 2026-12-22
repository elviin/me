import { budget, planFromRate, readPreferences, validate } from './model.js';
import { siteKeys, siteEnabled } from './sites.js';
import { resolveLanguage } from './i18n.js';

const host = 'io.github.elviin.me';
const keys = ['profile', 'settings', 'global', 'enabled', 'appearance', 'language', 'revision', ...siteKeys];
const native = message => chrome.runtime.sendNativeMessage(host, message);

export function appleKeychain(send = native, locked = false) {
  async function request(action, id, choice, fields) {
    const { language } = resolveLanguage(choice);
    const response = await send({ action, id, language, ...fields });
    if (response?.ok !== true) throw Error('Keychain unavailable');
    return response;
  }
  return {
    async read(id, language) {
      const { income, costs } = await request(locked ? 'privateRead' : 'read', id, language);
      if (!Number.isFinite(income) || !Number.isFinite(costs)) throw Error('Invalid Keychain response');
      return { income, costs };
    },
    async write(id, amounts, minutes, language) {
      if (!locked) return request('write', id, language, { amounts });
      const result = await request('privateWrite', id, language, { amounts, minutes });
      if (result.verified !== true) throw Error('Private write not verified');
    },
    async rate(id, language) {
      const { hourly } = await request('privateRate', id, language);
      if (!Number.isFinite(hourly) || hourly <= 0) throw Error('Invalid rate');
      return hourly;
    },
    remove: (id, language) => request(locked ? 'privateRemove' : 'remove', id, language),
  };
}

export function profileStore(storage, drivers) {
  async function load(hostname, embeddedHost) {
    const data = await storage.get(keys);
    if (import.meta.localOnly && data.profile?.vault) throw Error('Unsupported storage');
    const prefs = readPreferences(data);
    if (hostname && (!prefs.enabled || !siteEnabled(data, hostname, embeddedHost))) return null;
    const { vault, ...profile } = prefs.profile ?? {};
    const driver = vault?.driver ?? 'local';
    let plan;
    if (import.meta.localOnly) {
      plan = budget(profile);
    } else if (driver === 'private') {
      // Opening settings, the toolbar or a shop never requests the amounts.
      delete profile.income;
      delete profile.costs;
      plan = planFromRate(profile, await drivers.private.rate(vault.id, data.language));
      if (!plan) throw Error('Invalid private profile');
    } else {
      if (vault) {
        Object.assign(profile, await drivers[driver].read(vault.id, data.language));
        if (validate(profile)) throw Error('Invalid stored profile');
      }
      plan = budget(profile);
    }
    return {
      ...prefs, profile: prefs.profile && profile, driver, plan,
      appearance: data.appearance, language: data.language, revision: data.revision,
    };
  }

  async function current(revision) {
    const data = await storage.get(['profile', 'revision', 'language']);
    if (data.revision !== revision) throw Error('Stale settings');
    return data;
  }

  async function unlock(revision) {
    const { profile, language } = await current(revision);
    if (profile?.vault?.driver !== 'private') throw Error('No private profile');
    const amounts = await drivers.private.read(profile.vault.id, language);
    await current(revision);
    if (validate({ ...profile, ...amounts })) throw Error('Invalid private profile');
    return amounts;
  }

  async function saveAppearance(appearance, revision) {
    const { profile } = await current(revision);
    if (profile?.vault?.driver !== 'private') throw Error('No private profile');
    const next = crypto.randomUUID();
    await storage.set({ appearance, revision: next });
    return { revision: next };
  }

  async function save(profile, appearance, driver, revision) {
    const plan = budget(profile);
    if (!plan) throw Error('Invalid profile');
    const { profile: previous, language } = await current(revision);
    const old = previous?.vault;
    if (import.meta.localOnly) {
      if (old || profile.vault || driver !== 'local') throw Error('Unsupported storage');
      return commit(profile, appearance, crypto.randomUUID(), revision);
    }
    // A storage downgrade must be authenticated even if settings are open.
    if (old?.driver === 'private' && driver !== 'private') await unlock(revision);
    const { income, costs, ...record } = profile;
    const next = crypto.randomUUID();
    const target = drivers[driver];
    if (driver === 'local') Object.assign(record, { income, costs });
    else {
      if (!target) throw Error('Unknown vault');
      await target.write(next, { income, costs }, plan.total, language);
      record.vault = { driver, id: next };
    }
    try {
      if (driver === 'private') {
        // The helper verifies the amounts within its authenticated operation.
        if (await target.rate(next, language) !== plan.hourly) throw Error('Rate verification failed');
      } else if (target) {
        const check = await target.read(next, language);
        if (check.income !== income || check.costs !== costs) throw Error('Vault verification failed');
      }
      await commit(record, appearance, next, revision);
    } catch (error) {
      if (target) await target.remove(next, language).catch(() => {});
      throw error;
    }
    let cleanupFailed = false;
    if (old) {
      try { await drivers[old.driver].remove(old.id, language); }
      catch { cleanupFailed = true; }
    }
    return { revision: next, cleanupFailed };
  }
  async function commit(profile, appearance, next, revision) {
    const data = await current(revision);
    if (import.meta.localOnly && data.profile?.vault) throw Error('Unsupported storage');
    await storage.set({ profile, settings: [], appearance, revision: next });
    return { revision: next };
  }
  if (import.meta.localOnly) return { load, save };
  return { load, save, unlock, saveAppearance };
}

export function profiles() {
  const drivers = import.meta.localOnly ? {} : { keychain: appleKeychain(), private: appleKeychain(native, true) };
  return profileStore(chrome.storage.local, drivers);
}
