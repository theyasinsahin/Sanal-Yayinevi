import { readFileSync, readdirSync } from 'node:fs';
import { FEATURES, featureEnabled } from '../src/config/environment.js';
import { aiFeatureEnabled } from '../src/config/aiAndModeration.js';
import { configured } from './featureNames.js';

const files = directory => readdirSync(directory, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(`${directory}/${entry.name}`) : [`${directory}/${entry.name}`]);

test('every flag is closed unless its value is exactly "true"', () => {
  expect(FEATURES).toEqual(Object.keys(configured));
  for (const [feature, name] of Object.entries(configured)) {
    for (const value of [undefined, '', 'TRUE', '1', 'yes', ' true', 'false']) expect(featureEnabled(feature, { [name]: value })).toBe(false);
    expect(featureEnabled(feature, { [name]: 'true' })).toBe(true);
    // Opening one never opens another.
    expect(FEATURES.filter(other => featureEnabled(other, { [name]: 'true' }))).toEqual([feature]);
  }
  expect(() => featureEnabled('unknown')).toThrow('Unknown feature');
});

test('AI recommendations also join the AI budget and startup checks', () => {
  expect(aiFeatureEnabled('RECOMMENDATIONS', { AI_RECOMMENDATIONS_ENABLED: 'true' })).toBe(true);
  expect(aiFeatureEnabled('RECOMMENDATIONS', {})).toBe(false);
});

test('no other server file reads a product flag from the environment', () => {
  const allowed = ['src/config/environment.js', 'src/config/aiAndModeration.js'];
  const readers = files('src').filter(file => file.endsWith('.js') && !allowed.includes(file) && Object.values(configured).some(name => readFileSync(file, 'utf8').includes(name)));
  expect(readers).toEqual([]);
});
