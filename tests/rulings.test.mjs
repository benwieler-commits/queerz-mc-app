import test from 'node:test';
import assert from 'node:assert/strict';
import {sameTags,weaknesses} from '../shared/progression.js';
import {validRuling} from '../rulings.js';
const sample=()=>({characterId:'hero',themes:['rainbow','anchor'].map((type,i)=>({type,themeCategory:i?'Goal':'Signature',
  powerTags:['Light','Voice','Shield','',''],unlockedTags:3,burntPowerTags:[],weaknessTag:'Rash',growth:2,upgrades:0,locked:true,shade:2,release:2})),
  clickedTags:[],storyTags:[],evolution:0});
test('Rulings bind to a character, seat, move, request and named slot',()=>{
 const s=sample(), tags=weaknesses(s.themes);
 s.weaknessRequest={id:'r',move:'slay',tags};
 const q={uid:'a',id:'q',request:'r',characterId:'hero',state:'approved',move:'slay',tags};
 assert.ok(validRuling(s,q,'a'));assert.ok(sameTags(tags,tags.toReversed()));
 assert.ok(validRuling(s,{...q,tags:tags.slice(1)},'a'));
 for(const alt of [{request:'stale'},{move:'care'},{uid:'b'},{characterId:'wrong'},{tags:[tags[0],tags[0]]}])
  assert.equal(validRuling(s,{...q,...alt},'a'),false);
 s.themes[0].weaknessTag='Changed';assert.equal(validRuling(s,q,'a'),false);
});
