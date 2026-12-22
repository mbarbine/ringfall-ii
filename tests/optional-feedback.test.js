// tests/optional-feedback.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import {createOptionalFeedback} from '../src/optional-feedback.js';
import {createRuntimeBoundary} from '../src/runtime-fault.js';
import {createCombatLiveness} from '../src/combat-liveness.js';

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

// Exercise the real boundary and observer with injected operations, not a match.
for (const channel of ['audio', 'haptics']) {
  test(`unprintable ${channel} failure must not latch the combat boundary`, () => {
    const peer = channel === 'audio' ? 'haptics' : 'audio';
    const error = {get message() { throw Error('unreadable feedback error'); }};
    const failures = [], reports = [];
    const feedback = createOptionalFeedback((name, value) => {
      reports.push([name, value]);
      throw Error('diagnostic reporter unavailable');
    });
    const boundary = createRuntimeBoundary(failure => failures.push(failure));
    const liveness = createCombatLiveness();
    const match = {tick: 0, version: 39, players: []};
    let failedCalls = 0, peerCalls = 0, completed = 0;
    liveness.activity(true, 0);
    for (let i = 1; i <= 600; i++) {
      const now = i * 16;
      liveness.sample('frame', now);
      if (boundary.run('animation-frame', () => match, () => {
        boundary.stage('input', () => liveness.sample('input', now));
        boundary.stage('simulation', () => {
          match.tick++;
          liveness.sample('authority', now, match.tick);
        });
        boundary.stage('render', () => liveness.sample('render', now, match.tick));
        boundary.stage('hud', () => {
          feedback.run(channel, () => {
            failedCalls++;
            if (i === 301) throw error;
          });
          feedback.run(peer, () => { peerCalls++; });
        });
      })) completed++;
    }
    assert.equal(boundary.failure, null);
    assert.deepEqual(failures, []);
    assert.equal(completed, 600);
    assert.equal(match.tick, 600);
    assert.equal(failedCalls, 301);
    assert.equal(peerCalls, 600);
    assert.deepEqual(reports, [[channel, error]]);
    assert.deepEqual(feedback.summary(), {[channel]: 'Unprintable feedback error'});
    const {channels} = liveness.report(600 * 16);
    for (const observation of Object.values(channels)) {
      assert.equal(observation.samples, 600);
      assert.equal(observation.maxGapMs, 16);
    }
    assert.equal(channels.authority.advances, 600);
    assert.equal(channels.render.advances, 600);
  });
}
