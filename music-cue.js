// Store a lightweight playback cue in Firebase RTDB so late arrivals catch up
// to the live playhead without storing audio data or restarting on unrelated patches.
function invalid(message) {
    throw Object.assign(new Error(message), { status: 400 });
}

export function isSafeAudioUrl(url, allowedTracks = null) {
    if (typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (!trimmed) return false;
    if (allowedTracks) return Object.hasOwn(allowedTracks, trimmed);
    if (/^(?:\/media\/)?music\/[a-z0-9/_ -]+\.(?:mp3|ogg|wav|m4a)$/i.test(trimmed) && !trimmed.includes('..')) {
        return true;
    }
    try {
        const parsed = new URL(trimmed);
        return parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

export function elapsed(track, now = Date.now()) {
    const base = Number.isFinite(track?.position) ? Math.max(0, track.position) : 0;
    const isPlaying = track?.isPlaying !== false;
    if (!isPlaying || !Number.isFinite(track?.since)) return base;
    return base + Math.max(0, now - track.since) / 1000;
}

export function cue(previous, command, now = Date.now(), allowedTracks = null) {
    if (command === null || command?.action === 'stop') return null;
    // A legacy client may send an empty music placeholder with Broadcast All.
    if (!command?.action && command?.url === '') return previous ?? null;
    const action = command?.action;
    if (!['play', 'pause', 'loop'].includes(action)) invalid('Choose a playback action.');
    if (action === 'play' && !isSafeAudioUrl(command.url, allowedTracks)) {
        invalid('Select a track from this campaign.');
    }
    if (action !== 'play' && !previous) invalid('Play a track first.');
    const url = action === 'play' ? command.url.trim() : previous.url;
    const prevPlaying = previous ? previous.isPlaying !== false : false;
    const prevLoop = !!previous?.loop;
    const same = previous?.url === url;
    const position = same && !command.restart ? elapsed(previous, now) : 0;
    const isPlaying = action === 'loop' ? prevPlaying : action === 'play';
    const loop = typeof command.loop === 'boolean' ? command.loop : prevLoop;
    if (same && !command.restart && isPlaying === prevPlaying && loop === prevLoop) return previous;
    const name = (action === 'play'
        ? (typeof command.name === 'string' && command.name.trim()) || allowedTracks?.[url]
        : previous.name) || 'Track';
    const id = typeof crypto?.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${now.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    return { name, url, isPlaying, loop, position, since: now, id };
}

export function resolveCue(track, now = Date.now()) {
    if (!track || typeof track !== 'object' || !track.url) return null;
    const isPlaying = track.isPlaying !== false;
    const loop = !!(track.loop || track.isLooping);
    return {
        id: track.id || `${track.url}|${isPlaying}|${loop}`,
        name: track.name || 'Track',
        url: track.url,
        isPlaying,
        loop,
        position: elapsed(track, now)
    };
}

export function snapshot(broadcastData, now = Date.now()) {
    if (!broadcastData?.music) return { ...broadcastData };
    return { ...broadcastData, music: resolveCue(broadcastData.music, now) };
}
