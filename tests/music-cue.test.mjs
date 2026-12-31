import { chapters } from '../arc.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cue, snapshot, isSafeAudioUrl } from '../music-cue.js';

const mcRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const playerRoot = resolve(process.env.PLAYER_APP || resolve(mcRoot, '../queerz-player-app'));
const rawPrefix = 'https://raw.githubusercontent.com/benwieler-commits/queerz-mc-app/main/';
const trackA = rawPrefix + 'music/locations/cafe-greenwich-1.mp3';
const trackB = rawPrefix + 'music/boss-battles/danny-battle-1.mp3';

test('Late join, pause, resume, loop, restart and stop compute playhead independently of local clocks', () => {
    const start = cue(null, { action: 'play', url: trackA, name: 'Café Greenwich 1' }, 1000);
    assert.equal(start.name, 'Café Greenwich 1');
    assert.equal(snapshot({ music: start }, 3500).music.position, 2.5);
    const paused = cue(start, { action: 'pause' }, 8000);
    assert.equal(paused.isPlaying, false);
    assert.equal(snapshot({ music: paused }, 92000).music.position, 7);
    const resumed = cue(paused, { action: 'play', url: trackA, name: 'Café Greenwich 1' }, 100000);
    assert.equal(resumed.isPlaying, true);
    assert.equal(snapshot({ music: resumed }, 103000).music.position, 10);
    assert.equal(cue(resumed, { action: 'play', url: trackA, name: 'Café Greenwich 1' }, 105000).id, resumed.id);
    assert.equal(cue(resumed, { action: 'loop', loop: true }, 106000).position, 13);
    assert.equal(cue(resumed, { action: 'play', url: trackB, name: 'Danny Battle 1' }, 108000).position, 0);
    assert.equal(cue(resumed, { action: 'play', url: trackA, name: 'Café Greenwich 1', restart: true }, 109000).position, 0);
    assert.equal(cue(resumed, { action: 'stop' }), null);
    assert.equal(cue(resumed, null), null);
    assert.equal(cue(resumed, { url: '' }), resumed);
});

test('Rejects unsafe or invalid audio URLs and actions', () => {
    assert.equal(isSafeAudioUrl('javascript:alert(1)'), false);
    assert.equal(isSafeAudioUrl('http://example.com/a.mp3'), false);
    assert.equal(isSafeAudioUrl('data:audio/mpeg;base64,AAA'), false);
    assert.equal(isSafeAudioUrl(trackA), true);
    assert.throws(() => cue(null, { action: 'play', url: 'javascript:alert(1)' }), /Select a track/);
    assert.throws(() => cue(null, { action: 'pause' }), /Play a track first/);
    assert.throws(() => cue(null, { action: 'bogus' }), /Choose a playback action/);
});

test('Bundled campaigns have valid media paths and no dangling art or multi-URL tracks', () => {
    const campaignFiles = ['campaign-chapter1-kaylin-vale.json', 'jesters-last-laugh-campaign.json', ...chapters];
    const usedMusic = new Set();
    const usedImages = new Set();
    for (const file of campaignFiles) {
        const c = JSON.parse(readFileSync(resolve(mcRoot, 'campaigns', file), 'utf8'));
        for (const entry of [...(c.locations || []), ...(c.npcs || [])]) {
            if (!entry.imageUrl) continue;
            assert.ok(entry.imageUrl.startsWith(rawPrefix), `${file}: ${entry.id} unexpected imageUrl ${entry.imageUrl}`);
            const rel = entry.imageUrl.slice(rawPrefix.length);
            assert.ok(existsSync(resolve(mcRoot, rel)), `${file}: missing image file ${rel}`);
            usedImages.add(rel);
        }
        for (const song of c.music || []) {
            assert.ok(!song.url.includes(','), `${file}: combined multi-URL track ${song.name}`);
            assert.ok(song.url.startsWith(rawPrefix), `${file}: ${song.name} unexpected music url ${song.url}`);
            const rel = song.url.slice(rawPrefix.length);
            assert.ok(existsSync(resolve(mcRoot, rel)), `${file}: missing music file ${rel}`);
            usedMusic.add(rel);
        }
    }
    assert.equal(usedImages.size, 18);
    assert.equal(usedMusic.size, 24);
});

test('Both MC and Player bind one app.js entry, one table-session module, and copy all modules for Capacitor', () => {
    const targets = [
        { name: 'mc', root: mcRoot, required: ['stage.js', 'sound.js', 'quick-awards.js', 'music-cue.js', 'table-session.js', 'firebase-config.js', 'firebase-broadcast.js'], buildFiles: ['build.js', 'build-capacitor.sh', 'build-capacitor.bat'] },
        { name: 'player', root: playerRoot, required: ['stage.js', 'sound.js', 'table-session.js', 'firebase-config.js', 'firebase-broadcast.js', 'juice.js'], buildFiles: ['build-for-capacitor.sh', 'build-for-capacitor.bat'] }
    ];
    for (const target of targets) {
        const html = readFileSync(resolve(target.root, 'index.html'), 'utf8');
        const scripts = [...html.matchAll(/<script type="module" src="([^"]+)"/g)].map(m => m[1]);
        assert.deepEqual(scripts, ['app.js'], `${target.name} should bind only app.js as module entry`);
        const found = new Set();
        function inspect(file) {
            if (found.has(file)) return;
            found.add(file);
            assert.ok(!file.includes('?'), `${target.name}: unexpected query string in ${file}`);
            const code = readFileSync(resolve(target.root, file), 'utf8');
            for (const m of code.matchAll(/from ['"](\.\/[^'"]+\.js)['"]/g)) {
                inspect(resolve(target.root, dirname(file), m[1]).slice(target.root.length + 1));
            }
        }
        inspect('app.js');
        for (const req of target.required) {
            assert.ok(found.has(req), `${target.name} missing ${req} in static import graph`);
        }
        assert.equal([...found].filter(f => f.endsWith('table-session.js')).length, 1);
        for (const buildFile of target.buildFiles) {
            const content = readFileSync(resolve(target.root, buildFile), 'utf8');
            for (const mod of found) {
                assert.ok(content.includes(mod) || (mod.startsWith('shared/') && /(?:copyDir\('shared'|xcopy shared|cp -R shared)/.test(content)), `${target.name}/${buildFile} missing copy step for ${mod}`);
            }
        }
    }
});
