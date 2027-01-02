import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { awardGroups } from '../quick-awards.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const chapter = name => JSON.parse(readFileSync(resolve(root, 'campaigns', name + '.json'), 'utf8'));

test('Switching chapters keeps shared tags and isolates story-specific awards', () => {
    const danny = chapter('jesters-last-laugh-campaign');
    const kaylin = chapter('campaign-chapter1-kaylin-vale');
    for (const c of [kaylin, danny, kaylin]) {
        const all = awardGroups(c).flatMap(g => g.tags);
        assert.deepEqual(all, Object.values(c.storyTags).flat());
        assert.ok(all.includes(c===danny?"Mama Jay's Introduction":"Mama Jay's Blessing"));
        assert.equal(all.includes("Read Danny's Journal"), c === danny);
        assert.equal(all.includes('Jade Exchange Flyer'), c === kaylin);
        assert.equal(all.includes('Early Warning'), c === danny);
    }
});

test('No fallback campaign or invalid labels on custom tables', () => {
    for (const c of [undefined, {}, { storyTags: { bad: [null, {}, '  '] } }]) {
        assert.deepEqual(awardGroups(c), []);
    }
    assert.deepEqual(awardGroups({ storyTags: [' Ticket ', 'Ticket'] }), [{ title: 'General', tags: ['Ticket'] }]);
});
