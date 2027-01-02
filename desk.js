// The MC is the only writer to desk. Clients can read just their own delivery.
// Keep the public scene and music outside this transaction.
import {runTransaction} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import {collect, decide} from './shared/inbox.js';
import {activeTable} from './table-session.js';
import {changeRound,viewRound} from './round.js';
import {validRuling} from './rulings.js';

export function safeSnapshot(data) {
    return JSON.parse(JSON.stringify(data), (k,v) => {
        if (['__proto__','prototype','constructor'].includes(k)) return undefined;
        return typeof v === 'string' ? v.replaceAll('<','‹').replaceAll('>','›') : v;
    });
}
const state = new WeakMap();
const seat = (desk,uid) => desk.to[uid] ??= {};
function roster(desk,players) {
    for (const item of Object.values(desk.to)) delete item.player;
    for (const p of players) if (p.sessionId) seat(desk,p.sessionId).player=p;
}
function transact(table,change) {
    const ctx=state.get(table);
    if (!ctx || table!==activeTable) throw Error('Reconnect to the table.');
    let failure;
    return runTransaction(table.ref('desk'),current=>{
        if (table!==activeTable) return;
        failure=null;
        const desk=structuredClone(current)||{};
        desk.to??={};
        if(desk.round)desk.round.entries??={};
        try {
            change(desk,ctx);
            if(desk.round){
                for(const uid of new Set([...Object.keys(ctx.sheets),...Object.keys(desk.to)])){
                    seat(desk,uid).round=viewRound(desk.round,uid);
                }
            }
            return JSON.parse(JSON.stringify(desk));
        } catch(e) {
            // A cold transaction may first see null. Let Firebase retry
            // against the authoritative value before reporting a rejection.
            failure=e;
            return current;
        }
    },{applyLocally:false}).then(result=>{
        if(failure)throw failure;
        if(!result.committed)throw Error('Table changed. Please retry.');
    });
}
function changeActivity(desk,ctx,uid,host,action) {
    const room={downtime:desk.round,mcBroadcast:{},playerCharacters:ctx.sheets,members:ctx.sheets};
    changeRound(room,uid,host,action);
    desk.round=room.downtime;
    if(room.mcBroadcast.players)roster(desk,room.mcBroadcast.players);
}
export function sendRound(table,action) {
    return transact(table,(desk,ctx)=>changeActivity(desk,ctx,table.uid,true,action));
}
export function sendPrivate(table,patch) {
    const keys=Object.keys(patch).filter(k=>k.startsWith('prompts/'));
    if (!keys.length && !patch.players) return;
    const players=patch.players;
    if(players)patch.players=players.filter(p=>!p.sessionId);
    const changes=keys.map(path=>{
        const value=patch[path];delete patch[path];
        return [path.slice(8),value];
    });
    return transact(table,(desk,{sheets})=>{
        if(players)roster(desk,players);
        for(const [key,q] of changes){
            const uid=key.slice(key.indexOf('_')+1);
            const prompts=seat(desk,uid).prompts??={};
            if(!q){delete prompts[key];continue;}
            const sheet=sheets[uid], prior=prompts[key];
            if(!sheet||q.uid!==uid||q.characterId!==sheet.characterId)throw Error('Check the current character.');
            if(prior?.state==='issued'||(prior?.state==='pending'&&prior.id!==q.id))throw Error('Wait for the previous request.');
            const next={...q};
            if(key.startsWith('undo_')){
                const last=sheet.correction;
                if(!last||last.key!==q.key)throw Error('Review the latest change.');
                if(last.rest){
                    const e=desk.round?.entries[uid];
                    if(!desk.round?.open||e?.key!==last.rest||e.characterId!==q.characterId||e.state!=='done'||e.kind==='care')
                        throw Error('Only completed individual activities in this open break can be undone.');
                }
                next.label=last.label;next.rest=last.rest||null;
            }
            if(key.startsWith('weakness_')&&(prior||!validRuling(sheet,q,uid)))throw Error('Review the current weakness request.');
            if(key.startsWith('burnout_')&&q.tag.type==='power'&&sheet.themes?.[q.tag.themeIndex]?.perks?.some(p=>p.book==='Signature'&&p.name==='I Know Who I Am'))
                throw Error('Protected Signature tag.');
            prompts[key]=next;
        }
    });
}
export function listenDesk(table,next,failed){
    return table.listen(table.ref('desk/to'),snapshot=>{
        const prompts={};
        for(const item of Object.values(snapshot.val()||{}))Object.assign(prompts,item.prompts);
        next({val:()=>prompts});
    },failed);
}
export function answerInquiry(table, action) {
    return transact(table,(desk,ctx)=>decide(desk,ctx.sheets,action));
}
function reconcile(desk,sheets,presence){
    let changed=false;
    for(const [uid,item] of Object.entries(desk.to||{})){
        const hero=sheets[uid];
        if(!hero){delete desk.to[uid];changed=true;continue;}
        for(const [key,q] of Object.entries(item.prompts||{})){
            if(q.characterId!==hero.characterId || (key.startsWith('weakness_') &&
                (hero.weaknessReceipt===q.id || (q.request && hero.weaknessRequest?.id!==q.request)))){
                delete item.prompts[key]; changed=true;
            } else if(q.state==='issued'&&key.startsWith('burnout_')&&hero.burnoutReceipt?.id===q.id){
                q.state=hero.burnoutReceipt.applied===true?'applied':'unavailable';changed=true;
            } else if(q.state==='issued'&&key.startsWith('undo_')){
                if(hero.correctionReceipt?.id===q.id){
                    q.state=hero.correctionReceipt.state==='applied'?'applied':'stale';changed=true;
                    const e=desk.round?.entries?.[uid];
                    if(q.state==='applied'&&q.rest&&e?.key===q.rest&&e.kind!=='care'&&e.characterId===hero.characterId)
                        delete desk.round.entries[uid];
                } else if(hero.correction?.key!==q.key){q.state='stale';changed=true;}
            }
        }
    }
    return collect(desk,sheets,presence) || changed || (desk.round && Object.keys(sheets).some(uid=>!desk.to?.[uid]?.round));
}
export function watchDesk(table, onDesk){
    const ctx={sheets:{},requests:{},pending:new Set()};
    state.set(table,ctx);
    const refresh=()=>{
        if(!ctx.loaded || !ctx.desk)return;
        if(reconcile(structuredClone(ctx.desk),ctx.sheets,ctx.presence)&&!ctx.saving){
            ctx.saving=true;
            transact(table,(desk,{sheets})=>reconcile(desk,sheets,ctx.presence))
                .then(()=>{ctx.saving=false;if(table===activeTable)refresh();},
                      e=>{ctx.saving=false;console.warn('Receipt sync failed',e);});
        }
        for(const [uid,v] of Object.entries(ctx.requests)){
            if(!ctx.sheets[uid]||ctx.pending.has(uid)||ctx.desk.to?.[uid]?.reply?.id===v.token)continue;
            ctx.pending.add(uid);
            transact(table,(desk,current)=>{
                const item=seat(desk,uid);
                if(item.reply?.id===v.token)return;
                const copy=structuredClone(desk);
                try{
                    changeActivity(copy,current,uid,false,v);
                    desk.round=copy.round;
                    item.reply={id:v.token,ok:true};
                }catch(e){item.reply={id:v.token,ok:false,error:e.message};}
            }).then(()=>{ctx.pending.delete(uid);if(table===activeTable)refresh();},
                    e=>{ctx.pending.delete(uid);console.warn('Downtime request failed',e);});
        }
    };
    table.listen(table.ref('playerCharacters'),s=>{ctx.sheets=safeSnapshot(s.val()||{});ctx.loaded=true;refresh();});
    table.listen(table.ref('presence'),s=>{ctx.presence=s.val()||{};refresh();},()=>{ctx.presence=null;});
    table.listen(table.ref('desk'),s=>{
        ctx.desk=s.val()||{};
        onDesk?.(table,ctx.desk);
        refresh();
    });
    table.listen(table.ref('requests'),s=>{ctx.requests=safeSnapshot(s.val()||{});refresh();});
}
