import fs from 'node:fs';
const [a, b] = process.argv.slice(2);
const body = a === '-e' ? b : fs.readFileSync(a, 'utf8');
const res = await fetch(`http://127.0.0.1:${Number(process.env.LV_PORT) || 9555}/`, { method: 'POST', body });
const d = await res.json();
if (!d.ok) { console.error(d.error); process.exit(1); }
console.log(typeof d.out === 'string' ? d.out : JSON.stringify(d.out, null, 1));
