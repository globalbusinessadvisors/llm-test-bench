import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const root = process.argv[2];
const { isValidModel } = await import(pathToFileURL(resolve(root, 'dist/index.js')));
const holdout = [
  ['meta-llama/Llama-2-70b-chat-hf', true],
  ['mistralai/Mistral-7B-Instruct-v0.3', true],
  ['llama3.2:3b', true],
  ['namespace/model:tag', true],
  ['gpt-4\n', false],
];
const anchor = [
  ['gpt-4', true], ['claude-3.5-sonnet', true], ['model_name', true], ['Model-V1', true],
  ['', false], ['model name', false], ['model;command', false], ['$(command)', false],
  ['/model', false], ['model/', false], ['model::tag', false], ['org//model', false],
];
const run = (cases) => cases.map(([model, expected]) => isValidModel(model) === expected);
console.log(JSON.stringify({ holdout: run(holdout), anchor: run(anchor) }));
