import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
const [baseline, candidate, output] = process.argv.slice(2);
const modules = {};
for (const [name, root] of [['baseline', baseline], ['candidate', candidate]]) {
  modules[name] = await import(pathToFileURL(resolve(root, 'dist/index.js')));
}
const ids = ['gpt-4', 'meta-llama/Llama-2-70b-chat-hf', 'llama3.2:3b', 'bad name'];
const trials = [];
for (let i = 0; i < 5; i++) {
  for (const name of i % 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate']) {
    let accepted = 0;
    const start = performance.now();
    for (let n = 0; n < 100000; n++) {
      if (modules[name].isValidModel(ids[n % ids.length])) accepted++;
    }
    trials.push({ trial: i, name, calls: 100000, accepted, milliseconds: performance.now() - start });
  }
}
const summary = Object.fromEntries(['baseline', 'candidate'].map((name) => {
  const rows = trials.filter((x) => x.name === name);
  return [name, { medianMs: rows.map((x) => x.milliseconds).sort((a, b) => a - b)[2],
    acceptedPer100000: rows[0].accepted }];
}));
writeFileSync(output, JSON.stringify({ trials, summary,
  scope: 'Pure built SDK validation throughput, not CLI/model/API inference or cost; no speedup claim.' },
null, 2) + '\n');
console.log(JSON.stringify(summary));
