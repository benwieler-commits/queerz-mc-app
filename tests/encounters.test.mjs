import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { changeEncounter, resolution, shiftPressure, shiftRejection, prepareRescue } from '../encounters.js';
const load = name => JSON.parse(readFileSync('campaigns/'+name+'.json','utf8')).chapters[0];
const chapter = load('jesters-last-laugh-campaign');
const scene = chapter.scenes[3];
const inner = chapter.innerSpace;
const kaylin = load('campaign-chapter1-kaylin-vale');
test('The apartment suspends all enemies and resuming restores all counters and the target',()=>{
    const live = changeEncounter({},scene,'jester',1);
    live.selectedEnemyIndex=1;
    const trackers=Object.values(live.enemyTrackers);
    trackers[0].ignorance=2;
    trackers[1].ignorance=1;
    const paused=changeEncounter(live,null);
    assert.equal(paused.active,false);
    assert.deepEqual(paused.enemies,[]);
    const copy=JSON.parse(JSON.stringify(paused));
    assert.deepEqual(changeEncounter(copy,scene,'jester',1),live);
    for(const [id,n] of [['jester',2],['other',1]]){
        const clean=changeEncounter(copy,scene,id,n);
        assert.equal(clean.selectedEnemyIndex,0);
        assert.ok(Object.values(clean.enemyTrackers).every(t=>t.ignorance===0));
    }
});
test('Moves supply named, tiered Resist choices and the collective has a numeric limit',()=>{
    const [d,p]=scene.encounter.enemies;
    assert.deepEqual(d.moves.flatMap(m=>m.statusApplied||[]),['insecure-2','afraid-to-show-softness-2']);
    assert.equal(p.ignoranceLimit,3);
    assert.ok(p.moves.some(m=>m.statusApplied?.includes('overwhelmed-2')));
});
test('Reminders have no score and the ejection countdown is reversible, bounded and chapter-specific',()=>{
    const state={moments:[0,1,2,3,4]};
    const result=(a,b,data=inner)=>resolution(data,{youAreEnough:a,proveYourWorth:b},state);
    assert.equal(result(5,4),'');
    assert.equal(result(6,4),'redeemed');
    assert.equal(result(4,5),'partial');
    assert.equal(result(6,5),'review');
    for(let i=0;i<4;i++) shiftPressure(state,inner.ejection.max,1);
    assert.equal(state.ejection,3);
    assert.equal(result(3,4),'lost');
    assert.equal(result(0,0,kaylin.innerSpace),'');
    assert.equal(result(0,99,kaylin.innerSpace),'lost');
    shiftPressure(state,3,-1);
    assert.equal(result(3,4),'');
    shiftPressure(state,3,-5);
    assert.equal(state.ejection,0);
});

test('Danny’s countdown stacks tier-1 effects and can undo the pip across saves',()=>{
    let state={};
    const steps=[];
    assert.equal(inner.ejection.mode,'rejection-tier-one');
    for(const amount of [-1,1,1,1,1,1,-1,-1,-1,-1]){
        shiftRejection(state,amount);
        state=JSON.parse(JSON.stringify(state));
        steps.push(state.ejection+(state.rejectionPip?'p':''));
        assert.equal(resolution(inner,{youAreEnough:0,proveYourWorth:0},state),state.ejection===3?'lost':'');
    }
    assert.deepEqual(steps,['0','1','2','2p','3','3','2p','2','1','0']);
});
test('Legacy rejection and ejection never award a rescue or eject a new party',()=>{
    const state={ejection:3,moments:[3],branchChoices:{aftermath:'partial'}};
    const clocks={youAreEnough:2,proveYourWorth:5};
    prepareRescue(state,clocks);
    assert.deepEqual(state.oldApartment,{rejection:5,ejection:3,moments:[3]});
    assert.equal(state.branchChoices.aftermath,'partial');
    assert.equal(clocks.youAreEnough,2);
    assert.equal(resolution(inner,clocks,state),'');
    clocks.proveYourWorth=5;
    prepareRescue(state,clocks);
    assert.equal(resolution(inner,clocks,state),'partial');
});
