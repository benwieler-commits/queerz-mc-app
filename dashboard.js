import {node,action,panel,taskQueue} from './shared/actions.js';

export function setupDashboard(api){
    const {dialog,body}=panel('mcDashboard','Action dashboard','MC  /  LIVE TABLE');
    const picker=node('select');
    picker.setAttribute('aria-label','Dashboard spotlight');
    const label=node('label','qa-target','Spotlight');
    label.append(picker);
    const meta=node('p','qa-meta');
    const grid=node('div','qa-grid'),editor=node('form','qa-editor');
    const receipt=node('p','qa-receipt');receipt.setAttribute('role','status');
    const summary=node('div','qa-summary');
    const queue=node('section','qa-queue');
    const heading=node('h3','qa-section');
    body.append(label,meta,grid,editor,receipt,summary,heading,queue);
    const launchers=[];
    const returnToTable=fn=>{dialog.close();fn();};
    let draft,owner,hero,tableRef,signature,roster,summaryKey;
    const clear=()=>{draft=null;editor.hidden=true;editor.replaceChildren();};
    clear();
    function write(text){receipt.textContent=text;}
    function add(title,go,needs){
        const b=action(title,go);grid.append(b);b.dataset.needs=needs||'';
        return b;
    }
    function route(kind){
        if(!owner||!owner.sessionId||owner!==api.state().selected)return;
        returnToTable(()=>api.request(owner,kind));
    }
    add('Request a move',()=>route('move'),'live').classList.add('primary');
    add('Automatic Resist',()=>route('resist'),'live').classList.add('teal');
    add('Story tag',()=>compose('story'),'hero');
    add('Direct status',()=>compose('status'),'hero');
    add('Burn a tag',()=>returnToTable(()=>api.burn(owner)),'live');
    const undo=add('Undo last change',()=>api.undo(owner),'undo');
    add('Downtime',()=>returnToTable(api.downtime));
    add('Requests & rolls',()=>returnToTable(()=>api.review()),'table');
    function compose(kind){
        const status=kind==='status';
        clear();draft={owner,hero,kind};
        const title=node('strong','',status?'Direct status · No Resist':'Award a story tag');
        const hint=node('p','',status?'For unavoidable effects, corrections or resolved rolls. Use Automatic Resist for incoming harm.':'Name something the hero can use in the story.');
        const input=node('input');input.maxLength=100;input.placeholder=status?'Status name':'Story tag name';
        input.setAttribute('aria-label',input.placeholder);input.required=true;
        const mode=node('select'),tier=node('select');
        mode.setAttribute('aria-label','Status effect');tier.setAttribute('aria-label','Status tier');
        mode.add(new Option('Helpful','1'));mode.add(new Option('Harmful','-1'));
        for(let i=1;i<=6;i++)tier.add(new Option('Tier '+i,String(i)));
        const row=node('div','qa-line');row.append(mode,tier);
        const save=action(status?'Apply status':'Award tag',null,'primary');save.type='submit';
        const controls=node('div','qa-line');controls.append(action('Cancel',clear),save);
        editor.append(title,hint,input);
        if(status)editor.append(row);
        editor.append(controls);
        editor.hidden=false;input.focus();write('');
        editor.onsubmit=e=>{
            e.preventDefault();
            const s=api.state(),name=input.value.trim();
            if(!draft||draft.owner!==s.selected||draft.hero!==s.selected?.characterId||tableRef!==s.table){
                clear();write('The target changed. Choose the hero again.');return;
            }
            if(!name)return input.focus();
            if(status&&/-[1-6]$/.test(name)){
                write('Enter just the status name and choose its tier below.');input.focus();return;
            }
            const level=Number(tier.value),modifier=Number(mode.value)*level;
            const value=status?{name,tier:level,modifier,positive:modifier>0,isOngoing:true}:name;
            const duplicate=owner.tags[kind].some(t=>status?t.name===name&&t.modifier===modifier:t===name);
            if(!duplicate)api.award(kind,value);
            clear();write((duplicate?'Already on ':'Added to ')+api.label(owner)+' · '+name+(status?' ('+(modifier>0?'+':'')+modifier+')':''));
        };
    }
    function refresh(){
        const s=api.state(),p=s.selected;
        const rows=s.table?taskQueue({...s,label:api.label,moveName:api.moveName}):[];
        const ready=rows.filter(r=>r.ready).length;
        const next=ready?'Dashboard · '+ready+' to review':rows.length?'Dashboard · '+rows.length+' waiting':'Dashboard';
        for(const b of launchers){
            if(b.textContent!==next)b.textContent=next;
            b.classList.toggle('attention',!!ready);
        }
        if(!dialog.open)return;
        if(owner!==p||hero!==p?.characterId||tableRef!==s.table){
            clear();write('');owner=p;hero=p?.characterId;tableRef=s.table;
        }
        const names=s.players.map(api.seatLabel),key=JSON.stringify(names);
        if(roster!==key){
            picker.replaceChildren(new Option('No spotlight',''),...names.map((n,i)=>new Option(n,String(i))));
            roster=key;
        }
        picker.value=p?String(s.players.indexOf(p)):'';
        const linked=!!(s.table&&p?.sessionId&&hero);
        const live=linked&&api.available(p);
        meta.textContent=!p?'Select a hero to use character actions.':linked&&!live?'Waiting for this sheet to reconnect.':live?'Linked hero · '+(p.juice||0)+' Juice · '+(p.clues||0)+' Clues':'Local hero · Link a player for requests, burns and undo.';
        for(const b of grid.children){
            const type=b.dataset.needs;
            b.disabled=type==='live'?!live:type==='hero'?!p:type==='table'?!s.table:false;
        }
        const prior=s.prompts['undo_'+p?.sessionId];
        undo.disabled=!live||!p.correction||prior?.state==='issued';
        const line=live&&p.correction?'Undo available · '+p.correction.label:'';
        const changes=[line];
        if(live&&prior?.characterId===hero)changes.push(({issued:'Waiting for sheet',applied:'Undone',stale:'Review changed sheet'})[prior.state]+' · '+prior.label);
        const burn=s.prompts['burnout_'+p?.sessionId];
        if(live&&burn?.characterId===hero&&burn.state!=='issued')changes.push(
            (burn.state==='applied'?'Burn confirmed · ':'Burn unavailable · ')+(burn.tag?.name||'Tag'));
        if(live&&p.lastRoll?.total!=null)changes.push('Last roll · '+api.moveName(p.lastRoll.move)+' · '+p.lastRoll.total);
        const info=changes.filter(Boolean).join('\n');
        if(info!==summaryKey){summaryKey=info;summary.textContent=info;}
        const sig=JSON.stringify(rows);
        if(signature===sig)return;
        signature=sig;
        heading.textContent='Table queue · '+ready+' to review · '+(rows.length-ready)+' waiting';
        queue.replaceChildren();
        if(!rows.length)queue.append(node('p','qa-meta',s.table?'Nothing waiting at the table.':'Create or resume a table for live decisions.'));
        for(const r of rows){
            const row=node('article','qa-row'),copy=node('div');
            copy.append(node('strong','',r.title),node('p','',r.detail));row.append(copy);
            if(r.action==='review')row.append(action(r.ready?'Review':'View',()=>returnToTable(()=>api.review(r.id))));
            if(r.action==='weakness')row.append(action('Rule',()=>returnToTable(()=>api.weakness(r.uid,r.hero))));
            if(r.action==='rest')row.append(action('View',()=>returnToTable(api.downtime)));
            queue.append(row);
        }
    }
    picker.onchange=()=>{api.spotlight(picker.value===''?-1:Number(picker.value));refresh();};
    dialog.onclose=()=>{clear();write('');};
    function launch(){
        dialog.showModal();refresh();body.scrollTop=0;
    }
    for(const place of [document.querySelector('.spotlight-actions'),document.getElementById('spotlightDock'),document.querySelector('#scriptPanel .panel-header-side')]){
        const b=action('Dashboard',launch,'qa-launch');
        b.setAttribute('aria-haspopup','dialog');
        if(place.classList.contains('panel-header-side'))place.lastElementChild.before(b);
        else place.append(b);
        launchers.push(b);
    }
    refresh();return refresh;
}
