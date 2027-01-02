import test from 'node:test';
import assert from 'node:assert/strict';
import {collect, decide} from '../shared/inbox.js';

const id = '3cf83a9a-71ce-4acf-afdb-afdb7a561517';
const hero = 'same-id';
const question = {id,hero,question:'A private question'};
const sheets = {
    alice:{name:'Echo',characterId:hero,questions:[question]},
    bob:{name:'Echo',characterId:hero}
};
const action = {uid:'alice',hero,id,answer:'The doors are open.',share:true,tag:'Spare key',
    player:{sessionId:'alice',characterId:hero,storyTags:['Existing']}};

test('Only collect the current connected hero and accept a delivery once', () => {
    const desk = {};
    assert.equal(collect(desk,sheets,{alice:{tab:'previous'}}),false);
    const presence = {alice:{tab:hero}};
    assert.equal(collect(desk,sheets,presence),true);
    assert.equal(collect(desk,sheets,presence),false);
    const swapped = {alice:{...sheets.alice,characterId:'new'}};
    assert.throws(()=>decide(desk,swapped,action),/sheet changed/);
    assert.equal(collect(desk,swapped,{alice:{tab:'new'}}),true);
    assert.equal(desk.to.alice.inquiries,undefined);
});

test('An answer and award can travel together without giving the table the question or tag', () => {
    const desk = {};
    collect(desk,sheets,{alice:{tab:hero}});
    decide(desk,sheets,action);
    assert.deepEqual(desk.to.alice.player.storyTags,['Existing','Spare key']);
    assert.equal(desk.to.alice.inquiries.rows[id].tag,'Spare key');
    assert.deepEqual(desk.to.bob,{news:[{id:'alice-'+id,kind:'discovery',line:action.answer}]});
    assert.throws(()=>decide(desk,sheets,action),/Already answered/);
    assert.throws(()=>decide(desk,sheets,{...action,answer:''}),/award/);
    assert.equal(desk.news.length,1);
});
