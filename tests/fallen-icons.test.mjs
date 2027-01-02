import {chapters,resolveCampaign,restoreArc,record,route,rootId,results,canOpen,finale} from '../arc.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const pack=chapters.map(f=>JSON.parse(readFileSync("campaigns/"+f)));
const base=JSON.parse(readFileSync('campaigns/jesters-last-laugh-campaign.json'));
const counts=[0,0,0,0,0,0], variants=[new Set(),new Set(),new Set(),new Set()];
function walk(arc,n){
 if(n>5)return;
 const r=route(arc,n), x=resolveCampaign(base,pack,arc,n),c=x.chapters[0];counts[n]++;
 if(n<4)variants[n].add(r.letter);
 assert.equal(c.number,n);
 if(n>1)for(const s of c.scenes){
  assert(x.locations.some(p=>p.id===s.location));
  assert(s.npcs.every(key=>x.npcs.some(p=>p.id===key)));
  assert(s.content?.length>40);
  assert(s.tags.length&&s.mcGuide.stuckPoints.length&&s.mcGuide.importantNPCNotes);
  assert(c.mcNotes.length>1000&&c.innerSpace.mcGuide.stuckPoints.length&&c.innerSpace.tags.length);
  for(const m of s.music)assert(x.music.some(t=>t.id===m));
 }
 if(n===2){
  assert.equal(x.storyTags.previous.includes('Reformed Comedian Contact-2'),r.letter==='A');
  assert.equal(x.storyTags.previous.includes("Danny's Vendetta"),r.letter==='C');
 }
 if(n===5)assert.equal(x.locations.some(p=>p.id==='cafe-greenwich'),!!r.allies.length);
 if(n===4)assert.equal(c.scenes.at(-1).encounter.enemies[0].ignoranceLimit,8+2*r.foes.length);
 if(n===5){
  assert.equal(c.scenes.some(s=>s.number===3),!!r.allies.length);
  assert.equal(c.scenes[1].encounter.enemies.length,r.foes.length?3:2);
  assert.equal(c.scenes.at(-1).content.includes('United Rainbow (All 4 Icons'),r.allies.length===4);
  assert.deepEqual(c.aftermath.outcomes.map(o=>o.condition),finale);
  assert(!c.aftermath.outcomes.at(-1).followUp);
  assert.equal(c.aftermath.outcomes[0].tags.includes('Five Icons Redeemed'),r.allies.length===4);
 }
 for(const value of n===5?finale:results){
  const next=structuredClone(arc);record(next,n,value);next.pages[n]={script:{flags:{}}};
  const copy=restoreArc(JSON.parse(JSON.stringify({fallenIcons:next,campaign:{id:rootId,chapter:n}})));
  assert.deepEqual(copy,next);walk(copy,n+1);
 }
}
walk(restoreArc({}),1);
assert.deepEqual(counts.slice(1),[1,3,9,27,81]);
assert.deepEqual(variants[3],new Set('ABCDEFGHI'));
console.log('Pass',counts.slice(1), 'chapters incl. 324 final save round-trips');
const migrated=restoreArc({campaign:{id:rootId,chapter:1},script:{branchChoices:{aftermath:'partial'}}});
assert.equal(route(migrated,2).letter,'B');
assert.equal(canOpen(migrated,3),false);
record(migrated,2,'redeemed');
assert.equal(route(migrated,3).letter,'D');
record(migrated,1,'lost');
assert.equal(route(migrated,2).letter,'C');
assert.equal(canOpen(migrated,3),false);
import test from 'node:test';
import {preparation} from '../arc.js';
test('Revised openings use only their available anchors and opponents',()=>{
 const open=pack[1].continuity.openings;
 assert.deepEqual(Object.values(open).map(o=>o.anchorIds.length),[10,2,6,10,10,2,6,0,0]);
 for(const o of Object.values(open))assert(o.content.length>1300&&o.tags.length);
 assert.equal(preparation(open.D,'D',{shortcut:true}).reverts,true);
 assert.equal(preparation(open.C,'C',{shortcut:true}).reverts,false);
 const story=restoreArc({});
 for(const [letter,number] of Object.entries({A:0,B:0,C:1,D:0,E:0,F:1,G:0,H:0,I:2})){
  const i=letter.charCodeAt(0)-65;
  record(story,1,results[Math.floor(i/3)]);record(story,2,results[i%3]);
  const c=resolveCampaign(base,pack,story,3).chapters[0];
  assert.equal(c.scenes[3].encounter.enemies.length,pack[1].chapters[0].scenes[3].encounter.enemies.length+number);
 }
});
