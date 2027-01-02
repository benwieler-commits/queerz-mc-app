import {mountChapters} from './shared/chapter-library.js';
import {setupInbox} from './shared/inbox.js';
import {listenDesk, watchDesk, answerInquiry} from './desk.js';
import {hostDowntime} from './downtime.js';
import {preparation,rootId,icons,labels,results,chapters as chapterFiles,route,valid,restoreArc,record,canOpen,resolveCampaign} from './arc.js';
import {driveText,slayBudget,triggered} from './shared/move-rewards.js';
import {weaknessPanel,showInbox} from './weakness.js';
import { pickBurnout, eligible } from './shared/burnout.js';
import {changeEncounter, getEnemyKey, resolution, shiftPressure, shiftRejection, prepareRescue} from './encounters.js';
import { awardGroups } from './quick-awards.js';
import {setupStage,watchMusic,preview,scenePayload,announceScene,clearQueue} from './stage.js';
// ===================================
// QUEERZ! MC COMPANION - ENHANCED
// Main Application Logic
// ===================================

import { activeTable, mountTables } from './table-session.js';
import { db, push, resetSyncStatus } from './firebase-config.js';
import { broadcast, listenToPlayers, listenToPlayerRolls, formatStatusTag } from './firebase-broadcast.js';
import { getMyCampaigns } from './campaign-manager-mc.js';


// ===================================
// CORE MOVES REFERENCE
// ===================================

const CORE_MOVES_REFERENCE = {
    'strike-a-pose': {
        name: 'Strike a Pose',
        trigger: 'Give self/ally positive status or make an impression',
        hardMove: 'HARD MOVE:\n• They don\'t buy it - impose negative status (tier 2-3)\n• Their reaction backfires - create major complication\n• Draw unwanted attention - introduce new threat\n• Expose vulnerability - take away protective tag',
        softMove: 'Strike a Pose hit\n• Grant Juice equal to Power, minimum 1.\n• Each story tag or positive status tier costs 1 Juice.\n• Effects are temporary. Upgrades require a 10+ or a specific improvement.'
    },
    'slay': {
        name: 'Slay',
        trigger: 'Give opponent status or overcome Ignorance Limit',
        hardMove: 'HARD MOVE:\n• Enemy counterattacks - deal damage/status (tier 2-3)\n• You\'re vulnerable - lose defensive tag\n• Enemy reinforcements arrive\n• Collateral damage - hurt ally or environment\n• Your attack misses entirely',
        softMove: 'SOFT MOVE (7-9):\n• Choose only ONE upgrade (already handled by move)\n• Enemy makes partial counter - minor status (tier 1)\n• You must make concession\n• Create complication in environment'
    },
    'get-a-clue': {
        name: 'Get a Clue',
        trigger: 'Investigate, research, gather information',
        hardMove: 'HARD MOVE:\n• False lead - waste time, miss opportunity\n• Dangerous discovery - impose status (tier 2-3)\n• You\'re spotted - alert enemies\n• Evidence destroyed or lost\n• Misleading information',
        softMove: 'SOFT MOVE (7-9):\n• MC asks counter question\n• Side effect - tier-1 status, cannot Resist (concerned, tired, saddened)\n• Create drama - complicate relationships'
    },
    'talk-it-out': {
        name: 'Talk It Out',
        trigger: 'De-escalate or negotiate in good faith',
        hardMove: 'HARD MOVE:\n• They put up walls - impose status (guarded-2, hostile-3)\n• Misunderstanding escalates - create major conflict\n• They manipulate you - negative relationship status\n• Deal falls apart completely\n• Trust is broken',
        softMove: 'SOFT MOVE (7-9):\n• MC/target picks: Condition/Price OR Show Understanding OR Get Attached\n• Create minor complication in negotiation\n• Time pressure increases\n• Small sacrifice required'
    },
    'care': {
        name: 'Care',
        trigger: 'Help with emotional/physical needs',
        hardMove: 'HARD MOVE:\n• Care backfires - make things worse\n• You\'re overwhelmed - impose status (drained-3, exhausted-2)\n• They reject your help - damage relationship\n• You can\'t help - they suffer more\n• Create new problem while solving old one',
        softMove: 'SOFT MOVE (7-9):\n• Give tier-1 negative status (concerned, tired, saddened, dirty, drained) - cannot Resist\n• Partial success - remove less than expected\n• Create minor cost or complication'
    },
    'resist': {
        name: 'Resist',
        trigger: 'React to an incoming status without taking a turn',
        hardMove: 'Take the original status at its stated tier. No further consequence.',
        softMove: 'Reduce the status by one tier. Tier 1 clears completely.'
    },
    'be-vulnerable': {
        name: 'Be Vulnerable',
        trigger: 'Put yourself on the line - action that could end badly',
        hardMove: 'HARD MOVE (6-):\n• You fail completely\n• OR you succeed BUT hard move happens:\n  - Severe status (tier 2-3), cannot Resist\n  - Multiple tags burnt\n  - Major drama/consequence\n  - Permanent change',
        softMove: 'SOFT MOVE (7-9):\n• MC picks ONE:\n  - Side Effects: negative status, cannot Resist (exhausted, exposed, shaken)\n  - Burnout: one tag burnt\n  - Drama: create complication'
    }
};


// ===================================
// GLOBAL STATE
// ===================================

let players = [];
// A character ID identifies an export, not the person who owns a Firebase login.
// Never give a new login another seat's pending requests, tags or roll ownership.
let hiddenSeats = [];
const revealedSeats = new WeakSet();
function findSeat(uid) {
    return players.find(p => p.sessionId === uid) || hiddenSeats.find(p => p.sessionId === uid);
}
function reconcileSeats() {
    if (!activeTable?.online || !connections) return false;
    const selected = players[activePlayerIndex];
    const returning = hiddenSeats.filter(p => presence(p) === 'Online' ||
        (linkedSheets.has(p.sessionId) && linkedSheets.get(p.sessionId).characterId !== p.characterId));
    if (returning.length) {
        hiddenSeats = hiddenSeats.filter(p => !returning.includes(p));
        players.push(...returning);
    }
    const online = new Set();
    for (const p of players) {
        if (presence(p) === 'Online' && p.characterId) {
            online.add(p.characterId);
            revealedSeats.delete(p);
        }
    }
    const stale = players.filter(p => online.has(p.characterId) && !revealedSeats.has(p) &&
        linkedSheets.get(p.sessionId)?.characterId === p.characterId && presence(p) === 'Away');
    if (!stale.length && !returning.length) return false;
    hiddenSeats.push(...stale);
    players = players.filter(p => !stale.includes(p));
    activePlayerIndex = selected ? players.indexOf(selected) : -1;
    return true;
}
let activePlayerIndex = -1;
let currentCampaignId = null;
let awardGroup = 0;
let currentArc = 'arc-1';
let currentChapter = 1;
let campaigns = {};
const published = new Map();
let checkpoints = [];
let counters = {
    ignorance: { current: 0 },
    acceptance: { current: 0 },
    rejection: { current: 0 }
};

// Encounter state management
let encounterState = {
    active: false,              // Is an encounter currently active?
    sceneId: null,              // Which scene's encounter is this?
    campaignId: null,           // Which campaign this encounter belongs to
    enemies: [],                // Array of enemy objects from JSON
    selectedEnemyIndex: 0,      // Currently selected enemy (0-based)
    enemyTrackers: {}           // Per-enemy ignorance tracking { "enemyName": { ignorance: 0 } }
};

// Recent dice rolls tracking (keep last 10 rolls across all players)
let recentRolls = [];

// Session state
let currentSession = {
    name: 'Default Session',
    players: [],
    checkpoints: [],
    counters: {...counters},
    encounterState: {...encounterState}
};
let savedSessions = [];

// ===================================
// INITIALIZATION
// ===================================

document.addEventListener('DOMContentLoaded', async () => {
    console.log('🎨 Initializing MC Companion...');

    const defaults = Object.fromEntries(['environmentSelect', 'npcSelect', 'musicSelect'].map(id =>
        [id, document.getElementById(id).innerHTML]));

    // Load from local storage
    loadFromLocalStorage();

    // Setup event listeners
    setupEventListeners();
    setupRequests();
    inbox = setupInbox({notify:showNotification, send:submitAnswer});
    inbox(null);
    setupSpotlight();
    bindDashboard();
    breaks.bind(null);

    // Load campaigns
    await loadCampaigns();
    await prepareArc();
    prepareLibrary();
    if (currentSession.campaign) restoreSession(currentSession);
    renderDowntime();

    // Initialize UI
    renderPlayers();
    renderCheckpoints();
    renderDiceRolls();
    updateCounterDisplays();

    // Initialize Inner Space clocks
    initInnerSpace();

    // The local session stays separate until an MC explicitly hosts or resumes.
    mountTables(db, 'mc', table => switchWorkspace(table, defaults));

    console.log('✅ MC Companion initialized');
});

// ===================================
// PLAYER DATA SYNC FROM PLAYER APP
// ===================================

const rollSubscriptions = new Map();
let openedAt = Date.now();

function escapeHtml(value) {
    return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Connection markers are deliberately separate from the saved campaign.
let connections = null;
let linkedSheets = new Map();
function presence(player) {
    if (!activeTable || !player?.sessionId) return '';
    if (!activeTable.online || !connections) return 'Checking';
    const seat = linkedSheets.get(player.sessionId);
    if (!seat || seat.characterId !== player.characterId) return 'Away';
    if (!seat.tracksPresence) return 'Unverified';
    const tabs = connections[player.sessionId] || {};
    return Object.values(tabs).includes(player.characterId) ? 'Online' : 'Away';
}
const available = p => ['Online', 'Unverified'].includes(presence(p));
function seatLabel(player) {
    const state = presence(player);
    return playerLabel(player) + (state ? ' · ' + state : '');
}

function refreshPresence() {
    if (reconcileSeats()) {
        renderPlayers();
        renderDowntime();
        renderPlayerOverview();
        broadcastTagsOnly();
        return;
    }
    for (const badge of document.querySelectorAll('#spotlightPlayers .seat-state')) {
        const state = presence(players[Number(badge.dataset.seat)]);
        badge.textContent = state;
        badge.dataset.state = state;
        badge.hidden = !state;
    }
    syncSpotlight();
    renderRequests();
    renderPlayerOverview();
}
window.addEventListener('tableNetworkChanged', refreshPresence);

function playerLabel(player) {
    if (!player.sessionId || !players.some(other => other !== player && other.name === player.name)) {
        return player.name;
    }
    return player.name + ' · ' + player.sessionId.slice(-4);
}

// The roster key belongs to the Firebase user. A name can be shared by
// several people, or change when someone edits their character.
function syncPlayer(uid, data) {
    const name = data.name || 'Unnamed Character';
    let player = findSeat(uid);
    if (player && hiddenSeats.includes(player) && player.characterId !== data.characterId) {
        hiddenSeats = hiddenSeats.filter(p => p !== player);
        players.push(player);
    }
    if (!player) {
        // Adopt an existing manual/legacy slot at most once.
        player = players.find(p => !p.sessionId && p.name === name);
        if (!player) {
            player = { tags: { story: [], status: [] }, rolls: [] };
            players.push(player);
        }
    }
    if(player.characterId===data.characterId&&data.development?.at&&player.development?.at!==data.development.at){
        showNotification(name+' · '+data.development.latest);
    }
    if (player.characterId && data.characterId && player.characterId !== data.characterId) {
        if (players[activePlayerIndex] === player) activePlayerIndex = -1;
        player.tags = { story: [], status: [] };
        player.rolls = [];
    }
    Object.assign(player, {
        characterId: data.characterId || null,
        houseAffiliation: data.houseAffiliation || '', houseBasicAttack: data.houseBasicAttack || '',
        signatureThemeIndex: data.signatureThemeIndex ?? 0,
        sessionId: uid, name, pronouns: data.pronouns || '', portraitUrl: data.portraitUrl || '',
        pendingChoices:data.pendingChoices,lastRoll:data.lastRoll,correction:data.correction,weaknessRequest:data.weaknessRequest, selectedMove:data.selectedMove, evolution:data.evolution, development:data.development,
        juice: data.juice ?? 0, clues: data.clues ?? 0, themes: data.themes || []
    });
    player.rolls = player.rolls || [];
    player.tags = player.tags || {};
    // Only the MC's own tags travel back down. Older saves mixed player
    // objects into this list. Replace the player snapshot, even when empty.
    for (const type of ['story', 'status']) {
        player.tags[type] = (player.tags[type] || []).filter(tag => tag && !tag.playerCreated);
    }
    player.playerTags = {
        story: Array.isArray(data.storyTags) ? data.storyTags.filter(Boolean) : [],
        status: Array.isArray(data.currentStatuses) ? data.currentStatuses.filter(Boolean) : []
    };
    return player;
}

function setupPlayerListener() {
    let first = true;
    const table = activeTable;
    table.listen(table.ref('presence'), snapshot => {
        connections = snapshot.val() || {};
        refreshPresence();
    }, () => {
        connections = null;
        refreshPresence();
    });
    listenToPlayers(roster => {
        linkedSheets = new Map(Object.entries(roster));
        // An explicit leave removes the live seat, but not manual characters
        // or roll history already recorded in this table's log.
        const selected = players[activePlayerIndex];
        const previousCount = players.length;
        players = players.filter(p => !p.sessionId || Object.prototype.hasOwnProperty.call(roster, p.sessionId));
        activePlayerIndex = selected ? players.indexOf(selected) : -1;
        hiddenSeats = hiddenSeats.filter(p => Object.prototype.hasOwnProperty.call(roster, p.sessionId));
        const left = previousCount !== players.length;
        for (const [uid, stop] of rollSubscriptions) {
            if (!roster[uid]) {
                stop();
                rollSubscriptions.delete(uid);
            }
        }
        for (const [uid, data] of Object.entries(roster)) {
            if (!data || typeof data !== 'object') continue;
            const player = syncPlayer(uid, data);
            if (data.lastRoll?.timestamp) receiveRolls(player, [data.lastRoll], first, true);
            if (!rollSubscriptions.has(uid)) {
                const stop = listenToPlayerRolls(uid, (rows, initial) => {
                    // A session load can replace the player object.
                    const current = findSeat(uid);
                    if (current) receiveRolls(current, rows, initial);
                });
                rollSubscriptions.set(uid, stop);
            }
        }
        const changed = reconcileSeats();
        renderDowntime();
        if (left || changed) broadcastTagsOnly();
        first = false;
        renderPlayers();
        renderPlayerOverview();
    });
}

function rollId(roll) {
    return roll.id || (roll.timestamp + ':' + roll.move);
}

function receiveRolls(player, rows, initial, renderingRoster = false) {
    let changed = false;
    for (const row of rows.sort((a, b) => a.timestamp - b.timestamp)) {
        if (row.characterId && player.characterId && row.characterId !== player.characterId) continue;
        const timestamp = Number(row.timestamp);
        const total = Number(row.total ?? row.roll);
        if (!Number.isFinite(timestamp) || !Number.isFinite(total)) continue;
        const move = row.move || row.moveId || 'Unknown move';
        const result = total < 7 ? 'miss' : total < 10 ? 'partial' : 'success';
        const roll = {
            ...row, timestamp, total, move, result, resultType: result,
            dice: Array.isArray(row.dice) ? row.dice : [],
            power: Number(row.power ?? row.modifier) || 0,
            sessionId: player.sessionId, playerName: row.characterName || player.name
        };
        const id = rollId(roll);
        const existing=player.rolls.find(r=>rollId(r)===id);
        if(existing){
            if(roll.resolution&&!existing.resolution){
                existing.resolution=roll.resolution;
                const recent=recentRolls.find(r=>r.sessionId===player.sessionId&&rollId(r)===id);
                if(recent)recent.resolution=roll.resolution;
                const popup=document.querySelector('.roll-notification');
                if(popup?.dataset.event===player.sessionId+'_'+id){
                    popup.querySelector('.roll-summary').innerHTML=rollDetails(roll);
                }else if(!initial)showNotification(rollLabel(roll)+' · '+roll.resolution);
                changed=true;
            }
            continue;
        }
        // The live query is wider than the visible ten. Never replay rows
        // that have already aged out of this player's history.
        if (player.rolls.length >= 10 && timestamp < player.rolls[0].timestamp) continue;
        player.rolls.push(roll);
        player.rolls.sort((a, b) => a.timestamp - b.timestamp);
        if (player.rolls.length > 10) player.rolls.shift();
        if (!recentRolls.some(r => r.sessionId === player.sessionId && rollId(r) === id)) {
            recentRolls.push(roll);
            recentRolls.sort((a, b) => b.timestamp - a.timestamp);
            recentRolls.splice(10);
            if (!initial || timestamp >= openedAt) showRollNotification(rollLabel(roll), roll);
        }
        changed = true;
    }
    if (changed) {
        renderDiceRolls();
        if (!renderingRoster) { renderPlayerOverview(); saveToLocalStorage(); }
    }
}

function rollDetails(roll) {
    const tags = Array.isArray(roll.tags) ? roll.tags.join(' · ') : '';
    const award = Number(roll.juiceGained);
    const juice = award > 0 ? '+' + award + ' Juice' +
        (roll.overdrive ? ' · Overdrive' : '') + (roll.versatile ? ' · Love Is Versatile' : '') +
        (roll.move === 'strike-a-pose' ? (roll.canUpgrade ? ' · Upgrades available' : '') : ' · House rule') : '';
    const questions = roll.move === 'get-a-clue' && roll.total >= 7 && !triggered(roll)
        ? 'Questions earned · ' + Math.max(1, roll.power) + ' · Answer honestly. Grant a story tag only if the answer puts something useful in play.' : '';
    const growth=Array.isArray(roll.weaknessGrowth)&&roll.weaknessGrowth.length?
        roll.weaknessGrowth.map(i=>'+1 Growth · Theme '+i).join(' / '):'';
    const drive=driveText(roll);
    const n=slayBudget(roll);
    const outcome=roll.resolution || (n?'Slay · Waiting for '+n+' upgrade'+(n===1?'':'s')+'. Check Killing it! before a counterattack.':'');
    return [tags, roll.breakdown, growth, drive, juice, questions, outcome].filter(Boolean).map(text => `<p>${escapeHtml(text)}</p>`).join('');
}

function rollLabel(roll) {
    const player = players.find(p => p.sessionId === roll.sessionId && p.name === roll.playerName);
    return player ? playerLabel(player) : roll.playerName;
}

function formatRoll(roll) {
    if (roll.guaranteedHit) return 'Guaranteed hit · Power ' + Number(roll.power);
    if (!roll.dice || roll.dice.length < 2) return 'Total';
    const power = Number(roll.power) || 0;
    return Number(roll.dice[0]) + ' + ' + Number(roll.dice[1]) +
        (power < 0 ? ' − ' : ' + ') + Math.abs(power);
}

// ===================================
// LOCAL STORAGE
// ===================================

// Keep the existing unprefixed saves for standalone play. Never copy them
// into a newly created table, even for a returning MC on the same device.
let workspace = '';

function switchWorkspace(table, defaults) {
    if (desk('moveDialog').open) desk('moveDialog').close();
    desk('moveGuide').open = false;
    saveToLocalStorage();
    workspace = table ? 'queerz.' + table.uid + '.' + table.code + '.' : '';
    connections = null;
    linkedSheets.clear();
    rollSubscriptions.clear(); // The table has already detached all listeners.
    resetSyncStatus();
    openedAt = Date.now();

    document.querySelectorAll('.roll-notification, .notification-toast, #encounter-container, #scene-tags-container, #tagDialog, #broadcastTagDialog')
        .forEach(node => node.remove());
    document.querySelectorAll('.modal').forEach(node => node.classList.add('hidden'));
    watchMusic(table);
    for (const [id, html] of Object.entries(defaults)) {
        document.getElementById(id).innerHTML = html;
    }
    for (const id of Object.keys(campaigns)) {
        if (id.startsWith('firebase-')) delete campaigns[id];
    }
    populateCampaignSelect();
    savedSessions = [];
    currentSession = { name: 'Default Session' };
    players = [];
    hiddenSeats = [];
    checkpoints = [];
    recentRolls = [];
    loadFromLocalStorage();
    restoreSession(currentSession);
    renderSessionList();
    startRequests(table);
    breaks.bind(table);
    if (!table) return;
    setupPlayerListener();
    getMyCampaigns().then(list => {
        if (activeTable !== table || !list.length) return;
        for (const campaign of list) campaigns['firebase-' + campaign.id] = campaign;
        populateCampaignSelect();
        document.getElementById('campaignSelect').value = currentCampaignId || '';
        updatePlayerTagsDisplay();
    });
}

function loadFromLocalStorage() {
    try {
        const savedSessionsData = localStorage.getItem(workspace + 'mcApp_sessions_v2');
        if (savedSessionsData) savedSessions = JSON.parse(savedSessionsData);

        const savedCurrentSession = localStorage.getItem(workspace + 'mcApp_currentSession_v2');
        if (savedCurrentSession) {
            currentSession = JSON.parse(savedCurrentSession);
            players = currentSession.players || [];
            checkpoints = currentSession.checkpoints || [];
            counters = currentSession.counters || {ignorance: {current: 0}, acceptance: {current: 0}, rejection: {current: 0}};
            recentRolls = currentSession.recentRolls || [];
        } else {
            // Support older local sessions before the unified snapshot.
            const old = (name, fallback) => JSON.parse(localStorage.getItem(workspace + name) || 'null') ?? fallback;
            players = old('mcApp_players_v2', []);
            checkpoints = old('mcApp_checkpoints', []);
            counters = old('mcApp_counters', counters);
            recentRolls = old('mcApp_recentRolls', []);
        }
        console.log('✅ Loaded from localStorage');
    } catch (error) {
        console.error('❌ Error loading from localStorage:', error);
    }
}

// Named saves and downloaded JSON must not share nested references with
// the live table. Only store clock values, not the chapter's entire script.
function captureSession(name = currentSession.name) {
    rememberPage();
    const { active, youAreEnough, proveYourWorth } = innerSpaceClocks;
    return {
        fallenIcons: copy(arc),
        name, campaign: { id: currentCampaignId, arc: currentArc, chapter: currentChapter },
        players, hiddenSeats, checkpoints, counters, encounterState, recentRolls, activePlayerIndex,
        script: currentScriptState, usedTags, downtime: isDowntimeActive,
        media: ['environmentSelect', 'npcSelect', 'musicSelect'].map(id => document.getElementById(id)?.value || ''),
        clocks: { active, youAreEnough, proveYourWorth }
    };
}

function copy(value) {
    return JSON.parse(JSON.stringify(value));
}

function restoreSession(saved) {
    const state = copy(saved);
    currentSession = state;
    arc=restoreArc(state);
    currentCampaignId = state.campaign?.id || null;
    awardGroup = 0;
    currentArc = state.campaign?.arc || 'arc-1';
    currentChapter = Number(state.campaign?.chapter) || 1;
    players = state.players || [];
    const known = new Set(players.map(p => p.sessionId));
    hiddenSeats = (Array.isArray(state.hiddenSeats) ? state.hiddenSeats : []).filter(p => {
        if (!p?.sessionId || known.has(p.sessionId) || !p.tags || !Array.isArray(p.rolls)) return false;
        known.add(p.sessionId);
        return true;
    });
    activePlayerIndex = players[state.activePlayerIndex] ? state.activePlayerIndex : -1;
    reconcileSeats();
    recentRolls = state.recentRolls || [];
    checkpoints = state.checkpoints || [];
    counters = state.counters || { ignorance: { current: 0 }, acceptance: { current: 0 }, rejection: { current: 0 } };
    encounterState = state.encounterState || { active: false, enemies: [], enemyTrackers: {} };
    // The live table owns downtime, independently of imported campaign progress.
    usedTags = state.usedTags || {};
    currentScriptState = { branchChoices: {}, counterStates: {}, ...state.script };
    innerSpaceClocks.data = null;
    innerSpaceClocks.active = !!state.clocks?.active;
    innerSpaceClocks.youAreEnough = Math.max(0, Number(state.clocks?.youAreEnough) || 0);
    innerSpaceClocks.proveYourWorth = Math.max(0, Number(state.clocks?.proveYourWorth) || 0);
    if(inArc() && currentChapter!==arc.last)throw Error('This save is missing earlier outcomes. Restore the previous chapter first.');
    if(inArc()&&arc.results[currentChapter])currentScriptState.branchChoices.aftermath=arc.results[currentChapter];
    renderBook();
    document.getElementById('campaignSelect').value = currentCampaignId || '';
    document.getElementById('arcSelect').value = currentArc;
    document.getElementById('chapterSelect').value = currentChapter;
    if (currentCampaignId && campaigns[currentCampaignId]) {
        loadCampaignScript(currentCampaignId, true);
        populateEnvironmentSelect(currentCampaignId);
        populateNpcSelect(currentCampaignId);
        populateMusicSelect(currentCampaignId);
    } else {
        document.getElementById('scriptTabs').innerHTML = '';
        document.getElementById('scriptContent').textContent = 'Select a campaign to load its script.';
    }
    ['environmentSelect', 'npcSelect', 'musicSelect'].forEach((id, i) => {
        const field = document.getElementById(id);
        if (state.media?.[i]) field.value = state.media[i];
        if (field.selectedIndex < 0) field.selectedIndex = 0;
    });
    preview();
    renderDowntime();
    renderPlayers();
    renderPlayerOverview();
    updatePlayerTagsDisplay();
    renderCheckpoints();
    renderDiceRolls();
    renderEncounterPanel();
    updateCounterDisplays();
    updateInnerSpaceDisplay();
}

function saveToLocalStorage(named = false) {
    try {
        currentSession = captureSession();
        localStorage.setItem(workspace + 'mcApp_currentSession_v2', JSON.stringify(currentSession));
        if (named === true) localStorage.setItem(workspace + 'mcApp_sessions_v2', JSON.stringify(savedSessions));
        return true;
    } catch (error) {
        console.error('Error saving to localStorage:', error);
        showNotification('Browser storage full or unavailable. Export the current session before closing.');
        return false;
    }
}

// ===================================
// CAMPAIGN MANAGEMENT
// ===================================

async function loadCampaigns() {
    try {
        // Include registered independent campaigns. Linked chapters load in prepareArc.
        const campaignFiles = [
            'campaign-chapter1-kaylin-vale.json',
            'jesters-last-laugh-campaign.json'
        ];

        try {
            const catalog=await fetch('./campaigns/catalog.json',{cache:'no-cache'});
            if(catalog.ok)for(const file of await catalog.json()){
                if(/^chapter-[a-z0-9-]+\.json$/.test(file))campaignFiles.push(file);
            }
        }catch(error){console.warn('Custom chapter catalog unavailable',error);}
        // Load each campaign file
        for (const filename of campaignFiles) {
            try {
                const response = await fetch(`./campaigns/${filename}`, {cache:"no-cache"});
                if (response.ok) {
                    const campaign = await response.json();
                    if(filename.startsWith('chapter-')){
                        if(filename!==campaign.id+'.json' || campaign.chapters?.length!==1 ||
                            !campaign.chapters[0].scenes?.length || campaigns[campaign.id])throw Error('Invalid chapter registration');
                        published.set(campaign.id,campaign);
                    }
                    campaigns[campaign.id] = campaign;
                    console.log(`✅ Loaded campaign: ${campaign.name || filename}`);
                } else {
                    console.warn(`⚠️ Campaign file not found: ${filename}`);
                }
            } catch (err) {
                console.warn(`⚠️ Error loading ${filename}:`, err.message);
            }
        }

        // Populate campaign dropdown
        populateCampaignSelect();
    } catch (error) {
        console.error('❌ Error loading campaigns:', error);
    }
}

function populateCampaignSelect() {
    const campaignSelect = document.getElementById('campaignSelect');
    if (!campaignSelect) return;

    campaignSelect.innerHTML = '<option value="">Select Campaign...</option>';

    Object.entries(campaigns).forEach(([id, campaign]) => {
        const option = document.createElement('option');
        option.value = id;
        option.textContent = id===rootId ? 'The Fallen Icons · The Jester’s Last Laugh' : id.startsWith('chapter-') ? (published.get(id)===campaign?'':'Local · ')+campaign.name : campaign.name || campaign.metadata?.name || id;
        campaignSelect.appendChild(option);
    });
}

// Track current scene and script state
let currentScriptState = {
    chapterId: null,
    sceneId: null,
    branchChoices: {},
    counterStates: {}
};

function loadCampaignScript(campaignId, restoring = false) {
    const campaign = campaigns[campaignId];
    if (!campaign) return;

    const scriptContent = document.getElementById('scriptContent');
    const scriptTabs = document.getElementById('scriptTabs');
    const scriptPanelTitle = document.getElementById('scriptPanelTitle');

    if (!scriptContent || !scriptTabs) return;

    // Update panel title
    if (scriptPanelTitle) {
        scriptPanelTitle.textContent = campaign.name || 'Campaign Script';
    }

    const chapter = campaign.chapters?.find(item => item.number === currentChapter) || campaign.chapters?.[0];
    if (!chapter) {
        scriptTabs.replaceChildren();
        scriptContent.innerHTML = '<p class="placeholder-text">No chapter content available</p>';
        return;
    }

    // Store chapter reference
    currentScriptState.chapterId = chapter.number;
    if (chapter.innerSpace?.ejection?.mode === 'rejection-tier-one')
        prepareRescue(currentScriptState, innerSpaceClocks);

    // Create tabs - individual tabs for each scene
    scriptTabs.innerHTML = '';
    const tabs = [{ id: 'overview', label: 'Overview' }];

    // Add individual scene tabs
    if (chapter.scenes && chapter.scenes.length > 0) {
        chapter.scenes.forEach((scene, index) => {
            tabs.push({
                id: `scene-${scene.number}`,
                label: `Scene ${scene.number}`,
                sceneData: scene
            });
        });
    }

    // Add other tabs
    if(chapter.innerSpace)tabs.push({ id: 'innerSpace', label: 'Inner Space' });
    if(chapter.aftermath)tabs.push({ id: 'aftermath', label: 'Aftermath' });
    if(chapter.scalingAndPacing)tabs.push({ id: 'scaling', label: 'Scaling' });

    const initial = tabs.find(tab => tab.id === currentScriptState.tab) || tabs[0];
    currentScriptState.tab=initial.id;
    tabs.forEach(tab => {
        const tabBtn = document.createElement('button');
        tabBtn.className = `tab-btn ${tab === initial ? 'active' : ''}`;
        tabBtn.textContent = tab.label;
        if(tab.id==='innerSpace' && chapter.innerSpace.number) {
            tabBtn.title=chapter.innerSpace.title;
            tabBtn.textContent='Scene '+chapter.innerSpace.number+' · Inner Space';
        }
        tabBtn.onclick = () => {
            // Remove active from all tabs
            scriptTabs.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
            tabBtn.classList.add('active');
            currentScriptState.tab = tab.id;
            if (tab.sceneData) {
                displayScriptTab(chapter, tab.id, tab.sceneData);
            } else {
                displayScriptTab(chapter, tab.id);
            }
            saveToLocalStorage();
        };
        scriptTabs.appendChild(tabBtn);
    });

    displayScriptTab(chapter, initial.id, initial.sceneData);
    if (!restoring) loadCampaignCheckpoints(campaign);
}

// Load checkpoints from campaign JSON
function loadCampaignCheckpoints(campaign) {
    if (!campaign || !campaign.checkpoints || !Array.isArray(campaign.checkpoints)) {
        return;
    }

    // Check if we need to reload checkpoints:
    // 1. If checkpoints array is empty, OR
    // 2. If the campaign has changed (different campaign ID)
    const lastLoadedCampaign = localStorage.getItem(workspace + 'mcApp_lastLoadedCampaign');
    const shouldReloadCheckpoints = checkpoints.length === 0 || lastLoadedCampaign !== campaign.id;

    if (shouldReloadCheckpoints) {
        // Load fresh checkpoints from campaign JSON
        checkpoints = campaign.checkpoints.map(checkpoint => ({
            description: checkpoint.description,
            nextChapter: checkpoint.triggersChapter || null,
            completed: false,
            timestamp: Date.now(),
            optional: checkpoint.optional !== undefined ? checkpoint.optional : false
        }));

        // Store which campaign these checkpoints belong to
        localStorage.setItem(workspace + 'mcApp_lastLoadedCampaign', campaign.id);

        renderCheckpoints();
        saveToLocalStorage();
    }
}

// Populate environment dropdown from campaign data
function populateEnvironmentSelect(campaignId) {
    const campaign = campaigns[campaignId];
    const environmentSelect = document.getElementById('environmentSelect');

    if (!campaign || !environmentSelect) return;

    // Clear existing options except the first placeholder
    environmentSelect.innerHTML = '<option value="">No environment</option>';

    // Add locations from campaign data
    if (campaign.locations && Array.isArray(campaign.locations)) {
        campaign.locations.forEach(location => {
            const option = document.createElement('option');
            option.value = location.id;
            option.textContent = location.name;
            option.dataset.img = location.imageUrl || '';
            environmentSelect.appendChild(option);
        });
    }
}

// Populate NPC dropdown from campaign data
function populateNpcSelect(campaignId) {
    const campaign = campaigns[campaignId];
    const npcSelect = document.getElementById('npcSelect');

    if (!campaign || !npcSelect) return;

    // Clear existing options except the first placeholder
    npcSelect.innerHTML = '<option value="">No NPC</option>';

    // Add NPCs from campaign data
    if (campaign.npcs && Array.isArray(campaign.npcs)) {
        campaign.npcs.forEach(npc => {
            // Voice-only and text-only roles still belong on the stage.

            const option = document.createElement('option');
            option.value = npc.id;
            option.textContent = npc.name;
            option.dataset.img = npc.imageUrl || '';
            npcSelect.appendChild(option);
        });
    }
}

// Populate music dropdown from campaign data
function populateMusicSelect(campaignId) {
    const campaign = campaigns[campaignId];
    const musicSelect = document.getElementById('musicSelect');

    if (!campaign || !musicSelect) return;

    musicSelect.replaceChildren(new Option('Choose a track', ''));
    const groups = new Map();
    for (const track of campaign.music || []) {
        const urls = String(track.url || '').split(',').map(u => u.trim()).filter(Boolean);
        const category = track.category || 'Music';
        urls.forEach((url, index) => {
            if (url.includes('[YOUR-MUSIC-URL]') || url.includes('[')) return;
            if (!groups.has(category)) {
                const group = document.createElement('optgroup');
                group.label = category[0].toUpperCase() + category.slice(1);
                groups.set(category, group);
                musicSelect.append(group);
            }
            const suffix = urls.length > 1 ? ` ${index + 1}` : '';
            groups.get(category).append(new Option(track.name + suffix, url));
        });
    }
}

// Helper function to render counter bubbles
function renderCounterBubbles(type, limit, sceneId) {
    const stateKey = `${type}-${sceneId}`;
    const inner = sceneId === 'innerspace';
    const currentState = inner ? innerSpaceClocks[type] : currentScriptState.counterStates[stateKey] || 0;

    let bubbles = '';
    for (let i = 0; i < limit; i++) {
        const filled = i < currentState ? 'filled' : '';
        bubbles += `<div class="counter-bubble ${filled}" data-counter="${type}" data-scene="${sceneId}" data-index="${i}"></div>`;
    }

    const label = inner ? clockSpecs()[type].label :
        type === 'ignorance' ? 'Ignorance Limit' : type === 'acceptance' ? 'Acceptance' : 'Rejection';
    const color = type === 'ignorance' ? '#E89B9B' :
                  type === 'youAreEnough' ? '#4A7C7E' :
                  type === 'proveYourWorth' ? '#8B5A5A' :
                  type === 'acceptance' ? '#4A7C7E' : '#8B5A5A';

    return `
        <div class="inline-counter" style="margin: 15px 0; padding: 10px; background: rgba(26, 26, 26, 0.5); border-radius: 10px; display: inline-block;">
            <div style="color: ${color}; font-weight: bold; margin-bottom: 5px; font-size: 14px;">${label}</div>
            <div class="counter-bubbles-container" style="display: flex; gap: 8px;">
                ${bubbles}
            </div>
        </div>
    `;
}

// Helper function to find combat encounters in scene content
function renderSceneWithCounters(scene) {
    let content = scene.content || scene.description || 'No scene content available';

    // Check for combat encounter in the scene
    const combatMatch = content.match(/Ignorance Limit:\s*(\d+)/i);
    let combatHtml = '';

    if (combatMatch) {
        const ignoranceLimit = parseInt(combatMatch[1]);
        combatHtml = renderCounterBubbles('ignorance', ignoranceLimit, `scene-${scene.number}`);
    }

    return combatHtml;
}

function rememberFight(){
    if((inArc()||localChapter())&&encounterState.active&&encounterState.chapter===currentChapter){
        const {enemies,...record}=encounterState;
        (currentScriptState.fights??={})[currentScriptState.sceneId]=copy(record);
    }
}
function displayScriptTab(chapter, tabId, sceneData = null) {
    rememberFight();
    const scriptContent = document.getElementById('scriptContent');
    if (!scriptContent) return;

    let html = '';

    if (tabId !== 'innerSpace') unloadInnerSpaceData();
    if (!sceneData && tabId !== 'innerSpace') deactivateEncounter();

    // Handle individual scene tabs
    if (tabId.startsWith('scene-') && sceneData) {
        currentScriptState.sceneId = sceneData.number;

        const counterBubbles = (inArc()||localChapter())?'':renderSceneWithCounters(sceneData);
        const loc = (inArc()||localChapter()) ? campaigns[currentCampaignId].locations.find(p=>p.id===sceneData.location)?.name : '';
        const roles = (inArc()||localChapter()) ? sceneData.npcs.map(id=>campaigns[currentCampaignId].npcs.find(p=>p.id===id)?.name||id) : sceneData.npcs;

        html = `
            <div class="scene-content">
                <h2 style="color: #F4D35E; margin-bottom: 15px;">Scene ${sceneData.number}: ${sceneData.name || 'Untitled Scene'}</h2>
                ${sceneData.location ? `<p style="color: #E89B9B; margin-bottom: 10px;"><strong>Location:</strong> ${loc||sceneData.location}</p>` : ''}
                ${sceneData.music ? `<p style="color: #E89B9B; margin-bottom: 10px;"><strong>Music:</strong> ${sceneData.music}</p>` : ''}

                ${counterBubbles ? `<div class="combat-counters" style="margin: 20px 0;">${counterBubbles}</div>` : ''}

                <div class="script-text" style="white-space: pre-wrap; line-height: 1.7; margin: 20px 0;">
                    ${sceneData.content || sceneData.description || 'No scene content available'}
                </div>

                ${sceneData.npcs && sceneData.npcs.length > 0 ? `
                    <p style="margin-top: 15px; color: #4A7C7E;"><strong>NPCs:</strong> ${roles.join(', ')}</p>
                ` : ''}

                ${sceneData.branches ? `
                    <div class="scene-branches" style="margin-top: 30px; padding: 20px; background: rgba(74, 124, 126, 0.15); border-radius: 10px;">
                        <h3 style="color: #F4D35E; margin-bottom: 15px;">What happens next?</h3>
                        ${sceneData.branches.map((branch, idx) => `
                            <label style="display: block; margin: 10px 0; cursor: pointer; padding: 10px; background: rgba(26, 26, 26, 0.3); border-radius: 5px;">
                                <input type="radio" name="scene-${sceneData.number}-branch" value="${branch.nextScene}"
                                    onchange="handleBranchSelection(${sceneData.number}, '${branch.nextScene}', '${branch.label}')"
                                    ${currentScriptState.branchChoices[`scene-${sceneData.number}`] === branch.nextScene ? 'checked' : ''}>
                                <span style="margin-left: 10px; color: #F5EFE6;">${branch.label}</span>
                            </label>
                        `).join('')}
                    </div>
                ` : ''}
            </div>
        `;

        scriptContent.innerHTML = html;
        arcContent(chapter,tabId);

        // Render scene tags if present (at top)
        if (sceneData.tags && sceneData.tags.length > 0) {
            renderSceneTags(sceneData.tags, sceneData.number);
        }

        // Add MC Guide if present in scene data
        if (sceneData.mcGuide) {
            renderMCGuide(sceneData.mcGuide);
        }

        // Add Encounter Details if present in scene data
        if (sceneData.encounter) {
            loadEncounter(sceneData, currentCampaignId);
            renderEncounterDetails(sceneData.encounter);
        } else {
            // No encounter in this scene - deactivate encounter panel
            deactivateEncounter();
        }

        attachCounterListeners();
        finishReader(chapter,tabId,sceneData);
        return;
    }

    switch (tabId) {
        case 'overview':
            html = `
                <div class="overview-content">
                    <h2 style="color: #F4D35E;">${chapter.name || `Chapter ${chapter.number}`}</h2>
                    <div class="script-text" style="line-height: 1.7; margin: 20px 0;">
                        ${chapter.overview || 'No overview available'}
                    </div>
                    ${chapter.scenes ? `
                        <h3 style="color: #E89B9B; margin-top: 30px;">Scenes (${chapter.scenes.length})</h3>
                        <ul style="list-style: none; padding: 0;">
                            ${chapter.scenes.map(s => `
                                <li style="margin: 10px 0; padding: 10px; background: rgba(74, 124, 126, 0.15); border-radius: 5px;">
                                    <strong style="color: #F4D35E;">Scene ${s.number}: ${s.name}</strong>
                                    <br><span style="color: #4A7C7E;">${campaigns[currentCampaignId].locations?.find(p=>p.id===s.location)?.name||s.location||''}</span>
                                </li>
                            `).join('')}
                        </ul>
                    ` : ''}
                </div>
            `;
            break;

        case 'innerSpace':
            // Load Inner Space data into the main Inner Space Clocks panel
            loadInnerSpaceData(chapter);
            deactivateEncounter();

            if (chapter.innerSpace) {
                const specs = clockSpecs();

                html = `
                    <div class="innerspace-content">
                        <h2 style="color: #E89B9B;">${chapter.innerSpace.number?'Scene '+chapter.innerSpace.number+' · ':''}Inner Space</h2>

                        <div class="innerspace-counters" style="margin: 20px 0; padding: 15px; background: rgba(74, 124, 126, 0.1); border-radius: 10px;">
                            ${renderCounterBubbles('youAreEnough', specs.youAreEnough.max, 'innerspace')}
                            ${renderCounterBubbles('proveYourWorth', specs.proveYourWorth.max, 'innerspace')}
                        </div>

                        <div id="innerDecision"></div>
                        <div class="script-text" style="line-height: 1.7; margin: 20px 0;">
                            ${chapter.innerSpace.description || ''}
                        </div>

                        ${chapter.innerSpace.coreWounds ? `
                            <h3 style="color: #E89B9B; margin-top: 30px;">Core Wounds</h3>
                            ${chapter.innerSpace.coreWounds.map(wound => `
                                <div style="background: rgba(232, 155, 155, 0.15); padding: 20px; margin: 15px 0; border-radius: 10px; border-left: 4px solid #E89B9B;">
                                    <h4 style="color: #F4D35E; margin-bottom: 10px;">${wound.name}</h4>
                                    <p style="line-height: 1.7; margin-bottom: 15px;">${wound.description}</p>
                                    ${wound.approaches ? `
                                        <div style="margin-top: 15px;">
                                            <p style="margin: 10px 0;"><strong style="color: #4A7C7E;">Talk It Out:</strong> ${wound.approaches.talkItOut || 'N/A'}</p>
                                            <p style="margin: 10px 0;"><strong style="color: #4A7C7E;">Care:</strong> ${wound.approaches.care || 'N/A'}</p>
                                            <p style="margin: 10px 0;"><strong style="color: #4A7C7E;">Slay:</strong> ${wound.approaches.slay || 'N/A'}</p>
                                        </div>
                                    ` : ''}
                                </div>
                            `).join('')}
                        ` : ''}

                        ${chapter.innerSpace.counters ? `
                            <h3 style="color: #E89B9B; margin-top: 30px;">Counter Triggers</h3>
                            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-top: 15px;">
                                ${Object.values(specs).map(spec => `
                                    <div class="point-guide">
                                        <h4>${spec.label} · ${spec.max}</h4>
                                        <p>${spec.description || ''}</p>
                                        <ul>${spec.triggers.map(t => `<li>${t}</li>`).join('')}</ul>
                                    </div>
                                `).join('')}
                            </div>
                        ` : ''}
                    </div>
                `;
            } else {
                html = '<p class="placeholder-text">No Inner Space content available</p>';
            }
            break;

        case 'aftermath':
            if (chapter.aftermath && chapter.aftermath.outcomes) {
                html = `
                    <div class="aftermath-content">
                        <h2 style="color: #E89B9B;">Aftermath & Outcomes</h2>
                        <p style="margin: 15px 0; font-style: italic; color: #F5EFE6;">Select the outcome that best matches your session:</p>

                        <div id="innerDecision"></div>
                        <div class="outcome-branches">
                            ${chapter.aftermath.outcomes.map((outcome, idx) => `
                                <div style="margin: 20px 0; padding: 20px; background: rgba(74, 124, 126, 0.15); border-radius: 10px; border-left: 4px solid ${outcome.condition === 'best' ? '#4A7C7E' : outcome.condition === 'worst' ? '#8B5A5A' : '#F4D35E'};">
                                    <label style="cursor: pointer; display: block;">
                                        <input type="radio" name="aftermath-outcome" value="${outcome.condition}"
                                            onchange="handleAftermathSelection('${outcome.condition}')"
                                            ${currentScriptState.branchChoices['aftermath'] === outcome.condition ? 'checked' : ''}>
                                        <h3 style="display: inline; color: #F4D35E; text-transform: capitalize; margin-left: 10px;">${outcome.label||outcome.condition} Outcome${outcome.nextVariation ? ' · Chapter 2, Variation ' + outcome.nextVariation : ''}</h3>
                                    </label>
                                    <p style="line-height: 1.7; margin: 15px 0;" class="arc-copy">${outcome.description}</p>
                                    ${outcome.consequences && outcome.consequences.length > 0 ? `
                                        <h4 style="color: #E89B9B; margin-top: 15px;">Consequences:</h4>
                                        <ul style="margin: 10px 0;">${outcome.consequences.map(c => `<li style="margin: 5px 0;">${c}</li>`).join('')}</ul>
                                    ` : ''}
                                    ${outcome.nextChapterImpact ? `
                                        <p style="margin-top: 15px; white-space:pre-line;"><strong style="color: #4A7C7E;">Next Chapter Impact:</strong> ${outcome.nextChapterImpact}</p>
                                    ` : ''}
                                </div>
                            `).join('')}
                        </div>

                        ${chapter.consequences ? `
                            <div style="margin-top: 30px; padding: 20px; background: rgba(232, 155, 155, 0.1); border-radius: 10px;">
                                <h3 style="color: #E89B9B;">Long-term Consequences</h3>
                                <p style="line-height: 1.7; margin: 15px 0;">${chapter.consequences.description || ''}</p>
                                ${chapter.consequences.rippleEffects && chapter.consequences.rippleEffects.length > 0 ? `
                                    <ul style="margin: 10px 0;">${chapter.consequences.rippleEffects.map(e => `<li style="margin: 5px 0;">${e}</li>`).join('')}</ul>
                                ` : ''}
                            </div>
                        ` : ''}
                    </div>
                `;
            } else {
                html = '<p class="placeholder-text">No aftermath content available</p>';
            }
            break;

        case 'scaling':
            if (chapter.scalingAndPacing) {
                const scaling = chapter.scalingAndPacing;
                html = `
                    <div class="scaling-content">
                        <h2 style="color: #E89B9B;">Scaling & Pacing</h2>
                        ${scaling.partySize ? `
                            <h3 style="color: #4A7C7E; margin-top: 30px;">Party Size Adjustments</h3>
                            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 15px; margin-top: 15px;">
                                ${Object.entries(scaling.partySize).map(([size, config]) => `
                                    <div style="background: rgba(74, 124, 126, 0.15); padding: 15px; border-radius: 10px;">
                                        <h4 style="color: #F4D35E; margin-bottom: 10px;">${size} Players</h4>
                                        <p style="margin: 5px 0;"><strong>Ignorance Limit:</strong> ${config.ignoranceLimit}</p>
                                        <p style="margin: 5px 0;"><strong>Pawns:</strong> ${config.pawns}</p>
                                        <p style="margin: 5px 0; font-style: italic; color: #E89B9B;">${config.difficulty}</p>
                                    </div>
                                `).join('')}
                            </div>
                        ` : ''}
                        ${scaling.sessionLength ? `
                            <h3 style="color: #4A7C7E; margin-top: 30px;">Session Length Options</h3>
                            <div style="margin-top: 15px;">
                                ${Object.entries(scaling.sessionLength).map(([type, desc]) => `
                                    <p style="margin: 15px 0;"><strong style="color: #F4D35E; text-transform: capitalize;">${type.replace(/([A-Z])/g, ' $1')}:</strong> ${desc}</p>
                                `).join('')}
                            </div>
                        ` : ''}
                        ${scaling.difficultyAdjustments ? `
                            <h3 style="color: #4A7C7E; margin-top: 30px;">Difficulty Adjustments</h3>
                            <div style="margin-top: 15px;">
                                ${Object.entries(scaling.difficultyAdjustments).map(([type, settings]) => `
                                    <div style="margin: 15px 0; padding: 15px; background: rgba(232, 155, 155, 0.1); border-radius: 10px;">
                                        <h4 style="color: #F4D35E; text-transform: capitalize;">${type}</h4>
                                        <p style="margin: 10px 0;">${settings.note || ''}</p>
                                        <p style="margin: 5px 0; font-size: 14px; color: #E89B9B;">Ignorance Modifier: ${settings.ignoranceLimitModifier >= 0 ? '+' : ''}${settings.ignoranceLimitModifier || 0}</p>
                                    </div>
                                `).join('')}
                            </div>
                        ` : ''}
                    </div>
                `;
            } else {
                html = '<p class="placeholder-text">No scaling content available</p>';
            }
            break;
    }

    scriptContent.innerHTML = html;
    arcContent(chapter,tabId);
    renderDecision(chapter.innerSpace, tabId === 'aftermath');
    attachCounterListeners();
    const inner=tabId==='innerSpace'&&chapter.innerSpace;
    const end=tabId==='aftermath'&&chapter.aftermath?.outcomes?.find(v=>v.condition===currentScriptState.branchChoices.aftermath);
    const tags=inner?campaigns[currentCampaignId].storyTags?.innerSpace:end?.tags;
    if(tags?.length)renderSceneTags(tags,tabId);
    if(inner?.mcGuide)renderMCGuide(inner.mcGuide);
    finishReader(chapter,tabId,{tags,quickStatusEffects:inner?.quickStatusEffects});
}

// Attach click listeners to counter bubbles
function attachCounterListeners() {
    document.querySelectorAll('.counter-bubble').forEach(bubble => {
        bubble.addEventListener('click', function() {
            const type = this.dataset.counter;
            const sceneId = this.dataset.scene;
            const index = parseInt(this.dataset.index);
            if (sceneId === 'innerspace') {
                innerSpaceClocks.active = true;
                setClock(type, this.classList.contains('filled') ? index : index + 1);
                return;
            }
            const stateKey = `${type}-${sceneId}`;

            // Toggle: if clicking a filled bubble, empty from that point
            // If clicking an empty bubble, fill up to that point
            if (this.classList.contains('filled')) {
                currentScriptState.counterStates[stateKey] = index;
            } else {
                currentScriptState.counterStates[stateKey] = index + 1;
            }

            // Update all bubbles for this counter
            const container = this.parentElement;
            container.querySelectorAll('.counter-bubble').forEach((b, i) => {
                if (i < currentScriptState.counterStates[stateKey]) {
                    b.classList.add('filled');
                } else {
                    b.classList.remove('filled');
                }
            });

            saveToLocalStorage();
        });
    });
}

// Render MC Personal Guide panel
function renderMCGuide(mcGuide) {
    const scriptContent = document.getElementById('scriptContent');
    if (!scriptContent) return;

    // Remove any existing guide first
    const existingGuide = document.getElementById('mc-guide-container');
    if (existingGuide) {
        existingGuide.remove();
    }

    // Create guide container
    const guideContainer = document.createElement('div');
    guideContainer.id = 'mc-guide-container';
    guideContainer.className = 'mc-guide-panel';

    // Create header with toggle button
    const header = document.createElement('div');
    header.className = 'mc-guide-header';
    header.innerHTML = `
        <h3>📋 MC Personal Guide</h3>
        <button id="mc-guide-toggle" class="toggle-btn">−</button>
    `;

    // Create content area
    const content = document.createElement('div');
    content.id = 'mc-guide-content';
    content.className = 'mc-guide-content';

    // Add stuck points if they exist
    if (mcGuide.stuckPoints && mcGuide.stuckPoints.length > 0) {
        const stuckSection = document.createElement('div');
        stuckSection.className = 'guide-section';
        stuckSection.innerHTML = '<h4>When Players Get Stuck:</h4>';

        mcGuide.stuckPoints.forEach(point => {
            const pointDiv = document.createElement('div');
            pointDiv.className = 'stuck-point';
            pointDiv.innerHTML = `
                <div class="trigger">→ "${point.trigger}"</div>
                <div class="suggestion">💡 ${point.suggestion}</div>
            `;
            stuckSection.appendChild(pointDiv);
        });

        content.appendChild(stuckSection);
    }

    // Add NPC notes if they exist
    if (mcGuide.importantNPCNotes) {
        const notesSection = document.createElement('div');
        notesSection.className = 'guide-section';
        notesSection.innerHTML = `
            <h4>Important NPC Notes:</h4>
            <p class="guide-notes">${mcGuide.importantNPCNotes}</p>
        `;
        content.appendChild(notesSection);
    }

    // Add pacing tips if they exist
    if (mcGuide.pacingTips) {
        const pacingSection = document.createElement('div');
        pacingSection.className = 'guide-section';
        pacingSection.innerHTML = `
            <h4>Pacing Tips:</h4>
            <p class="guide-notes">${mcGuide.pacingTips}</p>
        `;
        content.appendChild(pacingSection);
    }

    // Assemble and append
    guideContainer.appendChild(header);
    guideContainer.appendChild(content);
    scriptContent.appendChild(guideContainer);

    // Add toggle functionality
    const toggleBtn = document.getElementById('mc-guide-toggle');
    toggleBtn.addEventListener('click', () => {
        const content = document.getElementById('mc-guide-content');
        const isHidden = content.style.display === 'none';
        content.style.display = isHidden ? 'block' : 'none';
        toggleBtn.textContent = isHidden ? '−' : '+';
    });
}

// Render Encounter Details panel
function renderEncounterDetails(encounter) {
    const scriptContent = document.getElementById('scriptContent');
    if (!scriptContent) return;

    // Remove any existing encounter first
    const existingEncounter = document.getElementById('encounter-container');
    if (existingEncounter) {
        existingEncounter.remove();
    }

    // Create encounter container
    const encounterContainer = document.createElement('div');
    encounterContainer.id = 'encounter-container';
    encounterContainer.className = 'encounter-panel';

    // Create header with toggle
    const header = document.createElement('div');
    header.className = 'encounter-header';
    header.innerHTML = `
        <h3>⚔️ Encounter Details</h3>
        <button id="encounter-toggle" class="toggle-btn">−</button>
    `;

    // Create content area
    const content = document.createElement('div');
    content.id = 'encounter-content';
    content.className = 'encounter-content';

    // Render enemies
    if (encounter.enemies && encounter.enemies.length > 0) {
        encounter.enemies.forEach(enemy => {
            const enemyDiv = renderEnemy(enemy);
            content.appendChild(enemyDiv);
        });
    }

    // Render environmental tags
    if (encounter.environmentalTags && encounter.environmentalTags.length > 0) {
        const envSection = document.createElement('div');
        envSection.className = 'env-tags-section';
        envSection.innerHTML = '<h4>Environmental Tags:</h4>';

        const tagList = document.createElement('div');
        tagList.className = 'env-tag-list';
        encounter.environmentalTags.forEach(tag => {
            const b=createTagButton(tag,currentScriptState.sceneId);
            b.textContent=tag;
            tagList.appendChild(b);
        });

        envSection.appendChild(tagList);
        content.appendChild(envSection);
    }

    // Render quick status buttons
    if (encounter.quickStatusEffects) {
        const quickSection = document.createElement('div');
        quickSection.className = 'quick-status-section';
        quickSection.innerHTML = '<h4>Quick effects · Harmful effects open automatic Resist</h4>';

        if (encounter.quickStatusEffects.helpful) {
            const helpfulDiv = document.createElement('div');
            helpfulDiv.className = 'quick-status-group';
            helpfulDiv.innerHTML = '<strong>Helpful:</strong> ';
            encounter.quickStatusEffects.helpful.forEach(status => {
                const btn = createQuickStatusButton(status, 'helpful');
                helpfulDiv.appendChild(btn);
            });
            quickSection.appendChild(helpfulDiv);
        }

        if (encounter.quickStatusEffects.harmful) {
            const harmfulDiv = document.createElement('div');
            harmfulDiv.className = 'quick-status-group';
            harmfulDiv.innerHTML = '<strong>Harmful:</strong> ';
            encounter.quickStatusEffects.harmful.forEach(status => {
                const btn = createQuickStatusButton(status, 'harmful');
                harmfulDiv.appendChild(btn);
            });
            quickSection.appendChild(harmfulDiv);
        }

        content.appendChild(quickSection);
    }

    // Assemble and append
    encounterContainer.appendChild(header);
    encounterContainer.appendChild(content);
    scriptContent.appendChild(encounterContainer);

    // Add toggle functionality
    const toggleBtn = document.getElementById('encounter-toggle');
    toggleBtn.addEventListener('click', () => {
        const content = document.getElementById('encounter-content');
        const isHidden = content.style.display === 'none';
        content.style.display = isHidden ? 'block' : 'none';
        toggleBtn.textContent = isHidden ? '−' : '+';
    });
}

function renderEnemy(enemy) {
    const enemyDiv = document.createElement('div');
    enemyDiv.className = 'enemy-card';

    // Enemy header with name and type
    const enemyHeader = document.createElement('div');
    enemyHeader.className = 'enemy-header';
    enemyHeader.innerHTML = `
        <h4>${enemy.name}</h4>
        <span class="enemy-type">${enemy.type}</span>
    `;
    enemyDiv.appendChild(enemyHeader);

    // Ignorance tracker if applicable
    if (enemy.ignoranceLimit) {
        const ignoranceDiv = document.createElement('div');
        ignoranceDiv.className = 'ignorance-tracker';
        ignoranceDiv.id = `ignorance-${enemy.name.replace(/\s/g, '-')}`;

        // Create visual tracker
        const trackerBar = document.createElement('div');
        trackerBar.className = 'ignorance-bar';

        for (let i = 0; i < enemy.ignoranceLimit; i++) {
            const segment = document.createElement('div');
            segment.className = 'ignorance-segment empty';
            segment.dataset.index = i;
            segment.dataset.enemyName = enemy.name;
            segment.dataset.limit = enemy.ignoranceLimit;

            // Add click handler
            segment.addEventListener('click', function() {
                const index = parseInt(this.dataset.index);
                encounterState.selectedEnemyIndex = encounterState.enemies.indexOf(enemy);
                window.setEnemyIgnorance(index + 1);
            });

            trackerBar.appendChild(segment);
        }

        const trackerLabel = document.createElement('div');
        trackerLabel.className = 'ignorance-label';
        trackerLabel.textContent = `Ignorance: 0/${enemy.ignoranceLimit}`;

        ignoranceDiv.appendChild(trackerLabel);
        ignoranceDiv.appendChild(trackerBar);

        enemyDiv.appendChild(ignoranceDiv);
        updateIgnoranceTracker(enemy.name, encounterState.enemyTrackers[getEnemyKey(enemy)].ignorance, enemy.ignoranceLimit, ignoranceDiv);
    }

    const moves = enemy.signatureMoves || enemy.moves || [];
    if (moves.length) {
        const movesSection = document.createElement('div');
        movesSection.className = 'moves-section';
        movesSection.innerHTML = '<strong>Moves · Choose a harmful status to open Resist</strong>';

        const movesList = document.createElement('ul');
        movesList.className = 'moves-list';

        moves.forEach(move => {
            const moveItem = document.createElement('li');
            moveItem.className = 'move-item';

            moveItem.innerHTML = `<span class="move-name">${escapeHtml(move.name)}</span> · ${escapeHtml(move.effect)}`;
            addThreats(moveItem, move);
            movesList.appendChild(moveItem);
        });

        movesSection.appendChild(movesList);
        enemyDiv.appendChild(movesSection);
    }

    // Weaknesses if present
    if (enemy.weaknesses) {
        const weakDiv = document.createElement('div');
        weakDiv.className = 'enemy-weaknesses';
        weakDiv.innerHTML = `<strong>Weaknesses:</strong> ${enemy.weaknesses}`;
        enemyDiv.appendChild(weakDiv);
    }

    // Notes if present
    if (enemy.notes) {
        const notesDiv = document.createElement('div');
        notesDiv.className = 'enemy-notes';
        notesDiv.innerHTML = `<em>💡 ${enemy.notes}</em>`;
        enemyDiv.appendChild(notesDiv);
    }

    return enemyDiv;
}

function updateIgnoranceTracker(enemyName, newValue, limit, card) {
    const trackerId = `ignorance-${enemyName.replace(/\s/g, '-')}`;
    const tracker = card || document.getElementById(trackerId);
    if (!tracker) return;

    const segments = tracker.querySelectorAll('.ignorance-segment');
    const label = tracker.querySelector('.ignorance-label');

    segments.forEach((segment, index) => {
        if (index < newValue) {
            segment.classList.remove('empty');
            segment.classList.add('filled');
        } else {
            segment.classList.remove('filled');
            segment.classList.add('empty');
        }
    });

    label.textContent = `Ignorance: ${newValue}/${limit}`;

    // Visual feedback if limit reached
    if (newValue >= limit) {
        label.style.color = '#ef4444';
        label.textContent += ' - LIMIT REACHED!';
    } else {
        label.style.color = '#dc2626';
    }
}

function addThreats(parent, move) {
    if (!Array.isArray(move.statusApplied)) return;
    for (const status of move.statusApplied) {
        if (typeof status !== 'string' || !/-[1-6]$/.test(status)) continue;
        const button = createQuickStatusButton(status, 'harmful');
        button.textContent = 'Resist · ' + status;
        parent.append(' ', button);
    }
}

function createQuickStatusButton(status, type) {
    const btn = document.createElement('button');
    btn.className = `quick-status-btn ${type}`;
    btn.textContent = status;

    btn.addEventListener('click', () => {
        const selectedPlayer = getSelectedPlayer();

        if (!selectedPlayer) {
            showFeedback('Select a player first!', 'warning');
            return;
        }

        if (type === 'harmful') {
            if (!selectedPlayer.sessionId || !activeTable) {
                showFeedback('Automatic Resist needs a connected character. No status applied.', 'warning');
                return;
            }
            const formatted = formatStatusForBroadcast(String(status).replaceAll("'",''));
            openMoveDialog();
            desk('resistPower').value = '0';desk('reflexDrive').checked=false;
            desk('resistReason').value = '';
            desk('moveTarget').value = selectedPlayer.sessionId;
            desk('requestMove').value = 'resist';
            desk('incomingStatus').value = formatted.slice(0, -2).replaceAll('-', ' ');
            desk('incomingTier').value = formatted.slice(-1);
            renderRequests();
            return;
        }
        if (type === 'helpful') {
            const tier = Number(formatStatusForBroadcast(status).slice(-1));
            const name = String(status).replace(/\s*\(.+?\)|-[1-6]$/g, '').trim();
            if (!selectedPlayer.tags.status.some(item => item.name === name && item.modifier === tier)) {
                addTag('status', { name, tier, positive: true, modifier: tier, isOngoing: true });
            }
            return;
        }
    });

    return btn;
}

function getSelectedPlayer() {
    if (activePlayerIndex === -1 || !players[activePlayerIndex]) {
        return null;
    }
    return players[activePlayerIndex];
}

// Use one tier parser in quick actions and in the two broadcast paths.
const formatStatusForBroadcast = formatStatusTag;

function removeStatusFromPlayer(player, status) {
    // Remove ongoing status from player
    player.tags.status = player.tags.status.filter(s => s !== status);
    updatePlayerTagsDisplay();
    saveToLocalStorage();
    // Broadcast the removal to Player App
    broadcastTagsOnly();
}

function showFeedback(message, type) {
    if(desk('mcDashboard')?.open){desk('mcDashboard').querySelector('.qa-receipt').textContent=message;return;}
    // Remove existing feedback if any
    const existing = document.querySelector('.feedback-message');
    if (existing) existing.remove();

    // Create feedback message
    const feedback = document.createElement('div');
    feedback.className = `feedback-message ${type}`;
    feedback.textContent = message;
    document.body.appendChild(feedback);

    setTimeout(() => feedback.remove(), 2000);
}

// ===================================
// FIX: Roll Notification Function
// Handles both "result" and "resultType" fields
// ===================================

// Show roll notification with MC move prompt
function resistGuidance(roll) {
    const outcome = roll.total >= 10 ? 'Avoided · No status.' :
        roll.total >= 7 ? CORE_MOVES_REFERENCE.resist.softMove : CORE_MOVES_REFERENCE.resist.hardMove;
    return '<strong>Resist</strong> · ' + outcome;
}

function showRollNotification(playerName, rollData) {
    console.log('🎲 showRollNotification called for:', playerName, rollData);
    
    // Remove existing roll notification if any
    const existing = document.querySelector('.roll-notification');
    if (existing) existing.remove();

    // Create notification
    const notification = document.createElement('div');
    notification.className = 'roll-notification';
    notification.dataset.event=rollData.sessionId+'_'+rollId(rollData);

    // ===================================
    // FIX: Handle both "result" and "resultType"
    // ===================================
    const rollResult = (rollData.result || rollData.resultType || '').toLowerCase();
    
    console.log('🎯 Roll result detected:', rollResult);
    
        // Determine result color and MC move prompt
    let resultColor, mcMovePrompt, notificationClass;

    // Get move-specific prompts from Core Moves Reference
    const moveKey = rollData.move || rollData.moveId;
    const moveReference = Object.prototype.hasOwnProperty.call(CORE_MOVES_REFERENCE, moveKey) ? CORE_MOVES_REFERENCE[moveKey] : null;

    // Check for miss/failure (6 or less)
    if (rollResult.includes('miss') || rollResult.includes('fail') || rollData.total <= 6) {
        resultColor = '#ff6b6b';
        notificationClass = 'miss';

        // Use move-specific hard move if available
        if (moveReference) {
            mcMovePrompt = `<strong>❌ ${moveReference.name} - MISS</strong><br/><br/>${moveReference.hardMove.replace(/\n/g, '<br/>')}`;
        } else {
            mcMovePrompt = '⚠️ HARD MOVE: Make a harsh, direct consequence (deal harm, separate them, turn move back, make construct move, take their stuff, make them buy, give status)';
        }

    }
    // Check for partial success (7-9)
    else if (rollResult.includes('partial') || (rollData.total >= 7 && rollData.total <= 9)) {
        resultColor = '#F4D35E';
        notificationClass = 'partial';

        // Use move-specific soft move if available
        if (moveReference) {
            mcMovePrompt = `<strong>⚡ ${moveReference.name} - PARTIAL (7-9)</strong><br/><br/>${moveReference.softMove.replace(/\n/g, '<br/>')}`;
        } else {
            mcMovePrompt = '⚡ SOFT MOVE: Offer a cost, complication, or hard choice';
        }

    }
    // Success (10+)
    else {
        resultColor = '#4ADE80';
        notificationClass = 'hit';

        if (moveReference) {
            mcMovePrompt = `<strong>✅ ${moveReference.name} - SUCCESS!</strong><br/><br/><em>Trigger: ${moveReference.trigger}</em><br/><br/>Player gets what they want! Move resolves as written.`;
        } else {
            mcMovePrompt = '✓ Success! Player gets what they want';
        }
        console.log('✨ SUCCESS detected - Player succeeds!');
    }


    if (moveKey === 'resist') mcMovePrompt = resistGuidance(rollData);
    notification.innerHTML = `
        <div class="roll-notif-header ${notificationClass}">
            <h3>🎲 ${escapeHtml(playerName)} rolled ${escapeHtml(rollData.moveName || rollData.move)}</h3>
            <button class="close-notif-btn" aria-label="Dismiss roll" onclick="this.parentElement.parentElement.remove()">×</button>
        </div>
        <div class="roll-notif-body">
            <div class="roll-result" style="color: ${resultColor};">
                <strong>Roll:</strong> ${formatRoll(rollData)} = ${rollData.total}
                ${rollData.burntTagUsed ? ' 🔥 (Burnt Tag)' : ''}
            </div>
            <div class="roll-outcome" style="color: ${resultColor}; font-weight: bold; font-size: 1.2rem; margin: 8px 0;">
                ${escapeHtml(rollData.resultText || rollData.result || 'Roll Complete')}
            </div>
            <div class="roll-summary">${rollDetails(rollData)}</div>
            <div class="mc-move-prompt" style="background: rgba(0,0,0,0.3); padding: 12px; border-radius: 8px; margin-top: 8px;">
                ${mcMovePrompt}
            </div>
        </div>
    `;

    if (rollData.total >= 7 && rollData.total <= 9 && !rollData.automatic && !rollData.guaranteedHit && moveKey !== 'resist') {
        const seat = seatFor({uid:rollData.sessionId, characterId:rollData.characterId});
        if (seat) notification.querySelector('.roll-notif-body').append(costButton(seat, rollData));
    }
    document.body.appendChild(notification);

    console.log('✅ Roll notification displayed on screen - MC must click X to dismiss');

    // NO AUTO-DISMISS - MC must click the X button to close
    // This gives MC time to read and respond to the roll result
    
    // Add pulsing animation to draw attention
    notification.classList.add('notification-pulse');

    // Play sound or visual effect
    notification.classList.add('slide-in');
}

// Render Dice Rolls Panel
function renderDiceRolls() {
    window.recentRolls = recentRolls;
    const container = document.getElementById('diceRollsContainer');
    if (!container) return;

    if (recentRolls.length === 0) {
        container.innerHTML = '<p class="placeholder-text">Waiting for players to roll dice...</p>';
        return;
    }

        container.innerHTML = recentRolls.map(roll => {
        // Determine styling based on result type
        let borderColor, bgColor, resultColor, mcMovePrompt, moveIcon;

        // Get move-specific prompts from Core Moves Reference
        const moveKey = roll.move || roll.moveId;
        const moveReference = Object.prototype.hasOwnProperty.call(CORE_MOVES_REFERENCE, moveKey) ? CORE_MOVES_REFERENCE[moveKey] : null;

        // Determine result type from roll data
        const rollResult = (roll.result || roll.resultType || '').toLowerCase();

        if (rollResult.includes('miss') || rollResult.includes('fail') || roll.total <= 6) {
            borderColor = 'rgba(255, 107, 107, 0.8)';
            bgColor = 'rgba(255, 107, 107, 0.15)';
            resultColor = '#ff6b6b';
            moveIcon = '💥';

            // Use move-specific hard move if available
            if (moveReference) {
                mcMovePrompt = `<strong>❌ ${moveReference.name} - MISS</strong><br/><br/>${moveReference.hardMove.replace(/\n/g, '<br/>')}`;
            } else {
                mcMovePrompt = '⚠️ HARD MOVE: Make a harsh, direct consequence (deal harm, separate them, turn move back, make construct move, take their stuff, make them buy, give status)';
            }
        } else if (rollResult.includes('partial') || (roll.total >= 7 && roll.total <= 9)) {
            borderColor = 'rgba(244, 211, 94, 0.8)';
            bgColor = 'rgba(244, 211, 94, 0.15)';
            resultColor = '#F4D35E';
            moveIcon = '⚠️';

            // Use move-specific soft move if available
            if (moveReference) {
                mcMovePrompt = `<strong>⚡ ${moveReference.name} - PARTIAL (7-9)</strong><br/><br/>${moveReference.softMove.replace(/\n/g, '<br/>')}`;
            } else {
                mcMovePrompt = '⚡ SOFT MOVE: Offer a cost, complication, or hard choice (show signs of trouble, offer opportunity with cost, tell the cost, put in a spot, present Twisted Justice)';
            }
        } else {
            borderColor = 'rgba(74, 222, 128, 0.8)';
            bgColor = 'rgba(74, 222, 128, 0.15)';
            resultColor = '#4ADE80';
            moveIcon = '✨';

            if (moveReference) {
                mcMovePrompt = `<strong>✅ ${moveReference.name} - SUCCESS!</strong><br/><br/><em>Trigger: ${moveReference.trigger}</em><br/><br/>Player gets what they want! Move resolves as written.`;
            } else {
                mcMovePrompt = '✓ SUCCESS: Player gets what they want!';
            }
        }

        if (moveKey === 'resist') mcMovePrompt = resistGuidance(roll);
        const timestamp = new Date(roll.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

        return `
            <div class="dice-roll-card" style="background: ${bgColor}; border: 2px solid ${borderColor};">
                <div class="roll-card-header">
                    <div class="roll-player-info">
                        <strong style="color: #F4D35E; font-size: 1.1rem;">${escapeHtml(rollLabel(roll))}</strong>
                        <span style="color: #E89B9B; font-size: 0.9rem; margin-left: 10px;">${escapeHtml(roll.moveName || roll.move)}</span>
                    </div>
                    <span style="color: #888; font-size: 0.85rem;">${timestamp}</span>
                </div>
                <div class="roll-card-result">
                    <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 8px;">
                        <span style="font-size: 1.5rem;">${moveIcon}</span>
                        <span style="color: #F5EFE6; font-size: 1rem;">
                            🎲 ${formatRoll(roll)} = <strong style="color: ${resultColor}; font-size: 1.2rem;">${Number(roll.total)}</strong>
                            ${roll.burntTagUsed ? ' 🔥' : ''}
                        </span>
                    </div>
                    <div style="color: ${resultColor}; font-weight: bold; font-size: 0.95rem; margin-bottom: 8px;">
                        ${escapeHtml(roll.result)}
                    </div>
                </div>
                ${rollDetails(roll)}
                <div class="mc-move-suggestion" style="background: rgba(0, 0, 0, 0.3); padding: 10px; border-radius: 6px; border-left: 3px solid ${borderColor};">
                    <div style="color: #F5EFE6; font-size: 0.9rem; line-height: 1.4;">
                        ${mcMovePrompt}
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

// Track used tags across scenes
let usedTags = {};

// Render Scene Tags Panel
function renderSceneTags(tags, sceneNumber) {
    const scriptContent = document.getElementById('scriptContent');
    if (!scriptContent) return;

    // Remove any existing scene tags first
    const existingTags = document.getElementById('scene-tags-container');
    if (existingTags) {
        existingTags.remove();
    }

    // Create tags container
    const tagsContainer = document.createElement('div');
    tagsContainer.id = 'scene-tags-container';
    tagsContainer.className = 'scene-tags-panel';

    // Create header
    const header = document.createElement('div');
    header.className = 'scene-tags-header';
    header.innerHTML = `
        <h3>🏷️ Available Scene Tags</h3>
        <span class="tags-info">(Click to apply to selected player)</span>
    `;

    // Create tags list
    const tagsList = document.createElement('div');
    tagsList.className = 'tags-list';

    tags.forEach(tagId => {
        const tagBtn = createTagButton(tagId, sceneNumber);
        tagsList.appendChild(tagBtn);
    });

    tagsContainer.appendChild(header);
    tagsContainer.appendChild(tagsList);

    scriptContent.append(tagsContainer);
}

function createTagButton(tagId, sceneNumber) {
    const btn=arcNode('button',formatTagName(tagId),'scene-tag-btn');
    btn.dataset.tagId=tagId;
    btn.onclick=()=>applySceneTag(btn.dataset.award);
    return btn;
}

function syncSceneTags(){
    const player=getSelectedPlayer();
    for(const btn of document.querySelectorAll('#scriptContent [data-tag-id]')){
        const name=btn.dataset.award??=btn.textContent;
        const has=!!player?.tags?.story?.includes(name);
        btn.classList.toggle('used',has);
        btn.setAttribute('aria-pressed',String(has));
        btn.title=player?(has?'Remove from ':'Award to ')+playerLabel(player):'Choose a player first';
    }
    const who=document.getElementById('scriptTarget');
    if(who){
        const names=players.map(playerLabel);
        if(JSON.stringify(names)!==who.dataset.names){
            who.replaceChildren(new Option('Choose player',''),...names.map((name,i)=>new Option(name,i)));
            who.dataset.names=JSON.stringify(names);
        }
        who.value=player?String(activePlayerIndex):'';
    }
}

function formatTagName(tagId) {
    if(inArc()||localChapter()||tagId.includes(' '))return tagId;
    // Convert "mama-jays-blessing" to "Mama Jay's Blessing"
    // Handle possessives and special cases
    return tagId
        .split('-')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ')
        .replace(/\sS\s/g, "'s ");
}

function applySceneTag(name) {
    const player=getSelectedPlayer();
    if(!player)return showFeedback('Choose a player in the script toolbar first.', 'warning');
    if(player.tags.story.includes(name)){
        if(confirm('Remove “'+name+'” from '+playerLabel(player)+'?'))removeSceneTagFromPlayer(player,name);
        return;
    }
    player.tags.story.push(name);
    updatePlayerTagsDisplay();
    saveToLocalStorage();
    broadcastTagsOnly();
    showFeedback('Awarded “'+name+'” to '+playerLabel(player),'success');
}

function removeSceneTagFromPlayer(player, displayName) {
    // Remove from player's story tags array
    if (player.tags.story) {
        player.tags.story = player.tags.story.filter(t => t !== displayName);
        updatePlayerTagsDisplay();
        saveToLocalStorage();
        broadcastTagsOnly();
    }
}

function highlightSpotlightBar() {
    const dock = desk('spotlightDock');
    const spotlightBar = dock.hidden ? document.querySelector('.spotlight-bar') : dock;
    if (spotlightBar) {
        spotlightBar.classList.add('highlight-prompt');
        setTimeout(() => spotlightBar.classList.remove('highlight-prompt'), 1500);
    }
}

// Handle branch selection in scenes
window.handleBranchSelection = function(sceneNumber, nextScene, label) {
    currentScriptState.branchChoices[`scene-${sceneNumber}`] = nextScene;
    console.log(`Branch selected: ${label} → Scene ${nextScene}`);
    saveToLocalStorage();
    // Could auto-navigate to next scene here if desired
};

// Handle aftermath outcome selection
window.handleAftermathSelection = function(outcome) {
    if(inArc() && first)return selectEnding(outcome);
    currentScriptState.branchChoices.aftermath = outcome;
    const chapter = campaigns[currentCampaignId]?.chapters?.find(c => c.number === currentScriptState.chapterId);
    const chosen = chapter?.aftermath?.outcomes?.find(option => option.condition === outcome);
    currentScriptState.nextVariation = chosen?.nextVariation || null;
    if(localChapter()) loadCampaignScript(currentCampaignId,true);
    else renderDecision(chapter?.innerSpace, true);
    if (chosen?.nextVariation) showNotification('Chapter 2 · Variation ' + chosen.nextVariation);
    console.log(`Aftermath outcome selected: ${outcome}`);
    saveToLocalStorage();
};

// ===================================
// PLAYER MANAGEMENT
// ===================================

// The compact bar is a second view of the same selection. Keep the select
// intact during roll and sheet updates, especially while its menu is open.
function syncSpotlight() {
    syncSceneTags();
    const picker = desk('spotlightPicker');
    const labels = players.map(seatLabel);
    const rosterChanged = picker.options.length !== labels.length + 2 ||
        labels.some((name, index) => picker.options[index + 1]?.text !== name);
    if (rosterChanged) {
        picker.replaceChildren(new Option('No spotlight', ''),
            ...labels.map((name, i) => new Option(name, String(i))),
            new Option('+ Add player…', 'add'));
    }
    picker.value = getSelectedPlayer() ? String(activePlayerIndex) : '';
    picker.title = getSelectedPlayer() ? seatLabel(getSelectedPlayer()) : 'Choose who has the spotlight';
    for (const clear of document.querySelectorAll('[data-clear-spotlight]')) {
        clear.disabled = !getSelectedPlayer();
    }
}

// Keep one live form, including its draft and incoming replies. Leave
// its space on the page while the MC uses it over the campaign script.
function openMoveDialog() {
    const popup = desk('moveDialog');
    if (popup.open) return;
    const slot = desk('moveSlot');
    if (slot.firstElementChild) slot.style.minHeight = slot.getBoundingClientRect().height + 'px';
    popup.append(desk('moveDesk'));
    popup.showModal();
    popup.scrollTop = 0;
    desk('moveTarget').focus({ preventScroll: true });
}

function setupSpotlight() {
    const dock = desk('spotlightDock');
    const bar = document.querySelector('.spotlight-bar');
    const header = document.querySelector('.app-header');
    const picker = desk('spotlightPicker');
    const popup = desk('moveDialog');
    const slot = desk('moveSlot');
    let pinnedHeight = 0;
    const updateDock = () => {
        const rect = bar.getBoundingClientRect();
        const panelOpen = document.querySelector('.side-panel:not(.hidden)');
        // A large group may occupy more than one row. Expose the picker
        // as soon as any names disappear under the header.
        const hidden = !panelOpen && rect.top >= pinnedHeight - 1 && rect.bottom <= innerHeight;
        if (dock.hidden !== hidden) dock.hidden = hidden;
    };
    function measure() {
        pinnedHeight = getComputedStyle(header).position === 'sticky' ? header.getBoundingClientRect().height : 0;
        document.documentElement.style.setProperty('--mc-header', pinnedHeight + 'px');
        updateDock();
    }
    const size = new ResizeObserver(measure);
    size.observe(bar);
    size.observe(header);
    const panels = new MutationObserver(updateDock);
    document.querySelectorAll('.side-panel').forEach(panel =>
        panels.observe(panel, { attributes: true, attributeFilter: ['class'] }));
    let frame = 0;
    window.addEventListener('scroll', () => {
        if (!frame) frame = requestAnimationFrame(() => { frame = 0; updateDock(); });
    }, { passive: true });
    window.addEventListener('resize', measure);
    measure();

    picker.addEventListener('change', () => {
        if (picker.value === 'add') {
            syncSpotlight();
            desk('addPlayerBtn').click();
            desk('playerNameInput').focus({ preventScroll: true });
            return;
        }
        const index = picker.value === '' ? -1 : Number(picker.value);
        if (index === -1 || players[index]) setActivePlayer(index);
    });
    document.querySelectorAll('[data-clear-spotlight]').forEach(button => {
        button.onclick = () => setActivePlayer(-1);
    });

    for (const button of document.querySelectorAll('[data-open-moves]')) {
        button.onclick = () => {
            openMoveDialog();
            // On a short screen the result would otherwise be below the fold.
            if (desk('moveQueue').childElementCount) {
                desk('moveQueue').focus({ preventScroll: true });
                popup.scrollTop = desk('moveQueue').offsetTop - popup.querySelector('.move-return').offsetHeight;
            }
        };
    }
    desk('backToTable').onclick = () => popup.close();
    // Native dialog close events can be delayed in a background tab.
    // Restore the inline controls as soon as the dialog leaves the top layer.
    const restore = new MutationObserver(() => {
        if (popup.open) return;
        slot.append(desk('moveDesk'));
        slot.style.minHeight = '';
        desk('moveFeedback').textContent = '';
    });
    restore.observe(popup, { attributes: true, attributeFilter: ['open'] });
    popup.addEventListener('click', event => {
        if (event.target !== popup) return;
        const rect = popup.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right ||
            event.clientY < rect.top || event.clientY > rect.bottom) popup.close();
    });
}

// Match the roll to what the hero describes. These examples are MC hints,
// never prefilled dialogue or additional effects sent to the player.
const moveHints = {
    'get-a-clue': 'They want to uncover something hidden. Why is the guard stalling? If the guard answers freely, just tell them.',
    'strike-a-pose': 'They set up an advantage. A hero rallies a nervous friend before they face the crowd.',
    'talk-it-out': 'They want to reach an agreement. A hero asks the guards to let the crowd leave peacefully.',
    'slay': 'They want to impose a status or break through resistance. A speech can shake a crowd’s confidence.',
    'care': 'They help someone recover. A hero calms a frightened friend so they can act again.',
    'be-vulnerable': 'They take a risk. A hero crosses the collapsing stage to reach a trapped performer.',
    'resist': 'A warning alone needs no roll. When a Pawn would actually give someone Shaken-2, enter Shaken and tier 2 before applying it.'
};


function renderPlayers() {
    window.players = players;
    syncSpotlight();
    const spotlightPlayers = document.getElementById('spotlightPlayers');
    if (!spotlightPlayers) return;

    const reveal = desk('revealAway');
    reveal.hidden = !hiddenSeats.length;
    reveal.textContent = 'Show hidden (' + hiddenSeats.length + ')';
    const addBtn = spotlightPlayers.querySelector('.add-btn');
    spotlightPlayers.innerHTML = '';

    players.forEach((player, index) => {
        const playerBtn = document.createElement('button');
        playerBtn.className = 'player-btn';
        playerBtn.setAttribute('aria-pressed', String(index === activePlayerIndex));
        if (index === activePlayerIndex) {
            playerBtn.classList.add('active');
        }

        playerBtn.innerHTML = `${escapeHtml(playerLabel(player))} <span class="remove-player" data-index="${index}">×</span>`;

        const badge = document.createElement('span');
        badge.className = 'seat-state';
        badge.dataset.seat = String(index);
        badge.dataset.state = badge.textContent = presence(player);
        badge.hidden = !badge.textContent;
        playerBtn.querySelector('.remove-player').before(badge);
        playerBtn.addEventListener('click', (e) => {
            if (e.target.classList.contains('remove-player')) {
                removePlayer(index);
            } else {
                setActivePlayer(index);
            }
        });

        spotlightPlayers.appendChild(playerBtn);
    });

    if (addBtn) {
        spotlightPlayers.appendChild(addBtn);
    }

    updatePlayerTagsDisplay();
    saveToLocalStorage();
}

function addPlayer(name) {
    const newPlayer = {
        name: name || `Player ${players.length + 1}`,
        tags: {
            story: [],
            status: []
        },
        rolls: []
    };

    players.push(newPlayer);
    renderPlayers();
    if (activeTable) broadcastToPlayers();
}

function removePlayer(index) {
    const player = players[index];
    if (presence(player) === 'Away') {
        if (!confirm('Hide the away seat for ' + playerLabel(player) +
            '? Its history stays on this desk. It will return when that login reconnects.')) return;
        const selected = getSelectedPlayer();
        hiddenSeats.push(player);
        players.splice(index, 1);
        activePlayerIndex = selected ? players.indexOf(selected) : -1;
        renderPlayers();
        renderDowntime();
        broadcastTagsOnly();
        return;
    }
    if (confirm(`Remove ${players[index].name}?`)) {
        players.splice(index, 1);
        if (activePlayerIndex === index) {
            activePlayerIndex = -1;
        } else if (activePlayerIndex > index) {
            activePlayerIndex--;
        }
        renderPlayers();
        if (activeTable) broadcastToPlayers();
    }
}

function setActivePlayer(index) {
    activePlayerIndex = index;
    renderPlayers();
    // Broadcast spotlight change to Player App
    broadcastTagsOnly();
}

// ===================================
// TAG MANAGEMENT
// ===================================

function costSheet(player) {
    return {name:playerLabel(player), themes:player.themes, storyTags:player.playerTags?.story || []};
}

function costButton(player, roll) {
    const table = activeTable;
    const target = {uid:player.sessionId, characterId:player.characterId};
    const key = 'burnout_' + target.uid;
    const button = document.createElement('button');
    button.className = 'burn-cost';
    button.type = 'button';
    button.textContent = 'Burn a tag · Soft move';
    button.onclick = () => {
        const current = seatFor(target);
        if (!table || table !== activeTable || !current || !promptsReady)
            return showNotification('Check that this player is still connected.');
        if (prompts[key]?.state === 'issued') return showNotification('Waiting for this sheet to confirm the previous burn.');
        pickBurnout(costSheet(current), roll || current.rolls?.findLast(r => !r.automatic), async (tag, reason) => {
            const live = seatFor(target);
            if (activeTable !== table || !live || !eligible(costSheet(live), tag))
                throw new Error('The sheet changed. Close and choose again.');
            await broadcast({tagsOnly:true, ['prompts/' + key]:{
                ...target, tag, reason, state:'issued', id:crypto.randomUUID()
            }});
        }, true);
    };
    return button;
}

function costStatus() {
    const player = getSelectedPlayer();
    const status = document.getElementById('costStatus');
    if (!player || !status) return;
    const q = prompts['burnout_' + player.sessionId];
    status.textContent = '';
    if (!q || q.characterId !== player.characterId) return;
    status.textContent = q.tag.name + ' · ' + (q.state === 'issued' ? 'Waiting for sheet' :
        q.state === 'applied' ? 'Last burnout confirmed · ' + q.reason : 'Tag unavailable. Choose again.');
}

function updatePlayerTagsDisplay() {
    syncSceneTags();
    showInbox(players,prompts,playerLabel);
    renderRequests();
    const container = document.getElementById('playerTagsContainer');
    if (!container) return;

    if (activePlayerIndex === -1 || !players[activePlayerIndex]) {
        container.innerHTML = '<p class="placeholder-text">Select a player from the spotlight to manage tags</p>';
        return;
    }

    const player = players[activePlayerIndex];
    const html = `
        <h4 style="color: #F4D35E; margin-bottom: 15px;">Tags for ${escapeHtml(playerLabel(player))}</h4>

        <div class="tag-section">
            <h4>Story tags · What can they use?</h4>
            <p>Give an ongoing tag for something in play, like a backstage pass. The player chooses +1 or −1 when it matters. Remove it when it leaves the story.</p>
            <div class="tags-display" id="storyTagsDisplay">
                ${renderTags(player, 'story')}
                <button class="add-tag-btn" onclick="showAddTagDialog('story')">+ Add Story Tag</button>
                <button class="add-tag-btn" onclick="showBroadcastTagDialog('story')" style="background: rgba(232, 155, 155, 0.3); margin-left: 5px;" title="Apply tag to all players">📢 Broadcast Tag</button>
            </div>
            ${renderQuickStoryTagButtons()}
        </div>

        <div class="tag-section">
            <h4>Statuses · How are they doing?</h4>
            <div class="tags-display" id="statusTagsDisplay">
                ${renderTags(player, 'status')}
                <button class="add-tag-btn" onclick="showAddTagDialog('status')">Apply directly · No Resist</button>
                <button class="add-tag-btn" onclick="showBroadcastTagDialog('status')" title="Apply without rolling">All players · No Resist</button>
            </div>
            <p style="font-size: 0.85em; color: #888; font-style: italic; margin-top: 8px;">
                Use automatic Resist above for incoming harm. Apply directly only for unavoidable effects, corrections or a roll already resolved.
            </p>
        </div>
    `;

    container.innerHTML = html;
    if (activeTable && player.sessionId && player.characterId) {
        const status = document.createElement('p');
        status.id = 'costStatus';
        status.className = 'burn-status';
        status.setAttribute('role','status');
        container.querySelector('h4').after(correctionControl(player),weaknessPanel(player,playerLabel(player),prompts),costButton(player), status);
        costStatus();
    }
}

// Render quick story tag award buttons
function renderQuickStoryTagButtons() {
    const campaign = campaigns[currentCampaignId];
    const groups = awardGroups(campaign);
    if (!groups.length) return '';
    const selected = groups[awardGroup] ? awardGroup : 0;
    const title = campaign.name || campaign.metadata?.name || 'Campaign';
    return `
        <div class="story-tag-buttons">
            <h5>Quick Award Story Tags · ${escapeHtml(title)}</h5>
            <div class="award-categories" role="group" aria-label="Story tag categories">
                ${groups.map(({title, tags}, i) => `<button type="button" aria-pressed="${i === selected}" onclick="chooseAwardGroup(${i}, this)">${escapeHtml(title)} (${tags.length})</button>`).join('')}
            </div>
            <div class="quick-tags-grid">
                ${groups[selected].tags.map(tag => `<button type="button" class="award-tag-btn" onclick="awardStoryTag(this.textContent)">${escapeHtml(tag)}</button>`).join('')}
            </div>
        </div>
    `;
}

window.chooseAwardGroup = function(index, button) {
    awardGroup = index;
    const section = button.closest('.story-tag-buttons');
    const parent = section.parentElement;
    section.outerHTML = renderQuickStoryTagButtons();
    parent.querySelector('.award-categories [aria-pressed="true"]')?.focus({preventScroll: true});
};

function renderTags(player, type, editable = true) {
    const fromMC = player.tags[type] || [];
    const fromPlayer = player.playerTags?.[type] || [];
    function badge(tag, index) {
        const owned = index < fromMC.length;
        const name = typeof tag === 'string' ? tag : tag.name || tag.rawString || 'Unnamed tag';
        const modifier = Number(tag.modifier) || (tag.positive ? 1 : -1) * Number(tag.tier);
        const tier = type === 'status' && modifier ? ' (' + (modifier > 0 ? '+' : '') + modifier + ')' : '';
        const effect = owned ? (type === 'story' ? ' · Ongoing' : '') : [
            tag.isPermanent ? 'Permanent' : tag.isTemporary ? 'Temporary' : tag.isOngoing ? 'Ongoing' : '',
            tag.scale === 'any' ? 'Any size' : Number(tag.scale) > 0 ? 'Scale +' + Number(tag.scale) : '',
            tag.flashy === 'city' ? 'City spotlight' : tag.flashy ? 'Flashy' : ''
        ].filter(Boolean).map(detail => ' · ' + detail).join('');
        const remove = owned && editable
            ? `<button type="button" class="remove-tag" aria-label="Remove tag" onclick="removeTagAt('${type}', ${index})">×</button>` : '';
        return `<div class="tag-badge neutral ${tag.burnt ? 'burnt-tag' : ''}">
            ${tag.burnt ? '🔥 ' : ''}${escapeHtml(name)}${tier}${effect}${owned ? '' : ' · Player'}${remove}</div>`;
    }
    return [...fromMC, ...fromPlayer].map(badge).join('') || '<span class="placeholder-text">No tags</span>';
}

window.removeTagAt = function(type, index) {
    const tags = getSelectedPlayer()?.tags[type];
    if (!tags || !tags[index]) return;
    tags.splice(index, 1);
    updatePlayerTagsDisplay();
    renderPlayerOverview();
    saveToLocalStorage();
    broadcastTagsOnly();
};

window.showAddTagDialog = function(tagType) {
    if (activePlayerIndex === -1) {
        alert('Please select a player first');
        return;
    }

    const dialogHTML = `
        <div style="max-height: 400px; overflow-y: auto;">
            <p style="margin-bottom: 15px; color: #E89B9B;">${tagType === 'status' ? 'Apply immediately without Resist. Include the tier, e.g. Tired-1.' : 'Name something this character can use in the story.'}</p>
            <input type="text" id="customTagInput" class="text-input" placeholder="Custom tag name" autofocus>
            <button class="header-btn" style="margin-top: 10px; width: 100%;" onclick="addCustomTag('${tagType}')">Add Tag</button>
        </div>
    `;

    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.id = 'tagDialog';
    modal.innerHTML = `
        <div class="modal-content">
            <div class="modal-header">
                <h2>Add ${tagType === 'story' ? 'Story' : 'Status'} Tag</h2>
                <button class="close-modal-btn" onclick="closeTagDialog()">×</button>
            </div>
            ${dialogHTML}
        </div>
    `;
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeTagDialog();
    });
    document.body.appendChild(modal);

    // Allow Enter key to submit
    setTimeout(() => {
        const input = document.getElementById('customTagInput');
        if (input) {
            input.focus();
            input.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    addCustomTag(tagType);
                }
            });
        }
    }, 100);
};

window.closeTagDialog = function() {
    const dialog = document.getElementById('tagDialog');
    if (dialog) dialog.remove();
};

window.addTag = function(type, tag) {
    if (activePlayerIndex === -1) return;

    const cleanTag = typeof tag === 'string' ? tag.trim() : tag;

    const player = players[activePlayerIndex];
    if (!player.tags[type].includes(cleanTag)) {
        player.tags[type].push(cleanTag);
        updatePlayerTagsDisplay();
        saveToLocalStorage();
        // Automatically broadcast just tags without resetting layout/audio
        broadcastTagsOnly();
        showNotification(`${type === 'story' ? 'Story' : 'Status'} tag awarded: ${cleanTag.name || cleanTag}`);
    }
};

// Quick award story tag to active player
window.awardStoryTag = function(tagName) {
    if (activePlayerIndex === -1) {
        alert('Please select a player first');
        return;
    }
    addTag('story', tagName);
};

// Show notification toast
function showNotification(message) {
    if(desk('mcDashboard')?.open){
        desk('mcDashboard').querySelector('.qa-receipt').textContent=message;
        return;
    }
    if (desk('moveDialog').open) {
        desk('moveFeedback').textContent = message;
        return;
    }
    const existing = document.querySelector('.notification-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = 'notification-toast';
    toast.textContent = message;
    document.body.appendChild(toast);

    setTimeout(() => toast.remove(), 3000);
}

window.addCustomTag = function(type) {
    const input = document.getElementById('customTagInput');
    if (!input || !input.value.trim()) {
        alert('Please enter a tag name');
        return;
    }

    addTag(type, input.value.trim());
    closeTagDialog();
};

// Broadcast tag to all players
window.showBroadcastTagDialog = function(tagType) {
    if (players.length === 0) {
        alert('No players to broadcast to');
        return;
    }

    const dialogHTML = `
        <div style="max-height: 400px; overflow-y: auto;">
            <p style="margin-bottom: 15px; color: #E89B9B;">
                This tag will be added to <strong>ALL ${players.length} player(s)</strong> in the session.
                <br><br>
                ${tagType === 'status' ? 'No Resist will be rolled. Use Request a move for incoming harm.' : 'Use this for scene features the whole group can invoke.'}
            </p>
            <input type="text" id="broadcastTagInput" class="text-input" placeholder="Tag name (e.g., 'Keeper's Judgment')" autofocus>
            <button class="header-btn" style="margin-top: 10px; width: 100%;" onclick="addBroadcastTag('${tagType}')">📢 Add to All Players</button>
        </div>
    `;

    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.id = 'broadcastTagDialog';
    modal.innerHTML = `
        <div class="modal-content">
            <div class="modal-header">
                <h2>📢 Broadcast ${tagType === 'story' ? 'Story' : 'Status'} Tag to All</h2>
                <button class="close-modal-btn" onclick="closeBroadcastTagDialog()">×</button>
            </div>
            ${dialogHTML}
        </div>
    `;

    // Remove existing modal if present
    const existing = document.getElementById('broadcastTagDialog');
    if (existing) existing.remove();

    document.body.appendChild(modal);

    // Focus input after a short delay
    setTimeout(() => {
        const input = document.getElementById('broadcastTagInput');
        input?.focus();
    }, 100);
};

window.addBroadcastTag = function(type) {
    const input = document.getElementById('broadcastTagInput');
    if (!input || !input.value.trim()) {
        alert('Please enter a tag name');
        return;
    }

    const tag = input.value.trim();
    let addedCount = 0;

    // Add tag to all players
    players.forEach(player => {
        if (!player.tags[type].includes(tag)) {
            player.tags[type].push(tag);
            addedCount++;
        }
    });

    if (addedCount > 0) {
        updatePlayerTagsDisplay();
        saveToLocalStorage();
        broadcastTagsOnly();
        alert(`Tag "${tag}" added to ${addedCount} player(s)`);
    } else {
        alert('All players already have this tag');
    }

    closeBroadcastTagDialog();
};

window.closeBroadcastTagDialog = function() {
    const modal = document.getElementById('broadcastTagDialog');
    if (modal) modal.remove();
};

// ===================================
// CHECKPOINT MANAGEMENT
// ===================================

function renderCheckpoints() {
    const container = document.getElementById('progressContainer');
    if (!container) return;

    if (checkpoints.length === 0) {
        container.innerHTML = '<p class="placeholder-text">No checkpoints yet. Add story checkpoints to track progress!</p>';
        return;
    }

    container.innerHTML = checkpoints.map((checkpoint, index) => `
        <div class="checkpoint ${checkpoint.completed ? 'completed' : ''}">
            <input type="checkbox" class="checkpoint-checkbox"
                   ${checkpoint.completed ? 'checked' : ''}
                   onchange="toggleCheckpoint(${index})">
            <div class="checkpoint-label">
                ${escapeHtml(checkpoint.description)}
                ${checkpoint.optional ? '<span class="optional-badge">(optional)</span>' : ''}
            </div>
        </div>
    `).join('');
}

window.toggleCheckpoint = function(index) {
    checkpoints[index].completed = !checkpoints[index].completed;

    // If this checkpoint has a next chapter, load it
    if (checkpoints[index].completed && checkpoints[index].nextChapter) {
        currentChapter = checkpoints[index].nextChapter;
        const chapterSelect = document.getElementById('chapterSelect');
        if (chapterSelect) chapterSelect.value = currentChapter;
        if (campaigns[currentCampaignId]) loadCampaignScript(currentCampaignId, true);
    }

    renderCheckpoints();
    saveToLocalStorage();
};

function addCheckpoint(description, nextChapter = null) {
    checkpoints.push({
        description,
        nextChapter: nextChapter ? parseInt(nextChapter) : null,
        completed: false,
        timestamp: Date.now()
    });

    renderCheckpoints();
    saveToLocalStorage();
}

window.clearAllCheckpoints = function() {
    if (checkpoints.length === 0) {
        alert('No checkpoints to clear');
        return;
    }

    if (confirm('Clear all checkpoints? This cannot be undone.')) {
        checkpoints = [];
        renderCheckpoints();
        saveToLocalStorage();
    }
};

// ===================================
// COUNTER MANAGEMENT
// ===================================

function updateCounterDisplays() {
    const ignoranceCounter = document.getElementById('ignoranceCounter');
    const acceptanceCounter = document.getElementById('acceptanceCounter');
    const rejectionCounter = document.getElementById('rejectionCounter');

    if (ignoranceCounter) ignoranceCounter.textContent = counters.ignorance.current;
    if (acceptanceCounter) acceptanceCounter.textContent = counters.acceptance.current;
    if (rejectionCounter) rejectionCounter.textContent = counters.rejection.current;
}

window.changeCounter = function(type, delta) {
    counters[type].current = Math.max(0, counters[type].current + delta);

    updateCounterDisplays();
    saveToLocalStorage();
};

window.resetCounter = function(type) {
    counters[type].current = 0;
    updateCounterDisplays();
    saveToLocalStorage();
};

// ===================================
// ENCOUNTER MANAGEMENT
// ===================================

// Load encounter from scene data
function loadEncounter(scene, campaignId) {
    if(inArc()||localChapter()){
        const saved=currentScriptState.fights??={};
        const key=String(scene.number);
        const prior=saved[key]||encounterState;
        encounterState=changeEncounter(prior,scene,campaignId,currentChapter);
        renderEncounterPanel();
        return;
    }
    encounterState = changeEncounter(encounterState, scene, campaignId, currentChapter);
    renderEncounterPanel();
}

function deactivateEncounter() {
    encounterState = changeEncounter(encounterState, null);
    renderEncounterPanel();
}

// Get display name for enemy
function getEnemyDisplayName(enemy) {
    if (enemy.count && enemy.count > 1) {
        return `${enemy.name} (${enemy.count}x ${enemy.type})`;
    }
    return `${enemy.name} (${enemy.type})`;
}

// Select enemy from dropdown
window.selectEnemy = function(index) {
    encounterState.selectedEnemyIndex = parseInt(index);
    renderEncounterPanel();
    saveToLocalStorage();
};

// Update enemy ignorance
window.updateEnemyIgnorance = function(delta) {
    const enemy = encounterState.enemies[encounterState.selectedEnemyIndex];
    if (!enemy) return;

    const enemyKey = getEnemyKey(enemy);
    const tracker = encounterState.enemyTrackers[enemyKey];

    if (!tracker) return;

    const newValue = Math.max(0, Math.min(enemy.ignoranceLimit, tracker.ignorance + delta));
    tracker.ignorance = newValue;

    // Check if limit reached
    if (newValue >= enemy.ignoranceLimit) {
        showFeedback(`${enemy.name} has reached their Ignorance Limit!`, 'success');
    }

    renderEncounterPanel();
    saveToLocalStorage();
};

// Reset enemy ignorance
window.resetEnemyIgnorance = function() {
    const enemy = encounterState.enemies[encounterState.selectedEnemyIndex];
    if (!enemy) return;

    const enemyKey = getEnemyKey(enemy);
    const tracker = encounterState.enemyTrackers[enemyKey];

    if (!tracker) return;

    if (confirm(`Reset ${enemy.name}'s Ignorance to 0?`)) {
        tracker.ignorance = 0;
        renderEncounterPanel();
        saveToLocalStorage();
    }
};

// Render encounter panel in UI
function renderEncounterPanel() {
    const container = document.getElementById('encounterCountersContent');
    if (!container) return;

    if (currentScriptState.tab === 'innerSpace') {
        if(localChapter()){container.textContent='Scene counters paused during Inner Space.';return;}
        container.innerHTML = inArc()&&currentChapter>1?'<p>Scene counters paused. Use the two chapter clocks for changes to the core. Confirm the ending in Aftermath.</p>':'<p>Inner Space is active. Scene counters are paused. These moves target heroes. A status on a hero does not advance the scene countdown.</p>';
        for (const [name, status] of innerSpaceClocks.data?.threats || []) {
            const line = document.createElement('p');
            line.textContent = name;
            addThreats(line, {statusApplied:[status]});
            container.append(line);
        }
        return;
    }
    // If no active encounter, show placeholder
    if (!encounterState.active || encounterState.enemies.length === 0) {
        container.innerHTML = `
            <p class="placeholder-text">No active encounter. Select a scene with combat to see enemy details.</p>
        `;
        return;
    }

    const selectedEnemy = encounterState.enemies[encounterState.selectedEnemyIndex];
    const enemyKey = getEnemyKey(selectedEnemy);
    const tracker = encounterState.enemyTrackers[enemyKey];

    if (!selectedEnemy || !tracker) {
        container.innerHTML = '<p class="placeholder-text">Error loading enemy data</p>';
        return;
    }

    for (const enemy of encounterState.enemies) {
        updateIgnoranceTracker(enemy.name, encounterState.enemyTrackers[getEnemyKey(enemy)].ignorance, enemy.ignoranceLimit);
    }
    // Build enemy dropdown
    let dropdownHTML = '<select id="enemySelect" class="enemy-dropdown" onchange="selectEnemy(this.value)">';
    encounterState.enemies.forEach((enemy, index) => {
        const selected = index === encounterState.selectedEnemyIndex ? 'selected' : '';
        dropdownHTML += `<option value="${index}" ${selected}>${getEnemyDisplayName(enemy)}</option>`;
    });
    dropdownHTML += '</select>';

    // Build ignorance tracker visual
    let trackerHTML = '<div class="enemy-ignorance-tracker">';
    trackerHTML += '<div class="ignorance-tracker-label">';
    trackerHTML += `Ignorance: <span class="ignorance-value">${tracker.ignorance}/${selectedEnemy.ignoranceLimit}</span>`;
    trackerHTML += '</div>';
    trackerHTML += '<div class="ignorance-tracker-bar">';
    for (let i = 0; i < selectedEnemy.ignoranceLimit; i++) {
        const filled = i < tracker.ignorance ? 'filled' : 'empty';
        trackerHTML += `<div class="ignorance-segment ${filled}" onclick="setEnemyIgnorance(${i + 1})"></div>`;
    }
    trackerHTML += '</div>';
    trackerHTML += '<div class="ignorance-controls">';
    trackerHTML += '<button onclick="updateEnemyIgnorance(-1)" class="counter-btn">−</button>';
    trackerHTML += '<button onclick="updateEnemyIgnorance(1)" class="counter-btn">+</button>';
    trackerHTML += '<button onclick="resetEnemyIgnorance()" class="counter-btn reset-btn">Reset</button>';
    trackerHTML += '</div>';
    trackerHTML += '</div>';

    // Build enemy details
    let detailsHTML = `<div class="enemy-details-card ${selectedEnemy.type.toLowerCase().replace(/\s/g, '-')}">`;
    detailsHTML += `<h4 class="enemy-name">${selectedEnemy.name}</h4>`;
    detailsHTML += `<div class="enemy-type-badge">${selectedEnemy.type}</div>`;

    // Signature moves or moves
    const moves = selectedEnemy.signatureMoves || selectedEnemy.moves || [];
    if (moves.length > 0) {
        detailsHTML += '<div class="enemy-moves-section">';
        detailsHTML += '<h5>Moves:</h5>';
        detailsHTML += '<ul class="enemy-moves-list">';
        moves.forEach(move => {
            detailsHTML += `<li class="enemy-move">`;
            detailsHTML += `<strong>${move.name}</strong>: ${move.effect}`;
            detailsHTML += '</li>';
        });
        detailsHTML += '</ul>';
        detailsHTML += '</div>';
    }

    // Weaknesses
    if (selectedEnemy.weaknesses) {
        detailsHTML += '<div class="enemy-weaknesses-section">';
        detailsHTML += '<h5>Weaknesses:</h5>';
        detailsHTML += `<p>${selectedEnemy.weaknesses}</p>`;
        detailsHTML += '</div>';
    }

    // Notes
    if (selectedEnemy.notes) {
        detailsHTML += '<div class="enemy-notes-section">';
        detailsHTML += '<h5>💡 MC Notes:</h5>';
        detailsHTML += `<p class="enemy-notes">${selectedEnemy.notes}</p>`;
        detailsHTML += '</div>';
    }

    detailsHTML += '</div>';

    // Assemble full HTML
    container.innerHTML = `
        <div class="encounter-active-panel">
            <div class="enemy-selector-section">
                <label for="enemySelect">Target Enemy:</label>
                ${dropdownHTML}
            </div>
            ${trackerHTML}
            ${detailsHTML}
        </div>
    `;
    container.querySelectorAll('.enemy-move').forEach((li, i) => addThreats(li, moves[i]));
}

// Set enemy ignorance to specific value (for clicking segments)
window.setEnemyIgnorance = function(value) {
    const enemy = encounterState.enemies[encounterState.selectedEnemyIndex];
    if (!enemy) return;

    const enemyKey = getEnemyKey(enemy);
    const tracker = encounterState.enemyTrackers[enemyKey];

    if (!tracker) return;

    tracker.ignorance = Math.max(0, Math.min(enemy.ignoranceLimit, value));

    // Check if limit reached
    if (tracker.ignorance >= enemy.ignoranceLimit) {
        showFeedback(`${enemy.name} has reached their Ignorance Limit!`, 'success');
    }

    renderEncounterPanel();
    saveToLocalStorage();
};


// ===================================
// DICE ROLLER
// ===================================

function rollDice() {
    const die1 = Math.floor(Math.random() * 6) + 1;
    const die2 = Math.floor(Math.random() * 6) + 1;
    const modifier = parseInt(document.getElementById('powerModifier').value) || 0;
    const moveName = document.getElementById('moveName')?.value.trim() || 'Dice Roll';
    const total = die1 + die2 + modifier;

    document.getElementById('die1').textContent = die1;
    document.getElementById('die2').textContent = die2;
    document.getElementById('modDisplay').textContent = modifier >= 0 ? `+${modifier}` : modifier;
    document.getElementById('totalDisplay').textContent = total;

    const resultElement = document.getElementById('rollResult');
    const diceDisplay = document.querySelector('.dice-display');
    let resultText, resultColor, resultType, borderColor;

    if (total <= 6) {
        resultText = 'MISS (6-) - MC makes a move';
        resultColor = '#ff6b6b';
        resultType = 'miss';
        borderColor = 'rgba(255, 107, 107, 0.6)';
    } else if (total <= 9) {
        resultText = 'PARTIAL HIT (7-9) - Success with cost';
        resultColor = '#F4D35E';
        resultType = 'partial';
        borderColor = 'rgba(244, 211, 94, 0.6)';
    } else {
        resultText = 'FULL HIT (10+) - Success!';
        resultColor = '#4ADE80';
        resultType = 'full';
        borderColor = 'rgba(74, 222, 128, 0.6)';
    }

    resultElement.textContent = resultText;
    resultElement.style.color = resultColor;

    // Add color-coded border to dice display
    if (diceDisplay) {
        diceDisplay.style.border = `3px solid ${borderColor}`;
        diceDisplay.style.boxShadow = `0 0 15px ${borderColor}`;
    }

    // Track roll for active player
    if (activePlayerIndex >= 0 && players[activePlayerIndex]) {
        const player = players[activePlayerIndex];

        // Ensure rolls array exists
        if (!player.rolls) player.rolls = [];

        // Check for burnt tags that guarantee hits
        const hasBurntTag = player.tags.status.some(tag =>
            typeof tag === 'object' && tag.burnt === true
        );

        let finalResultType = resultType;
        let finalResultText = resultText;

        if (hasBurntTag && resultType === 'miss') {
            finalResultType = 'partial';
            finalResultText = 'PARTIAL HIT (7-9) - Upgraded by burnt tag! 🔥';
            resultElement.textContent = finalResultText;
            resultElement.style.color = '#F4D35E';
            if (diceDisplay) {
                diceDisplay.style.border = '3px solid rgba(244, 211, 94, 0.6)';
                diceDisplay.style.boxShadow = '0 0 15px rgba(244, 211, 94, 0.6)';
            }
        }

        const rollData = {
            timestamp: new Date().toISOString(),
            move: moveName,
            dice: [die1, die2],
            power: modifier,
            total: total,
            result: finalResultText,
            resultType: finalResultType,
            burntTagUsed: hasBurntTag && resultType === 'miss'
        };

        player.rolls.push(rollData);

        // Keep only last 10 rolls per player
        if (player.rolls.length > 10) {
            player.rolls = player.rolls.slice(-10);
        }

        saveToLocalStorage();
        renderPlayerOverview();
    }
}

// ===================================
// BROADCAST FUNCTIONALITY
// ===================================

// Each player can have a regular move and a reflex in flight independently.
// The MC owns the prompt. Only the target's app can create its matching roll.
const desk = id => document.getElementById(id);
let prompts = {};
let pendingSend = false;
let promptsReady = false;
const replies = new Map();
const liveSeats = () => players.filter(p => p.sessionId && p.characterId);
const seatFor = q => liveSeats().find(p => p.sessionId === q.uid && p.characterId === q.characterId);
const reactionKey = (move, uid) => (move === 'resist' ? 'reaction_' : 'action_') + uid;

let inbox;
async function submitAnswer(table, action) {
    const player = seatFor({uid:action.uid,characterId:action.hero});
    if (!player || !table?.online || table !== activeTable) throw Error('Check the connection and current character.');
    const snapshot = rosterPayload().players.find(p=>p.sessionId===action.uid);
    await answerInquiry(table,{...action,player:snapshot});
    if (!action.tag || activeTable !== table) return;
    const current = seatFor({uid:action.uid,characterId:action.hero});
    if (!current || current.tags.story.includes(action.tag)) return;
    current.tags.story.push(action.tag);
    updatePlayerTagsDisplay();
    renderPlayerOverview();
    saveToLocalStorage();
}
function startRequests(table) {
    inbox(null);
    prompts = {};
    promptsReady = pendingSend = false;
    replies.clear(); // Admission teardown detaches its listeners.
    for (const id of ['incomingStatus', 'moveContext', 'sceneChange', 'heartChange', 'resistReason']) desk(id).value = '';
    desk('moveTarget').replaceChildren();
    desk('requestMove').value = 'resist';
    desk('resistPower').value = '0';desk('reflexDrive').checked=false;
    desk('incomingTier').value = '2';
    desk('outcomeEditor').open = desk('powerDetails').open = false;
    renderRequests();
    if (!table) return;
    watchDesk(table,inbox);
    listenDesk(table, snapshot => {
        const previous = prompts;
        prompts = snapshot.val() || {};
        updatePlayerTagsDisplay();
        costStatus();
        for (const [key, q] of Object.entries(prompts)) {
            if (!key.startsWith('burnout_') || q?.state === 'issued' || previous[key]?.state !== 'issued') continue;
            const player = seatFor(q);
            if (player) showNotification(playerLabel(player) + ' · ' + q.tag.name +
                (q.state === 'applied' ? ' · Burn confirmed' : ' · Tag unavailable'));
        }
        promptsReady = true;
        const active = Object.values(prompts).filter(q => q?.state === 'pending');
        for (const [id, reply] of replies) {
            if (!active.some(q => q.id === id)) {
                reply.stop();
                replies.delete(id);
            }
        }
        // Watch by key so clearing the ten most recent rolls never loses a decision.
        for (const q of active) {
            if (replies.has(q.id)) continue;
            const reply = {};
            replies.set(q.id, reply);
            reply.stop = table.listen(table.ref('playerRolls/' + q.uid + '/' + q.id), snap => {
                const r = snap.val();
                reply.roll = r && r.requestId === q.id && r.id === q.id && r.sessionId === q.uid &&
                    r.characterId === q.characterId && r.move === q.move && Number.isInteger(r.total) ? r : null;
                renderRequests();
            }, () => showNotification('Could not read the requested roll. Check the table connection.'));
        }
        renderRequests();
    }, () => showNotification('Could not read move requests. Choose Retry sync.'));
}

function requestTargets() {
    const value = desk('moveTarget').value;
    const ready = liveSeats().filter(available);
    if (value === 'all') return ready.length > 1 ? ready : [];
    if (!value) return ready.filter(p => p === getSelectedPlayer());
    return ready.filter(p => p.sessionId === value);
}

function resistResult(q, total) {
    const tier = total >= 10 ? 0 : total >= 7 ? q.tier - 1 : q.tier;
    const outcome = total >= 10 ? 'Avoided' : total >= 7 ? 'Reduced by one tier' : 'Full effect';
    return { tier, outcome: outcome + ' · ' + (tier ? q.status + '-' + tier : 'no status') };
}

function renderRequests() {
    refreshDashboard?.();
    const target = desk('moveTarget');
    const old = target.value;
    const selected = getSelectedPlayer();
    const linked = liveSeats();
    const ready = linked.filter(available);
    const group = 'All available players (' + ready.length + ' of ' + linked.length + ')';
    const options = [[linked.includes(selected) ? 'Spotlight · ' + seatLabel(selected) : 'Choose a linked player', '']];
    for (const p of linked) options.push([seatLabel(p), p.sessionId, !available(p)]);
    if (linked.length > 1) options.push([group, 'all', ready.length < 2]);
    if (old && !options.some(([, value]) => value === old)) {
        options.push(['Target unavailable · choose again', old, true]);
    }
    // A roll or a sheet refresh should not close an open chooser.
    if (target.options.length !== options.length || options.some(([label, value, disabled = false], i) => {
        const o = target.options[i];
        return o.text !== label || o.value !== value || o.disabled !== disabled;
    })) {
        target.replaceChildren(...options.map(([label, value, disabled = false]) =>
            Object.assign(new Option(label, value), { disabled })));
        target.value = old;
    }
    const move = desk('requestMove').value;
    const reflex = move === 'resist';
    const targets = requestTargets();
    const busy = targets.some(p => prompts[reactionKey(move, p.sessionId)]?.state === 'pending');
    desk('moveHint').textContent = moveHints[move] || '';
    desk('resistInputs').hidden = !reflex;
    desk('requestContext').hidden = reflex;
    desk('resistPowerValue').textContent = desk('resistPower').value || '0';
    const who = targets.length > 1 ? group : targets[0] ? playerLabel(targets[0]) : '';
    desk('requestHelp').textContent = !activeTable ? 'Host a table to send requests.' :
        !linked.length ? 'Have a player join the table with a named character. Manual entries cannot receive requests.' :
        !targets.length && (old || linked.includes(selected)) ? 'Target unavailable. Choose an online player or wait for reconnection.' :
        !targets.length ? 'Choose a linked player. You can keep the spotlight where it is.' :
        busy ? 'Check the request below. Finish or cancel it before sending another of this kind.' :
        reflex ? who + ' · Automatic roll. Confirm the result below to apply any remaining status.' :
        who + ' · The player selects the move and tags, then rolls. Review the result below and choose Done.';
    desk('sendMove').textContent = reflex ? 'Trigger automatic Resist' : 'Request ' + CORE_MOVES_REFERENCE[move]?.name;
    desk('sendMove').disabled = !promptsReady || pendingSend || busy || !targets.length;
    const count = Object.values(prompts).filter(q => q?.state === 'pending').length;
    for (const open of document.querySelectorAll('[data-open-moves]')) {
        open.textContent = count ? 'Requests (' + count + ')' : 'Request a move';
    }
    const list = desk('moveQueue');
    list.replaceChildren();
    for (const [key, q] of Object.entries(prompts)) {
        if (q?.state !== 'pending') continue;
        const player = seatFor(q);
        const roll = replies.get(q.id)?.roll;
        const resist = q.move === 'resist';
        const item = document.createElement('article');
        const title = document.createElement('strong');
        title.textContent = (player ? seatLabel(player) : q.name + ' (away)') + ' · ' +
            (resist ? q.status + '-' + q.tier : CORE_MOVES_REFERENCE[q.move]?.name);
        const status = document.createElement('p');
        status.textContent = !roll ? (resist ? 'Waiting for the automatic roll…' : 'Waiting for the player to select tags and roll…') :
            formatRoll(roll) + ' = ' + roll.total + ' · ' +
            (resist ? resistResult(q, roll.total).outcome : roll.resultText);
        item.dataset.requestId=q.id;
        item.append(title, status);
        const action = (label, confirm) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = label;
            button.dataset.action = confirm ? 'confirm' : 'close';
            button.disabled = pendingSend;
            button.onclick = () => finishRequest(key, q, confirm);
            item.append(button);
        };
        if (resist && roll && player) action('Confirm result', true);
        action(!resist && roll ? 'Done' : 'Cancel', false);
        list.append(item);
    }
}

async function sendRequest() {
    const table = activeTable;
    const targets = requestTargets();
    const move = desk('requestMove').value;
    if (!table || !targets.length || desk('sendMove').disabled) return;
    desk('moveFeedback').textContent = '';
    const fields = {};
    if (move === 'resist') {
        const status = desk('incomingStatus').value.trim().replace(/-[1-6]$/, '').trim();
        if (!status) return showNotification('Name the incoming status first.');
        const tier = Number(desk('incomingTier').value);
        if (!Number.isInteger(tier) || tier < 1 || tier > 6) return showNotification('Choose a tier from 1 to 6.');
        const power = Number(desk('resistPower').value);
        if (!Number.isSafeInteger(power)) return showNotification('Enter whole points of Power.');
        const reason = desk('resistReason').value.trim();
        if (power && !reason) return showNotification('Tell the player which tags or statuses count.');
        Object.assign(fields, { status, tier, power, reason, overdrive:desk('reflexDrive').checked });
    } else fields.context = desk('moveContext').value.trim();
    const patch = { tagsOnly: true };
    for (const player of targets) {
        const uid = player.sessionId;
        const key = reactionKey(move, uid);
        if (prompts[key]?.state === 'pending') return;
        patch['prompts/' + key] = {
            id: push(table.ref('playerRolls/' + uid)).key, uid, characterId: player.characterId,
            name: player.name, move, state: 'pending', ...fields
        };
    }
    pendingSend = true;
    renderRequests();
    try {
        await broadcast(patch);
        if (activeTable !== table) return;
        if (desk('moveDialog').open && !desk('moveFeedback').textContent) {
            desk('moveFeedback').textContent = move === 'resist' ? 'Resist triggered. Check the result below.' :
                'Sent. You can return to the table while you wait.';
        }
        desk('moveContext').value = desk('incomingStatus').value = desk('resistReason').value = '';
        desk('resistPower').value = '0';desk('reflexDrive').checked=false;
    } catch {
        showNotification('Move request failed. Check the table and try again.');
    } finally {
        if (activeTable === table) { pendingSend = false; renderRequests(); }
    }
}

async function finishRequest(key, q, confirm) {
    const table = activeTable;
    if (!table || pendingSend || prompts[key]?.id !== q.id || prompts[key].state !== 'pending') return;
    desk('moveFeedback').textContent = '';
    const patch = { tagsOnly: true, ['prompts/' + key]: null };
    const player = seatFor(q);
    let added;
    if (confirm) {
        const roll = replies.get(q.id)?.roll;
        if (!roll || !player || q.move !== 'resist') return;
        const result = resistResult(q, roll.total);
        patch['prompts/' + key] = { ...q, state: 'confirmed', outcome: result.outcome,
            finalTier: result.tier, total: roll.total };
        if (result.tier) {
            const tag = { name: q.status, tier: result.tier, modifier: -result.tier, isOngoing: true };
            if (player.tags.status.some(t => !(t.modifier > 0) && formatStatusForBroadcast(t) === formatStatusForBroadcast(tag))) {
                showNotification('That condition is already on the sheet. Resolve stacking at the table.');
            } else {
                player.tags.status.push(tag);
                added = tag;
            }
            Object.assign(patch, rosterPayload());
        }
    }
    pendingSend = true;
    renderRequests();
    try {
        // The resulting status and receipt travel in one database update.
        await broadcast(patch);
        if (activeTable === table && desk('moveDialog').open && !desk('moveFeedback').textContent) {
            desk('moveFeedback').textContent = confirm ? 'Result confirmed.' : 'Request closed.';
        }
        if (activeTable === table && added) {
            updatePlayerTagsDisplay();
            renderPlayerOverview();
            saveToLocalStorage();
        }
    } catch {
        if (added) player.tags.status = player.tags.status.filter(t => t !== added);
        updatePlayerTagsDisplay();
        showNotification('Could not resolve this request. Try again.');
    } finally {
        if (activeTable === table) { pendingSend = false; renderRequests(); }
    }
}

function setupRequests() {
    for (const [key, spec] of Object.entries(CORE_MOVES_REFERENCE)) {
        desk('requestMove').add(new Option(key === 'resist' ? 'Resist · automatic' : spec.name, key));
    }
    desk('requestMove').value = 'resist';
    desk('requestMove').onchange = desk('moveTarget').onchange = () => {
        desk('moveFeedback').textContent = '';
        renderRequests();
    };
    desk('resistPower').oninput = () => { desk('resistPowerValue').textContent = desk('resistPower').value || '0'; };
    desk('sendMove').onclick = sendRequest;
    async function share(clear) {
        const table = activeTable;
        if (!table) return showNotification('Host a table first.');
        const scene = desk('sceneChange').value.trim();
        const shift = desk('heartChange').value.trim();
        if (!clear && !scene) return showNotification('Describe what happened in the scene.');
        try {
            await broadcast({ tagsOnly: true, sceneOutcome: clear ? null : { scene, shift } });
            if (table !== activeTable) return;
            desk('sceneChange').value = desk('heartChange').value = '';
            showNotification(clear ? 'Outcome cleared.' : 'Outcome shared with the table.');
        } catch { showNotification('Could not change the shared outcome.'); }
    }
    desk('shareChange').onclick = () => share(false);
    desk('clearChange').onclick = () => share(true);
}

function rosterPayload() {
    return {
        players: players.map(player => ({
            name: player.name,
            sessionId: player.sessionId || null,
            characterId: player.characterId || null,
            storyTags: (player.tags.story || []).filter(tag => !tag?.playerCreated),
            currentStatuses: (player.tags.status || []).filter(tag => !tag?.playerCreated)
                .map(tag => typeof tag === 'object' && Number.isInteger(tag.modifier) ? tag : formatStatusForBroadcast(tag)).filter(Boolean)
        })),
        spotlightedPlayer: getSelectedPlayer()?.name || null,
        spotlightedSessionId: getSelectedPlayer()?.sessionId || null,
        counters
    };
}

async function broadcastTagsOnly() {
    renderPlayerOverview();
    if (!activeTable) return;
    try {
        await broadcast({ ...rosterPayload(), tagsOnly: true });
    } catch (error) {
        showNotification('Tags could not be sent. ' + error.message);
    }
}

async function broadcastToPlayers() {
    const table = activeTable;
    try {
        const payload = {
            ...scenePayload(true),
            ...rosterPayload()
        };

        await broadcast(payload);
        if (table !== activeTable) return;
        saveToLocalStorage();

        announceScene(payload);
        showExportIndicator('Broadcast sent to players!');
        console.log('✅ Broadcast successful');
    } catch (error) {
        console.error('❌ Broadcast failed:', error);
        alert('Failed to broadcast: ' + error.message);
    }
}

// ===================================
// EXPORT FUNCTIONALITY
// ===================================

function exportCampaignProgress() {
    const exportData = {
        ...captureSession(),
        session: currentSession.name,
        exportDate: new Date().toISOString()
    };

    const dataStr = JSON.stringify(exportData, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `campaign-progress-${Date.now()}.json`;
    link.click();

    URL.revokeObjectURL(url);

    showExportIndicator('Campaign progress exported!');
}

function showExportIndicator(message) {
    const indicator = document.createElement('div');
    indicator.className = 'export-indicator';
    indicator.textContent = message;
    document.body.appendChild(indicator);

    setTimeout(() => {
        indicator.remove();
    }, 3000);
}

/**
 * Import campaign progress from a JSON file
 */
function importCampaignProgress() {
    const table = activeTable;
    // Create hidden file input
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json';
    
    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        const reader = new FileReader();
        reader.onload = (event) => {
            if (table !== activeTable) return;
            try {
                const importData = JSON.parse(event.target.result);
                
                // Validate the import data
                if (!importData.campaign || !Array.isArray(importData.players) ||
                    importData.players.some(player => !player || !Array.isArray(player.tags?.story) ||
                        !Array.isArray(player.tags?.status)) || !Array.isArray(importData.checkpoints)) {
                    alert('Invalid campaign file. Missing required data.');
                    return;
                }
                
                // Confirm before overwriting
                const confirmMsg = `Import campaign progress?\n\n` +
                    `Campaign: ${importData.campaign.id || 'Unknown'}\n` +
                    `Session: ${importData.session || 'Unknown'}\n` +
                    `Players: ${importData.players?.length || 0}\n` +
                    `Exported: ${importData.exportDate || 'Unknown'}\n\n` +
                    `This will overwrite your current session data.`;
                
                if (!confirm(confirmMsg)) return;
                
                const previous = copy(captureSession());
                try {
                    restoreSession({ ...importData, name: importData.session || importData.name || 'Imported session' });
                } catch (error) {
                    restoreSession(previous);
                    throw error;
                }
                saveToLocalStorage();
                showExportIndicator('✅ Campaign progress imported!');
                console.log('✅ Campaign progress imported:', importData);
                
            } catch (error) {
                console.error('Error importing campaign:', error);
                alert('Error reading campaign file. Make sure it is a valid JSON file.');
            }
        };
        
        reader.readAsText(file);
    });
    
    // Trigger file selection
    fileInput.click();
}

// ===================================
// DOWNTIME CONTROLS
// ===================================

let isDowntimeActive = false;

const breaks=hostDowntime({
    changed:()=>refreshDashboard?.(),
    players:()=>players,roster:rosterPayload,notify:showNotification,
    local:open=>{isDowntimeActive=window.isDowntimeActive=open;},
    save:()=>{renderPlayerOverview();updatePlayerTagsDisplay();saveToLocalStorage();}
});
function renderDowntime(){breaks.render();}
function toggleDowntime(){breaks.show();}

// ===================================
// SESSION MANAGEMENT
// ===================================

window.saveCurrentSession = function() {
    const name = prompt('Save session as:', currentSession.name);
    if (!name) return;

    currentSession.name = name;
    const existingIndex = savedSessions.findIndex(s => s.name === name);

    if (existingIndex >= 0) {
        savedSessions[existingIndex] = copy(captureSession());
    } else {
        savedSessions.push(copy(captureSession()));
    }

    if (!saveToLocalStorage(true)) return;
    renderSessionList();
    alert(`Session "${name}" saved!`);
};

window.saveSessionAs = function() {
    const name = prompt('Enter new session name:');
    if (!name) return;

    const newSession = copy(captureSession(name));
    savedSessions.push(newSession);

    if (!saveToLocalStorage(true)) return;
    renderSessionList();
    alert(`Session "${name}" created!`);
};

function renderSessionList() {
    const container = document.getElementById('sessionList');
    if (!container) return;

    if (savedSessions.length === 0) {
        container.innerHTML = '<p class="placeholder-text">No saved sessions yet</p>';
        return;
    }

    container.innerHTML = savedSessions.map((session, index) => `
        <div style="background: rgba(74, 124, 126, 0.2); padding: 15px; margin: 10px 0; border-radius: 10px; display: flex; justify-content: space-between; align-items: center;">
            <div>
                <h4 style="color: #F4D35E; margin-bottom: 5px;">${escapeHtml(session.name)}</h4>
                <p style="color: rgba(245, 239, 230, 0.7); font-size: 0.9rem;">
                    Players: ${session.players?.length || 0} | Checkpoints: ${session.checkpoints?.length || 0}
                </p>
            </div>
            <div style="display: flex; gap: 10px;">
                <button class="header-btn" onclick="loadSession(${index})">📂 Load</button>
                <button class="header-btn" onclick="deleteSession(${index})" style="background: rgba(255, 107, 107, 0.4);">🗑️</button>
            </div>
        </div>
    `).join('');
}

window.loadSession = function(index) {
    if (!savedSessions[index]) return;

    restoreSession(savedSessions[index]);
    saveToLocalStorage();

    const sessionModal = document.getElementById('sessionModal');
    if (sessionModal) sessionModal.classList.add('hidden');

    alert(`Session "${currentSession.name}" loaded!`);
};

window.deleteSession = function(index) {
    if (!confirm(`Delete session "${savedSessions[index].name}"?`)) return;

    savedSessions.splice(index, 1);
    if (!saveToLocalStorage(true)) return;
    renderSessionList();
};

// ===================================
// EVENT LISTENERS SETUP
// ===================================

function setupEventListeners() {
    // Player management
    desk('revealAway').addEventListener('click', () => {
        for (const p of hiddenSeats) revealedSeats.add(p);
        players.push(...hiddenSeats);
        hiddenSeats = [];
        renderPlayers();
        renderDowntime();
        renderPlayerOverview();
    });
    const addPlayerBtn = document.getElementById('addPlayerBtn');
    const playerModal = document.getElementById('playerModal');
    const closePlayerModalBtn = document.getElementById('closePlayerModalBtn');
    const cancelPlayerBtn = document.getElementById('cancelPlayerBtn');
    const confirmPlayerBtn = document.getElementById('confirmPlayerBtn');
    const playerNameInput = document.getElementById('playerNameInput');

    addPlayerBtn?.addEventListener('click', () => {
        playerModal?.classList.remove('hidden');
        if (playerNameInput) playerNameInput.value = '';
    });

    closePlayerModalBtn?.addEventListener('click', () => playerModal?.classList.add('hidden'));
    cancelPlayerBtn?.addEventListener('click', () => playerModal?.classList.add('hidden'));

    confirmPlayerBtn?.addEventListener('click', () => {
        const name = playerNameInput?.value.trim();
        if (name) {
            addPlayer(name);
            playerModal?.classList.add('hidden');
        } else {
            alert('Please enter a player name');
        }
    });

    // Click spotlight bar blank area to un-spotlight player
    const spotlightBar = document.querySelector('.spotlight-bar');
    spotlightBar?.addEventListener('click', (e) => {
        // Only un-spotlight if clicking on the bar itself, not buttons
        if (e.target.classList.contains('spotlight-bar') ||
            e.target.classList.contains('spotlight-players') ||
            e.target.classList.contains('spotlight-label')) {
            if (activePlayerIndex !== -1) {
                setActivePlayer(-1);
            }
        }
    });

    // Campaign selection
    const campaignSelect = document.getElementById('campaignSelect');
    campaignSelect?.addEventListener('change', (e) => {
        if (currentCampaignId === e.target.value) return;
        rememberPage();
        if(e.target.value===rootId && first){
            visitChapter(book?arc.last:1,true);
            return;
        }
        currentCampaignId = e.target.value;
        renderBook();
        awardGroup = 0;
        updatePlayerTagsDisplay();
        currentChapter = localChapter()?campaigns[currentCampaignId].currentChapter:1;
        currentScriptState = { branchChoices: {}, counterStates: {} };
        usedTags = {};
        Object.assign(innerSpaceClocks, { active: false, data: null, youAreEnough: 0, proveYourWorth: 0 });
        updateInnerSpaceDisplay();
        encounterState = { active: false, enemies: [], enemyTrackers: {} };
        renderEncounterPanel();
        if (!currentCampaignId) {
            desk('scriptContent').textContent = 'Select a campaign to load its script.';
            desk('scriptTabs').replaceChildren();
            desk('scriptPanelTitle').textContent = 'Campaign Script';
        }
        if (currentCampaignId && campaigns[currentCampaignId]) {
            loadCampaignScript(currentCampaignId);
            // Populate asset dropdowns with campaign-specific assets
            populateEnvironmentSelect(currentCampaignId);
            populateNpcSelect(currentCampaignId);
            populateMusicSelect(currentCampaignId);
            clearQueue();
            preview();
        }
        saveToLocalStorage();
    });
    document.getElementById('arcSelect')?.addEventListener('change', event => {
        currentArc = event.target.value;
        saveToLocalStorage();
    });

    // Checkpoint management
    const addCheckpointBtn = document.getElementById('addCheckpointBtn');
    const clearCheckpointsBtn = document.getElementById('clearCheckpointsBtn');
    const checkpointModal = document.getElementById('checkpointModal');
    const closeCheckpointModalBtn = document.getElementById('closeCheckpointModalBtn');
    const cancelCheckpointBtn = document.getElementById('cancelCheckpointBtn');
    const confirmCheckpointBtn = document.getElementById('confirmCheckpointBtn');

    addCheckpointBtn?.addEventListener('click', () => {
        checkpointModal?.classList.remove('hidden');
        const input = document.getElementById('checkpointInput');
        if (input) input.value = '';
    });

    clearCheckpointsBtn?.addEventListener('click', clearAllCheckpoints);

    // Dice rolls management
    const clearRollsBtn = document.getElementById('clearRollsBtn');
    clearRollsBtn?.addEventListener('click', () => {
        if (confirm('Clear all dice rolls?')) {
            recentRolls = [];
            renderDiceRolls();
            saveToLocalStorage();
        }
    });

    closeCheckpointModalBtn?.addEventListener('click', () => checkpointModal?.classList.add('hidden'));
    cancelCheckpointBtn?.addEventListener('click', () => checkpointModal?.classList.add('hidden'));

    confirmCheckpointBtn?.addEventListener('click', () => {
        const description = document.getElementById('checkpointInput')?.value.trim();
        const nextChapter = document.getElementById('checkpointNextChapter')?.value;

        if (description) {
            addCheckpoint(description, nextChapter);
            checkpointModal?.classList.add('hidden');
        } else {
            alert('Please enter a checkpoint description');
        }
    });

    // Broadcast
    const broadcastAllBtn = document.getElementById('broadcastAllBtn');
    broadcastAllBtn?.addEventListener('click', broadcastToPlayers);

    // Export
    const exportCampaignBtn = document.getElementById('exportCampaignBtn');
    exportCampaignBtn?.addEventListener('click', exportCampaignProgress);

    // Dice roller
    const rollDiceBtn = document.getElementById('rollDiceBtn');
    rollDiceBtn?.addEventListener('click', rollDice);

    // Panels
    const toggleScriptBtn = document.getElementById('toggleScriptBtn');
    const toggleMcMovesBtn = document.getElementById('toggleMcMovesBtn');
    const scriptPanel = document.getElementById('scriptPanel');
    const mcMovesPanel = document.getElementById('mcMovesPanel');
    const closeScriptBtn = document.getElementById('closeScriptBtn');
    const closeMcMovesBtn = document.getElementById('closeMcMovesBtn');

    toggleScriptBtn?.addEventListener('click', () => scriptPanel?.classList.toggle('hidden'));
    toggleMcMovesBtn?.addEventListener('click', () => mcMovesPanel?.classList.toggle('hidden'));
    closeScriptBtn?.addEventListener('click', () => scriptPanel?.classList.add('hidden'));
    closeMcMovesBtn?.addEventListener('click', () => mcMovesPanel?.classList.add('hidden'));

    // Session management
    const sessionMgmtBtn = document.getElementById('sessionMgmtBtn');
    const sessionModal = document.getElementById('sessionModal');
    const closeSessionModalBtn = document.getElementById('closeSessionModalBtn');

    sessionMgmtBtn?.addEventListener('click', () => {
        sessionModal?.classList.remove('hidden');
        renderSessionList();
        const currentSessionName = document.getElementById('currentSessionName');
        if (currentSessionName) currentSessionName.textContent = currentSession.name;
    });

    closeSessionModalBtn?.addEventListener('click', () => sessionModal?.classList.add('hidden'));

    // Campaign settings
    const campaignSettingsBtn = document.getElementById('campaignSettingsBtn');
    const campaignSettingsModal = document.getElementById('campaignSettingsModal');
    const closeCampaignSettingsBtn = document.getElementById('closeCampaignSettingsBtn');

    campaignSettingsBtn?.addEventListener('click', () => campaignSettingsModal?.classList.remove('hidden'));
    closeCampaignSettingsBtn?.addEventListener('click', () => campaignSettingsModal?.classList.add('hidden'));

    // Player overview
    const playerOverviewBtn = document.getElementById('playerOverviewBtn');
    const playerOverviewModal = document.getElementById('playerOverviewModal');
    const closePlayerOverviewBtn = document.getElementById('closePlayerOverviewBtn');

    playerOverviewBtn?.addEventListener('click', () => {
        playerOverviewModal?.classList.remove('hidden');
        renderPlayerOverview();
    });

    closePlayerOverviewBtn?.addEventListener('click', () => playerOverviewModal?.classList.add('hidden'));

    // Music player
    setupStage();

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        if (document.querySelector('dialog[open]') || e.target.matches('input, textarea, select, [contenteditable]')) return;

        if (e.key === 's' || e.key === 'S') {
            e.preventDefault();
            scriptPanel?.classList.toggle('hidden');
        } else if (e.key === 'm' || e.key === 'M') {
            e.preventDefault();
            mcMovesPanel?.classList.toggle('hidden');
        }
    });
}

// ===================================
// PLAYER OVERVIEW
// ===================================

function renderPlayerOverview() {
    if (desk('playerOverviewModal')?.classList.contains('hidden')) return;
    const container = document.getElementById('playerOverviewContent');
    if (!container) return;

    if (players.length === 0) {
        container.innerHTML = '<p class="placeholder-text">No players yet</p>';
        return;
    }

    container.innerHTML = players.map((player, index) => {
        // Ensure rolls array exists
        if (!player.rolls) player.rolls = [];

        const rollsHTML = player.rolls.length > 0
            ? player.rolls.slice().reverse().map(roll => {
                const borderColor = roll.resultType === 'miss'
                    ? 'rgba(255, 107, 107, 0.6)'
                    : roll.resultType === 'partial'
                    ? 'rgba(244, 211, 94, 0.6)'
                    : 'rgba(74, 222, 128, 0.6)';

                const bgColor = roll.resultType === 'miss'
                    ? 'rgba(255, 107, 107, 0.1)'
                    : roll.resultType === 'partial'
                    ? 'rgba(244, 211, 94, 0.1)'
                    : 'rgba(74, 222, 128, 0.1)';

                const timestamp = new Date(roll.timestamp).toLocaleTimeString();

                return `
                    <div style="background: ${bgColor}; border: 2px solid ${borderColor}; border-radius: 10px; padding: 10px; margin: 5px 0; font-size: 0.9rem;">
                        <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                            <strong style="color: #F4D35E;">${escapeHtml(roll.moveName || roll.move)}</strong>
                            <span style="color: #E89B9B; font-size: 0.8rem;">${timestamp}</span>
                        </div>
                        <div style="color: #F5EFE6;">
                            🎲 Dice: ${formatRoll(roll)} = <strong>${Number(roll.total)}</strong>
                            ${roll.burntTagUsed ? ' 🔥' : ''}
                        </div>
                        <div style="color: ${roll.resultType === 'miss' ? '#ff6b6b' : roll.resultType === 'partial' ? '#F4D35E' : '#4ADE80'}; font-weight: bold; margin-top: 5px;">
                            ${escapeHtml(roll.result)}
                        </div>
                    </div>
                `;
            }).join('')
            : '<p style="color: #888; font-size: 0.9rem; font-style: italic;">No rolls yet</p>';

        return `
            <div style="background: rgba(74, 124, 126, 0.2); padding: 20px; margin: 15px 0; border-radius: 15px; border: 2px solid rgba(74, 124, 126, 0.4);">
                <h3 style="color: #F4D35E; margin-bottom: 15px;">${escapeHtml(seatLabel(player))}</h3>
                <p>${[player.pronouns, player.houseAffiliation, player.houseBasicAttack].filter(Boolean).map(escapeHtml).join(' · ')}</p>
                <p>${(player.themes || []).map((theme, i) =>
                    (i === player.signatureThemeIndex ? '★ ' : '') + escapeHtml(theme.name)).join(' · ')}</p>
                <p>Juice ${Number(player.juice) || 0} · Clues ${Number(player.clues) || 0}</p>

                <div style="margin-bottom: 15px;">
                    <h4 style="color: #E89B9B; margin-bottom: 10px;">Story Tags</h4>
                    <div class="tags-display">
                        ${renderTags(player, 'story', false)}
                    </div>
                </div>

                <div style="margin-bottom: 15px;">
                    <h4 style="color: #E89B9B; margin-bottom: 10px;">Status Tags</h4>
                    <div class="tags-display">
                        ${renderTags(player, 'status', false)}
                    </div>
                </div>

                <div>
                    <h4 style="color: #E89B9B; margin-bottom: 10px;">Recent Rolls</h4>
                    ${rollsHTML}
                </div>
            </div>
        `;
    }).join('');
}

// ===================================
// INNER SPACE CLOCK SYSTEM (Chapter 1)
// ===================================

const innerSpaceClocks = {
    youAreEnough: 0,
    proveYourWorth: 0,
    active: false,
    data: null  // Will hold chapter.innerSpace data when loaded
};

// Keep the original two control IDs for existing saves. A chapter owns
// the labels, limits, triggers and endings. Trigger examples are not ticks.
function clockSpecs() {
    const entries = Object.entries(innerSpaceClocks.data?.counters || {});
    function spec(index, label, max, outcome) {
        const [id, counter] = entries[index] || ['', {}];
        const title = id.replace(/([A-Z])/g, ' $1').replace(/^./, c => c.toUpperCase());
        return { label: title || label, max, outcome, triggers: [], ...counter };
    }
    return {
        youAreEnough: spec(0, 'Progress', 7, 'redeemed'),
        proveYourWorth: spec(1, 'Opposition', 6, 'lost')
    };
}

function renderInnerSpaceClocks() {
    // If no data loaded, show placeholder
    if (!innerSpaceClocks.data) {
        return `
            <p class="placeholder-text">Select the Inner Space tab in the script panel to load Inner Space data.</p>
        `;
    }

    if (!innerSpaceClocks.active) {
        const locationName = innerSpaceClocks.data.location || 'Unknown';
        const titleText = innerSpaceClocks.data.title || 'Inner Space';
        return `
            <div class="inner-space-toggle">
                <h4 style="color: #E89B9B; margin-bottom: 15px;">📍 ${titleText}</h4>
                <p style="color: #F5EFE6; margin-bottom: 15px; line-height: 1.6;">${innerSpaceClocks.data.description ? innerSpaceClocks.data.description.substring(0, 200) + '...' : ''}</p>
                <button onclick="activateInnerSpace()" class="activate-btn">
                    🌌 Activate Inner Space Clocks
                </button>
            </div>
        `;
    }

    const { youAreEnough: progress, proveYourWorth: opposition } = clockSpecs();
    const youAreEnoughMax = progress.max;
    const proveYourWorthMax = opposition.max;
    const youAreEnoughTriggers = progress.triggers;
    const proveYourWorthTriggers = opposition.triggers;

    // Get core wounds summary
    const coreWoundsList = innerSpaceClocks.data.coreWounds?.map(w => w.name).join(', ') || 'None specified';

    return `
        <div class="inner-space-clocks">
            <div class="clocks-header">
                <h2>🌌 ${innerSpaceClocks.data.title || 'Inner Space'}</h2>
                <button onclick="deactivateInnerSpace()" class="deactivate-btn">Close Inner Space</button>
            </div>

            <div class="inner-space-info">
                <p><strong>Core Wounds:</strong> ${coreWoundsList}</p>
            </div>

            <div class="clocks-container">
                <div class="clock you-are-enough">
                    <h3>${progress.label}</h3>
                    <div class="clock-description">
                        ${escapeHtml(progress.description || 'Healing and redemption')}
                    </div>
                    <div class="clock-track">
                        ${renderClockBoxes(innerSpaceClocks.youAreEnough, youAreEnoughMax, 'success')}
                    </div>
                    <div class="clock-total">${innerSpaceClocks.youAreEnough} / ${youAreEnoughMax}</div>
                    <div class="clock-controls">
                        <button onclick="adjustClock('youAreEnough', 1)">+1</button>
                        <button onclick="adjustClock('youAreEnough', 2)">+2</button>
                        <button onclick="adjustClock('youAreEnough', 3)">+3</button>
                        <button onclick="adjustClock('youAreEnough', -1)" class="minus">-1</button>
                    </div>
                    <div class="point-guide">
                        ${youAreEnoughTriggers.map(t => `${t}`).join('<br>')}
                    </div>
                </div>

                <div class="clock prove-your-worth">
                    <h3>${opposition.label}</h3>
                    <div class="clock-description">
                        ${escapeHtml(opposition.description || 'Ignorance fighting back')}
                    </div>
                    <div class="clock-track">
                        ${renderClockBoxes(innerSpaceClocks.proveYourWorth, proveYourWorthMax, 'danger')}
                    </div>
                    <div class="clock-total">${innerSpaceClocks.proveYourWorth} / ${proveYourWorthMax}</div>
                    <div class="clock-controls">
                        <button onclick="adjustClock('proveYourWorth', 1)">+1</button>
                        <button onclick="adjustClock('proveYourWorth', 2)">+2</button>
                        <button onclick="adjustClock('proveYourWorth', -1)" class="minus">-1</button>
                    </div>
                    <div class="point-guide">
                        ${proveYourWorthTriggers.map(t => `${t}`).join('<br>')}
                    </div>
                </div>
            </div>

            ${checkInnerSpaceOutcome()}
        </div>
    `;
}

function syncClocks() {
    updateInnerSpaceDisplay();
    renderDecision(innerSpaceClocks.data);
    document.querySelectorAll('.counter-bubble[data-scene="innerspace"]').forEach(bubble => {
        bubble.classList.toggle('filled', Number(bubble.dataset.index) < innerSpaceClocks[bubble.dataset.counter]);
    });
    saveToLocalStorage();
}

function setClock(key, value) {
    const spec = clockSpecs()[key];
    if (!spec) return;
    innerSpaceClocks[key] = Math.min(spec.max, Math.max(0, value));
    syncClocks();
}

window.activateInnerSpace = function() {
    innerSpaceClocks.active = true;
    syncClocks();
};

window.deactivateInnerSpace = function() {
    if (confirm('Close Inner Space and reset all clocks and scene reminders?')) {
        innerSpaceClocks.active = false;
        window.resetInnerSpace();
    }
};

window.adjustClock = function(key, amount) {
    setClock(key, innerSpaceClocks[key] + amount);
};

function renderClockBoxes(filled, total, type) {
    let boxes = '';
    for (let i = 0; i < total; i++) {
        boxes += `<span class="clock-box ${type} ${i < filled ? 'filled' : ''}">
            ${i < filled ? '▣' : '▢'}
        </span>`;
    }
    return boxes;
}

const endings = {
    redeemed: 'Redeemed · Danny accepts himself. The Tough Crowd goes free.',
    partial: 'Partial · Danny escapes. The Tough Crowd goes free.',
    lost: 'Lost · The heroes are ejected and Danny escapes. The Theater District remains under threat.',
    review: 'Multiple limits reached. Use the first one reached, or resolve a simultaneous finish as MC.'
};
function renderDecision(data, recap = false) {
    const box = document.getElementById('innerDecision');
    if (!box || !data?.ejection) return;
    const {max, moments, beats, mode} = data.ejection;
    const rescue = mode === 'rejection-tier-one';
    const state = currentScriptState;
    const value = state.ejection || 0;
    const result = resolution(data, innerSpaceClocks, state);
    const confirmed = state.branchChoices.aftermath;
    const seen = state.moments || [];
    const clocks = Object.values(data.counters);
    const pip = rescue && value === 2 && state.rejectionPip;
    const pressure = rescue ? 'Rejection' : 'Ejection';
    const previous = rescue && state.oldApartment;
    const routes = escapeHtml(clocks[0].label) + ' leads to Redeemed, ' +
        escapeHtml(clocks[1].label) + ' to Partial and ' + pressure + ' to Lost.';
    box.className = 'inner-decision';
    box.innerHTML = `
        <strong>${clocks[0].label} ${innerSpaceClocks.youAreEnough}/${clocks[0].max} · ${clocks[1].label} ${innerSpaceClocks.proveYourWorth}/${clocks[1].max} · ${pressure} ${value}/${max}${pip?' + 1 pip':''}</strong>
        ${previous ? `<p>Earlier edition · Rejection ${Number(previous.rejection)}/5 and Ejection ${Number(previous.ejection)}/3. Both changed tracks start fresh. Review the scene before continuing. Confirmed endings are retained.</p>` : ''}
        ${recap ? '' : `
            <div class="pressure-controls">
                <button type="button" data-shift="-1" ${!value?'disabled':''}>Undo step</button>
                <button type="button" data-shift="1" ${value>=max?'disabled':''}>${rescue?'Apply shutting-you-out-1':'Advance ejection'}</button>
            </div>
            <p>${pip ? 'The boy’s face disappears. One more push ejects the heroes.' : value ? escapeHtml(beats[value-1]) : 'Warn the players when the apartment starts to close in.'}</p>
            <p>${rescue ? 'Only apply this when a hard move shuts the heroes out. The memory takes the status. A miss alone adds nothing. Four pushes reach tier 3.' : 'Advance Ejection when a hard move cuts the group off. Follow the chapter’s triggers.'}</p>
            <fieldset><legend>Moments to remember · no points added</legend>
            ${moments.map((label,i)=>`<label><input type="checkbox" data-moment="${i}" ${seen.includes(i)?'checked':''}> ${escapeHtml(label)}</label>`).join('')}
            </fieldset>
            <p>${rescue ? 'Choose the goal first. Set the resulting tier, keeping lower-tier pips for the two goals in your notes.' : 'Follow the clock triggers for this chapter.'}</p>`}
        ${recap && seen.length ? `<p>${moments.filter((_,i)=>seen.includes(i)).map(escapeHtml).join(' · ')}</p>` : ''}
        <p role="status">${result ? endings[result] : 'First Limit wins. ' + routes}</p>
        <p>${confirmed ? 'Saved outcome · ' + escapeHtml(confirmed) + '. ' : ''}${recap?'Choose the final outcome below.':'Confirm or change the ending in Aftermath.'}</p>`;
    for (const btn of box.querySelectorAll('[data-shift]')) btn.onclick = () => {
        if (rescue) shiftRejection(state, Number(btn.dataset.shift));
        else shiftPressure(state, max, Number(btn.dataset.shift));
        innerSpaceClocks.active = true;
        syncClocks();
        box.querySelector('[data-shift="'+btn.dataset.shift+'"]:enabled')?.focus({preventScroll:true});
    };
    for (const input of box.querySelectorAll('[data-moment]')) input.onchange = () => {
        state.moments = Array.from(box.querySelectorAll('[data-moment]:checked'), item=>Number(item.dataset.moment));
        saveToLocalStorage();
    };
}

function checkInnerSpaceOutcome() {
    if(inArc()&&currentChapter===5){
        if(innerSpaceClocks.youAreEnough>=7 || innerSpaceClocks.proveYourWorth>=9)
            return '<p class="arc-action">Check the Fanatic intervention. Ejection does not settle the ending. Choose the result in Aftermath.</p>';
        return '';
    }
    const data = innerSpaceClocks.data;
    const result = resolution(data, innerSpaceClocks, currentScriptState);
    if (!result) return '';
    const title = data.ejection ? endings[result] : result === 'review' ? 'Review both limits with the MC' : labels[result] || 'Review the outcome';
    return `<div class="outcome ${result === 'redeemed' ? 'success' : 'failure'}">
        <strong>${title}</strong>
        <p>Confirm the outcome in Aftermath or adjust the clock.</p>
        <button onclick="resetInnerSpace()" class="outcome-btn">Reset clocks and reminders</button>
        </div>`;
}

// Load Inner Space data from chapter
function loadInnerSpaceData(chapter) {
    if(localChapter() && !chapter?.innerSpace?.counters){unloadInnerSpaceData();return;}
    if (chapter?.innerSpace) {
        innerSpaceClocks.data = chapter.innerSpace;
        innerSpaceClocks.data.title = chapter.innerSpace.title || `Inner Space: ${chapter.name}`;
        updateInnerSpaceDisplay();
    }
}

// Unload Inner Space data
function unloadInnerSpaceData() {
    // Keep the clock values but clear the data (so it shows placeholder)
    // This allows resuming if they return to Inner Space tab
    innerSpaceClocks.data = null;
    updateInnerSpaceDisplay();
}

window.resetInnerSpace = function() {
    currentScriptState.ejection = 0;
    currentScriptState.rejectionPip = false;
    delete currentScriptState.oldApartment;
    currentScriptState.moments = [];
    innerSpaceClocks.youAreEnough = 0;
    innerSpaceClocks.proveYourWorth = 0;
    syncClocks();
    showNotification("Inner Space clocks reset");
};

function updateInnerSpaceDisplay() {
    const container = document.getElementById('inner-space-container');
    if (container) {
        container.innerHTML = renderInnerSpaceClocks();
    }
}

// Initialize Inner Space display on load
function initInnerSpace() {
    updateInnerSpaceDisplay();
}

// ===================================
// EXPORT GLOBALS
// ===================================

// Roll notification functions
window.showRollNotification = showRollNotification;
window.renderDiceRolls = renderDiceRolls;
window.recentRolls = recentRolls;

// Player management
window.players = players;
window.renderPlayers = renderPlayers;
window.renderPlayerOverview = renderPlayerOverview;
window.saveToLocalStorage = saveToLocalStorage;

// Broadcast functions
window.broadcast = broadcast;
window.broadcastToPlayers = broadcastToPlayers;
window.broadcastTagsOnly = broadcastTagsOnly;

// Campaign management
window.exportCampaignProgress = exportCampaignProgress;
window.importCampaignProgress = importCampaignProgress;

// Downtime controls
window.toggleDowntime = toggleDowntime;
window.isDowntimeActive = isDowntimeActive;

// Notification
window.showNotification = showNotification;
window.showExportIndicator = showExportIndicator;

console.log('✅ MC Companion App loaded successfully');
console.log('   🎲 Roll notifications persist until dismissed');
console.log('   🌙 Downtime toggle: toggleDowntime()');
console.log('   📥 Campaign import: importCampaignProgress()');
console.log('   📤 Campaign export: exportCampaignProgress()');

// The matching Player site can also be hosted on another domain.
const playerLink = location.hostname==='127.0.0.1' && location.pathname.startsWith('/mc/')
    ? new URL('../player/creator.html?play=1', location.href).href
    : document.getElementById('copyCreator').dataset.playerUrl;
document.getElementById('copyCreator').onclick=async()=>{
    try {await navigator.clipboard.writeText(playerLink);showFeedback('Player link copied. Share the table code separately.','success');}
    catch {prompt('Copy the player link',playerLink);}
};

// The bundled scripts are shared by local MC workspaces. Progress is never shared across saves.
let arc=restoreArc({}), book=null, first=null;
const arcEl=id=>document.getElementById(id);
const inArc=()=>currentCampaignId===rootId;
const arcNode=(tag,text,cls)=>{
    const node=document.createElement(tag);
    if(text)node.textContent=text;
    if(cls)node.className=cls;
    return node;
};
function pageState(){
    const {active,youAreEnough,proveYourWorth}=innerSpaceClocks;
    const {enemies,...tracker}=encounterState;
    return copy({script:currentScriptState,checkpoints,counters,usedTags,encounterState:{...tracker,enemies:[],active:false},
        clocks:{active,youAreEnough,proveYourWorth},
        media:['environmentSelect','npcSelect','musicSelect'].map(id=>arcEl(id)?.value||'')});
}
function rememberPage(){
    if(!inArc()||!canOpen(arc,currentChapter)||(!book&&currentChapter!==1))return;
    rememberFight();
    arc.last=currentChapter;
    arc.pages[currentChapter]=pageState();
}
async function prepareArc(){
    first=campaigns[rootId];
    if(!first)return;
    try{
        book=await Promise.all(chapterFiles.map(async(filename,index)=>{
            const response=await fetch('./campaigns/'+filename,{cache:'no-cache'});
            if(!response.ok)throw Error(filename);
            const data=await response.json();
            if(data.chapters?.[0]?.number!==index+2||!data.continuity)throw Error(filename);
            return data;
        }));
    }catch(error){console.warn('Chapter library unavailable',error);}
    const chapters=arcEl('chapterSelect');
    chapters.onchange=()=>visitChapter(Number(chapters.value));
    const box=arcNode('section',null,'arc-tools');box.id='arcTools';
    box.hidden=true;arcEl('scriptTabs').before(box);
    renderBook();
}
function prepareLibrary(){
    const templates=first?[first,...(book||[])]:[];
    // Keep the bundled versions untouched so a local override can be removed.
    if(book)book=book.slice();
    mountChapters(templates,(record,remove,refresh)=>{
        const {target,id,data}=record;
        if(target){
            const item=remove?templates[target-1]:data;
            if(target===1)first=item;
            else book[target-2]=item;
        }else if(remove && published.has(id))campaigns[id]=published.get(id);
        else if(remove)delete campaigns[id];
        else campaigns[id]=data;
        if(refresh && (target?inArc():currentCampaignId===id)){
            const selections=['environmentSelect','npcSelect','musicSelect'].map(k=>arcEl(k).value);
            rememberPage();
            renderBook();
            loadCampaignScript(currentCampaignId,true);
            populateEnvironmentSelect(currentCampaignId);
            populateNpcSelect(currentCampaignId);
            populateMusicSelect(currentCampaignId);
            ['environmentSelect','npcSelect','musicSelect'].forEach((k,i)=>{
                const select=arcEl(k);
                select.value=selections[i];
                if(select.selectedIndex<0)select.selectedIndex=0;
            });
            updatePlayerTagsDisplay();
            preview();
        }
        populateCampaignSelect();
        arcEl('campaignSelect').value=currentCampaignId||'';
    },()=>currentCampaignId,published);
}
const localChapter=()=>currentCampaignId?.startsWith('chapter-');
function renderBook(){
    if(!first)return;
    const select=arcEl('chapterSelect'),box=arcEl('arcTools');
    if(!box)return;
    const number=localChapter()?campaigns[currentCampaignId]?.currentChapter||1:1;
    select.replaceChildren(new Option('Chapter '+number,String(number)));
    select.disabled=!!localChapter();
    box.hidden=!inArc();
    arcEl('arcSelect').disabled=inArc();
    box.replaceChildren();
    if(!inArc())return;
    const n=currentChapter;
    const ok=canOpen(arc,n)&&(book||n===1);
    if(ok)campaigns[rootId]=resolveCampaign(first,book,arc,n,currentScriptState.flags);
    else campaigns[rootId]={...first,chapters:[],storyTags:{},npcs:[],music:[],locations:[],checkpoints:[]};
    select.replaceChildren();
    [first,...(book||[])].forEach((c,i)=>{
        const opt=new Option((i+1)+' · '+c.name,String(i+1));
        opt.disabled=!canOpen(arc,i+1);
        select.add(opt);
    });
    select.value=n;
    const line=arcNode('div',null,'arc-line');
    line.append(arcNode('strong','The Fallen Icons · '+n+' / 5'));
    if(ok&&n>1){
        const l=route(arc,n).letter;
        if(l)line.append(arcNode('span','Opening '+l));
    }
    const next=arcNode('button',null,'arc-go');
    if(n<5&&book&&ok){
        next.textContent='Continue to Chapter '+(n+1);
        next.disabled=!arc.results[n];
        next.onclick=()=>visitChapter(n+1);
        line.append(next);
    }
    box.append(line);
    const notes=arcNode('details');notes.open=!book||!ok;
    const summary=icons.map((v,i)=>arc.results[i+1]?v+' · '+labels[arc.results[i+1]]:'').filter(Boolean).join('   /   ');
    notes.append(arcNode('summary',summary||'Chapter history & setup'));
    notes.append(arcNode('p',book?'Confirm each ending in Aftermath, then continue. The Chapter menu takes you back to earlier chapters. Export progress to back up your session.':'Some chapters could not load. Refresh to try again. Your previous results are kept.'));
    box.append(notes);
    if(!ok)box.append(arcNode('p',book?'Missing history. Open the last available chapter and confirm its outcome.':'Refresh to load this saved chapter.'));
}
function refreshArcMenus(){
    const values=['environmentSelect','npcSelect','musicSelect'].map(id=>arcEl(id).value);
    populateEnvironmentSelect(rootId);populateNpcSelect(rootId);populateMusicSelect(rootId);
    ['environmentSelect','npcSelect','musicSelect'].forEach((id,i)=>{
        const select=arcEl(id);select.value=values[i];if(select.selectedIndex<0)select.selectedIndex=0;
    });
    updatePlayerTagsDisplay();
    preview();
}
function visitChapter(n,enter=false){
    const select=arcEl('chapterSelect');
    if(!canOpen(arc,n)||(!book&&n!==1)){select.value=currentChapter;return;}
    if(!enter&&n===currentChapter)return;
    if(inArc()&&!enter){
        if(!saveToLocalStorage()){select.value=currentChapter;return;}
    }
    const saved=copy(arc.pages[n]||{});
    const chapterState={};
    for(const key of ['checkpoints','counters','encounterState','script','usedTags','clocks','media']){
        if(saved[key]!=null)chapterState[key]=saved[key];
    }
    const active=resolveCampaign(first,book,arc,n,saved.script?.flags);
    const fresh=active.checkpoints.map(c=>({description:c.description,completed:false,optional:!!c.optional,timestamp:Date.now()}));
    const prior=copy(captureSession());
    arc.last=n;
    const state={name:currentSession.name,players,activePlayerIndex,recentRolls,downtime:isDowntimeActive,
      campaign:{id:rootId,arc:currentArc,chapter:n},fallenIcons:arc,checkpoints:fresh,...chapterState};
    try {
        clearQueue();
        restoreSession(state);
        if(!saveToLocalStorage())restoreSession(prior);
    }catch(e){restoreSession(prior);throw e;}
    arcEl('scriptContent').scrollTop=0;
    arcEl('scriptPanel').scrollTop=0;
}
function selectEnding(outcome){
    const n=currentChapter;
    if(!valid(n,outcome)||!canOpen(arc,n))return;
    const previous=arc.results[n];
    if(previous&&previous!==outcome&&arc.pages[n+1]){
        if(!confirm('Change this ending? This resets later chapters in this session. A named copy of the previous path will be saved first.')){
            loadCampaignScript(rootId,true);return;
        }
        const old=copy(captureSession());
        old.name=(old.name||'Session')+' · prior path '+new Date().toISOString();
        savedSessions.push(old);
        if(!saveToLocalStorage(true)){savedSessions.pop();loadCampaignScript(rootId,true);return;}
        renderSessionList();
    }
    record(arc,n,outcome);
    currentScriptState.branchChoices.aftermath=outcome;
    currentScriptState.nextVariation=n===1?'ABC'[results.indexOf(outcome)]:null;
    rememberPage();renderBook();updatePlayerTagsDisplay();
    loadCampaignScript(rootId,true);
    if(saveToLocalStorage())showNotification(icons[n-1]+' · '+labels[outcome]+(n<5?' · Chapter '+(n+1)+' unlocked':' · Campaign complete'));
}
function arcContent(chapter,tab){
    if(!inArc()&&!localChapter())return;
    const n=currentChapter,container=arcEl('scriptContent');
    if(tab==='scaling'&&chapter.scalingAndPacing.content)container.append(arcNode('div',chapter.scalingAndPacing.content,'arc-copy'));
    if(tab==='innerSpace'||tab==='overview')container.querySelector('.script-text')?.classList.add('arc-copy');
    if(tab==='innerSpace'&&!chapter.innerSpace.counters)container.querySelector('.innerspace-counters')?.remove();
    if(tab==='aftermath'&&chapter.aftermath.notes)container.append(arcNode('div',chapter.aftermath.notes,'arc-copy'));
    {
        for(const section of container.querySelectorAll('.script-text,.arc-copy')){
            const lines=section.textContent.trim().split('\n');
            section.replaceChildren();
            for(const line of lines){
                const split=line.match(/^((?:Read to Players|[A-Z][A-Za-z ’'-]{1,35}):) (.+)/);
                if(split){
                    const bold=arcNode('strong',split[1]);bold.style.color='#ffdc70';
                    section.append(bold,' '+split[2]);
                }else if(line.length<90&&(/:$/.test(line)||/^(Environment|Location|Scene |If |[A-Z ]{5,}|The [A-Z])/.test(line)&&!/[.!?"]$/.test(line))){
                    section.append(arcNode('strong',line,'arc-section'));
                }else section.append(line);
                section.append('\n');
            }
        }
    }
    if(!inArc())return;
    if(tab==='aftermath'){
        container.querySelector('.arc-action')?.remove();
        const result=arc.results[n], choice=chapter.aftermath.outcomes.find(v=>v.condition===result);
        const line=arcNode('div',null,'arc-action');
        if(!choice)line.append(arcNode('p','Choose the ending that happened at your table. The clocks are guidance.'));
        else{
            line.append(arcNode('strong',icons[n-1]+' · '+labels[result]));
            if(choice.followUp){
                const read=arcNode('details');read.open=true;
                read.append(arcNode('summary',choice.followUpLabel||(n===5?'One month later':'One week later')),arcNode('div',choice.followUp,'arc-copy'));
                line.append(read);
            }
            if(n<5&&book){
                const next=arcNode('button','Open '+book[n-1].name,'arc-go');
                next.onclick=()=>visitChapter(n+1);line.append(next);
            }else if(!book)line.append(arcNode('p','Refresh to load the next chapter.'));
        }
        container.querySelector('.outcome-branches')?.after(line);
    }
    if(n<3)return;
    const {allies,foes,letter}=route(arc,n);
    const f=currentScriptState.flags??={};
    const pane=arcNode('details',null,'arc-notes');
    pane.open=!!currentScriptState.notesOpen;
    pane.ontoggle=()=>{if(pane.isConnected)currentScriptState.notesOpen=pane.open;};
    pane.append(arcNode('summary','MC chapter notes · '+['','','','Anchor tags and allies','Gala and warning','Investigation and support'][n]));
    const tick=(key,caption,initial=false)=>{
        const row=arcNode('label'),cb=arcNode('input');
        cb.type='checkbox';cb.checked=f[key]??initial;
        cb.onchange=()=>{
            f[key]=cb.checked;currentScriptState.notesOpen=true;
            const top=container.scrollTop;
            rememberPage();renderBook();refreshArcMenus();loadCampaignScript(rootId,true);saveToLocalStorage();
            container.scrollTop=top;
            container.querySelectorAll('.arc-notes input')[Number(cb.dataset.i)]?.focus({preventScroll:true});
        };
        cb.dataset.i=pane.querySelectorAll('input').length;row.append(cb,document.createTextNode(caption));pane.append(row);
    };
    if(n===3){
        const m=book[1].continuity,o=m.openings[letter];
        const {count,message,reverts}=preparation(o,letter,f);
        if('ACDG'.includes(letter))tick('shortcut','Party chose the speedrun');
        if('BCD'.includes(letter))tick('advisor','Leave the ally out of the fight');
        if(letter==='B'){tick('care','Cared for Danny');tick('proof','Sent proof to Pierce');}
        if(letter==='E'){
            tick('recruit0','Recruited Danny');tick('recruit1','Recruited Pierce');
            if(!f.recruit0)tick('check0','Checked in with Danny after Scene 3');
            if(!f.recruit1)tick('check1','Checked in with Pierce after Scene 3');
        }
        if(letter==='F')tick('callback','Called back and cared for Danny');
        if(letter==='G'){
            for(let i=1;i<=3;i++)tick('rescue'+i,'Rescue Danny · success '+i);
        }
        if(letter==='H')tick('absent','Persuaded Pierce to stay away');
        if(letter==='I'){
            tick('noDanny','Show cancelled · 100 more children');
            tick('noPierce','Research discredited · 100 more children');
        }
        if(o.anchorIds.length)pane.append(arcNode('p',count+' / '+o.anchorIds.length+' anchors · '+message));
        o.anchorIds.forEach(i=>tick('anchor'+i,(i<10?i+1:'ABCD'[i-10])+' · '+m.anchors[i]));
        if('ADG'.includes(letter)||letter==='E'&&f.recruit1)tick('reverted','Pierce reverted in play');
        if(reverts)tick('phase2','Pierce subdued · increase Rex’s limit by 2');
    }
    if(n===4){
        pane.append(arcNode('p','Mark only Icons still working with Victoria at the gala. Each adds 2 to her base limit.'));
        foes.forEach(i=>tick('gala'+i,icons[i]+' supports Victoria',true));
        tick('files','Executive files discovered');
        tick('warning','Party received the Fanatic warning');
        if(typeof f.warning!=='boolean'){
            const no=arcNode('button','Record missed warning','arc-go');
            no.onclick=()=>{f.warning=false;rememberPage();saveToLocalStorage();loadCampaignScript(rootId,true);};pane.append(no);
        }else pane.append(arcNode('p',f.warning?'Prepared for Chapter 5.':'Warning missed. Keep the transformation a surprise.'));
    }
    if(n===5){
        if(foes.length)tick('wave7','Use limit 7 for Wave 3 (default 6)');
        ['Media headquarters','Business holdings','Residences','Past contacts'].forEach((v,i)=>tick('lead'+i,v));
        tick('truth','True Fanatic uncovered after investigation');
        for(const i of allies)tick('used'+i,icons[i]+' support spent');
        if(allies.length===4)tick('united','United Rainbow spent');
    }
    container.prepend(pane);
}

function finishReader(chapter,tab,scene){
    const body=desk('scriptContent'), search=desk('scriptSearch'), row=search.parentElement;
    const memo=arcNode('section',null,'reader-notes');
    const field=arcNode('textarea');
    field.setAttribute('aria-label','Private notes for this tab');
    field.placeholder='What happened here? Saved in this MC session.';
    field.value=currentScriptState.memos?.[tab]||'';
    field.oninput=()=>{
        (currentScriptState.memos??={})[tab]=field.value;
        saveToLocalStorage();
    };
    memo.append(arcNode('h3','MC notes'),field);
    if(chapter.mcNotes)memo.append(arcNode('div',chapter.mcNotes,'arc-copy'));
    body.append(memo);
    const clean=t=>t.toLowerCase().replaceAll('’',"'");
    const awards=new Map((scene.tags||[]).map(t=>[clean(formatTagName(t)),t]));
    const statuses=new Map();
    for(const kind of ['helpful','harmful']){
        for(const status of (scene.encounter||scene).quickStatusEffects?.[kind]||[])statuses.set(clean(status),kind);
    }
    const names=[...awards.keys(),...statuses.keys()].filter(Boolean).sort((a,b)=>b.length-a.length);
    if(names.length){
        const pattern=new RegExp('(?<![\\w-])(?:'+names.map(s=>s.replace(/[.*+?^$()|{}[\]\\]/g,'\\$&')).join('|')+')(?![\\w])','gi');
        for(const area of body.querySelectorAll('.script-text,.arc-action .arc-copy')){
            const walker=document.createTreeWalker(area,NodeFilter.SHOW_TEXT),texts=[];
            while(walker.nextNode())texts.push(walker.currentNode);
            for(const node of texts){
                if(node.parentElement.closest('button,a,summary'))continue;
                const text=node.data,fragment=document.createDocumentFragment();
                let last=0;
                for(const match of clean(text).matchAll(pattern)){
                    const key=match[0],word=text.slice(match.index,match.index+key.length);
                    const b=statuses.has(key)?createQuickStatusButton(word,statuses.get(key)):createTagButton(awards.get(key),tab);
                    if(!statuses.has(key))b.dataset.award=b.textContent;
                    b.textContent=word;
                    fragment.append(text.slice(last,match.index),b);
                    last=match.index+word.length;
                }
                if(last){fragment.append(text.slice(last));node.replaceWith(fragment);}
            }
        }
    }
    const target=arcNode('select');target.id='scriptTarget';
    target.setAttribute('aria-label','Spotlight player');
    target.onchange=()=>setActivePlayer(target.value===''?-1:Number(target.value));
    const nav=arcNode('div',null,'reader-nav');
    const jump=(label,node)=>{
        if(!node)return;
        const b=arcNode('button',label);
        b.onclick=()=>{
            if(node.id==='encounter-container'&&desk('encounter-content').style.display==='none')desk('encounter-toggle').click();
            if(node.id==='mc-guide-container'&&desk('mc-guide-content').style.display==='none')desk('mc-guide-toggle').click();
            if(node.tagName==='DETAILS')node.open=true;
            body.scrollTop=node===body?0:body.scrollTop+node.getBoundingClientRect().top-body.getBoundingClientRect().top-8;
        };
        nav.append(b);
    };
    jump('Top',body);
    jump('Tags',desk('scene-tags-container'));
    jump('Guide',desk('mc-guide-container'));
    jump('Encounter',desk('encounter-container'));
    jump('Trackers',body.querySelector('.arc-notes'));
    jump('MC notes',memo);
    const find=arcNode('button','Find');
    let pos=0;
    search.value='';search.placeholder='Find in this tab';
    search.oninput=()=>{pos=0;find.textContent='Find';};
    search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();find.click();}};
    find.onclick=()=>{
        const needle=search.value.trim().toLowerCase();
        if(!needle)return search.focus();
        const walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT),hits=[];
        while(walker.nextNode()){
            const node=walker.currentNode;
            if(!node.parentElement.getClientRects().length)continue;
            const t=node.data.toLowerCase();
            for(let i=t.indexOf(needle);i!==-1;i=t.indexOf(needle,i+needle.length))hits.push([node,i]);
        }
        if(!hits.length){find.textContent='No hits';return;}
        pos%=hits.length;
        const [node,i]=hits[pos++],r=document.createRange();
        r.setStart(node,i);r.setEnd(node,i+needle.length);
        getSelection().removeAllRanges();getSelection().addRange(r);
        body.scrollTop+=r.getBoundingClientRect().top-body.getBoundingClientRect().top-40;
        find.textContent=pos+'/'+hits.length;
    };
    row.replaceChildren(target,search,find);
    desk('readerNav')?.remove();nav.id='readerNav';body.before(nav);
    syncSceneTags();
    body.scrollTop=0;desk('scriptPanel').scrollTop=0;
}

function correctionControl(player){
    const box=arcNode('section',null,'correction-box');
    box.id='correctionBox';
    const uid=player.sessionId,hero=player.characterId,item=player.correction;
    const prior=prompts['undo_'+uid];
    const status=arcNode('p',item?'Latest change · '+item.label:'No earlier change available for this sheet.');
    status.setAttribute('role','status');
    const undo=arcNode('button','Undo last change','table-btn');
    undo.disabled=!item||prior?.state==='issued';
    undo.onclick=async()=>{
        if(!confirm('Undo for '+playerLabel(player)+'?\n\n'+item.label+'\n\nThis restores the previous sheet values. Roll history stays visible.'))return;
        undo.disabled=true;
        try{
            await broadcast({tagsOnly:true,['prompts/undo_'+uid]:{
                uid,characterId:hero,id:crypto.randomUUID(),key:item.key,state:'issued'
            }});
        }catch(error){undo.disabled=false;showFeedback(error.message,'warning');}
    };
    box.append(status,undo);
    if(prior?.characterId===hero){
        const text={issued:'Waiting for player sync',applied:'Undone',stale:'Sheet changed · review again'}[prior.state];
        box.append(arcNode('p',text+' · '+prior.label));
    }
    return box;
}

import {navigatorFor} from './shared/jump.js';
navigatorFor(true);

// The reader, spotlight bar and floating dock all launch the same dashboard.
import {setupDashboard} from './dashboard.js';
let refreshDashboard;
function bindDashboard(){
    refreshDashboard=setupDashboard({
        state:()=>({players,selected:getSelectedPlayer(),prompts,replies,round:breaks.current(),table:activeTable}),
        label:playerLabel,seatLabel,available,moveName:id=>CORE_MOVES_REFERENCE[id]?.name||'Move',
        spotlight:setActivePlayer,award:window.addTag,
        request:(p,kind)=>{
            const move=desk('requestMove'),target=desk('moveTarget');
            if(!liveSeats().includes(p))return;
            target.value=p.sessionId;
            if(kind==='resist'){
                move.value='resist';
                desk('incomingStatus').value=desk('resistReason').value='';
                desk('incomingTier').value='2';
                desk('resistPower').value='0';desk('reflexDrive').checked=false;
            }else if(move.value==='resist')move.value='strike-a-pose';
            desk('moveFeedback').textContent='';
            renderRequests();openMoveDialog();
            (kind==='resist'?desk('incomingStatus'):move).focus();
        },
        review:id=>{
            openMoveDialog();
            const row=Array.from(desk('moveQueue').children).find(el=>el.dataset.requestId===id);
            if(row){row.scrollIntoView({block:'center'});row.querySelector('button')?.focus({preventScroll:true});}
        },
        burn:p=>costButton(p).click(),
        undo:p=>{if(p===getSelectedPlayer())desk('correctionBox')?.querySelector('button')?.click();},
        weakness:(uid,hero)=>{
            const p=seatFor({uid,characterId:hero});
            if(p?.weaknessRequest)weaknessPanel(p,playerLabel(p),prompts).querySelector('button')?.click();
        },
        downtime:breaks.show
    });
}
