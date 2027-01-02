window.bus = { data: {}, paths: [], reads: [], listeners: new Set(), sequence: 0, online: true };
window.errors = [];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const checks = [];
function check(condition, label) {
    if (!condition) throw Error(label);
    checks.push(label);
}
async function client(app, uid) {
    const frame = document.createElement('iframe');
    frame.width = app === 'mc' ? 1300 : 390;
    frame.height = 800;
    frame.src = '/' + app + '/index.html?uid=' + uid;
    const loaded = new Promise(resolve => frame.onload = resolve);
    document.body.appendChild(frame);
    await loaded;
    const w = frame.contentWindow;
    const el = selector => w.document.querySelector(selector);
    for (let i = 0; i < 60; i++) {
        if (w.currentUserId && (app === 'mc' ? el('#arcTools') && el('#campaignSelect').options.length > 1 : w.characterData)) break;
        await wait(40);
    }
    if (errors.length || !w.currentUserId) throw Error('Loading ' + app + ': ' + errors.join(', '));
    const edit = (selector, value, type = 'input') => {
        const element = el(selector);
        element.value = value;
        element.dispatchEvent(new w.Event(type, { bubbles: true }));
    };
    const click = selector => el(selector).click();
    async function upload(text) {
        const data = new w.DataTransfer();
        data.items.add(new w.File([text], 'hero.json', { type: 'application/json' }));
        el('#characterUpload').files = data.files;
        const count = w.alerts.length;
        el('#characterUpload').dispatchEvent(new w.Event('change'));
        for (let i = 0; i < 40 && w.alerts.length === count; i++) await wait(10);
    }
    return { w, el, edit, click, upload, close: () => frame.remove() };
}
function code(c) {
    return c.el('#tableCode').textContent.replace(/-/g, '');
}
async function host(c) {
    c.click('#createTable');
    await wait(35);
    if (!code(c)) throw Error('Create failed. ' + c.el('#tableMessage').textContent);
    return code(c);
}
async function join(c, key) {
    c.edit('#tableInput', key);
    c.click('#joinTable');
    await wait(35);
}
async function run() {
    const mc = await client('mc', 'director');
    const a = await client('player', 'uid-one');
    const b = await client('player', 'uid-two');
    check(!code(mc) && !code(a) && !bus.paths.length && bus.reads.every(p => p === '.info/connected' || p === '.info/serverTimeOffset'),
        'Opening either app stays local and never reads a shared table');
    const room = await host(mc);
    await join(a, room.toLowerCase());
    await join(b, mc.el('#tableCode').textContent);
    check(room.length === 16 && code(a) === room && code(b) === room,
        'Players can join using lowercase or a formatted invite');
    const loseRead = (uid, path) => {
        for (const listener of [...bus.listeners]) listener.cancelRead(uid, 'tables/' + room + '/' + path);
    };
    const liveListenerCount = bus.listeners.size;
    loseRead('uid-one', 'desk/to/uid-one');
    loseRead('director', 'requests');
    await wait(260);
    await mc.w.broadcast({location:{name:'Test stage'}});
    check(a.el('#sceneInfo').textContent === 'Test stage' && a.el('#syncBadge').textContent === 'MC sync failed' &&
        !a.el('#retrySync').hidden && b.el('#retrySync').hidden && b.el('#syncBadge').textContent === 'Live sync',
        'A working scene cannot mask a failed private feed or affect another player');
    check(!mc.el('#retrySync').hidden && mc.el('#connBadge').textContent === 'Sync error',
        'The MC sees a cancelled downtime request feed');
    const beforeRetry = bus.reads.length;
    a.w.queueSnapshots = [];
    a.click('#retrySync');
    mc.click('#retrySync');
    check(a.el('#syncBadge').textContent === 'Syncing…' && a.el('#retrySync').hidden,
        'Retry waits for the missing snapshot before showing Live sync');
    const deliver = a.w.queueSnapshots;
    a.w.queueSnapshots = null;
    deliver.forEach(send => send());
    check(a.el('#syncBadge').textContent === 'Live sync' && mc.el('#connBadge').textContent === 'Live sync' &&
        bus.listeners.size === liveListenerCount && bus.reads.length === beforeRetry + 2 && code(a) === room,
        'Only the two failed feeds restart and the same table stays open');
    check(!!mc.el('#campaignSelect').options[2], 'Both bundled campaigns load');
    const name = "Écho / A.B #1";
    a.edit('#characterName', name);
    a.edit('#characterPronouns', 'xe/xem');
    a.edit('#houseName', 'The Last Trains');
    a.edit('#houseAttack', 'Doors closing!');
    a.edit('#themeHex', '#3865AF', 'change');
    a.edit('#theme0 .theme-type-selector', 'anchor', 'change');
    a.edit('#theme1 .theme-category', 'Transit oracle');
    a.edit('#theme1 .theme-name-input', 'Between stations');
    a.edit('#theme1 .runway-quote-input', 'Everyone gets home.');
    a.edit('#theme1 .tag-input', "Mind the gap");
    a.edit('#theme1 .weakness-input', 'Missed connection');
    a.click('#useHouseAttack');
    a.click('#useHouseAttack');
    check(a.w.characterData.themes[1].powerTags[3] === 'Doors closing!' &&
        a.w.characterData.themes[1].unlockedTags === 4, 'The Signature attack occupies one slot without duplicates');
    for (let i = 0; i < 3; i++) a.click('#theme1 .add-power-tag');
    const extraSlot = a.w.document.querySelectorAll('#theme1 .tag-input')[6];
    extraSlot.value = 'Seven league boots';
    extraSlot.dispatchEvent(new a.w.Event('input'));
    check(a.w.characterData.themes[1].powerTags[6] === 'Seven league boots',
        'A player can invent a seventh ability without editing JSON');
    a.edit('#sheetNotes', 'Only on the sheet');
    a.click('#exportBtn');
    const json = await a.w.exported.text();
    const saved = JSON.parse(json);
    check(saved.signatureThemeIndex === 1 && saved.themeColor === '#3865AF', 'A new custom sheet can change Signature and hex colour');
    a.click('#saveDevice');
    a.click('#newCharacterBtn');
    check(!a.w.characterData.name && a.w.characterData.characterId !== saved.characterId, 'New starts a fresh sheet');
    a.edit('#characterName', name);
    a.click('#saveDevice');
    check(a.el('#deviceSheets').options.length === 2, 'Same-name sheets can be saved independently on one device');
    a.edit('#deviceSheets', saved.characterId, 'change');
    a.click('#openDevice');
    check(a.w.characterData.characterId === saved.characterId && a.w.characterData.themes[1].name === 'Between stations',
        'The correct saved character reopens from local storage');
    await a.upload(json);
    check(a.el('#theme1 .tag-input').value === 'Mind the gap' && a.w.characterData.pronouns === 'xe/xem' &&
        a.el('#houseNameDisplay').textContent === 'The Last Trains' &&
        a.w.document.querySelectorAll('#theme1 .tag-input')[6].value === 'Seven league boots' && a.el('#theme1 .theme-category').value === 'Transit oracle',
        'Custom sheet survives export and reimport');
    a.edit('#theme1 .tag-input', 'Never leave anyone behind');
    await a.upload('{"name":"Broken","themes":[]}');
    check(a.w.characterData.themes[1].powerTags[0] === 'Never leave anyone behind', 'Invalid upload preserves the active edit');
    check(a.el('#characterUpload').value === '' && !a.el('#importStatus').hidden &&
        a.el('#importStatus').textContent.includes('four themes'), 'Import failure stays visible and allows a retry');
    a.click('#pasteCharacter');
    a.edit('#pasteText', '{');
    a.click('#pasteDialog button[type="submit"]');
    check(a.el('#pasteDialog').open && !a.el('#pasteError').hidden &&
        a.w.characterData.themes[1].powerTags[0] === 'Never leave anyone behind', 'Bad pasted JSON preserves the active hero');
    a.edit('#pasteText', json);
    a.click('#pasteDialog button[type="submit"]');
    check(!a.el('#pasteDialog').open && a.w.characterData.characterId === saved.characterId &&
        a.el('#theme1 .tag-input').value === 'Mind the gap', 'Pasted JSON loads the same character as a file');
    a.edit('#theme1 .tag-input', 'Never leave anyone behind');
    a.click('#sendToMcBtn');
    b.edit('#characterName', name);
    b.click('#sendToMcBtn');
    await wait(30);
    mc.click('#playerOverviewBtn');
    check(mc.w.players.length === 2 && mc.el('#playerOverviewContent').textContent.includes('Between stations') &&
        !('notes' in bus.data.tables[room].playerCharacters['uid-one']), 'Same-name players retain separate identities and private notes');
    mc.click('#closePlayerOverviewBtn');
    a.click('#juiceUp');
    a.click('#spendJuiceBtn');
    a.edit('#newStatusName', 'Ready');
    a.edit('#statusTier', '1');
    a.click('#createStatusBtn');
    a.click('#closeJuiceModalBtn');
    a.click('#sendToMcBtn');
    await wait(25);
    mc.edit('#campaignSelect', mc.el('#campaignSelect').options[2].value, 'change');
    for (const field of ['environmentSelect','musicSelect','npcSelect']) mc.el('#' + field).selectedIndex = 1;
    await mc.w.broadcastToPlayers();
    await wait(35);
    check(a.el('#sceneInfo').textContent.includes('Café Greenwich') && a.w.plays === 1, 'Player-created status does not block a scene');
    check(!a.el('#showScene').hidden && !a.el('#sceneAlert').hidden, 'Player receives broadcast toast and View scene trigger');
    a.click('#showScene');
    check(a.el('#stageView').open && a.el('#stageTitle').textContent.includes('Café Greenwich'), 'View scene opens full stage modal');
    a.click('#closeStage');
    const cueBeforeSceneOnly = bus.data.tables[room].mcBroadcast.music.id;
    mc.el('#environmentSelect').selectedIndex = 2;
    mc.click('#sendScene');
    await wait(35);
    check(bus.data.tables[room].mcBroadcast.music.id === cueBeforeSceneOnly && a.w.plays === 1 &&
        a.el('#sceneInfo').textContent.includes('Theater District'),
        'Send scene only updates location without restarting or stopping table music');
    mc.click('#pauseMusicBtn');
    await wait(35);
    check(bus.data.tables[room].mcBroadcast.music.isPlaying === false && a.el('#musicInfo').textContent.includes('Paused by MC'),
        'MC Pause updates table music state for players');
    mc.click('#playMusicBtn');
    await wait(35);
    check(bus.data.tables[room].mcBroadcast.music.isPlaying === true && a.w.plays === 2,
        'MC Resume restarts playback from the paused cue');
    mc.el('#environmentSelect').selectedIndex = 1;
    mc.click('#sendScene');
    await wait(35);
    mc.click('#spotlightPlayers .player-btn');
    check(mc.el('#playerTagsContainer').textContent.includes("Jester") &&
        !mc.el('#playerTagsContainer').textContent.includes('Jade Exchange Flyer'),
        'Quick-award story tags stay scoped to the selected campaign');
    mc.click('#spotlightPlayers .player-btn');
    const dock = mc.el('#spotlightDock');
    // Browser frames and resize notifications may be throttled in inactive tabs.
    const waitForLayout = async ready => {
        for (let i = 0; i < 100 && !ready(); i++) await wait(20);
    };
    mc.w.scrollTo(0, 900);
    await waitForLayout(() => !dock.hidden);
    check(!dock.hidden && dock.getBoundingClientRect().bottom <= mc.w.innerHeight &&
        mc.el('.spotlight-bar').getBoundingClientRect().bottom < 0,
        'Quick controls stay in view after the original spotlight has scrolled away');
    mc.edit('#spotlightPicker', '1', 'change');
    await wait(30);
    check(b.el('#playerSpotlight').textContent.includes('(you)') && !a.el('#playerSpotlight').textContent.includes('(you)') &&
        mc.el('#spotlightPlayers .player-btn.active').getAttribute('aria-pressed') === 'true' &&
        !mc.el('#moveTarget').value && mc.el('#moveTarget').selectedOptions[0].text.includes('-two'),
        'The floating picker, normal bar, player displays and default recipient agree');
    const position = mc.w.scrollY;
    mc.click('#dockMove');
    mc.edit('#requestMove', 'get-a-clue', 'change');
    mc.edit('#moveTarget', 'uid-one', 'change');
    mc.edit('#moveContext', 'Why is the guard stalling?');
    check(mc.el('#moveDialog').open && mc.el('#moveDialog #moveHint').textContent.includes('guard') &&
        mc.el('#requestHelp').textContent.includes('-one') && !mc.el('#moveQueue article'),
        'Choosing a different player shows an example and recipient without sending a request');
    mc.click('#backToTable');
    await waitForLayout(() => mc.el('#moveSlot #moveDesk'));
    check(mc.el('#moveSlot #moveDesk') && mc.w.document.querySelectorAll('#moveDesk').length === 1 &&
        mc.w.scrollY === position && mc.el('#moveContext').value.includes('stalling'),
        'Back to table keeps the reading position and draft in one shared form');
    mc.click('#spotlightDock [data-clear-spotlight]');
    await wait(35);
    check(!b.el('#playerSpotlight').textContent && !a.el('#playerSpotlight').textContent &&
        !mc.el('#spotlightPicker').value && mc.el('#moveTarget').value === 'uid-one' && !mc.w.recentRolls.length,
        'Clear ends the spotlight without rolling or changing a specific request target');
    mc.edit('#moveTarget', '', 'change');
    mc.edit('#requestMove', 'resist', 'change');
    mc.edit('#moveContext', '');
    mc.w.scrollTo(0, 0);
    await waitForLayout(() => dock.hidden);
    check(dock.hidden, 'The dock gets out of the way when the main controls are visible');
    mc.w.frameElement.width = 390;
    mc.click('#toggleScriptBtn');
    await waitForLayout(() => !dock.hidden && mc.w.innerWidth === 390);
    const content = mc.el('#scriptPanel .panel-content');
    content.scrollTop = 155;
    const line = content.scrollTop;
    mc.edit('#spotlightPicker', '0', 'change');
    await wait(55);
    check(!dock.hidden && dock.getBoundingClientRect().right <= mc.w.innerWidth && line > 0 &&
        content.scrollTop === line && !mc.el('#scriptPanel').classList.contains('hidden'),
        'Spotlighting someone keeps the script open at the same line on a narrow screen');
    [...mc.w.document.querySelectorAll('#scriptTabs .tab-btn')].find(tab => tab.textContent === 'Scene 3').click();
    check(content.textContent.includes('Sarah') && content.textContent.includes('Entry 3') &&
        !mc.el('#enemySelect') && !mc.el('#scriptPanel .quick-status-btn.harmful'),
        'The cellar investigation has journal clues and no active combat');
    [...mc.w.document.querySelectorAll('#scriptTabs .tab-btn')].find(tab => tab.textContent === 'Scene 4').click();
    const hazard = mc.el('#scriptPanel .quick-status-btn.harmful');
    content.scrollTop = 270;
    const scenePosition = content.scrollTop;
    hazard.click();
    check(mc.el('#moveDialog').open && mc.el('#requestMove').value === 'resist' &&
        mc.el('#moveTarget').value === 'uid-one' && mc.el('#incomingStatus').value &&
        mc.el('#incomingTier').value === hazard.textContent.slice(-1) && !mc.el('#moveQueue article'),
        'A harmful shortcut opens a prefilled Resist over the script without rolling');
    mc.click('#backToTable');
    await waitForLayout(() => mc.el('#moveSlot #moveDesk'));
    check(content.scrollTop === scenePosition && !mc.w.recentRolls.length,
        'Closing the shortcut preserves the place in the scene without applying the effect');
    mc.click('#closeScriptBtn');
    mc.w.frameElement.width = 1300;
    mc.click('#spotlightPlayers .player-btn');
    mc.w.addTag('status', 'Shaken (-2 Ongoing)');
    mc.click('#downtimeBtn');await wait(60);
    mc.el('dialog[open]')?.close();
    check(a.w.characterData.currentStatuses.length === 2 && !b.w.characterData.currentStatuses.length &&
        a.el('#playerSpotlight').textContent.includes('(you)') && !b.el('#playerSpotlight').textContent.includes('(you)'),
        'Targeting uses the right player and preserves local tags');
    const late = await client('player', 'newcomer');
    late.edit('#characterName','New arrival');
    await join(late, room);
    await wait(35);
    check(late.el('#sceneInfo').textContent === a.el('#sceneInfo').textContent &&
        late.el('#spotlightInfo').textContent.includes('Mama Jay') && late.w.characterData.downtimeUnlocked &&
        late.el('#playerSpotlight').textContent.includes(name) && a.w.plays === 2 && late.w.plays === 1,
        'Late join restores scene, NPC, spotlight, music and downtime without restarting audio');
    late.click('#leaveTable');await wait(40);late.close();
    a.click('#sendToMcBtn');
    await wait(20);
    check(mc.w.players[0].playerTags.status.length === 1 && mc.w.players[0].tags.status.length === 1,
        'Repeated snapshots do not duplicate or echo statuses');
    mc.w.removeTagAt('status', 0);await wait(35);
    check(a.w.characterData.currentStatuses.length === 1, 'Clearing empty MC tags leaves a player tag intact');
    a.w.Math.random = () => 0.4;
    a.click('[data-move="resist"]');
    a.click('#rollBtn');
    await wait(300);
    a.w.Math.random = () => 0.6;
    a.click('#rollBtn');
    a.click('[data-move="slay"]');
    a.click('#burnForGuaranteedHitBtn');
    await wait(600);
    check(!a.el('#slayUpgradesModal').classList.contains('hidden'), 'A burnt tag opens the Slay upgrade picker');
    check(mc.w.players[0].rolls.map(r => r.total).join(',') === '6,8,7' && mc.w.recentRolls.length === 3,
        'Two quick rolls and a guaranteed hit arrive once in both logs');
    check(!bus.paths.some(path => path.startsWith('users/')), 'Cloud off still allows MC sharing');
    mc.close();
    await wait(60);
    const reopened = await client('mc','director');
    for (let i=0; i<100 && code(reopened)!==room; i++) await wait(25);
    check(code(reopened) === room, 'An MC reload resumes the same open table in this tab');
    check(reopened.el('#downtimeBtn').classList.contains('active'), 'MC reload retains downtime');
    check(reopened.w.recentRolls.length === 3 && !reopened.el('.roll-notification'), 'An MC reload does not replay old prompts');
    const tab = (c, name) => [...c.w.document.querySelectorAll('#scriptTabs .tab-btn')]
        .find(button => button.textContent === name).click();
    tab(reopened, 'Scene 5 · Inner Space');
    reopened.w.activateInnerSpace();
    reopened.w.adjustClock('youAreEnough', 3);
    check(reopened.el('.clock-total').textContent === '3 / 6' &&
        reopened.w.document.querySelectorAll('.counter-bubble.filled').length === 3,
        'The MC panel and script agree at 3 of 6');
    const ticks = reopened.w.document.querySelectorAll('.counter-bubble[data-counter="proveYourWorth"]');
    ticks[4].click();
    check(ticks.length === 5 && reopened.el('.outcome strong').textContent.includes('Partial · Danny'),
        'The opposing clock at 5 offers partial success');
    tab(reopened, 'Aftermath');
    reopened.click('[name="aftermath-outcome"][value="partial"]');
    reopened.w.saveCurrentSession();
    reopened.w.toggleCheckpoint(0);
    reopened.w.resetInnerSpace();
    reopened.w.loadSession(0);
    reopened.click('#exportCampaignBtn');
    const progress = JSON.parse(await reopened.w.exported.text());
    check(progress.clocks.youAreEnough === 3 && progress.clocks.proveYourWorth === 5 &&
        !progress.checkpoints[0].completed && progress.script.nextVariation === 'B' &&
        reopened.el('[value="partial"]').checked, 'Saving a session freezes clocks, checklist and the chosen next opening');
    reopened.edit('#campaignSelect', reopened.el('#campaignSelect').options[1].value, 'change');
    tab(reopened, 'Inner Space');
    reopened.w.activateInnerSpace();
    check(reopened.el('.clock-total').textContent === '0 / 7' &&
        reopened.w.document.querySelectorAll('.counter-bubble').length === 13,
        'Changing campaigns resets clocks to the new limits');
    b.w.deny = true;
    b.click('#sendToMcBtn');
    await wait(25);
    check(b.w.document.body.lastElementChild.textContent.includes('Could not send'),
        'A rejected sheet write never reports success');
    b.w.deny = false;
    a.el('#slayUpgradesModal').close();
    a.click('#cloudSyncToggle');
    a.edit('#houseName', 'The Night Line');
    await wait(1120);
    check(bus.paths.some(path => path.startsWith('users/uid-one/characters/') &&
        path.endsWith('Écho %2F A%2EB %231')), 'A custom name has a safe cloud key when saving is enabled');
    a.click('#cloudSyncToggle');
    check(a.el('#disableCloudSave').checked, 'Cloud controls stay in agreement');
    a.click('#newCharacterBtn');
    a.edit('#characterName', 'Second sheet');
    a.click('#sendToMcBtn');
    await wait(20);
    check(reopened.w.players[0].rolls.length === 0 && !a.w.characterData.currentStatuses.length,
        'Switching a sheet does not pass along the old character’s tags or rolls');
    const files = ['characters/gertrude-benson-v3-OPTIMIZED.json', 'characters/luxy-charms-character.json',
        'characters/gertrude-benson-character.json', 'characters/luxy-charms-character - Copy.json', 'blank-character-v2.json'];
    for (const file of files) {
        await a.upload(await (await fetch('/player/' + file)).text());
        check(a.w.alerts[a.w.alerts.length - 1].includes('successfully') &&
            a.w.characterData.themes.length === 4 && a.w.characterData.clues === 0, 'Imports ' + file);
    }
    a.edit('#characterName', 'Blank to custom');
    a.edit('#theme0 .tag-input', 'Find the hidden door');
    a.click('#theme0 .tag-input');
    a.click('[data-move="get-a-clue"]');
    a.w.Math.random = () => 0.8;
    a.click('#rollBtn');
    await wait(550);
    check(a.w.characterData.clues === 1 && a.el('#getAClueCluesRemaining').textContent === '1',
        'A new power tag earns a numeric Clue on a blank import');
    a.click('#exportBtn');
    const withClue = await a.w.exported.text();
    await a.upload(withClue);
    check(a.w.characterData.clues === 1 && a.el('#theme0 .tag-input').value === 'Find the hidden door',
        'Earned Clues and custom tag edits survive a second round trip');
    a.click('#openNotebook');
    a.edit('#clueQuestionInput', 'What did the guard hide?');
    a.w.askClueQuestion();
    a.edit('#clueQuestionsList textarea', 'A pass under the mat');
    a.w.closeGetAClueModal();
    a.click('#openNotebook');
    check(a.w.characterData.clues === 0 && !a.w.characterData.storyTags.length &&
        a.el('#clueQuestionsList textarea').value === 'A pass under the mat',
        'Closing and reopening the notebook retains the answer, charges one Clue and grants no free tag');
    a.edit('#clueQuestionInput', 'Again?');
    a.w.askClueQuestion();
    check(a.w.characterData.clueJournal.length === 1 && a.w.characterData.clues === 0, 'Clues cannot be overspent');
    a.w.closeGetAClueModal();
    a.click('#exportBtn');
    const journalSheet = await a.w.exported.text();
    a.click('#newCharacterBtn');
    check(!a.w.characterData.clueJournal.length, 'A new character starts with no private notes');
    await a.upload(journalSheet);
    a.click('#sendToMcBtn');
    await wait(35);
    check(a.w.characterData.clueJournal[0].answer === 'A pass under the mat' &&
        !JSON.stringify(bus.data.tables[room].playerCharacters).includes('pass under the mat'),
        'Notebook entries survive JSON import and stay out of shared player summaries');
    const extended = JSON.parse(withClue);
    extended.themes[0].powerTags.push('第七の扉');
    extended.themes[0].unlockedTags = 7;
    extended.extra = { motto: 'Imagine a new world' };
    await a.upload(JSON.stringify(extended));
    const seventh = a.w.document.querySelectorAll('#theme0 .tag-input')[6];
    check(seventh.value === '第七の扉' && !seventh.disabled && a.w.characterData.extra.motto,
        'A custom seventh tag and unknown character fields survive import');
    seventh.click();
    a.click('[data-move="talk-it-out"]');
    a.click('#rollBtn');
    await wait(550);
    check(a.el('#talkItOutPower').textContent === '1' && a.el('#talkItOutComplications').style.display === 'none' &&
        reopened.el('#diceRollsContainer').textContent.includes('第七の扉'),
        'Talk It Out displays numeric Power on a clean hit and the MC sees the custom tag');
    a.w.Math.random = () => 0.6;
    a.click('#rollBtn');
    await wait(550);
    check(a.el('#talkItOutComplications').style.display === 'block', 'A partial Talk It Out correctly offers complications');
    a.click('#newCharacterBtn');
    a.edit('#characterName', 'Move tester');
    a.edit('#theme0 .weakness-input', 'Homesick');
    a.click('#theme0 .weakness-input');
    a.click('[data-move="resist"]');
    a.w.Math.random = () => 0.99;
    a.click('#rollBtn');
    await wait(45);
    check(a.el('#rollBtn').disabled && reopened.el('#weak-inbox button'), 'A weakness waits for the MC');
    reopened.click('#weak-inbox button');
    reopened.click('dialog[aria-label="Weakness ruling"] .gold');
    await wait(60);
    a.click('#rollBtn');
    check(a.w.characterData.themes[0].growth === 1 && a.w.characterData.lastRoll.total === 11,
        'A weakness earns Growth on a successful roll');
    a.click('#resetBtn');
    a.w.characterData.currentStatuses = [
        {name:'Uneasy',modifier:-2,isOngoing:true}, {name:'Dizzy',modifier:-1,isOngoing:true},
        {name:'Focused',modifier:3,isOngoing:true}, {name:'Calm',modifier:1,isOngoing:true},
        {name:'Waiting',modifier:5,tier:5,positive:true,isTemporary:true,clicked:false}
    ];
    a.click('[data-move="resist"]');
    a.click('#rollBtn');
    check(a.w.characterData.lastRoll.power === 1, 'Only strongest help and hindrance count, unselected temporary statuses stay out');
    a.w.characterData.currentStatuses = [];
    a.click('#resetBtn');
    a.click('#juiceUp');
    a.click('#juiceHouseRule');
    a.click('#boostWithJuice');
    a.click('[data-move="resist"]');
    a.click('#rollBtn');
    const first = a.w.characterData.lastRoll;
    a.click('#rollBtn');
    check(first.juiceSpent === 1 && first.power === 1 && a.w.characterData.lastRoll.power === 0,
        'Spent Juice affects just the next regular roll');
    check(first.juiceGained === 3, 'The optional house rule still awards three on a regular success');
    a.click('#juiceHouseRule');
    const before = a.w.document.querySelectorAll('.move-icon');
    let count = 0;
    for (const move of before) {
        for (const [die, result] of [[3,'miss'],[4,'partial'],[5,'success']]) {
            a.w.Math.random = () => (die - 0.5) / 6;
            move.click();
            a.click('#rollBtn');
            const row = a.w.characterData.lastRoll;
            if (row.move !== 'strike-a-pose' && row.juiceGained !== 0) throw Error('Unexpected Juice on ' + row.move);
            if (row.total === die * 2 && row.result === result && row.move === move.dataset.move) count++;
        }
    }
    await wait(600);
    check(count === 21, 'All seven core moves resolve at 6, 8 and 10');
    check(a.w.characterData.clues === 2, 'Two Get a Clue hits at Power zero each award one question, a miss awards none');
    check(reopened.w.recentRolls.length === 10 && reopened.w.players[0].rolls.length === 10,
        'Both MC histories stay bounded after a burst of rolls');
    await separateTables(reopened, room, a, b);
    await testJuice();
    check(errors.length === 0, 'No uncaught application errors');
}
async function testJuice() {
    const p = await client('player', 'pose');
    const sheet = p.w.characterData;
    p.w.Math.random = () => .8;
    p.edit('#theme0 .weakness-input', 'Lost');
    p.click('#theme0 .weakness-input');
    p.click('[data-move="get-a-clue"]');
    p.click('#rollBtn');
    check(sheet.lastRoll.power === -1 && sheet.lastRoll.total === 9 && sheet.clues === 1,
        'A hit at negative Power still earns one question');
    p.click('#newCharacterBtn');
    const hit = async (die, options = []) => {
        p.click('[data-move="strike-a-pose"]');
        for (const option of options) p.click('#' + option);
        p.w.Math.random = () => (die - .5) / 6;
        p.click('#rollBtn');
        await wait(550);
    };
    const tag = () => { p.edit('#newStoryTagName', 'Spotlight'); p.click('#createStoryTagBtn'); };
    const finish = () => p.click('#closeJuiceModalBtn');
    await hit(3);
    check(!sheet.juice && !p.el('#juiceSpendingModal').open, 'A missed Strike a Pose gives no Juice or spending dialog');
    await hit(4);
    check(sheet.juice === 1 && p.el('#specialUpgrades').hidden, 'Zero Power at 7–9 still earns one Juice without upgrades');
    tag();
    finish();
    p.click('#storyTagList button');
    check(p.el('#totalPower').value === '1', 'A helpful story tag contributes one Power');
    p.click('#resetBtn');
    check(p.el('#totalPower').value === '0' && sheet.storyTags.length === 1, 'Reset deselects a tag without consuming it');
    p.click('#storyTagList button:last-child');
    await hit(4);
    check(sheet.lastRoll.total === 7 && sheet.juice === 1 && !sheet.storyTags.length,
        'An impeding temporary story tag applies −1 once and a negative-Power hit earns one Juice');
    finish();
    await hit(5);
    check(sheet.juice === 3 && p.el('#modalJuiceCount').textContent === '2' && !p.el('#specialUpgrades').hidden,
        'A 10+ earns two Juice without borrowing the previous balance');
    const labels = [...p.w.document.querySelectorAll('#specialUpgrades .juice-choice')];
    check(labels.length === 3 && labels.every(l => l.clientWidth > 180 && l.clientHeight >= 44 &&
        l.scrollWidth <= l.clientWidth && l.scrollHeight <= l.clientHeight), 'All three upgrade labels wrap at phone width');
    tag();
    p.click('#prolongEffect');
    p.click('#scaleUpEffect');
    finish();
    check(p.el('#closeJuiceModalBtn').disabled && !sheet.storyTags.length && sheet.juice === 3,
        'An over-budget preview cannot spend Juice or change the sheet');
    p.click('#scaleUpEffect');
    p.click('#resetJuiceUpgrades');
    check(!p.el('#prolongEffect').checked && p.el('#modalJuiceCount').textContent === '1' && sheet.juice === 3,
        'Unchecked and reset choices restore the preview without erasing the tag');
    p.click('#createdItemsList .juice-secondary');
    check(p.el('#modalJuiceCount').textContent === '2' && p.el('#prolongEffect').disabled, 'Removing the effect also resets its upgrades');
    tag();
    p.click('#prolongEffect');
    finish();
    finish();
    check(sheet.storyTags[0].isOngoing && sheet.juice === 1 && sheet.storyTags.length === 1,
        'Confirm commits the selected upgrade and effect exactly once');
    await hit(6);
    check(sheet.lastRoll.juiceGained === 2 && !sheet.lastRoll.overdrive, 'Rolling 12 alone does not activate Overdrive');
    tag();
    p.click('#makeFlashier');
    finish();
    check(sheet.storyTags.length === 2 && sheet.storyTags[0].isOngoing && !sheet.storyTags[0].flashy &&
        sheet.storyTags[1].flashy && sheet.storyTags[1].isTemporary, 'Same-name effects have independent upgrades');
    await hit(6, ['poseOverdrive']);
    check(sheet.lastRoll.juiceGained === 3 && sheet.lastRoll.overdrive, 'A 12+ in Overdrive earns at least three');
    p.edit('#newStatusName', 'Ready');
    p.edit('#statusTier', '2');
    p.click('#createStatusBtn');
    p.click('#prolongEffect');
    finish();
    check(sheet.currentStatuses[0].isPermanent && sheet.currentStatuses[0].tier === 2 && sheet.juice === 1,
        'A two-tier status and one Overdrive upgrade cost exactly three');
    await hit(4, ['poseVersatile']);
    check(sheet.lastRoll.juiceGained === 2 && !p.el('#specialUpgrades').hidden && p.el('#statusPurchase').hidden,
        'Love Is Versatile is conditional and only affects story tags');
    finish();
    p.edit('#characterName','Solo hero');
    const activity = async (kind) => {
        p.click('#restOpen');
        p.click('dialog[open] [data-kind="'+kind+'"]');
        if (kind==='deepen') p.edit('dialog[open] select','2','change');
        [...p.w.document.querySelectorAll('dialog[open] button')].find(n=>n.textContent==='Apply activity').click();
        await wait(55);
    };
    await activity('prepare');
    check(p.el('#modalJuiceCount').textContent === '3' && p.el('#specialUpgrades').hidden, 'Preparation has its own three-point budget');
    p.edit('#newStatusName', 'Determined');
    p.edit('#statusTier', '3');
    p.click('#createStatusBtn');
    finish();
    await activity('deepen');
    check(sheet.clues === 2 && p.el('#modalJuiceCount').textContent === '1' && p.el('#storyPurchase').hidden,
        'Deepen Relationship splits three points and opens relationship status spending');
    finish();
    p.click('#resetBtn');
    check(sheet.juice === 4, 'Resetting the dice preserves unspent Juice');
    p.click('#juiceHouseRule');
    for (let n = 0; n < 4; n++) p.click('#boostWithJuice');
    check(sheet.pendingJuice === 3 && sheet.juice === 1, 'House-rule boosts are opt-in and capped at three total');
    p.click('#juiceHouseRule');
    check(!sheet.pendingJuice && sheet.juice === 4 && p.el('#totalPower').value === '0', 'Disabling house rules refunds the unused boost');
    p.click('#resetBtn');
    p.click('[data-move="strike-a-pose"]');
    p.click('#burnForGuaranteedHitBtn');
    await wait(550);
    check(sheet.lastRoll.guaranteedHit && sheet.lastRoll.juiceGained === 3 && sheet.lastRoll.total === 7 &&
        p.el('#specialUpgrades').hidden && sheet.storyTags.length === 1 && sheet.storyTags[0].isTemporary &&
        !sheet.burntTags.length, 'Burning an ongoing story tag spends just that tag and earns the guaranteed hit award');
    finish();
    p.edit('#theme0 .tag-input', 'Glass wings');
    p.click('[data-move="resist"]');
    const prior = sheet.juice;
    p.click('#burnForGuaranteedHitBtn');
    check(sheet.lastRoll.guaranteedHit && sheet.juice === prior, 'Guaranteed hits on other moves award no Juice');
    p.close();
}

async function separateTables(first, original, a, b) {
    const other = await client('mc', 'other-host');
    const guest = await client('player', 'guest');
    await join(other, original);
    check(!code(other) && !other.w.players.length, 'A different MC cannot take over an existing code');
    const second = await host(other);
    check(guest.el('#tableInput').getBoundingClientRect().right <= guest.w.innerWidth &&
        guest.el('#joinTable').getBoundingClientRect().right <= guest.w.innerWidth,
        'The code input and join button fit a phone viewport');
    check(second !== original && !other.w.players.length && !other.w.recentRolls.length &&
        !other.el('#campaignSelect').value && !other.w.isDowntimeActive,
        'A second table starts without campaign, roster, downtime or rolls');
    const manager = await other.w.testCampaigns();
    const draft = await manager.createCampaign({ name:'Other table arc' });
    check(bus.data.tables[second].campaigns[draft].metadata.mcUserId === 'other-host' &&
        !bus.data.tables[original].campaigns, 'Custom MC campaigns are stored under the hosting table');
    const start = bus.paths.length;
    guest.edit('#characterName', 'Move tester');
    guest.click('[data-move="resist"]');
    guest.click('#rollBtn');
    guest.click('#sendToMcBtn');
    await join(guest, 'tables/invalid');
    await join(guest, 'ZZZZ-ZZZZ-ZZZZ-ZZZZ');
    check(!code(guest) && Object.keys(bus.data.tables).length === 2 &&
        !bus.paths.slice(start).some(path => path.split('/').includes('guest')),
        'Bad codes and local rolls never publish or create tables');
    await join(guest, second);
    check(other.w.players.length === 1 && !other.w.recentRolls.length && !bus.data.tables[second].playerCharacters.guest.lastRoll,
        'Joining sends the current custom sheet without previous rolls');
    await other.w.broadcast({ location: {name:'Planet Two'}, npc: {name:'Another guide'}, downtimeUnlocked:false });
    other.click('#spotlightPlayers .player-btn');
    other.w.addTag('status', 'Aflame-3');
    guest.click('#rollBtn');
    await wait(60);
    check(other.w.recentRolls.length === 1 && first.w.recentRolls.every(row => row.sessionId !== 'guest') &&
        guest.el('#sceneInfo').textContent === 'Planet Two' && guest.w.characterData.currentStatuses[0]?.mcCreated &&
        !a.el('#sceneInfo').textContent.includes('Planet Two') && !a.w.characterData.currentStatuses.some(t => t.mcCreated),
        'Two groups with identical names have independent scenes, tags and roll histories');
    await first.w.broadcast({ location: {name:'First group'}, downtimeUnlocked:true });
    check(a.el('#sceneInfo').textContent === 'First group' && b.w.characterData.downtimeUnlocked &&
        !guest.w.characterData.downtimeUnlocked && guest.el('#sceneInfo').textContent === 'Planet Two',
        'The other group never receives a scene or downtime command');
    other.w.addTag('story', 'Backstage pass');
    guest.click('#storyTagList button');
    guest.click('#statusList button');
    await other.w.broadcast({tagsOnly:true, downtimeUnlocked:false});
    check(guest.el('#totalPower').value === '1' && guest.el('#storyTagList button').getAttribute('aria-pressed') === 'true',
        'An MC update preserves both a selected story tag and an excluded condition');
    guest.w.Math.random = () => .4;
    guest.w.deny = true;
    other.edit('#incomingStatus', 'Startled');
    other.click('#sendMove');
    await wait(50);
    check(!guest.el('#retryReflex').hidden && !other.el('#moveQueue [data-action=confirm]') &&
        guest.w.characterData.currentStatuses.length === 1, 'Failed roll delivery leaves the status pending');
    guest.w.deny = false;
    guest.w.Math.random = () => .99;
    guest.click('#retryReflex');
    await wait(80);
    check(other.w.recentRolls[0].total === 6 && other.w.recentRolls[0].automatic &&
        guest.el('#totalPower').value === '1', 'Retry resends the same dice and preserves the ordinary move');
    other.w.deny = true;
    other.click('#moveQueue [data-action=confirm]');
    await wait(30);
    check(other.w.players[0].tags.status.length === 1 && guest.w.characterData.currentStatuses.length === 1,
        'A rejected confirmation rolls back the proposed status');
    other.w.deny = false;
    other.click('#moveQueue [data-action=close]');
    await wait(40);
    guest.w.Math.random = () => 0.99;
    guest.click('[data-move="slay"]');
    guest.click('#rollBtn');
    guest.w.queueSnapshots = [];
    await other.w.broadcast({ location: {name:'Old callback'} });
    const stale = guest.w.queueSnapshots;
    guest.w.queueSnapshots = null;
    guest.click('#leaveTable');
    await wait(25);
    check(!code(guest) && !other.w.players.length && !guest.w.characterData.lastRoll &&
        !guest.w.characterData.currentStatuses.length && !guest.el('#playerSpotlight').textContent &&
        !guest.el('#sceneImage').hasAttribute('src') && guest.w.characterData.name === 'Move tester' &&
        !bus.data.tables[second].members.guest, 'Leaving removes just that seat, clears MC data and preserves the sheet');
    await join(guest, original);
    for (const fire of stale) fire();
    await other.w.broadcast({ location: {name:'Wrong table'} });
    check(stale.length && guest.el('#sceneInfo').textContent === 'First group' && first.w.players.length === 3 &&
        !first.w.players.find(p => p.sessionId === 'guest').rolls.length,
        'Late callbacks and old roll details stay out after a player switches tables');
    await wait(510);
    check(!guest.el('#slayUpgradesModal')?.open &&
        !bus.data.tables[original].playerCharacters.guest.lastRoll, 'Old move dialogs and summaries cannot follow a switch');
    const alone = await client('player','solo');
    alone.edit('#characterName','Independent');
    await join(alone, second);
    other.click('#downtimeBtn');await wait(60);other.el('dialog[open]')?.close();
    check(alone.w.characterData.downtimeUnlocked, 'Second MC can control its own downtime');
    other.el('#musicSelect').selectedIndex = 1;
    other.click('#playMusicBtn');
    await wait(35);
    check(!!bus.data.tables[second].mcBroadcast.music && !alone.el('#soundPanel').hidden,
        'Play for table starts music on the second table without affecting the first');
    other.click('#stopMusicBtn');
    await wait(35);
    check(!bus.data.tables[second].mcBroadcast.music && alone.el('#soundPanel').hidden,
        'Stop silences table music and hides the player sound panel');
    other.el('#musicSelect').selectedIndex = 1;
    other.click('#playMusicBtn');
    await wait(35);
    other.w.deny = true;
    other.click('#pauseTable');
    await wait(35);
    check(code(other) === second && code(alone) === second && other.el('#tableMessage').textContent.includes('failed'),
        'A rejected pause keeps the active group connected');
    other.w.deny = false;
    other.click('#pauseTable');
    await wait(35);
    check(!code(other) && !code(alone) && !alone.w.characterData.downtimeUnlocked &&
        !bus.data.tables[second].mcBroadcast.music &&
        code(a) === original && a.w.characterData.downtimeUnlocked, 'Pause disconnects only the intended group and silences its music');
    await join(alone, second);
    check(!code(alone), 'Paused tables reject new joins');
    await join(other, second);
    await join(alone, second);
    check(code(other) === second && code(alone) === second && alone.el('#sceneInfo').textContent === 'Wrong table' &&
        !bus.data.tables[second].mcBroadcast.music &&
        other.w.recentRolls.length === 3 && other.w.recentRolls.filter(r => r.automatic).length === 1,
        'The original MC resumes with both actions, silent music and exactly one automatic reaction');
    alone.click('#leaveTable');
    const hold = c => {
        let release;
        c.w.holdRead = new Promise(resolve => { release = resolve; });
        return () => { c.w.holdRead = null; release(); };
    };
    const reconnect = hold(alone);
    await join(alone, original);
    const connection = connected => {
        bus.online = connected;
        for (const listener of [...bus.listeners]) listener('.info/connected');
    };
    connection(false);
    check(alone.el('#tableEntry').disabled && first.el('#connBadge').textContent === 'Offline',
        'Disconnected clients cannot start a new join');
    connection(true);
    reconnect();
    await wait(35);
    check(!code(alone) && !bus.data.tables[original].members.solo && code(a) === original &&
        a.el('#syncBadge').textContent === 'Live sync', 'A dropped join never activates late and existing tables reconnect');
    const release = hold(alone);
    await join(alone, original);
    alone.w.testAuth('changed');
    release();
    await wait(35);
    check(!code(alone) && !alone.el('#tableInput').value && !bus.data.tables[original].members.changed,
        'Changing login cancels an in-flight join and clears its code');
    await join(alone, second);
    alone.w.testAuth('third');
    await other.w.broadcast({ location: { name:'After login' } });
    check(!code(alone) && !alone.el('#sceneInfo').textContent.includes('After login'),
        'Changing login detaches a live scene listener');
    first.click('#leaveTable');
    const third = await host(first);
    check(third !== original && first.w.players.length === 0 && first.w.recentRolls.length === 0 &&
        !first.el('#campaignSelect').value && !first.el('#sessionList h4') && !first.w.isDowntimeActive,
        'One MC can run two campaigns without carrying over saves, rolls or settings');
    a.click('#rollBtn');
    await wait(30);
    check(!first.w.players.length && !first.w.recentRolls.length, 'Former roster and roll listeners are detached');
    first.click('#leaveTable');
    await join(first, original);
    check(first.el('#sessionList h4') && first.el('#campaignSelect').value && first.w.players.length === 3 &&
        first.w.recentRolls.length === 10, 'Returning restores only that table’s saves and roster');
    // Simulate a stale login from a file with no stable character ID. Only the
    // MC can decide if two namesakes belong to the same person.
    const room = bus.data.tables[original];
    const seat = first.w.players.find(p => p.sessionId === 'uid-one');
    const archived = { ...room.playerCharacters['uid-one'], sessionId: 'old-browser', characterId:'different-id' };
    room.playerCharacters['old-browser'] = archived;
    const refresh = path => {
        for (const notify of [...bus.listeners]) notify('tables/' + original + '/' + path);
    };
    refresh('playerCharacters');
    const old = () => first.w.players.findIndex(p => p.sessionId === 'old-browser');
    check(old() >= 0 && first.w.players.length === 4, 'An away namesake with a different character ID stays separate');
    first.edit('#spotlightPicker', String(first.w.players.indexOf(seat)), 'change');
    first.click('.remove-player[data-index="' + old() + '"]');
    refresh('playerCharacters');
    check(old() < 0 && first.w.players.length === 3 && !first.el('#revealAway').hidden &&
        first.w.players[Number(first.el('#spotlightPicker').value)] === seat,
        'Hiding an old seat survives roster updates and preserves the selected player');
    first.click('#leaveTable');
    await join(first, original);
    check(old() < 0 && !first.el('#revealAway').hidden, 'The MC desk remembers the hidden seat when resumed');
    first.click('#revealAway');
    check(old() >= 0 && first.w.players.length === 4 && first.el('#revealAway').hidden, 'Show hidden recovers the original seat');
    first.click('.remove-player[data-index="' + old() + '"]');
    room.presence['old-browser'] = { returning:archived.characterId };
    refresh('presence');
    check(old() >= 0 && first.w.players.length === 4 && first.el('#revealAway').hidden,
        'Reconnecting the old login automatically brings back its hidden seat');
    check([...bus.reads, ...bus.paths].every(path => path === '.info/connected' || path === '.info/serverTimeOffset' ||
        path.startsWith('users/') || /^tables\/[A-HJ-NP-Z2-9]{16}\//.test(path)),
        'No app uses global campaign, roster, broadcast or roll paths');
}
(async () => {
let result;
try {
    await run();
    result = 'PASS ' + checks.length;
} catch (error) {
    result = 'FAIL ' + error.message + '\n' + error.stack + '\n' + errors.join('\n');
}
result += '\n' + checks.join('\n');
document.getElementById('result').textContent = result;
fetch("/result", { method:"POST", body:result });
})();
