// tests/optional-feedback.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createOptionalFeedback} from '../src/optional-feedback.js';

test('a broken haptic output cannot stop subsequent audio or combat work', () => {
  const reports = [], feedback = createOptionalFeedback((channel, error) => reports.push([channel, error.message]));
  let haptic = 0, audio = 0, ticks = 0;
  for (let i = 0; i < 600; i++) {
    feedback.run('haptics', () => { haptic++; throw Error('device disconnected'); });
    feedback.run('audio', () => { audio++; });
    ticks++;
  }
  assert.equal(haptic, 1);
  assert.equal(audio, 600);
  assert.equal(ticks, 600);
  assert.deepEqual(reports, [['haptics', 'device disconnected']]);
  assert.deepEqual(feedback.summary(), {haptics: 'device disconnected'});
});

test('audio failure is isolated and output retries only after a new card', () => {
  const feedback = createOptionalFeedback();
  assert.equal(feedback.run('audio', () => { throw Error('audio context lost'); }), false);
  assert.equal(feedback.run('audio', () => assert.fail('disabled output retried')), false);
  assert.equal(feedback.run('haptics', () => {}), true);
  feedback.reset();
  assert.deepEqual(feedback.summary(), {});
  assert.equal(feedback.run('audio', () => {}), true);
});

test('broken diagnostics cannot propagate and returned summary is detached', () => {
  const feedback = createOptionalFeedback(() => { throw Error('logger lost'); });
  assert.equal(feedback.run('audio', () => { throw 'not available'; }), false);
  const snapshot = feedback.summary();
  snapshot.audio = 'modified';
  assert.deepEqual(feedback.summary(), {audio: 'not available'});
  assert.equal(feedback.run('haptics', () => {}), true);
});

test('unprintable feedback failures stay isolated from later combat work', () => {
  for (const error of [
    {get message() { throw Error('unreadable message'); }},
    {toString() { throw Error('unreadable value'); }},
  ]) {
    const reports = [], feedback = createOptionalFeedback((channel, value) => {
      reports.push([channel, value]);
      throw Error('unavailable reporter');
    });
    let calls = 0;
    assert.equal(feedback.run('audio', () => { calls++; throw error; }), false);
    assert.equal(feedback.run('audio', () => { calls++; }), false);
    assert.equal(calls, 1);
    assert.deepEqual(feedback.summary(), {audio: 'Unprintable feedback error'});
    assert.deepEqual(reports, [['audio', error]]);
    assert.equal(feedback.run('haptics', () => {}), true);
    feedback.reset();
    assert.equal(feedback.run('audio', () => {}), true);
  }
});
