import { describe, expect, it } from 'vitest';
import { isValidModel } from '../src/utils/validators.js';

describe('provider model identifiers', () => {
  it.each([
    'meta-llama/Llama-2-70b-chat-hf',
    'mistralai/Mistral-7B-Instruct-v0.3',
    'llama3.2:3b',
    'namespace/model:tag',
  ])('accepts provider identifier %s', (model) => {
    expect(isValidModel(model)).toBe(true);
  });
  it('rejects a trailing newline rather than matching before it', () => {
    expect(isValidModel('gpt-4\n')).toBe(false);
  });
  it.each(['gpt-4', 'claude-3.5-sonnet', 'model_name', 'Model-V1'])(
    'retains simple identifier %s',
    (model) => expect(isValidModel(model)).toBe(true),
  );
  it.each(['', 'model name', 'model;command', '$(command)'])(
    'retains unsafe identifier rejection %s',
    (model) => expect(isValidModel(model)).toBe(false),
  );
  it.each(['/model', 'model/', 'model::tag', 'org//model'])(
    'rejects empty namespace or tag segments %s',
    (model) => expect(isValidModel(model)).toBe(false),
  );
});
