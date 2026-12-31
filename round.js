// All round operations go through the MC's Firebase transaction.
// Keep a player's choice private to that seat and the host.
function requireThat(ok,message){
 if(!ok)throw Object.assign(new Error(message),{status:409});
}
const short=v=>typeof v==='string'&&v.length<=160?v.trim():'';
const id=v=>typeof v==='string'&&/^[a-f0-9-]{32,36}$/.test(v);
export function viewRound(r,uid){
 if(!r)return null;
 const mine=r.entries[uid];
 return {id:r.id,open:r.open,entry:mine&&{...mine,care:undefined},
   deliveries:Object.values(r.entries).filter(e=>e.care?.uid===uid&&!e.care.done).map(e=>e.care)};
}
export function changeRound(room,uid,host,v){
 const r=room.downtime;
 requireThat(id(v?.id),'Check the downtime round.');
 if(host&&v.action==='start'){
  requireThat(!r?.open&&r?.id!==v.id,'Downtime already started. Refresh the table.');
  room.downtime={id:v.id,open:true,entries:{}};
  return;
 }
 requireThat(r?.id===v.id,'This downtime has changed. Reopen the activity list.');
 if(host){
  requireThat(r.open,'Downtime has ended.');
  if(v.action==='end'){
   r.open=false;
   for(const e of Object.values(r.entries))if(e.state==='waiting')e.state='cancelled';
   return;
  }
  const e=r.entries[v.seat];
  requireThat(v.action==='care'&&e?.kind==='care'&&e.state==='waiting'&&e.key===v.key,'This care request changed.');
  const target=room.playerCharacters[v.target];
  requireThat(target&&target.characterId===v.characterId,'Check the recipient.');
  requireThat(e.other||v.seat===v.target,'Check the care request.');
  const changes=v.changes;
  requireThat(Array.isArray(changes)&&changes.length<=60,'Check the status list.');
  const used=new Set();
  for(const c of changes){
   const old=target.currentStatuses[c.index];
   requireThat(Number.isInteger(c.index)&&!used.has(c.index)&&old&&old.name===c.name&&old.modifier===c.before&&
    c.before<0&&Number.isInteger(c.after)&&c.after>c.before&&c.after<=0,'Status changed. Review the latest sheet.');
   used.add(c.index);
  }
  if(changes.length){
   requireThat(!Object.values(r.entries).some(x=>x.care?.uid===v.target&&!x.care.done),'Wait for the first care change to sync.');
   e.care={key:e.key,uid:v.target,characterId:v.characterId,changes};
  }
  // Update MC-owned statuses in the same transaction as the ruling.
  if(v.roster){
   requireThat(Array.isArray(v.roster)&&v.roster.length<=100,'Check the table roster.');
   room.mcBroadcast.players=v.roster;
  }
  e.result=short(v.result);
  e.state=changes.length?'applying':'done';
  return;
 }
 const sheet=room.playerCharacters[uid];
 requireThat(room.members[uid]&&sheet&&sheet.characterId===v.characterId,'Send your current hero to the MC first.');
 const current=r.entries[uid];
 if(v.action==='ack'){
  const entry=Object.values(r.entries).find(e=>e.key===v.key);
  requireThat(entry&&entry.state!=='waiting'&&entry.state!=='cancelled','This result is unavailable.');
  if(entry.care){
   requireThat(entry.care.uid===uid&&entry.care.characterId===v.characterId,'Check the care recipient.');
   entry.care.done=true;
  }else requireThat(entry===current&&entry.characterId===v.characterId,'Check your own choice.');
  entry.state='done';return;
 }
 requireThat(r.open,'Downtime has ended.');
 if(v.action==='withdraw'){
  requireThat(current?.state==='waiting'&&current.key===v.key&&current.characterId===v.characterId,'The MC already resolved this request.');
  delete r.entries[uid];return;
 }
 requireThat(v.action==='choose'&&id(v.key)&&!current&&!Object.values(r.entries).some(e=>e.characterId===v.characterId||e.key===v.key),
    'This seat or hero has already chosen an activity.');
 const {kind,slot,effect,clues}=v;
 requireThat(['train','attend','care','deepen','prepare','recover'].includes(kind),'Choose one activity.');
 const entry={kind,key:v.key,characterId:sheet.characterId,name:sheet.name,note:short(v.note),state:kind==='care'?'waiting':'applying'};
 if(kind==='train'||kind==='attend'){
  const t=sheet.themes[slot],track=kind==='train'?'shade':'release';
  requireThat(Number.isInteger(slot)&&t&&!t.crossing&&t.type===(kind==='train'?'rainbow':'anchor'),'Choose an active matching theme.');
  requireThat(effect==='growth'||(effect===track&&t[track]>0),'Choose an available benefit.');
  entry.slot=slot;entry.theme=t.name;entry.effect=effect;
  entry.both=kind==='attend'&&t.release>0&&Array.isArray(t.perks)&&t.perks.some(p=>p.name==='Better Together Forever');
 }
 if(kind==='deepen'){
  requireThat(Number.isInteger(clues)&&clues>=0&&clues<=3,'Split exactly three points.');
  entry.clues=clues;
 }
 if(kind==='recover')requireThat(sheet.themes.some(t=>t.burntWeakness||t.burntPowerTags?.includes(true)),'No burnt tags left to recover.');
 if(kind==='care'){
  entry.other=v.other===true;
  requireThat(!entry.other||entry.note,'Tell the MC who you are helping.');
 }
 r.entries[uid]=entry;
}
