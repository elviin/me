import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve, join } from 'node:path';

const [id, browser = 'chrome'] = process.argv.slice(2);
const locations = { chrome: 'Google/Chrome', edge: 'Microsoft Edge' };
if (process.platform !== 'darwin' || !/^[a-p]{32}$/.test(id) || !Object.hasOwn(locations, browser)) {
  throw Error('On macOS run npm run install:keychain -- EXTENSION_ID chrome|edge');
}

const support = join(homedir(), 'Library/Application Support');
const directory = join(support, 'ME', browser, id);
const manifests = join(support, locations[browser], 'NativeMessagingHosts');
const origin = 'chrome-extension://' + id + '/';
const name = 'io.github.elviin.me';
const path = join(directory, name);
const config = resolve(directory, 'Origin.swift');
mkdirSync(directory, { recursive: true, mode: 0o700 });
mkdirSync(manifests, { recursive: true, mode: 0o700 });
writeFileSync(config, 'let allowedOrigin = "' + origin + '"\n');
execFileSync('xcrun', ['swiftc', '-O', 'native/Keychain.swift', 'native/Desktop.swift', config, '-o', path], { stdio: 'inherit' });
const manifest = { name, description: 'ME Apple Keychain storage', path, type: 'stdio', allowed_origins: [origin] };
writeFileSync(join(manifests, name + '.json'), JSON.stringify(manifest, null, 2), { mode: 0o600 });
console.log('Installed the ME Keychain helper for ' + browser + '. Select Apple Keychain in ME and save.');
