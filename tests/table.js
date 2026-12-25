window.bus = { data: {}, paths: [], listeners: new Set(), sequence: 0, online: true };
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
        if (w.currentUserId && (app === 'mc' ? el('#campaignSelect').options.length > 1 : w.characterData)) break;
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
async function run() {
    const mc = await client('mc', 'director');
    const a = await client('player', 'uid-one');
    const b = await client('player', 'uid-two');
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
    a.click('#sendToMcBtn');
    b.edit('#characterName', name);
    b.click('#sendToMcBtn');
    await wait(30);
    check(mc.w.players.length === 2 && mc.el('#playerOverviewContent').textContent.includes('Between stations') &&
        !('notes' in bus.data.playerCharacters['uid-one']), 'Same-name players retain separate identities and private notes');
    a.click('#juiceUp');
    a.edit('#newStatusName', 'Ready');
    a.edit('#statusTier', '1');
    a.click('#createStatusBtn');
    a.click('#sendToMcBtn');
    await wait(25);
    mc.edit('#campaignSelect', mc.el('#campaignSelect').options[2].value, 'change');
    for (const field of ['environmentSelect','musicSelect','npcSelect']) mc.el('#' + field).selectedIndex = 1;
    await mc.w.broadcastToPlayers();
    check(a.el('#sceneInfo').textContent.includes('Café Greenwich') && a.w.plays === 1, 'Player-created status does not block a scene');
    mc.click('#spotlightPlayers .player-btn');
    mc.w.addTag('status', 'Shaken (-2 Ongoing)');
    await mc.w.toggleDowntime();
    check(a.w.characterData.currentStatuses.length === 2 && !b.w.characterData.currentStatuses.length &&
        a.el('#playerSpotlight').textContent.includes('(you)') && !b.el('#playerSpotlight').textContent.includes('(you)'),
        'Targeting uses the right player and preserves local tags');
    const late = await client('player', 'newcomer');
    check(late.el('#sceneInfo').textContent === a.el('#sceneInfo').textContent &&
        late.el('#spotlightInfo').textContent.includes('Mama Jay') && late.w.characterData.downtimeUnlocked &&
        late.el('#playerSpotlight').textContent.includes(name) && a.w.plays === 1,
        'Late join restores scene, NPC, spotlight and downtime without restarting audio');
    late.close();
    a.click('#sendToMcBtn');
    await wait(20);
    check(mc.w.players[0].playerTags.status.length === 1 && mc.w.players[0].tags.status.length === 1,
        'Repeated snapshots do not duplicate or echo statuses');
    mc.w.removeTagAt('status', 0);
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
    check(reopened.el('#downtimeBtn').textContent.includes('End Downtime'), 'MC reload retains downtime');
    check(reopened.w.recentRolls.length === 3 && !reopened.el('.roll-notification'), 'An MC reload does not replay old prompts');
    const tab = (c, name) => [...c.w.document.querySelectorAll('#scriptTabs .tab-btn')]
        .find(button => button.textContent === name).click();
    tab(reopened, 'Inner Space');
    reopened.w.activateInnerSpace();
    reopened.w.adjustClock('youAreEnough', 3);
    check(reopened.el('.clock-total').textContent === '3 / 6' &&
        reopened.w.document.querySelectorAll('.counter-bubble.filled').length === 3,
        'The MC panel and script agree at 3 of 6');
    const ticks = reopened.w.document.querySelectorAll('.counter-bubble[data-counter="proveYourWorth"]');
    ticks[4].click();
    check(ticks.length === 5 && reopened.el('.outcome-title').textContent.includes('PARTIAL SUCCESS'),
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
    a.click('#cancelSlayUpgradesBtn');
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
    a.click('#spendJuiceBtn');
    a.click('[data-move="resist"]');
    a.click('#rollBtn');
    const first = a.w.characterData.lastRoll;
    a.click('#rollBtn');
    check(first.juiceSpent === 1 && first.power === 1 && a.w.characterData.lastRoll.power === 0,
        'Spent Juice affects just the next regular roll');
    const before = a.w.document.querySelectorAll('.move-icon');
    let count = 0;
    for (const move of before) {
        for (const [die, result] of [[3,'miss'],[4,'partial'],[5,'success']]) {
            a.w.Math.random = () => (die - 0.5) / 6;
            move.click();
            a.click('#rollBtn');
            const row = a.w.characterData.lastRoll;
            if (row.total === die * 2 && row.result === result && row.move === move.dataset.move) count++;
        }
    }
    await wait(600);
    check(count === 21, 'All seven core moves resolve at 6, 8 and 10');
    check(reopened.w.recentRolls.length === 10 && reopened.w.players[0].rolls.length === 10,
        'Both MC histories stay bounded after a burst of rolls');
    check(errors.length === 0, 'No uncaught application errors');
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
