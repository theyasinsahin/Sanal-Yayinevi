import { readFileSync } from 'node:fs';
import { findLexiconHits, SEVERITIES } from '../src/services/moderation/lexicon.js';
import { findPersonalInfo, maskPersonalInfo } from '../src/services/moderation/personalInfo.js';

const vectors = JSON.parse(readFileSync(new URL('../../docs/test-vectors/moderation-tr.json', import.meta.url), 'utf8'));
const highest = text => findLexiconHits(text).map(hit => hit.severity).sort((a, b) => SEVERITIES.indexOf(b) - SEVERITIES.indexOf(a))[0] ?? null;

describe('Turkish moderation lexicon', () => {
  test.each(vectors.lexicon.map(vector => [vector.name, vector]))('%s', (_, { text, expected }) => {
    expect(highest(text)).toBe(expected);
  });
  test('a long chapter is scanned quickly', () => {
    const chapter = 'Sabah erkenden kalkıp denize doğru yürüdü ve sık sık arkasına baktı. '.repeat(7000);
    const start = performance.now();
    findLexiconHits(chapter, { evasion: false });
    expect(performance.now() - start).toBeLessThan(1500);
  });
});

describe('personal information detector', () => {
  test.each(vectors.personalInfo.map(vector => [vector.name, vector]))('%s', (_, { text, expected }) => {
    expect(findPersonalInfo(text).map(item => item.type)).toEqual(expected);
  });
  test('masking hides every detail and keeps the rest of the text', () => {
    expect(maskPersonalInfo('Ara: 0532 123 45 67, yaz: ornek@example.com!')).toBe('Ara: [telefon gizlendi], yaz: [e-posta gizlendi]!');
    expect(findPersonalInfo(maskPersonalInfo('TR330006100519786457841326 10000000146'))).toEqual([]);
  });
  test('random eleven digit numbers are almost never taken for an id', () => {
    let hits = 0;
    for (let number = 20000000000; number < 20000001000; number += 1) hits += findPersonalInfo(String(number)).length;
    expect(hits).toBeLessThanOrEqual(10);
  });
});
