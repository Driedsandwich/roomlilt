import { describe, expect, it } from 'vitest';
import { routeIntent } from '../src/client/intent-router.js';

describe('meeting changes', () => {
  it.each([
    'The meeting was long last week', 'Is the meeting late?', 'How long is the meeting?', 'Was Leo late?',
    'Remember the meeting ran late', 'Did they extend the meeting?', 'Why is Leo late?', 'Leo was late yesterday',
  ])('does not change anything for a question or a memory: %s', text => {
    expect(routeIntent(text).kind).not.toBe('change');
  });
  it.each([
    ['Extend the meeting by an hour and a half', 90], ['Meeting late 1.5 hours', 90], ['Extend the meeting by an hour', 60],
    ['The meeting runs 2 hours late', 120], ['Leo is half an hour late', 30], ['Extend the meeting by one hour', 60],
    ['Extend the meeting by 1 hour and 15 minutes', 75], ['Extend the meeting by forty-five minutes', 45], ['Extend the meeting by 1 hour 30 minutes', 90],
  ] as const)('uses the requested length: %s', (text, minutes) => {
    expect(routeIntent(text)).toEqual({ kind: 'change', minutes });
  });
  it.each(['Extend the meeting by 3 hours', 'Leo is a few minutes late', 'Extend the meeting by a couple of hours', 'Extend the meeting by 1.1 hours'])('does not guess a length it cannot use: %s', text => {
    expect(routeIntent(text)).toEqual({ kind: 'unknown' });
  });
  it.each(['Leo is running late', 'Can you extend the meeting?', 'Please extend the meeting', "Leo's meeting ran late"])('keeps the default for a plain request: %s', text => {
    expect(routeIntent(text)).toEqual({ kind: 'change', minutes: 30 });
  });
});
