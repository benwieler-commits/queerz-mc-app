// In-memory Realtime Database substitute. Deliver complete snapshots on
// update(), remove nulls/empty arrays, and never contact a Firebase project.
const uid = new URLSearchParams(location.search).get('uid');
const bus = parent.bus;
export const initializeApp = () => ({});
export const getAuth = () => ({});
export const getDatabase = () => ({});
export const signInAnonymously = async () => {};
export const onAuthStateChanged = (_, cb) => setTimeout(() => cb({ uid }), 10);
export const orderByKey = () => {};
export const limitToLast = n => n;
export const query = (path, order, limit) => ({ path, limit });
export const ref = (_, path) => path;
export function push(path) {
    const key = 'event' + String(++bus.sequence).padStart(6, '0');
    return { key, path: path + '/' + key };
}

function snapshot(path, limit) {
    let value = path === '.info/connected' ? bus.online :
        path.split('/').reduce((obj, key) => obj?.[key], bus.data);
    if (value && limit) value = Object.fromEntries(Object.entries(value).slice(-limit));
    return { exists: () => value != null, val: () => JSON.parse(JSON.stringify(value ?? null)) };
}
export const get = async path => snapshot(path);
export function onValue(source, cb) {
    const path = source.path || source;
    function notify(key) {
        if (key === path || key.startsWith(path + '/')) cb(snapshot(path, source.limit));
    }
    bus.listeners.add(notify);
    notify(path);
    const unsubscribe = () => bus.listeners.delete(notify);
    window.addEventListener('pagehide', unsubscribe);
    return unsubscribe;
}

function write(source, data, patch) {
    if (window.deny) throw Error('Test write denied');
    const path = source.path || source;
    bus.paths.push(path);
    const parts = path.split('/');
    const last = parts.pop();
    let node = bus.data;
    for (const part of parts) node = node[part] || (node[part] = {});
    const next = patch ? { ...node[last], ...data } : data;
    const serialized = JSON.stringify(next, (key, value) => {
        if (value === undefined || (typeof value === 'number' && !Number.isFinite(value))) {
            throw Error('Invalid database value at ' + key);
        }
        return value === null || (Array.isArray(value) && !value.length) ? undefined : value;
    });
    if (serialized) node[last] = JSON.parse(serialized);
    else delete node[last];
    for (const notify of [...bus.listeners]) notify(path);
}
export const set = async (source, data) => write(source, data, false);
export const update = async (source, data) => write(source, data, true);
export const remove = async source => write(source, null, false);
