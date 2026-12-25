// Run from either checkout with node ../queerz-mc-app/tests/serve.mjs.
// Both repos should be siblings. All requests and game data stay on loopback.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
const tests = dirname(fileURLToPath(import.meta.url));
const roots = {
    mc: resolve(tests, '..'),
    player: resolve(process.argv[2] || resolve(tests, '../../queerz-player-app')),
    tests
};
const types = { html:'text/html', css:'text/css', js:'text/javascript', json:'application/json' };
const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src data:; media-src 'none'; worker-src 'none'; object-src 'none'; frame-ancestors 'self'");
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/') {
        res.setHeader('Content-Type', 'text/html;charset=utf-8');
        return res.end('<title>Companion checks</title><pre id="result">Running…</pre><script type="module" src="/tests/table.js"></script>');
    }
    if (url.pathname === '/result' && req.method === 'POST') {
        let text = '';
        for await (const chunk of req) text += chunk;
        console.log(text.slice(0, 4000));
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
        const suffix = file.split('.').pop();
        let body = await readFile(resolve(roots[app], file), 'utf8');
        if (suffix === 'js') {
            body = body.replace(/https:\/\/www\.gstatic\.com\/firebasejs\/[^'"]+\.js/g, '/tests/firebase.js');
        } else if (suffix === 'html') {
            body = body.replace(/<script>[^]*?<\/script>/g, '')
                .replace('<head>', '<head><script src="/tests/client.js"></script>');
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
