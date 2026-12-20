import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { localizeApp } from './ios-locales.js';

// Safari talks only to its bundled app extension. Desktop browsers request
// the optional native messaging permission when the user selects Keychain.
cpSync('distribution', 'ios/extension', { recursive: true });
const manifest = JSON.parse(readFileSync('distribution/manifest.json', 'utf8'));
manifest.permissions.push('nativeMessaging');
delete manifest.optional_permissions;
writeFileSync('ios/extension/manifest.json', JSON.stringify(manifest, null, 2));
const project = 'ios/generated/ME/ME.xcodeproj';
if (!existsSync(project)) {
  execFileSync('xcrun', [
    'safari-web-extension-packager', 'ios/extension', '--project-location', 'ios/generated',
    '--app-name', 'ME', '--bundle-identifier', 'io.github.elviin.ME',
    '--swift', '--ios-only', '--no-open', '--no-prompt',
  ], { stdio: 'inherit' });
}
const handler = ['native/Keychain.swift', 'native/Safari.swift'].map(file => readFileSync(file, 'utf8')).join('\n');
writeFileSync('ios/generated/ME/ME Extension/SafariWebExtensionHandler.swift', handler);
for (const target of ['ME', 'ME Extension']) {
  execFileSync('plutil', ['-replace', 'NSFaceIDUsageDescription', '-string',
    'Authenticate to unlock or change your private ME budget.', 'ios/generated/ME/' + target + '/Info.plist']);
}
const resources = 'ios/generated/ME/ME/Resources/';
const wordmark = readFileSync('source/wordmark.svg', 'utf8');
const welcome = readFileSync('safari/Main.html', 'utf8')
  .replace('<!-- wordmark -->', wordmark
    .replace('<svg ', '<svg width="46" height="30" role="img" aria-label="ME" '))
  .replace('<!-- badge -->', wordmark.replace('#F97316', 'currentColor')
    .replace('<svg ', '<svg width="14" height="14" aria-hidden="true" '));
localizeApp(project, resources, welcome);
copyFileSync('safari/Style.css', resources + 'Style.css');
copyFileSync('source/icon-128.png', resources + 'Icon.png');
const assets = 'ios/generated/ME/ME/Assets.xcassets/';
copyFileSync('source/icon-128.png', assets + 'LargeIcon.imageset/icon-128.png');
copyFileSync('safari/icon-1024.png', assets + 'AppIcon.appiconset/universal-icon-1024@1x.png');
execFileSync('xcodebuild', [
  '-project', project, '-scheme', 'ME', '-destination', 'generic/platform=iOS Simulator',
  '-derivedDataPath', 'ios/DerivedData', 'CODE_SIGNING_ALLOWED=NO', '-quiet', 'build',
], { stdio: 'inherit' });
