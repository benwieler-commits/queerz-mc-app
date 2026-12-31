import {activeTable} from './table-session.js';
import {sendRound} from './desk.js';
import {button,node,menu,dialog,describe,careFields,adjust,activities} from './shared/downtime.js';

export function hostDowntime({players,roster,save,notify,local,changed}){
 let round=null,busy=false,panel=null,editor=null,notice='',ready=false,ending=false;
 const shortcuts=Array.from(document.querySelectorAll('[data-rest]'));
 const main=document.getElementById('downtimeBtn');
 const live=()=>players().filter(p=>p.sessionId&&p.characterId);
 const entry=p=>round?.entries[p.sessionId];
 function render(){
  const seats=live(),done=seats.filter(p=>entry(p)?.state==='done').length;
  const open=round?.open,waiting=Object.values(round?.entries||{}).filter(e=>e.state==='waiting').length;
  for(const b of [...shortcuts,main]){
   b.disabled=busy||!ready;
   b.classList.toggle('active',!!open);
   b.textContent=open?(waiting?'Care · '+waiting:'Downtime '+done+'/'+seats.length):b===main&&activeTable?'Start downtime':'Downtime';
  }
  changed?.();
  if(!panel?.d.open)return;
  const {body}=panel;
  while(body.children.length>1)body.lastElementChild.remove();
  if(!activeTable){
   body.append(node('p','Start a live table for automatic tracking. In person, have everyone choose one activity on their own sheet. The MC rules on care.'));
   for(const [name,hint] of Object.values(activities))body.append(node('p',name+' · '+hint));
   return;
  }
  body.append(node('p',open?'One activity per hero. Play it out or use a montage. You only need to rule on care.':'Open a break for everyone at this table. Players choose one activity each.'));
  if(open||round){
   body.append(node('strong',(open?'Ready':'Last break')+' · '+done+' of '+seats.length));
   if(!seats.length)body.append(node('p','Waiting for players to join.'));
   for(const p of seats){
    const e=entry(p),row=node('div',null,'rest-row');
    row.append(node('strong',p.name),node('p',e?({done:'Done',waiting:'Needs MC',applying:'Syncing',cancelled:'Closed'}[e.state]+' · '+describe(e)):(open?'Choosing…':'No choice')));
    if(e?.note)row.append(node('p',e.note));
    if(open&&e?.state==='waiting')row.append(button('Review care · '+p.name,()=>care(p,e),true));
    body.append(row);
   }
  }
  if(ending&&open){
   body.append(node('p','Some players have not finished. Ending now closes unanswered care requests and skips unchosen activities.'));
   body.append(button('Keep open',()=>{ending=false;render();}),button('End anyway',()=>send('end'),true));
  }else{
   const b=button(open?'End downtime':'Start downtime',()=>{
    if(open&&done<seats.length){ending=true;render();}
    else send(open?'end':'start');
   },true);b.disabled=busy;body.append(b);
  }
  if(notice)body.append(node('p',notice,'grow-error'));
 }
 async function send(action){
  if(busy||!activeTable)return;
  const table=activeTable;
  const id=action==='start'?crypto.randomUUID():round.id;
  busy=true;notice='';render();
  try{
   await sendRound(table,{id,action});
   if(table!==activeTable)return;
   if(action==='end')panel?.d.close();
   notify(action==='start'?'Downtime opened for everyone.':'Downtime ended.');
  }catch(err){notice=err.message;notify(notice);}
  finally{busy=false;ending=false;render();}
 }
 function care(actor,e){
  const table=activeTable,roundId=round.id;
  editor=dialog('Resolve care');
  const {body,d}=editor;
  body.append(node('p',actor.name+' · '+(e.note||'Self-care')),node('p','Choose which negative statuses ease. Keep the others unchanged.'));
  const options=(e.other?live():[actor]).map(p=>[p.sessionId,p.name]);
  const who=menu(body,'Receiving care',options);
  const list=node('section'),error=node('p',null,'grow-error');
  const confirm=button('Apply care',submit,true);
  body.append(list,error,confirm);
  let target,mc,own,signature;
  const fingerprint=p=>JSON.stringify([p.characterId,p.tags.status,p.playerTags.status.map(t=>[t.name,t.modifier])]);
  function draw(){
   target=live().find(p=>p.sessionId===who.value);
   list.replaceChildren();confirm.disabled=!target;error.textContent='';
   if(!target){error.textContent='That hero left the table.';return;}
   signature=fingerprint(target);
   mc=careFields(list,target.tags.status,'MC');
   own=careFields(list,target.playerTags.status,'Player');
   if(!list.children.length)list.append(node('p','No negative statuses on this sheet. You can resolve care in the story.'));
   const preview=()=>{
    const n=mc().length+own().length;
    confirm.textContent=n?'Apply care · '+n+' changed':'Finish with no status change';
   };
   list.onchange=preview;preview();
  }
  who.onchange=draw;draw();
  async function submit(){
   if(busy)return;
   const p=live().find(p=>p.sessionId===who.value);
   if(!p||fingerprint(p)!==signature){draw();error.textContent='The sheet changed. Review the current statuses.';return;}
   const changes=own(),hostChanges=mc(),count=changes.length+hostChanges.length;
   const changeText=[...hostChanges,...changes].map(c=>c.name+(c.after?' · tier '+(-c.before)+' to '+(-c.after):' cleared')).join(', ');
   const result=('Care for '+p.name+' · '+(changeText||'no status change')).slice(0,160);
   const after=adjust(p.tags.status,hostChanges);
   const before=p.tags.status;
   let payload;
   if(hostChanges.length){
    p.tags.status=after;
    try{payload=roster().players;}finally{p.tags.status=before;}
   }
   busy=true;confirm.disabled=true;
   try{
    await sendRound(table,{action:'care',id:roundId,seat:actor.sessionId,key:e.key,target:p.sessionId,
     characterId:p.characterId,changes,roster:payload,result});
    if(table!==activeTable)return;
    if(hostChanges.length){p.tags.status=after;save();}
    d.close();notify(result);
   }catch(err){error.textContent=err.message;}
   finally{busy=false;confirm.disabled=false;render();}
  }
  d.showModal();
 }
 function show(){
  if(panel?.d.open)return;
  panel=dialog('Downtime');ending=false;notice='';panel.d.showModal();render();
 }
 function bind(table){
  editor?.d.close();panel?.d.close();
  round=null;ready=!table;busy=false;local(false);render();
  if(!table)return;
  table.listen(table.ref('desk/round'),snap=>{
   const prev=round?.id;
   round=snap.val();if(round)round.entries??={};ready=true;local(!!round?.open);
   if(!round?.open||round.id!==prev)editor?.d.close();
   render();
  });
 }
 for(const b of shortcuts)b.onclick=show;
 main.onclick=()=>{show();if(activeTable&&!round?.open&&!busy)send('start');};
 return {render,show,bind,current:()=>round};
}
