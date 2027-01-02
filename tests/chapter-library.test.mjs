import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compileChapter} from '../shared/chapters.js';
import {outline,sample} from '../shared/chapter-library.js';
import {chapters,record,restoreArc,resolveCampaign} from '../arc.js';

const get=file=>JSON.parse(readFileSync('campaigns/'+file,'utf8'));
const first=get('jesters-last-laugh-campaign.json');
const books=chapters.map(get);

test('The full Jester manuscript keeps investigation, optional encounters and the show distinct',()=>{
    const c=first.chapters[0];
    const [cafe,street,cellar,show]=c.scenes;
    assert.match(cafe.content,/third incident this week/);
    assert.equal(street.content.match(/Reply [123]:/g).length,9);
    assert.deepEqual(street.encounter.enemies.map(v=>v.ignoranceLimit),[2,2]);
    assert.ok(street.tags.includes('Early Warning'));
    assert.match(cellar.content,/Hostess \(Sarah\)/);
    assert.equal(cellar.content.match(/Entry \d/g).length,3);
    assert.equal(cellar.encounter,undefined);
    assert.deepEqual(show.encounter.enemies.map(v=>v.ignoranceLimit),[5,3,2]);
    assert.equal(c.innerSpace.number,5);
    assert.match(c.innerSpace.description,/Queens, circa 1978/);
    assert.match(c.mcNotes,/Improvisation Hooks/);
    assert.match(c.scalingAndPacing.content,/Six or more/);
    for(const s of c.scenes){
        assert(first.locations.some(l=>l.id===s.location));
        assert(s.npcs.every(id=>first.npcs.some(n=>n.id===id)));
        assert(s.music.every(id=>first.music.some(m=>m.id===id)));
    }
    for(const o of c.aftermath.outcomes){
        const arc=restoreArc({});
        record(arc,1,o.condition);
        const second=resolveCampaign(first,books,arc,2);
        assert.deepEqual(second.storyTags.previous,o.tags);
        assert.ok(second.chapters[0].scenes[0].name.startsWith(o.nextVariation+' · '));
    }
});

test('Every bundled chapter preserves its playable script, controls and conditional openings through its outline',()=>{
    for(const data of [first,...books]){
        const before=structuredClone(data);
        const imported=compileChapter(outline(data),data).data;
        assert.deepEqual(imported,before);
        assert.deepEqual(data,before);
    }
});

test('Editing only 1I preserves the other openings and reaches the right table',()=>{
    const chapter=books[1];
    const md=outline(chapter);
    const version=md.replace(/(## Scene 1I: .+\n)/,'$1\nA different arrival.\n');
    const revised=compileChapter(version,chapter).data;
    assert.deepEqual(revised.continuity.openings.A,chapter.continuity.openings.A);
    const arc=restoreArc({});
    record(arc,1,'lost');
    record(arc,2,'lost');
    const active=resolveCampaign(first,[books[0],revised,...books.slice(2)],arc,3);
    assert.match(active.chapters[0].scenes[0].content,/A different arrival/);
    assert.throws(()=>compileChapter(md.replace(/## Scene 1I: .+/,'Missing'),chapter),/1I/);
    assert.throws(()=>compileChapter(md,books[0]),/must match/);
});

test('Independent Markdown builds the assets, tags, encounter, two clocks and three endings',()=>{
    const {data}=compileChapter('\uFEFF'+sample.replaceAll('\n','\r\n'));
    const c=data.chapters[0];
    assert.equal(data.locations[0].name,'Central Station');
    assert.equal(data.npcs.length,2);
    assert.deepEqual(c.scenes[0].tags,['Old timetable','Missing ticket']);
    assert.equal(c.scenes[1].encounter.enemies[0].ignoranceLimit,4);
    assert.deepEqual(c.scenes[1].encounter.quickStatusEffects.harmful,['disoriented-2']);
    assert.deepEqual(Object.values(c.innerSpace.counters).map(v=>v.max),[6,5]);
    assert.deepEqual(c.aftermath.outcomes.map(o=>o.condition),['redeemed','partial','lost']);
    assert.deepEqual(c.aftermath.outcomes[0].tags,['A trusted guide']);
    assert.match(c.mcNotes,/child/);
    assert.equal(data.checkpoints.length,2);
});
test('Invalid manuscripts stop before registration',()=>{
    for(const source of ['',sample+'<b>',sample.replace('Scene 1','Scene 2'),sample.replace('Scene 2','Scene 4'),
        sample.replace('disoriented-2','bad status'),sample.replace('@enemy:','@enemyx:'),sample.replace('Trust | 6','Trust | 100')]){
        assert.throws(()=>compileChapter(source));
    }
});


test('The editable Chapter 1 imports as the bundled chapter with all tag menus and a separate failure track',()=>{
    const md=readFileSync('campaigns/Jesters-Last-Laugh-Playtest.md','utf8');
    const {data}=compileChapter(md,first);
    assert.deepEqual(data,first);
    const c=data.chapters[0], inner=c.innerSpace;
    assert.deepEqual([...c.scenes,inner].map(s=>s.tags.length),[3,8,6,6,6]);
    assert.ok([...Object.values(data.storyTags).flat(),...c.aftermath.outcomes.flatMap(o=>o.tags)].every(tag=>!/-\d+$/.test(tag)));
    assert.deepEqual(Object.values(inner.counters).map(s=>[s.label,s.max,s.outcome]),
        [['Accept Himself',6,'redeemed'],['Let Them Go',5,'partial']]);
    assert.deepEqual(inner.threats,[['Crushing Reality · one hero','overwhelmed-2']]);
    assert.equal(c.scenes[3].encounter.enemies[2].moves[0].statusApplied[0],'restrained-2');
});
