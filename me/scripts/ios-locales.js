import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { messages, locale, direction, setLanguage, t } from '../source/i18n.js';
import { duration, money } from '../source/model.js';

// The Safari packager creates just Base.lproj/Main.html. Register localized
// variants with both Xcode targets so signed builds copy the same resources.
export function localizeApp(project, resources, template) {
  const path = project + '/project.pbxproj';
  const data = JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', path]));
  const { objects } = data;
  const find = (isa, name) => Object.entries(objects).find(([, obj]) => obj.isa === isa && obj.name === name);
  const add = obj => {
    const id = randomBytes(12).toString('hex').toUpperCase();
    objects[id] = obj;
    return id;
  };
  const [mainId, main] = find('PBXVariantGroup', 'Main.html');
  const group = Object.values(objects).find(obj => obj.isa === 'PBXGroup' && obj.children.includes(mainId));
  const info = 'InfoPlist.strings';
  if (!find('PBXVariantGroup', info)) {
    const id = add({ isa:'PBXVariantGroup', name:info, sourceTree:'<group>', children:[] });
    group.children.push(id);
    for (const target of ['ME', 'ME Extension']) {
      const [, app] = find('PBXNativeTarget', target);
      const phase = app.buildPhases.map(key => objects[key]).find(p => p.isa === 'PBXResourcesBuildPhase');
      phase.files.push(add({ isa:'PBXBuildFile', fileRef:id }));
    }
  }
  const [, strings] = find('PBXVariantGroup', info);
  const regions = objects[data.rootObject].knownRegions;
  for (const [code, catalog] of Object.entries(messages)) {
    setLanguage(code);
    const region = code === 'zh' ? 'zh-Hans' : code;
    const folder = region + '.lproj/';
    if (!regions.includes(region)) regions.push(region);
    for (const variant of [main, strings]) {
      if (variant.children.some(id => objects[id].name === region)) continue;
      variant.children.push(add({
        isa:'PBXFileReference', name:region, sourceTree:'<group>', path:folder + variant.name,
        lastKnownFileType:variant === main ? 'text.html' : 'text.plist.strings',
      }));
    }
    const labels = {
      ...catalog, locale, direction, price:money(45,'EUR'), duration:duration(270),
      exampleRate:t('exampleRate', {amount:money(10,'EUR')}),
    };
    const html = template.replace(/\{\{(\w+)\}\}/g, (_, key) => labels[key].replaceAll('&', '&amp;').replaceAll('<', '&lt;'));
    mkdirSync(resources + folder, { recursive:true });
    writeFileSync(resources + folder + main.name, html);
    if (code === 'en') writeFileSync(resources + 'Base.lproj/Main.html', html);
    writeFileSync(resources + folder + info, '"NSFaceIDUsageDescription" = ' + JSON.stringify(catalog.auth) + ';\n');
  }
  execFileSync('plutil', ['-convert', 'xml1', '-o', path, '-'], { input:JSON.stringify(data) });
}
