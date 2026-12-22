import { setupBadgeControls } from '../source/appearance.js';
import { languages } from '../source/i18n.js';
import { clearBadges, showBadges } from '../source/scanner.js';
import { budget } from '../source/model.js';

// This adapter only exists in the standalone file. No storage or network calls.
const controls = document.querySelector('#appearance');
controls.hidden = false;
document.querySelector('#connected').hidden = true;
document.querySelector('#status').textContent = location.protocol === 'file:' ? 'Offline demo' : 'Sample data';
const fields = controls.elements;
setupBadgeControls(fields.font, fields.size, fields.opacity, fields.padding, fields.radius);
for (const [code, name] of Object.entries(languages)) fields.language.add(new Option(name, code));

function configuration() {
  const plan = budget({
    income:fields.balance.valueAsNumber, costs:0, hours:160, trips:20,
    minutes:fields.commute.valueAsNumber, workdays:20, currency:'EUR', dollar:'USD',
  });
  return {
    plan, language:fields.language.value,
    snapshot:{ rates:{ EUR:1, USD:1.1, GBP:0.85, CZK:25, CNY:8 } },
    appearance:{
      mode:fields.mode.value, showIcon:fields.icon.checked, replace:fields.replacePrice.checked,
      color:fields.color.value, textColor:fields.auto.checked ? 'auto' : fields.ink.value,
      font:fields.font.value, size:fields.size.value, padding:fields.padding.valueAsNumber,
      opacity:fields.opacity.valueAsNumber, radius:fields.radius.valueAsNumber,
    },
  };
}

function preview() {
  clearBadges();
  showBadges(configuration());
}

controls.addEventListener('input', preview);
preview();
