import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'storage');
fs.mkdirSync(path.join(dir, 'uploads'), { recursive: true });
const file = path.join(dir, 'db.json');
export const uploadsDir = path.join(dir, 'uploads');

export const db = fs.existsSync(file)
  ? JSON.parse(fs.readFileSync(file, 'utf8'))
  : { users: [], prescriptions: [], carts: {}, sos: [] };

export function save() {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, file);
}
