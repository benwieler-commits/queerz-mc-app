import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const mc = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const player = resolve(process.env.PLAYER_APP || resolve(mc, '../queerz-player-app'));
for (const [name, root] of Object.entries({ mc, player })) {
    test(name + ' activates without clearing other apps on this origin', async () => {
        const handlers = {};
        const current = new Set(['unrelated', 'queerz-player-v1', 'queerz-mc-v1', 'queerz-' + name + '-v2.2.0-r14.1']);
        const other = name === 'mc' ? 'player' : 'mc';
        const scope = 'https://example.org/queerz-' + name + '-app/';
        const caches = {
            keys: async () => [...current],
            delete: async key => current.delete(key),
            open: async key => {
                current.add(key);
                return { addAll: async paths => {
                    const config = paths.find(item => item.url === scope + 'firebase-config.js');
                    assert.equal(config?.url, scope + 'firebase-config.js');
                    assert.ok(paths.every(item => item.cache === 'reload' && item.url.startsWith(scope)));
                    for (const path of paths.map(item => './' + item.url.slice(scope.length))) await readFile(resolve(root, path === './' ? 'index.html' : path));
                } };
            }
        };
        let claimed = false;
        const self = {
            registration: { scope },
            clients: { claim() { claimed = true; } },
            skipWaiting() {},
            addEventListener(type, fn) { handlers[type] = fn; }
        };
        runInNewContext(await readFile(resolve(root, 'service-worker.js'), 'utf8'), { caches, self, URL, Request });
        for (const event of ['install', 'activate']) {
            let wait;
            handlers[event]({ waitUntil(value) { wait = value; } });
            await wait;
        }
        assert.ok(claimed);
        const revision = name === 'player' ? '2.2.0-r15.1' : '2.2.0-r15';
        assert.deepEqual(current, new Set(['unrelated', 'queerz-' + other + '-v1', 'queerz-' + name + '-v' + revision]));
        for (const request of [
            { method: 'GET', url: 'https://example.org/other/app.js' },
            { method: 'POST', url: scope + 'form' },
            { method: 'GET', url: 'https://example.net/sdk' }
        ]) {
            handlers.fetch({ request, respondWith: () => assert.fail('Unexpected interception') });
        }
    });
}
