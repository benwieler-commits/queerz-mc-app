import {moves,weaknesses,perks} from './shared/progression.js';
import {activeTable} from './table-session.js';
import {broadcast} from './firebase-broadcast.js';
function el(tag,text,cls) {
 const n=document.createElement(tag);
 if(text)n.textContent=text;
 if(cls)n.className=cls;
 return n;
}
function button(text,click){
 const n=el('button',text,'grow-button');n.type='button';n.onclick=click;return n;
}
function eligible(player) {return player.weaknessRequest?.id&&Array.isArray(player.weaknessRequest.tags);}
export function showInbox(players,prompts,label) {
 let inbox=document.getElementById('weak-inbox');
 if(!inbox){inbox=el('div');inbox.id='weak-inbox';document.body.append(inbox);}
 inbox.replaceChildren();
 if(!activeTable)return;
 for(const p of players){
  if(!p.sessionId||!eligible(p)||prompts['weakness_'+p.sessionId]?.request===p.weaknessRequest.id)continue;
  inbox.append(button('Review weakness · '+label(p),()=>review(p,label(p),p.weaknessRequest)));
 }
}
export function weaknessPanel(p,label,prompts) {
 const wrap=el('div',null,'growth-host');
 const q=prompts['weakness_'+p.sessionId];
 const active=q&&q.characterId===p.characterId&&q.state==='approved';
 const request=eligible(p)&&p.weaknessRequest.id!==q?.request?p.weaknessRequest:null;
 if(request)wrap.append(button('Review weakness',()=>review(p,label,request)));
 else if(active)wrap.append(el('span','Approved · '+moves[q.move]+' · Waiting for roll'));
 else if(weaknesses(p.themes).length)wrap.append(button('Invoke weakness',()=>review(p,label,null)));
 const summary=el('details');summary.append(el('summary','Growth & improvements · Evolution '+(p.evolution||0)+'/5'));
 const dev=p.development;
 if(dev?.latest)wrap.append(el('strong','Latest change · '+dev.latest));
 if(dev?.ready)wrap.append(el('p','Moments ready · '+dev.ready));
 if(dev?.state)wrap.append(el('p',dev.state));
 if(Array.isArray(dev?.rewards))for(const title of dev.rewards)summary.append(el('p',title));
 for(const [i,t] of p.themes.entries()){
  if(!t)continue;
  if(t.crossing){summary.append(el('p',t.name+' · Theme out of play'));continue;}
  const track=t.type==='rainbow'?'Shade':'Release',n=t[track.toLowerCase()]||0;
  if(n===3)wrap.append(el('p',t.name+' · '+track+' full · Review pending'));
  summary.append(el('small',track+' '+n+'/3'+(t.emerging?' · Emerging':'')));
  summary.append(el('p',(i+1)+' · '+t.name+' · '+t.growth+'/3 Growth'+(t.upgrades?' · '+t.upgrades+' ready':'')));
  for(const perk of perks(t))summary.append(el('small',[perk.name,moves[perk.move],perk.detail].filter(Boolean).join(' · ')));
 }
 wrap.append(summary);return wrap;
}
function review(player,name,request){
 const table=activeTable,uid=player.sessionId,characterId=player.characterId;
 const dialog=el('dialog',null,'grow-dialog');
 dialog.setAttribute('aria-label','Weakness ruling');
 const pane=el('div',null,'grow-pane');
 pane.append(el('small',request?'PLAYER REQUEST':'MC INVOCATION'),el('h2',name),
  el('p','Choose the weaknesses that directly hinder this move. Each costs 1 Power and earns 1 Growth on its theme when rolled.'));
 const move=el('select');move.setAttribute('aria-label','Core move');
 for(const [id,title] of Object.entries(moves))move.add(new Option(title,id));
 move.value=request?.move||player.selectedMove||'be-vulnerable';move.disabled=!!request;
 pane.append(move);
 const list=weaknesses(player.themes);
 const rows=[];
 for(const w of list){
  const wanted=request?.tags.some(t=>t.key===w.key&&t.name===w.name);
  if(request&&!wanted)continue;
  const row=el('label',null,'weak-option'),check=el('input');
  check.type='checkbox';check.checked=!!wanted;
  row.append(check,document.createTextNode(w.name+' · '+(w.i+1)+' '+player.themes[w.i].name));pane.append(row);rows.push([check,w]);
 }
 const error=el('p',null,'grow-error'),footer=el('footer');
 async function decide(decline){
  const tags=decline?[]:rows.filter(([c])=>c.checked).map(([,w])=>w);
  if(!tags.length&&!decline){error.textContent='Select a weakness first.';return;}
  if(table!==activeTable){dialog.close();return;}
  footer.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{
   await broadcast({tagsOnly:true,['prompts/weakness_'+uid]:{uid,characterId,id:crypto.randomUUID(),request:request?.id||null,
    state:decline?'declined':'approved',move:move.value,tags}});
   dialog.close();
  }catch(err){error.textContent=err.message;footer.querySelectorAll('button').forEach(b=>b.disabled=false);}
 }
 footer.append(button('Cancel',()=>dialog.close()));
 if(request)footer.append(button('Decline',()=>decide(true)));
 const yes=button(request?'Approve selected':'Invoke for this move',()=>decide(false));yes.classList.add('gold');
 footer.append(yes);pane.append(error,footer);dialog.append(pane);dialog.onclose=()=>dialog.remove();
 document.body.append(dialog);dialog.showModal();
}
