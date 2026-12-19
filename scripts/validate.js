// Запуск: npm run validate
// Перевіряє data/*.json за правилами з docs/architecture.md.
import { loadAllFromDisk } from '../lib/load-files.js';
import { validateAll } from '../lib/validate.js';
import { todayInTz } from '../lib/dates.js';

let data;
try {
  data = await loadAllFromDisk();
} catch (err) {
  console.error(`Не вдалося прочитати файли даних: ${err.message}`);
  process.exit(1);
}

const errors = validateAll(data, todayInTz());
if (errors.length) {
  console.error(`Знайдено помилок: ${errors.length}`);
  for (const e of errors) console.error(` - ${e}`);
  process.exit(1);
}
console.log(`Усе гаразд: ${data.activities.length} активностей, ${data.catalog.exercises.length} вправ.`);
