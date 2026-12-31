// In-memory Realtime Database substitute. Deliver complete snapshots on
// update(), remove nulls/empty arrays, and never contact a Firebase project.
const uid = new URLSearchParams(location.search).get('uid');
const bus = parent.bus;
export const initializeApp = () => ({});
export const getAuth = () => ({});
export const getDatabase = () => ({});
export const signInAnonymously = async () => {};
export function onAuthStateChanged(_, cb) {
    window.testAuth = next => cb(next ? { uid: next } : null);
    setTimeout(() => window.testAuth(uid), 10);
}
export const orderByKey = () => {};
export const limitToLast = n => n;
export const query = (path, order, limit) => ({ path, limit });
export const ref = (_, path) => path.replace(/\/$/, '');
export function push(path) {
    const key = 'event' + String(++bus.sequence).padStart(6, '0');
    return { key, path: path + '/' + key };
}

function snapshot(path, limit) {
    let value = path === '.info/connected' ? bus.online
        : path === '.info/serverTimeOffset' ? (bus.serverTimeOffset ?? 0)
        : path.split('/').reduce((obj, key) => obj?.[key], bus.data);
    if (value && limit) value = Object.fromEntries(Object.entries(value).slice(-limit));
    return { exists: () => value != null, val: () => JSON.parse(JSON.stringify(value ?? null)) };
}
export const get = async path => {
    bus.reads.push(path);
    if (window.holdRead) await window.holdRead;
    return snapshot(path);
};
export function onValue(source, cb, cancelled) {
    const path = source.path || source;
    bus.reads.push(path);
    function notify(key) {
        if (notify.matches(key)) {
            const snap = snapshot(path, source.limit);
            if (window.queueSnapshots) window.queueSnapshots.push(() => cb(snap));
            else cb(snap);
        }
    }
    notify.matches = key => key === path || key.startsWith(path + '/') || path.startsWith(key + '/');
    notify.cancelRead = (client, target) => {
        if (client !== uid || path !== target || !bus.listeners.delete(notify)) return;
        cancelled?.({code:'PERMISSION_DENIED'});
    };
    bus.listeners.add(notify);
    notify(path);
    const unsubscribe = () => bus.listeners.delete(notify);
    window.addEventListener('pagehide', unsubscribe);
    return unsubscribe;
}

function write(source, data, patch, quiet = false) {
    if (window.deny) throw Error('Test write denied');
    const path = source.path || source;
    if (patch) {
        const changed = Object.entries(data).map(([key, value]) => {
            const child = path + '/' + key;
            write(child, value, false, true);
            return child;
        });
        for (const notify of [...bus.listeners]) {
            const key = changed.find(k => notify.matches(k));
            if (key) notify(key);
        }
        return;
    }
    bus.paths.push(path);
    const parts = path.split('/');
    const last = parts.pop();
    let node = bus.data;
    for (const part of parts) node = node[part] || (node[part] = {});
    const serialized = JSON.stringify(data, (key, value) => {
        if (value === undefined || (typeof value === 'number' && !Number.isFinite(value))) {
            throw Error('Invalid database value at ' + key);
        }
        return value === null || (Array.isArray(value) && !value.length) ? undefined : value;
    });
    if (serialized) node[last] = JSON.parse(serialized);
    else delete node[last];
    if (!quiet) for (const notify of [...bus.listeners]) notify(path);
}
export const set = async (source, data) => write(source, data, false);
export const update = async (source, data) => write(source, data, true);
// Real disconnections are exercised against the Firebase emulator.
export const onDisconnect = () => ({remove: async () => {}, cancel: async () => {}});
export const remove = async source => write(source, null, false);

// Single-threaded test double. Contention and access are tested with RTDB.
export async function runTransaction(source, transform) {
    const value = transform(snapshot(source).val());
    if (value === undefined) return { committed:false };
    write(source,value,false);
    return {committed:true, snapshot:snapshot(source)};
}
