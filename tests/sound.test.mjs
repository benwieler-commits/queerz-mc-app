import test from 'node:test';
import assert from 'node:assert/strict';
import { sound } from '../sound.js';

class TestPlayer extends EventTarget {
    id = 'audioPlayer';
    duration = 157;
    currentTime = 0;
    paused = true;
    src = '';
    calls = 0;
    pause() { this.paused = true; }
    play() { this.paused = false; this.calls++; return Promise.resolve(); }
    load() { this.currentTime = 0; }
    removeAttribute() { this.src = ''; }
}

const frame = () => new Promise(done => setImmediate(done));

test('Seek on late join, preserve progress, pause and resume while discarding a replaced load', async t => {
    const files = [];
    t.mock.method(globalThis, 'fetch', () => new Promise(done => files.push(() => done(new Response('fixture')))));
    const audio = new TestPlayer();
    const states = [];
    const render = sound({ audio, volume: [], mute: [], hear: [], report: (_, __, state) => states.push(state) });
    const cue = { id: 'a', url: 'https://example.invalid/a.mp3', position: 30, isPlaying: true };
    render(cue);
    files.shift()();
    await frame();
    assert.match(audio.src, /^blob:/);
    assert.equal(audio.paused, false);
    assert.ok(Math.abs(audio.currentTime - 30) < 1);
    render({ ...cue, position: 45 });
    assert.equal(audio.calls, 1);
    render({ ...cue, id: 'b', position: 36, isPlaying: false });
    assert.equal(audio.paused, true);
    assert.equal(audio.currentTime, 36);
    render({ ...cue, id: 'c', position: 36 });
    await frame();
    assert.equal(audio.paused, false);
    render({ ...cue, id: 'd', url: 'https://example.invalid/d.mp3' });
    render({ ...cue, id: 'e', url: 'https://example.invalid/e.mp3' });
    files.shift()();
    await frame();
    assert.equal(audio.paused, true);
    files.shift()();
    await frame();
    assert.equal(audio.paused, false);
    render({ ...cue, id: 'f', url: 'https://example.invalid/f.mp3' });
    render(null);
    files.shift()();
    await frame();
    assert.equal(audio.src, '');
    assert.equal(audio.paused, true);
    assert.equal(states.at(-1), 'off');
});

test('Local autoplay denial shows a user gesture instead of blocking the scene', async t => {
    t.mock.method(globalThis, 'fetch', async () => new Response('fixture'));
    const audio = new TestPlayer();
    const button = {};
    t.mock.method(audio, 'play', async () => { throw new DOMException('Permission needed', 'NotAllowedError'); }, { times: 1 });
    let state;
    const render = sound({ audio, volume: [], mute: [], hear: [button], report: (_, __, s) => state = s });
    render({ id: 'g', url: 'https://example.invalid/g.mp3', position: 5, isPlaying: true });
    await frame();
    assert.equal(state, 'blocked');
    assert.equal(button.hidden, false);
    button.onclick();
    await frame();
    assert.equal(state, 'playing');
    assert.equal(button.hidden, true);
    render(null);
});
