// Run from either checkout with node ../queerz-mc-app/tests/serve.mjs.
// Both repos should be siblings. All requests and game data stay on loopback.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
const tests = dirname(fileURLToPath(import.meta.url));
const emulator = process.argv.includes('--emulator');
if (emulator && (process.env.FIREBASE_DATABASE_EMULATOR_HOST !== '127.0.0.1:9000' ||
    process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099')) {
    throw Error('Use npm --prefix tests run rehearse to start the local Firebase emulators.');
}
const roots = {
    mc: resolve(tests, '..'),
    player: resolve(process.env.PLAYER_APP || (!emulator && process.argv[2]) || resolve(tests, '../../queerz-player-app')),
    sdk: resolve(tests, 'node_modules/firebase'),
    tests
};
// Replace the configuration in memory. Even a missing substitution cannot
// contact production because the response policy permits loopback only.
function localSdk(source, file) {
    let body = source.replace(/https:\/\/www\.gstatic\.com\/firebasejs\/[\d.]+\/(firebase-[\w-]+\.js)/g, '/sdk/$1');
    if (file !== 'firebase-config.js') return body;
    body = body.replace(/const firebaseConfig = \{[^]*?\};/, `const firebaseConfig = {
        apiKey: 'demo-key', projectId: 'demo-queerz',
        databaseURL: 'https://demo-queerz-default-rtdb.firebaseio.com'
    };`);
    body = body.replaceAll('connected to queerz-mc-live', 'using demo-queerz');
    if (!body.includes("projectId: 'demo-queerz'") || body.includes('queerz-mc-live') ||
        !body.includes('database = getDatabase(app);') || !body.includes('auth = getAuth(app);')) {
        throw Error('Unexpected Firebase configuration');
    }
    return `import { connectDatabaseEmulator, forceWebSockets } from '/sdk/firebase-database.js';
        import { connectAuthEmulator, initializeAuth, inMemoryPersistence } from '/sdk/firebase-auth.js';
        forceWebSockets();\n` + body
        .replace('database = getDatabase(app);', `database = getDatabase(app);
            connectDatabaseEmulator(database, '127.0.0.1', 9000);`)
        .replace('auth = getAuth(app);', `auth = initializeAuth(app, {persistence: inMemoryPersistence});
            connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings: true});`);
}
const connect = emulator ? ' http://127.0.0.1:9099 http://127.0.0.1:9000 ws://127.0.0.1:9000' : '';
const types = { html:'text/html', css:'text/css', js:'text/javascript', json:'application/json' };
const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self'" + connect + "; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src data:; media-src 'none'; worker-src 'none'; object-src 'none'; frame-ancestors 'self'");
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/') {
        res.setHeader('Content-Type', 'text/html;charset=utf-8');
        const launch = emulator ? `
            <h1>Local table rehearsal</h1>
            <p>Firebase emulators are running on this computer. Each new tab gets a separate temporary login.</p>
            <nav><a target="_blank" rel="noopener" href="/mc/index.html?play=1">Open MC</a> ·
            <a target="_blank" rel="noopener" href="/player/index.html?play=1">Open Player</a> · <a target="_blank" rel="noopener" href="/player/creator.html?play=1">Create a hero</a></nav>
            <h2>Automatic checks</h2>` : '';
        const suite = emulator ? 'emulator' : 'table';
        return res.end(`<title>Companion checks</title>${launch}<pre id="result">Running…</pre>
            <script type="module" src="/tests/${suite}.js"></script>`);
    }
    if (url.pathname === '/result' && req.method === 'POST') {
        let text = '';
        for await (const chunk of req) text += chunk;
        console.log(text.slice(0, 12000));
        res.end('ok');
        if (process.env.ONCE) {
            process.exitCode = text.startsWith('PASS') ? 0 : 1;
            server.close();
        }
        return;
    }
    try {
        const [, app, ...parts] = decodeURIComponent(url.pathname).split('/');
        const file = parts.join('/');
        if (!Object.hasOwn(roots, app) || !/^([\w -]+\/)*[\w -]+\.(html|js|css|json)$/.test(file)) throw Error();
        if (app === 'sdk' && (!emulator || !/^firebase-(app|database|auth)\.js$/.test(file))) throw Error();
        if (app === 'tests' && file.includes('/')) throw Error();
        const suffix = file.split('.').pop();
        let body = await readFile(resolve(roots[app], file), 'utf8');
        if (suffix === 'js') {
            body = emulator ? localSdk(body, file) : body.replace(/https:\/\/www\.gstatic\.com\/firebasejs\/[^'"]+\.js/g, '/tests/firebase.js');
        } else if (suffix === 'html') {
            body = body.replace(/<script>[^]*?<\/script>/g, '');
            if (emulator && url.searchParams.get('play') === '1') {
                body = body.replace(/<body[^>]*>/, '$&<div role="note">Local rehearsal · Temporary sign-in · Media disabled</div>');
            } else {
                body = body.replace('<head>', '<head><script src="/tests/client.js"></script>');
            }
        }
        res.setHeader('Content-Type', types[suffix] + ';charset=utf-8');
        res.end(body);
    } catch {
        res.writeHead(404).end();
    }
});
server.listen(Number(process.env.PORT || 0), '127.0.0.1', () => {
    console.log('http://127.0.0.1:' + server.address().port + '/');
});
