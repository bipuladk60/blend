import { writeFileSync } from 'node:fs';
import { weekdayOf } from '../src/shared/day';
import { generate } from '../src/shared/generator';
import type { Puzzle } from '../src/shared/puzzle';

const DAYS = 60;
const out: Puzzle[] = [];
for (let day = 1; day <= DAYS; day++) {
  let p: Puzzle | null = null;
  for (let k = 0; !p; k++) {
    if (k > 50) throw new Error(`day ${day}: no puzzle`);
    p = generate(day * 1000 + k, weekdayOf(day));
  }
  out.push({ ...p, id: `day${day}` });
  console.log(`#${day} wd${weekdayOf(day)} par ${p.par} ${p.w}x${p.h}`);
}
writeFileSync(new URL('../src/shared/vault.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
