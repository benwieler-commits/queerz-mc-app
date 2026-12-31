import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { changeEncounter, resolution, shiftPressure } from '../encounters.js';
const load = name => JSON.parse(readFileSync('campaigns/'+name+'.json','utf8')).chapters[0];
const chapter = load('jesters-last-laugh-campaign');
const scene = chapter.scenes[2];
const inner = chapter.innerSpace;
const kaylin = load('campaign-chapter1-kaylin-vale');
test('The apartment suspends both enemies and resuming restores both counters and the target',()=>{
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
    assert.deepEqual(d.moves.flatMap(m=>m.statusApplied||[]),['self-doubting-1','mocked-1','insecure-2','restrained-3','brutally-honest-2']);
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
