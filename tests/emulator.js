// Run two real MC and three real player clients using Firebase's local Auth
// and Realtime Database emulators. Each frame has an independent login.
window.errors = [];
const report = document.getElementById('result');
const checks = [];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
function check(value, label) {
    if (!value) throw Error(label);
    checks.push(label);
    report.textContent = checks.join('\n');
}
async function until(ready, label) {
    for (let n = 0; n < 160; n++) {
        if (errors.length) throw Error(errors.join(', '));
        if (ready()) return;
        await wait(50);
    }
    throw Error(label + ' timed out');
}
async function open(app) {
    const frame = document.createElement('iframe');
    frame.src = '/' + app + '/index.html';
    frame.title = app + ' client';
    frame.width = app === 'mc' ? 1280 : 390;
    frame.height = 800;
    document.body.appendChild(frame);
    const w = frame.contentWindow;
    const el = selector => w.document.querySelector(selector);
    await until(() => w.currentUserId && el('#tableEntry') && !el('#tableEntry').disabled, app + ' sign-in');
    return {
        w, el, code: () => el('#tableCode').textContent,
        click: selector => el(selector).click(),
        edit(selector, value) {
            el(selector).value = value;
            el(selector).dispatchEvent(new w.Event('input', { bubbles:true }));
        }
    };
}
async function join(c, key) {
    c.edit('#tableInput', key);
    c.click('#joinTable');
    await until(() => c.code() === key, 'Join or resume');
}
async function run() {
    const manual = await (await fetch('/player/index.html?play=1')).text();
    check(manual.includes('Local rehearsal') && !manual.includes('/tests/client.js') &&
        !manual.includes('serviceWorker.register'), 'Hands-on tabs keep native controls and skip service workers');
    const [a, b, x, y] = await Promise.all(['mc','mc','player','player'].map(open));
    check(new Set([a,b,x,y].map(c => c.w.currentUserId)).size === 4, 'Four independent anonymous sign-ins');
    a.click('#createTable');
    b.click('#createTable');
    await until(() => a.code() && b.code(), 'Host tables');
    const key = a.code();
    check(key !== b.code(), 'The two MCs receive different codes');
    for (const c of [x,y]) {
        c.edit('#characterName', 'Écho / A.B #1');
        c.edit('#theme0 .theme-name-input', c === x ? 'Stations' : 'Moonlight');
        c.edit('#theme0 .tag-input', 'Follow the light');
    }
    await Promise.all([join(x, key), join(y, b.code())]);
    await until(() => a.w.players.length === 1 && b.w.players.length === 1, 'Share sheets');
    check(a.w.players[0].sessionId === x.w.currentUserId && b.w.players[0].sessionId === y.w.currentUserId &&
        a.w.players[0].themes[0].name === 'Stations' && b.w.players[0].themes[0].name === 'Moonlight',
        'Two original characters with the same name appear only at their own tables');
    await a.w.broadcast({location:{name:'Harbour'}});
    a.click('#downtimeBtn');
    await until(()=>x.w.characterData.downtimeUnlocked,'Open a private round');
    await until(() => y.el('#syncBadge').textContent === 'Live sync', 'Empty table sync');
    check(y.el('#mcStatus').textContent === 'Waiting for MC…',
        'An empty broadcast shows a joined player waiting for the MC');
    await b.w.broadcast({location:{name:'Desert'},downtimeUnlocked:false});
    await until(() => x.el('#sceneInfo').textContent === 'Harbour' && y.el('#sceneInfo').textContent === 'Desert', 'Scenes');
    check(x.w.characterData.downtimeUnlocked && !y.w.characterData.downtimeUnlocked,
        'Scene and downtime updates reach the right table');
    a.click('#spotlightPlayers .player-btn');
    a.w.addTag('status','Shaken-2');
    await until(() => x.w.characterData.currentStatuses.length === 1 && x.el('#playerSpotlight').textContent.includes('(you)'), 'Target status');
    check(!y.w.characterData.currentStatuses.length && x.el('#playerSpotlight').textContent.includes('(you)'),
        'Only the selected player gets the MC status and spotlight');
    x.click('[data-move="resist"]');
    x.click('#rollBtn');
    x.click('#rollBtn');
    await until(() => a.w.recentRolls.length === 2, 'Roll delivery');
    check(b.w.recentRolls.length === 0 && a.w.players[0].rolls.length === 2,
        'Two rapid rolls reach only the intended MC and each appears once');
    check(y.el('#mcStatus').textContent === 'Desert', 'The first scene replaces the waiting message');
    x.click('#leaveTable');
    check(x.el('#mcStatus').textContent === 'No table joined', 'Leaving clears the previous scene status');
    await until(() => a.w.players.length === 0, 'Leave table');
    await join(x, b.code());
    await until(() => b.w.players.length === 2 && x.el('#sceneInfo').textContent === 'Desert', 'Switch table');
    await a.w.broadcast({location:{name:'Old table'}});
    await wait(200);
    check(!x.w.characterData.currentStatuses.length && !x.w.characterData.downtimeUnlocked &&
        !b.w.recentRolls.length && x.el('#sceneInfo').textContent === 'Desert',
        'Switching groups clears MC tags and does not transfer rolls or old scenes');
    const target = b.code();
    b.click('#pauseTable');
    await until(() => !b.code() && !y.code() && !x.code(), 'Pause table');
    check(a.code() === key && y.el('#tableMessage').textContent.includes('paused') &&
        x.el('#syncBadge').textContent === 'Local sheet',
        'Pausing one group leaves the other open and returns its own players to local play');
    await join(b, target);
    await join(y, target);
    await until(() => y.el('#sceneInfo').textContent === 'Desert', 'Restore session');
    check(!errors.length && !b.w.recentRolls.length, 'Rejoining restores the correct scene and log');

    // Use an actual player and MC with the emulator. Set deterministic dice
    // only on this automatic test client, never in the hands-on rehearsal.
    const hero = () => b.w.players.find(p => p.sessionId === y.w.currentUserId);
    const stateOf = c => {
        const index = b.w.players.findIndex(p => p.sessionId === c.w.currentUserId);
        return b.el('.seat-state[data-seat="' + index + '"]')?.textContent;
    };
    await until(() => stateOf(y) === 'Online', 'Player presence after resume');
    check(stateOf(x) === 'Away' && !x.code(), 'Resuming a table does not invent a connection for a paused seat');
    y.w.Math.random = () => 0.8;
    y.click('[data-move="strike-a-pose"]');
    y.click('#rollBtn');
    await until(() => y.el('#juiceSpendingModal').open && hero()?.juice === 2 &&
        b.el('#diceRollsContainer').textContent.includes('+2 Juice'), 'Strike a Pose');
    y.edit('#newStoryTagName', 'Moonlit path');
    y.click('#createStoryTagBtn');
    y.click('#makeFlashier');
    y.click('#resetJuiceUpgrades');
    y.click('#prolongEffect');
    const rollId = y.w.characterData.lastRoll.id;
    await y.w.setTestOnline(false);
    await until(() => y.el('#syncBadge').textContent === 'Offline', 'Player goes offline');
    check(!y.el('#syncHint').hidden && y.el('#retrySync').hidden && y.code() === target &&
        b.el('#connBadge').textContent === 'Live sync', 'Disconnecting a player keeps the MC online and preserves the seat');
    await until(() => stateOf(y) === 'Away', 'Server clears a disconnected player marker');
    check(hero()?.rolls.length === 1 && b.el('#moveTarget option[value="' + y.w.currentUserId + '"]').disabled,
        'An away hero retains rolls and cannot receive a new request');
    await b.w.broadcast({location:{name:'Green room'}});
    await y.w.setTestOnline(true);
    await until(() => y.el('#sceneInfo').textContent === 'Green room' &&
        y.el('#syncBadge').textContent === 'Live sync', 'Catch up to the scene after a dropped connection');
    await until(() => stateOf(y) === 'Online', 'The same seat reconnects');
    check(b.w.players.filter(p => p.sessionId === y.w.currentUserId).length === 1 &&
        !b.el('#moveTarget option[value="' + y.w.currentUserId + '"]').disabled, 'A reconnect restores one target without duplicating the seat');
    check(y.el('#juiceSpendingModal').open && y.w.characterData.lastRoll.id === rollId &&
        y.el('#syncHint').hidden && y.code() === target, 'The pending Juice choice survives a connection loss');
    await b.w.setTestOnline(false);
    await until(() => b.el('#connBadge').textContent === 'Offline', 'MC goes offline');
    check(stateOf(y) === 'Checking', 'Losing the MC network does not report everyone as away');
    check(b.el('#pauseTable').disabled && !b.el('#syncHint').hidden,
        'The MC cannot accidentally queue a pause while offline');
    await b.w.setTestOnline(true);
    await until(() => b.el('#connBadge').textContent === 'Live sync', 'MC returns');
    check(b.code() === target && !b.el('#pauseTable').disabled && b.w.recentRolls.length === 1,
        'The MC reconnects without a second roll or a new table');
    await wait(1200);
    check(hero().juice === 2 && !hero().playerTags.story.length && y.w.characterData.juice === 2,
        'A preview and reset send no draft tags or charges to the MC');
    y.click('#closeJuiceModalBtn');
    await until(() => hero()?.juice === 0 && hero().playerTags.story.length === 1, 'Spend Juice');
    b.click('#playerOverviewBtn');
    check(hero().playerTags.story[0].isOngoing && !hero().playerTags.story[0].flashy &&
        b.el('#playerOverviewContent').textContent.includes('Moonlit path · Ongoing') && b.w.recentRolls.length === 1,
        'The MC sees the confirmed upgrade and cost exactly once');
    b.click('#closePlayerOverviewBtn');
    y.click('#storyTagList button');
    y.click('[data-move="resist"]');
    y.click('#rollBtn');
    await until(() => b.w.recentRolls.length === 2, 'Use tag');
    check(b.w.recentRolls.some(r => r.move === 'resist' && r.total === 11 && r.power === 1 &&
        r.tags.includes('Moonlit path') && !r.juiceGained) && y.w.characterData.storyTags.length === 1 &&
        !y.w.characterData.juice && !a.w.recentRolls.some(r => r.sessionId === y.w.currentUserId),
        'A relevant tag adds Power on the right table without awarding Juice on Resist');

    await join(x, target);
    await until(() => b.w.players.length === 2 && b.el('#moveTarget').options.length >= 4, 'Return second player');
    await until(() => stateOf(x) === 'Online' && stateOf(y) === 'Online', 'Two simultaneous seats');
    const choose = (selector, value) => {
        b.el(selector).value = value;
        b.el(selector).dispatchEvent(new b.w.Event('change'));
    };
    const action = '#moveQueue [data-action="confirm"]';
    const close = '#moveQueue [data-action="close"]';
    b.w.scrollTo(0, 850);
    await until(() => !b.el('#spotlightDock').hidden, 'MC quick controls');
    const spotlightX = () => choose('#spotlightPicker', String(b.w.players.findIndex(p => p.sessionId === x.w.currentUserId)));
    spotlightX();
    await until(() => x.el('#playerSpotlight').textContent.includes('(you)') && y.el('#playerSpotlight').textContent, 'Spotlight broadcast');
    check(!y.el('#playerSpotlight').textContent.includes('(you)') &&
        b.el('#spotlightPicker').options[1].text !== b.el('#spotlightPicker').options[2].text,
        'The floating spotlight distinguishes two linked characters with the same name');
    const trigger = async (tier, random, power = 0) => {
        y.w.Math.random = () => random;
        choose('#requestMove', 'resist');
        choose('#moveTarget', y.w.currentUserId);
        b.edit('#incomingStatus', 'Cornered');
        b.edit('#incomingTier', String(tier));
        b.edit('#resistPower', String(power));
        if (power) b.edit('#resistReason', 'Cover');
        await until(() => !b.el('#sendMove').disabled, 'Ready for reaction');
        b.click('#sendMove');
        await until(() => b.el(action) && !b.el(action).disabled, 'Automatic roll at MC');
    };
    const resolve = async () => {
        b.click(action);
        await until(() => !b.el(action) && y.el('#reflexState').textContent.includes('Confirmed'), 'Confirm reaction');
    };
    const sheet = y.w.characterData;
    y.click('[data-move="strike-a-pose"]');
    y.click('#rollBtn');
    await until(() => y.el('#juiceSpendingModal').open, 'Pose before retaliation');
    y.edit('#newStoryTagName', 'Diversion');
    y.click('#createStoryTagBtn');
    const pose = sheet.lastRoll;
    await trigger(2, .8);
    check(sheet.lastRoll === pose && sheet.selectedMove === 'strike-a-pose' && sheet.juice === 2 &&
        y.el('#juiceSpendingModal').open && !sheet.currentStatuses.length && !x.w.characterData.currentStatuses.length &&
        x.el('#reflexResult').hidden && b.el('#moveQueue').textContent.includes('Avoided'),
        'Retaliation does not interrupt a Pose, take a turn, spend Juice, or hit a namesake');
    const reactionCount = () => b.w.recentRolls.filter(r => r.automatic).length;
    await until(() => reactionCount() === 1, 'One reflex');
    await b.w.broadcast({tagsOnly:true, downtimeUnlocked:true});
    await wait(140);
    check(reactionCount() === 1 && b.el('#sendMove').disabled, 'Repeated broadcasts cannot reroll a pending reflex');
    await resolve();
    y.click('#closeJuiceModalBtn');
    check(!sheet.currentStatuses.length && sheet.storyTags.some(t => t.name === 'Diversion') && sheet.juice === 1,
        'A 10+ negates the incoming status and the original Juice draft still commits once');

    await trigger(1, .4, 1);
    check(b.el('#moveQueue').textContent.includes('no status') && y.el('#reflexDice').textContent.includes('Cover'),
        'Declared defense Power turns six into seven and the tier-one status clears');
    await resolve();
    await trigger(2, .6);
    check(!sheet.currentStatuses.length && b.el('#moveQueue').textContent.includes('Cornered-1'),
        'An incoming tier does not penalize its own roll and waits for MC review');
    await resolve();
    check(sheet.currentStatuses.length === 1 && sheet.currentStatuses[0].modifier === -1 &&
        !x.w.characterData.currentStatuses.length, 'A partial response confirms one reduced tier only on the target');
    const index = b.w.players.findIndex(p => p.sessionId === y.w.currentUserId);
    b.w.document.querySelectorAll('#spotlightPlayers .player-btn')[index].click();
    b.w.removeTagAt('status', 0);
    await until(() => !sheet.currentStatuses.length, 'Clear first status');
    await trigger(2, .35);
    await until(() => reactionCount() === 4, 'Full effect logged');
    check(!b.el('#diceRollsContainer .dice-roll-card').textContent.includes('HARD MOVE') &&
        b.el('#moveQueue').textContent.includes('Full effect'), 'Resist misses do not offer a second Hard Move');
    await resolve();
    check(sheet.currentStatuses.length === 1 && sheet.currentStatuses[0].modifier === -2,
        'A miss takes the original tier once');
    y.click('#statusList button');
    check(y.el('#totalPower').value === '0', 'Exclude an irrelevant condition from the next action');
    b.w.removeTagAt('status', 0);
    await until(() => !sheet.currentStatuses.length, 'Clear full status');

    spotlightX();
    await until(() => x.el('#playerSpotlight').textContent.includes('(you)'), 'Pass the spotlight to the first hero');
    b.click('#dockMove');
    choose('#requestMove', 'get-a-clue');
    b.edit('#moveContext', 'How did the guards get inside?');
    b.click('#sendMove');
    await until(() => !y.el('#requestedMove').hidden && b.el('#dockMove').textContent==='Requests (1)', 'An ordinary prompt');
    check(b.el('#moveDialog').open && x.el('#playerSpotlight').textContent.includes('(you)') &&
        !y.el('#playerSpotlight').textContent.includes('(you)') && b.el('#dockMove').textContent === 'Requests (1)',
        'The MC can ask a different hero to roll without moving the spotlight');
    b.click('#backToTable');
    await until(() => b.el('#moveSlot #moveDesk'), 'Close the request window');
    check(x.el('#requestedMove').hidden && sheet.lastRoll === pose && sheet.selectedMove === 'strike-a-pose',
        'A regular request lets the target choose tags and leaves their move alone');
    y.click('#prepareMove');
    y.w.Math.random = () => .8;
    y.click('#storyTagList button');
    y.click('#rollBtn');
    await until(() => sheet.clues === 1 && b.el('#moveQueue').textContent.includes('11'), 'Requested move returned');
    check(y.el('#requestedMove').hidden && !x.w.characterData.clues, 'A requested Get a Clue earns one question for the acting hero');
    b.click('#dockMove');
    check(b.el('#moveDialog #moveQueue [data-action="close"]').textContent === 'Done',
        'The live result is ready to finish from the floating bar after returning to the table');
    b.click(close);
    await until(() => !b.el(close) && !b.el('#sendMove').disabled, 'Resolve action');
    b.click('#backToTable');
    await until(() => b.el('#moveSlot #moveDesk'), 'Return to the table after a roll');
    b.edit('#sceneChange', 'The last guest gets out.');
    b.edit('#heartChange', 'One guard lets their shield fall.');
    b.click('#shareChange');
    await until(() => !x.el('#sharedChange').hidden && !y.el('#sharedChange').hidden, 'Share outcome');
    check(x.el('#sceneResult').textContent.includes('guest') && y.el('#shiftResult').textContent.includes('shield') &&
        !sheet.currentStatuses.length && sheet.storyTags.length === 2, 'Narration can change the scene without granting a tag or status');
    await b.w.broadcast({location:{name:'Backstage'}});
    await until(() => y.el('#sharedChange').hidden && x.el('#sharedChange').hidden &&
        y.el('#sceneInfo').textContent === 'Backstage' && x.el('#sceneInfo').textContent === 'Backstage', 'Clear old outcome');
    check(!x.el('#sceneResult').textContent && !y.el('#shiftResult').textContent, 'Changing scene clears the earlier observation');
    choose('#moveTarget', 'all');
    choose('#requestMove', 'resist');
    b.edit('#incomingStatus','Startled');
    x.w.Math.random = () => .1;
    b.click('#sendMove');
    await until(() => b.w.document.querySelectorAll(action).length === 2 && !b.el(action).disabled, 'Group reactions');
    check(b.el('#moveQueue').textContent.includes('Avoided') && b.el('#moveQueue').textContent.includes('Full effect'),
        'A group consequence rolls independently for each character');
    b.click(close);
    await until(() => b.w.document.querySelectorAll(action).length === 1 && !b.el(action).disabled, 'First cancel');
    b.click(close);
    await until(() => x.el('#reflexResult').hidden && y.el('#reflexResult').hidden, 'Cancel both');
    check(!sheet.currentStatuses.length && !x.w.characterData.currentStatuses.length && !errors.length,
        'Cancellation does not apply a status to either hero');

    b.click('#downtimeBtn');
    await until(()=>sheet.downtimeUnlocked && x.w.characterData.downtimeUnlocked, 'Open shared downtime');
    const train = c => {
        c.click('#restOpen');
        c.click('dialog[open] [data-kind="train"]');
        const confirm = [...c.w.document.querySelectorAll('dialog[open] button')].find(btn=>btn.textContent==='Confirm activity');
        confirm.click();
    };
    train(x); train(y);
    await until(()=>[x,y].every(c=>c.el('#restStatus').textContent.includes('Done')), 'Two independent downtime replies');
    check(sheet.themes[0].growth===1 && x.w.characterData.themes[0].growth===1,
        'Concurrent training awards one Growth per seat');
    const uid=y.w.currentUserId;
    await until(()=>hero().correction?.rest, 'Undo history received');
    const undo = {id:crypto.randomUUID(), key:hero().correction.key, uid, characterId:sheet.characterId, state:'issued'};
    await b.w.broadcast({tagsOnly:true,['prompts/undo_'+uid]:undo});
    await until(()=>sheet.themes[0].growth===0 && y.el('#restOpen').textContent==='Choose activity', 'MC reopens only the corrected activity');
    check(x.w.characterData.themes[0].growth===1 && x.el('#restStatus').textContent.includes('Done'),
        'An MC correction preserves the other player’s result');

    // A third custom sheet joins after two namesakes have already played.
    const z = await open('player');
    await join(z, target);
    z.click('#saveLeave');
    check(z.code() === target && b.w.players.length === 2, 'An unnamed sheet cannot accidentally save and leave');
    z.edit('#characterName','Rook');
    z.edit('#theme0 .theme-name-input','Night watch');
    z.click('#sendToMcBtn');
    await until(() => stateOf(z) === 'Online', 'Late third seat');
    check(b.w.players.length === 3 && z.el('#sceneInfo').textContent === 'Backstage',
        'A third independent player sees the current scene');
    const before = b.w.recentRolls.length;
    const last = c => c.w.characterData.lastRoll?.id;
    for (const c of [x,z]) {
        c.click('[data-move="resist"]');
        c.click('#rollBtn');
    }
    await until(() => [x,z].every(c => b.w.recentRolls.some(r => r.id === last(c) && r.sessionId === c.w.currentUserId)), 'Concurrent rolls');
    check(last(x) !== last(z) && b.w.recentRolls.length === Math.min(10, before+2),
        'Concurrent rolls from separate logins keep their own dice and seat');
    const id = z.w.characterData.characterId;
    z.click('#saveLeave');
    await until(() => !z.code() && b.w.players.length === 2, 'Save and leave');
    z.click('#newCharacterBtn');
    z.el('#deviceSheets').value = id;
    z.click('#openDevice');
    check(z.w.characterData.characterId === id && z.w.characterData.themes[0].name === 'Night watch' &&
        !z.w.characterData.lastRoll && !z.code(), 'Reopening a saved hero keeps the identity without replaying the prior roll or joining a table');
    await join(z, target);
    await until(() => stateOf(z) === 'Online', 'Restored character rejoined');
    check(b.w.players.length === 3 && b.w.recentRolls.length === Math.min(10,before+2) && !errors.length,
        'The returning character restores a single seat and keeps the original roll log');

    await y.w.setTestOnline(false);
    await until(() => stateOf(y) === 'Away', 'One of three disconnected');
    choose('#moveTarget', 'all');
    choose('#requestMove', 'get-a-clue');
    check(b.el('#moveTarget option[value="all"]').textContent.includes('2 of 3'),
        'The group count shows exactly how many players will be asked');
    b.click('#sendMove');
    await until(() => [x,z].every(c => !c.el('#requestedMove').hidden), 'Two group prompts');
    await y.w.setTestOnline(true);
    await until(() => stateOf(y) === 'Online' && y.el('#syncBadge').textContent === 'Live sync', 'Rejoin after group request');
    check(y.el('#requestedMove').hidden && b.el('#dockMove').textContent === 'Requests (2)' && !errors.length,
        'The returning player does not inherit a group request issued while away');
    // An old browser disconnects without pressing Leave. Open the identical export
    // on a new login while another player with the very same name is online.
    y.click('#exportBtn');
    const saved = await y.w.exported.text();
    const oldUid = y.w.currentUserId;
    await y.w.setTestOnline(false);
    await until(() => stateOf(y) === 'Away', 'Disconnect before importing elsewhere');
    const other = await open('player');
    other.click('#pasteCharacter');
    other.edit('#pasteText', saved);
    other.click('#pasteDialog button[type="submit"]');
    await join(other, target);
    await until(() => stateOf(other) === 'Online', 'New browser seat');
    check(b.w.players.length === 3 && stateOf(x) === 'Online' &&
        !b.w.players.some(p => p.sessionId === oldUid) && other.w.currentUserId !== oldUid,
        'A matching away copy is hidden while a distinct namesake remains online');
    check(!other.w.characterData.currentStatuses.length && other.el('#requestedMove').hidden,
        'A new login inherits no private requests from another login');
    await y.w.setTestOnline(true);
    await until(() => stateOf(y) === 'Online', 'Reconnect original browser');
    check(b.w.players.length === 4 && stateOf(other) === 'Online' && !errors.length,
        'Two concurrent logins stay distinct even when both use the same export');

    // Use another MC at the first table as an isolation check. Keep an
    // identical character export on two different logins at the second.
    const priorRoll = sheet.lastRoll?.id, priorJuice = sheet.juice;
    y.edit('#qItem','Prism gloves');
    y.edit('#qPhrase','Light the way!');
    y.edit('#qfactorUrl','https://example.invalid/hero.png');
    y.click('#portraitToggle');
    await until(()=>x.el('#newsList').textContent.includes('Light the way!') &&
        b.el('#inboxNews').textContent.includes('Prism gloves'), 'Activation announcement');
    check(sheet.selectedMove === 'strike-a-pose' && sheet.lastRoll?.id === priorRoll &&
        sheet.juice === priorJuice && y.el('#characterPortrait').src.endsWith('/hero.png') &&
        !a.el('#inboxNews').textContent, 'Q-Factor sets up a normal Pose, switches portrait and stays in this table');
    y.w.Math.random = ()=>0.95;
    y.click('#rollBtn');
    await until(()=>y.el('#juiceSpendingModal').open && sheet.juice >= priorJuice+2,'Pose reward after activation');
    y.click('#closeJuiceModalBtn');
    const earned = sheet.juice;
    y.click('#portraitToggle');
    await until(()=>x.el('#newsList').textContent.includes('civilian form'), 'Civilian announcement');
    check(sheet.currentPortraitMode==='civilian' && sheet.juice===earned &&
        x.w.document.querySelectorAll('#newsList p').length===2,'Returning never charges Juice or announces a form twice');

    y.click('#openNotebook');
    for(let i=0;i<3;i++)y.click('#cluesUp');
    const start = sheet.clues;
    y.edit('#clueQuestionInput','Personal reminder');
    y.click('#recordOnly');
    y.edit('#clueQuestionInput','Where is the key?');
    y.click('#askMC');
    const query=sheet.clueJournal[0];
    const selector='#inboxRows form[data-question="'+query.id+'"]';
    await until(()=>b.el(selector) && y.el('#clueQuestionsList').textContent.includes('Waiting for the MC'), 'Private inbox delivery');
    check(sheet.clues===start-2 && !b.el('#inboxRows').textContent.includes('Personal reminder') &&
        !a.el('#inboxRows').textContent && !other.el('#clueQuestionsList').textContent.includes(query.question),
        'Only explicitly sent questions arrive and each costs one Clue');
    b.click('[data-inbox]');
    b.edit(selector+' textarea','Inside the blue piano');
    y.edit('#clueQuestionsList textarea','Personal theory');
    y.click('#sendToMcBtn');
    await wait(150);
    check(b.el(selector+' textarea').value==='Inside the blue piano' &&
        b.w.document.querySelectorAll(selector).length===1 && sheet.clues===start-2,
        'Sheet updates preserve MC drafts without duplicating questions');
    b.click(selector+' button');
    await wait(150);
    if(b.el(selector+' .grow-error')?.textContent)throw Error(b.el(selector+' .grow-error').textContent);
    await until(()=>query.mcAnswer==='Inside the blue piano','Private answer');
    check(query.answer==='Personal theory' && !x.el('#newsList').textContent.includes('piano') &&
        !other.w.characterData.clueJournal.some(e=>e.id===query.id) && !query.shared,
        'Private answers reach only the asking login and preserve local notes');
    b.edit(selector+' input[name=tag]','Brass key');
    b.click(selector+' button');
    await wait(150);
    if(b.el(selector+' .grow-error')?.textContent)throw Error(b.el(selector+' .grow-error').textContent);
    await until(()=>query.discovery==='Brass key' && sheet.storyTags.some(t=>t.mcCreated&&t.name==='Brass key'),'Award discovery');
    check(hero().tags.story.includes('Brass key') && !other.w.characterData.storyTags.some(t=>t.name==='Brass key') &&
        y.el('#clueQuestionsList').textContent.includes('Brass key'), 'A discovery awards an ongoing tag only to its asker and links the notebook');
    y.edit('#clueQuestionInput','My secret lead');
    y.click('#askMC');
    const two=sheet.clueJournal[0];
    const publicForm='#inboxRows form[data-question="'+two.id+'"]';
    await until(()=>b.el(publicForm),'Second question');
    b.edit(publicForm+' textarea','The west gate is unlocked');
    b.click(publicForm+' input[type=checkbox]');
    b.click(publicForm+' button');
    await until(()=>two.shared && x.el('#newsList').textContent.includes('west gate') &&
        z.el('#newsList').textContent.includes('west gate'), 'Public answer');
    check(!x.el('#newsList').textContent.includes('secret lead') && !a.el('#inboxNews').textContent &&
        sheet.clues===start-3 && !two.discovery && !errors.length,'Public answer shares only the answer and never grants an automatic tag');
    y.click('#exportBtn');
    const savedJournal = JSON.parse(await y.w.exported.text()).clueJournal;
    check(savedJournal[1].discovery==='Brass key' && savedJournal[1].mcAnswer==='Inside the blue piano',
        'Linked discovery and private answer survive export');



}

(async () => {
    let result;
    try {
        await run();
        result = 'PASS ' + checks.length;
    } catch (error) {
        result = 'FAIL ' + error.message + '\n' + error.stack;
    }
    report.textContent = result + '\n' + checks.join('\n');
    await fetch('/result', {method:'POST', body:report.textContent});
})();
