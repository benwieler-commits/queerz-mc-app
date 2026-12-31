// Only the local demo project is permitted in this suite.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';

const rulesText = await readFile(new URL('../database.rules.json', import.meta.url), 'utf8');
const one = 'tables/ABCDEFGHJKLMNPQR';
const two = 'tables/23456789ABCDEFGH';
const first = { owner: 'mc1', open: true };
const sheet = { name: 'Écho / A.B #1', sessionId: 'hero', characterId: 'custom' };
const roll = { id: 'roll1', sessionId: 'hero', characterId: 'custom', timestamp: 500, total: 9 };

// Each case depends on successful writes in earlier rows. A missing fourth
// argument is a read, and an explicit null means a deletion.
const marker = 'presence/hero/00000000-0000-4000-8000-000000000001';
const cases = [
    // Guard against broad grants in the old root and shared paths.
    [false, null, '/'],
    [false, 'hero', '/'],
    [false, null, 'users/hero/characters/custom'],
    [false, null, 'users/hero/characters/custom', sheet],
    [false, 'hero', 'users'],
    [false, 'hero', 'users/other/characters/custom', sheet],
    [false, null, 'mcBroadcast'],
    [false, null, 'mcBroadcast', { text:'legacy' }],
    [false, null, 'playerCharacters'],
    [false, null, 'playerCharacters/hero', sheet],
    [false, null, 'playerRolls'],
    [false, null, 'playerRolls/hero/roll1', roll],
    [false, 'hero', 'playerRolls/hero/roll1', roll],
    [false, null, one + '/info', first],
    [false, null, one + '/info/open'],
    [false, 'mc1', 'tables'],
    [false, 'mc1', 'tables/SHORT/info', first],
    [false, 'mc2', one + '/info', first],
    [true, 'mc1', one + '/info', first],
    [true, 'mc2', two + '/info', { owner:'mc2', open:true }],
    [false, 'mc2', one + '/info', { owner:'mc2', open:true }],
    [false, 'mc1', one + '/info/owner', 'mc2'],
    [false, 'mc2', one + '/info/open', false],
    [true, 'mc1', one + '/info'],
    [false, 'hero', one + '/info'],
    [true, 'hero', one + '/info/open'],
    [false, 'hero', one + '/mcBroadcast'],
    [false, 'hero', one + '/playerCharacters/hero', sheet],
    [false, 'hero', one + '/members/another', true],
    [false, 'hero', one + '/' + marker, 'custom'],
    [true, 'hero', one + '/members/hero', true],
    [true, 'mc1', one + '/mcBroadcast', { location: { name:'Workshop' } }],
    [true, 'mc1', one + '/mcBroadcast/downtimeUnlocked', true],
    [true, 'hero', one + '/mcBroadcast'],
    [false, 'hero', two + '/mcBroadcast'],
    [false, 'hero', one + '/mcBroadcast', { downtimeUnlocked:true }],
    [false, 'mc2', one + '/mcBroadcast', { downtimeUnlocked:true }],
    [false, 'hero', two + '/playerCharacters/hero', sheet],
    [true, 'hero', one + '/playerCharacters/hero', sheet],
    [false, null, one + '/presence'],
    [false, 'hero', one + '/' + marker, 'wrong-character'],
    [false, 'hero', one + '/presence/hero/bad', 'custom'],
    [false, 'hero', two + '/' + marker, 'custom'],
    [true, 'hero', one + '/' + marker, 'custom'],
    [true, 'mc1', one + '/presence'],
    [false, 'mc2', one + '/presence'],
    [false, 'hero', one + '/presence'],
    [false, 'other', one + '/' + marker, null],
    [false, 'other', one + '/' + marker, 'custom'],
    [false, 'mc1', one + '/' + marker, 'custom'],
    [true, 'mc1', one + '/presence', null],
    [true, 'hero', one + '/' + marker, 'custom'],
    [false, 'hero', one + '/playerCharacters/hero', { ...sheet, sessionId:'another' }],
    [false, 'another', one + '/playerCharacters/hero', null],
    [true, 'mc1', one + '/playerCharacters'],
    [false, 'mc2', one + '/playerCharacters'],
    [false, 'hero', one + '/playerCharacters'],
    [true, 'hero', one + '/playerRolls/hero/roll1', roll],
    [false, 'hero', one + '/playerRolls/hero/roll1', roll],
    [false, 'hero', one + '/playerRolls/hero/roll1', null],
    [false, 'hero', one + '/playerRolls/hero/wrongId', roll],
    [false, 'hero', two + '/playerRolls/hero/roll1', roll],
    [false, 'another', one + '/playerRolls/hero/roll2', { ...roll, id:'roll2' }],
    [true, 'mc1', one + '/playerRolls/hero'],
    [false, 'hero', one + '/playerRolls/hero/missing/resolution', 'No roll'],
    [false, 'another', one + '/playerRolls/hero/roll1/resolution', 'Changed'],
    [true, 'hero', one + '/playerRolls/hero/roll1/resolution', 'Stay with them'],
    [false, 'hero', one + '/playerRolls/hero/roll1/resolution', 'Changed'],
    [false, 'hero', one + '/playerRolls/hero/roll1/total', 12],
    [true, 'mc1', one + '/desk', {round:{id:'r',open:true},to:{hero:{prompts:{private:true}}}}],
    [true, 'hero', one + '/desk/to/hero'],
    [false, 'hero', one + '/desk'],
    [false, 'hero', one + '/desk/to/other'],
    [false, 'hero', one + '/desk/to/hero/prompts/private', false],
    [false, 'mc2', one + '/desk'],
    [false, 'hero', one + '/requests/hero', {token:'a'.repeat(36),id:'r',characterId:'custom',action:'end'}],
    [true, 'hero', one + '/requests/hero', {token:'a'.repeat(36),id:'r',characterId:'custom',action:'choose'}],
    [false, 'hero', one + '/requests/other', {token:'a'.repeat(36),id:'r',characterId:'custom',action:'choose'}],
    [false, 'hero', one + '/requests'],
    [false, 'hero', one + '/requests/hero', {token:'a'.repeat(36),id:'r',characterId:'custom',action:'choose',reply:{ok:true}}],
    [true, 'hero', one + '/requests/hero', null],
    [false, 'hero', one + '/requests/hero', {token:'a'.repeat(36),id:'old',characterId:'custom',action:'choose'}],
    [false, 'mc2', one + '/playerRolls/hero'],
    [false, 'hero', one + '/playerRolls/hero'],
    [true, 'mc1', one + '/campaigns/c1', {name:'Draft'}],
    [true, 'mc1', one + '/campaigns'],
    [false, 'hero', one + '/campaigns'],
    [false, 'mc2', one + '/campaigns/c1'],
    [true, 'hero', 'users/hero/characters/custom', sheet],
    [false, 'mc1', 'users/hero/characters/custom'],
    [false, 'mc1', 'mcBroadcast', { text:'legacy' }],
    [false, 'hero', 'playerCharacters/hero', sheet],
    [true, 'mc1', one + '/info/open', false],
    [false, 'hero', one + '/' + marker, 'custom'],
    [true, 'hero', one + '/' + marker, null],
    [false, 'hero', one + '/mcBroadcast'],
    [false, 'hero', one + '/playerCharacters/hero', sheet],
    [false, 'hero', one + '/playerRolls/hero/roll2', { ...roll, id:'roll2' }],
    [false, 'another', one + '/members/another', true],
    [true, 'mc1', one + '/info/open', true],
    [true, 'hero', one + '/playerCharacters/hero', null],
    [true, 'hero', one + '/members/hero', null],
    [false, 'hero', one + '/mcBroadcast']
];

const host = process.env.FIREBASE_DATABASE_EMULATOR_HOST;
test(cases.length + ' Firebase table permission checks', {
    skip: !host && 'Use npm --prefix tests run rules',
    timeout: 30000
}, async () => {
    assert.equal(host, '127.0.0.1:9000');
    // The Node RTDB transport otherwise proxies local WebSockets on some hosts.
    delete process.env.HTTP_PROXY;
    delete process.env.http_proxy;
    const { initializeTestEnvironment, assertFails, assertSucceeds } = await import('@firebase/rules-unit-testing');
    const env = await initializeTestEnvironment({
        projectId: 'demo-queerz',
        database: { host:'127.0.0.1', port:9000, rules:rulesText }
    });
    try {
        const clients = new Map();
        await env.clearDatabase();
        for (const [ok, uid, path, value] of cases) {
            if (!clients.has(uid)) {
                const user = uid ? env.authenticatedContext(uid) : env.unauthenticatedContext();
                clients.set(uid, user.database());
            }
            const target = clients.get(uid).ref(path);
            const op = value === undefined ? target.once('value') : target.set(value);
            await (ok ? assertSucceeds(op) : assertFails(op));
        }
    } finally {
        await env.cleanup();
    }
});
