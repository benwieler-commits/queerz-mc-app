import { activeTable } from './table-session.js';
import { broadcast } from './firebase-broadcast.js';
import { serverNow } from './firebase-config.js';
import { cue, resolveCue } from './music-cue.js';
import { sound } from './sound.js';

const el = id => document.getElementById(id);
const selected = id => el(id)?.selectedOptions[0];
const title = track => track?.textContent.trim() || '';
const names = () => ['environmentSelect', 'npcSelect'].map(selected).filter(o => o?.value).map(title).join(' · ');

let playing = null, loop = false, renderSound, queue = [], choice = -1;

function message(text) {
    const node = el('sendNote');
    if (node) node.textContent = text;
}

function loopLabel() {
    const btn = el('loopMusicBtn');
    if (!btn) return;
    btn.textContent = loop ? 'Loop on' : 'Loop off';
    btn.setAttribute('aria-pressed', String(loop));
}

function selection(id) {
    const row = selected(id);
    return row?.value ? { name: title(row), imageUrl: row.dataset.img || '' } : null;
}

export function preview() {
    const location = selection('environmentSelect'), npc = selection('npcSelect');
    const notes = [];
    const artNote = el('artNote');
    const note = s => {
        notes.push(s);
        if (artNote) {
            artNote.hidden = false;
            artNote.textContent = notes.join(' · ');
        }
    };
    if (artNote) artNote.hidden = true;
    for (const [item, id] of [[location, 'environmentDisplay'], [npc, 'npcDisplay']]) {
        const container = el(id);
        if (!container) continue;
        container.replaceChildren();
        if (!item) continue;
        const label = () => {
            const text = document.createElement('div');
            text.className = 'art-name';
            text.textContent = item.name;
            container.replaceChildren(text);
            note(item.name + ' will appear as text.');
        };
        if (!item.imageUrl) { label(); continue; }
        const img = new Image();
        img.alt = item.name;
        img.onerror = () => { if (img.parentNode === container) label(); };
        img.src = item.imageUrl;
        container.append(img);
    }
    const envDisplay = el('environmentDisplay');
    if (envDisplay) {
        if (!location && !npc) envDisplay.textContent = 'Preview a scene or character here';
        envDisplay.classList.toggle('solo-title', !location?.imageUrl && !!npc);
    }
}

export function watchMusic(table) {
    playing = null;
    loop = false;
    loopLabel();
    queue = [];
    choice = -1;
    renderQueue();
    renderSound?.(null);
    message(table ? 'Choose a scene, then send it to everyone at this table.' : 'Create or resume a table to broadcast.');
    if (table) table.listen(table.ref('mcBroadcast/music'), snap => {
        playing = snap.val();
        if (playing) {
            loop = !!(playing.loop || playing.isLooping);
            loopLabel();
        }
        renderSound?.(resolveCue(playing, serverNow()));
    });
}

function playCommand(track = selected('musicSelect'), restart = false) {
    return cue(playing, {
        action: 'play',
        url: track.value,
        name: title(track),
        loop,
        restart
    }, serverNow());
}

export function scenePayload(all) {
    const id = typeof crypto?.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const payload = {
        location: selection('environmentSelect'),
        npc: selection('npcSelect'),
        sceneId: id
    };
    if (all && el('musicSelect')?.value) payload.music = playCommand();
    return payload;
}

export function announceScene(payload) {
    const chosen = [payload.location?.name, payload.npc?.name].filter(Boolean).join(' · ');
    const song = payload.music ? (payload.music.name || title(selected('musicSelect'))) : '';
    message((chosen ? 'Scene sent · ' + chosen : 'Scene cleared') + (song ? ' · ' + song : ''));
}

async function send(fields, success) {
    const table = activeTable;
    if (!table) {
        message('Create or resume a table first.');
        return false;
    }
    try {
        await broadcast({ tagsOnly: true, ...fields });
        if (table !== activeTable) return false;
        message(success);
        return true;
    } catch (e) {
        if (table === activeTable) message('Could not broadcast. ' + e.message);
        return false;
    }
}

async function fromQueue(i) {
    const row = queue[i];
    if (!row) return;
    if (await send({ music: playCommand(row, true) }, 'Playing for table · ' + row.textContent)) {
        choice = i;
        el('musicSelect').value = row.value;
        renderQueue();
    }
}

function renderQueue() {
    const list = el('playlistTracks');
    const box = el('playlistContainer');
    if (!list || !box) return;
    list.replaceChildren();
    box.hidden = !queue.length;
    queue.forEach((track, index) => {
        const row = document.createElement('div');
        const play = document.createElement('button');
        const remove = document.createElement('button');
        play.type = 'button';
        play.textContent = (choice === index ? 'Playing · ' : 'Play · ') + track.textContent;
        play.onclick = () => fromQueue(index);
        remove.type = 'button';
        remove.textContent = 'Remove';
        remove.onclick = () => {
            queue.splice(index, 1);
            if (index === choice) choice = -1;
            else if (index < choice) choice--;
            renderQueue();
        };
        row.append(play, remove);
        list.append(row);
    });
}

export function clearQueue() {
    queue = [];
    choice = -1;
    renderQueue();
}

export function setupStage() {
    renderSound = sound({
        audio: el('audioPlayer'),
        volume: [el('hostVolume')].filter(Boolean),
        mute: [el('hostMute')].filter(Boolean),
        hear: [el('hostHear')].filter(Boolean),
        report(track, status) {
            el('nowPlaying').textContent = track ? 'At the table · ' + track.name : 'No track playing';
            el('hostAudioStatus').textContent = status;
            el('pauseMusicBtn').disabled = !track?.isPlaying;
            el('stopMusicBtn').disabled = !track;
            el('playMusicBtn').textContent = track && !track.isPlaying && track.url === el('musicSelect').value
                ? 'Resume for table' : 'Play for table';
        },
        finished(track) {
            if (playing?.id !== track.id || !activeTable) return;
            if (queue.length) fromQueue((choice + 1) % queue.length);
            else send({ music: null }, 'Track finished.');
        }
    });

    for (const id of ['environmentSelect', 'npcSelect']) {
        el(id)?.addEventListener('change', () => {
            preview();
            message('Preview only. Use Send scene only or Broadcast All to share this selection.');
        });
    }

    el('sendScene').onclick = async () => {
        const scene = scenePayload(false);
        if (await send(scene, names() ? 'Scene sent · ' + names() : 'Scene cleared.')) announceScene(scene);
    };

    el('musicSelect').addEventListener('change', () => {
        el('playMusicBtn').textContent = playing && !playing.isPlaying && playing.url === el('musicSelect').value
            ? 'Resume for table' : 'Play for table';
        message('Use Play for table to send just the music. Broadcast All also sends the scene.');
    });

    el('playMusicBtn').onclick = async () => {
        if (!el('musicSelect').value) {
            message('Choose a track before playing.');
            return;
        }
        choice = -1;
        try {
            const next = playCommand(selected('musicSelect'), el('audioPlayer').ended);
            await send({ music: next }, 'Music sent · ' + title(selected('musicSelect')));
        } catch (e) {
            message(e.message);
        }
    };

    el('pauseMusicBtn').onclick = () => {
        if (!playing) return;
        try {
            send({ music: cue(playing, { action: 'pause' }, serverNow()) }, 'Music paused for everyone.');
        } catch (e) {
            message(e.message);
        }
    };

    el('stopMusicBtn').onclick = async () => {
        if (await send({ music: null }, 'Music stopped for everyone.')) {
            el('musicSelect').selectedIndex = 0;
            choice = -1;
            renderQueue();
        }
    };

    el('loopMusicBtn').onclick = async () => {
        const next = !loop;
        try {
            const ok = !playing || await send(
                { music: cue(playing, { action: 'loop', loop: next }, serverNow()) },
                next ? 'Repeating this track.' : 'Loop off.'
            );
            if (ok) {
                loop = next;
                loopLabel();
            }
        } catch (e) {
            message(e.message);
        }
    };

    el('addPlaylistBtn').onclick = () => {
        const option = selected('musicSelect');
        if (!option?.value) {
            message('Choose a track first.');
            return;
        }
        queue.push({ value: option.value, textContent: title(option) });
        renderQueue();
    };

    preview();
}
