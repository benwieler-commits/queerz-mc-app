// Campaign files are shared. Decisions and checkpoints belong to one session.
export const rootId='jesters-last-laugh-ch1-enhanced';
export const icons=['Danny','Pierce','Rex','Victoria','Marcus'];
export const results=['redeemed','partial','lost'];
export const finale=['save','finish','seal','transformed'];
export const labels={redeemed:'Redeemed',partial:'Partial',lost:'Lost',save:'Saved',finish:'Finished',seal:'Sealed',transformed:'Transformed'};
export const names=['Danny Carbone','Dr. Jeremiah Pierce','Rex Morrison','Victoria Sterling'];
export const chapters=["the-professors-prescription-campaign.json", "the-champions-last-stand-campaign.json", "the-moguls-empire-campaign.json", "the-titans-domain-campaign.json"];
export const valid=(n,v)=>(n===5?finale:results).includes(v);
export function restoreArc(state) {
    const arc={last:1,results:{},pages:{}};
    const prior=state.fallenIcons;
    for(let i=1;i<=5;i++){
        const record=prior?.pages?.[i];
        if(record && typeof record==='object')arc.pages[i]=record;
        const result=prior?.results?.[i];
        if(!valid(i,result))break;
        arc.results[i]=result;
    }
    const active=state.campaign?.id===rootId;
    const n=Number(active?state.campaign.chapter:prior?.last)||1;
    if(n>=1&&n<=5&&Number.isInteger(n)&&canOpen(arc,n))arc.last=n;
    if(active && n===arc.last && !arc.results[n]){
        const old=state.script?.branchChoices?.aftermath || (n===1?results['ABC'.indexOf(state.script?.nextVariation)]:null);
        if(valid(n,old))arc.results[n]=old;
    }
    return arc;
}
export function canOpen(arc,n){
    return Number.isInteger(n)&&n>0&&n<=5&&Array.from({length:n-1},(_,i)=>arc.results[i+1]).every(v=>results.includes(v));
}
export function record(arc,n,value){
    if(!canOpen(arc,n)||!valid(n,value))throw Error('Missing or invalid outcome');
    if(arc.results[n]===value)return;
    arc.results[n]=value;
    for(let i=n+1;i<=5;i++){delete arc.pages[i];delete arc.results[i];}
    arc.last=n;
}
export function route(arc,n) {
    if(!canOpen(arc,n))throw Error('Choose the previous endings in Aftermath first.');
    const prior=Array.from({length:n-1},(_,i)=>arc.results[i+1]);
    const group=v=>prior.flatMap((r,i)=>r===v?[i]:[]);
    const [allies,partial,foes]=results.map(group);
    const letter=n===2||n===3?'ABCDEFGHI'[prior.reduce((a,v)=>3*a+results.indexOf(v),0)]:'';
    return {prior,allies,partial,foes,letter};
}
const id=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-');
const list=ix=>ix.map(i=>icons[i]).join(', ')||'None';
function append(scene,...parts){scene.content+=[...parts].filter(Boolean).map(p=>'\n\n'+p).join('');}
export function resolveCampaign(base,pack,arc,n,flags={}) {
    if(n===1)return base;
    const {allies,partial,foes,letter}=route(arc,n);
    const x=structuredClone(pack[n-2]),c=x.chapters[0],m=x.continuity;
    const scenes=c.scenes, ends=c.aftermath.outcomes;
    x.id=base.id;
    x.music=base.music.map(t=>({...t,id:t.id||id(t.name)})).filter(t=>!/^danny-|^the-jester-|^tough-crowd-/.test(t.id));
    const addNPC=(s,i)=>{
        const key=id(names[i]);
        if(!s.npcs.includes(key))s.npcs.push(key);
        if(!x.npcs.some(p=>p.id===key))x.npcs.push({name:names[i],id:key,imageUrl:''});
    };
    if(letter){
        scenes[0]=m.openings[letter];
        scenes[0].name=letter+' · '+scenes[0].name;
        c.overview+=' Opening '+letter+' · '+scenes[0].name.slice(4)+'.';
    }
    if(n>=4)c.overview+='\n\nRedeemed · '+list(allies)+'\nPartial · '+list(partial)+'\nLost · '+list(foes);
    if(n===3){
        const opening=scenes[0], fight=scenes[3], enemies=fight.encounter.enemies;
        const {shaky,reverts}=preparation(opening,letter,flags);
        const support=letter==='E'?[0,1].filter(i=>flags['recruit'+i]):allies.filter(()=>!flags.advisor);
        if(opening.rules)append(fight,'Opening '+letter+' · Carry forward',opening.rules);
        for(const i of support){
            addNPC(scenes[2],i);addNPC(fight,i);
            append(scenes[2],m.appeal[i]);
            append(fight,m.support[i],shaky?m.risk[i]:'');
        }
        if(letter==='E'){
            for(const i of [0,1])if(!flags['recruit'+i])append(fight,names[i]+(flags['check'+i]?' · Checked in. Stays away from Rex.':' · No check-in. May appear beside Rex.'));
        }
        if(letter==='B'&&flags.proof)append(fight,'Pierce · Counter-Evidence available once.');
        if(letter==='F'&&flags.callback)append(fight,'Danny’s warning · +1 to first Resist.');
        if(letter==='G')append(fight,[1,2,3].every(i=>flags['rescue'+i])?'Danny has left the stage. Remove the Media Spin bonus.':'Rescue Danny · '+[1,2,3].filter(i=>flags['rescue'+i]).length+' / 3 successes.');
        if(letter==='C'||(letter==='H'&&!flags.absent)){
            addNPC(fight,1);
            if(letter==='C')enemies.push({...m.pierce,type:'Advisor · challenge only',moves:[],notes:'Adds +1 to ideological attacks. Does not fight.'});
        }
        if(letter==='I'&&!flags.noDanny){
            addNPC(fight,0);
            enemies.push({name:names[0],type:'Performer',ignoranceLimit:4,moves:[],notes:'Rex gets +1 to Media Spin.'});
        }
        if(reverts){
            append(fight,m.reversion);
            if(!flags.phase2)enemies.push(m.pierce);
            addNPC(fight,1);
            if(flags.phase2)enemies[0].ignoranceLimit+=2;
        }
        fight.encounter.quickStatusEffects.harmful=[...new Set(enemies.flatMap(a=>a.moves.flatMap(v=>v.statusApplied||[])))];
        ends[0].description=ends[0].description.split('\n').filter(l=>!(l.startsWith('If Danny')&&!allies.includes(0))&&!(l.startsWith('If Pierce')&&!allies.includes(1))).join('\n');
    }
    if(n===4){
        const gala=scenes[4],group=foes.filter(i=>flags['gala'+i]!==false);
        c.overview+='\n\n'+['No confirmed allies','Moderate support','Strong support','Maximum support'][allies.length]+(foes.length===3?' · Nightmare difficulty':'');
        for(const i of [...allies,...group])addNPC(gala,i);
        if(allies.length===3)append(gala,m.united);
        else {
            ends[0].description=ends[0].description.split('Multi-Icon Alliance')[0].trim();
            ends[0].tags=ends[0].tags.filter(t=>t!=='Four Icons United');
            ends[0].followUp=ends[0].followUp.replace(/^"Four Icons United".*$/gm,'');
        }
        if(group.length){
            const limit=8+2*group.length;
            gala.encounter.enemies[0].ignoranceLimit=limit;
            append(gala,'Sterling’s allies · '+list(group),...group.map(i=>m.roles[i]),...group.map(i=>m.tactics[i]),m.alliance,'Gala limit with these allies · '+limit);
        }
        if(flags.warning){
            ends[2].tags=ends[2].tags.filter(t=>t!=='Unprepared for Fanatic');
            ends[2].followUp=ends[2].followUp.replace(/^"Unprepared for Fanatic".*$/gm,'');
        }
    }
    if(n===5){
        const warning=arc.pages[4]?.script?.flags?.warning;
        const info=warning===true?'Victoria’s warning reached the party. Allow advance preparation.':warning===false?'No advance warning. Keep the transformation a surprise.':'Warning not recorded. Check Chapter 4 before revealing the threat.';
        c.overview+='\n'+['Marcus operates mostly alone','Marcus operates mostly alone','Lieutenant support','Multi-phase battle','Nightmare mode'][foes.length]+'. '+info;
        if(partial.length)c.overview+=' Partial Icons can still be swayed in either direction.';
        if(foes.length){
            append(scenes[1],'Wave 3 · '+list(foes),...foes.map(i=>m.waves[i]),m.waveStats);
            scenes[1].encounter.enemies.push({name:'Students of the fallen Icons',type:'Pawn collective',ignoranceLimit:flags.wave7?7:6,moves:[],notes:'Choose limit 6 or 7 in the chapter notes.'});
            for(const i of foes)addNPC(scenes[1],i);
        }
        const gathering=scenes[2],battle=scenes[5];
        const help=allies.length===4?[...allies,4]:allies;
        if(allies.length){
            append(gathering,m.arrivals[allies.length===1?0:allies.length===4?2:1],...help.map(i=>m.allies[i]));
            gathering.tags=help.map(i=>m.supportTags[i]);
            for(const i of allies){addNPC(gathering,i);addNPC(battle,i);}
            append(battle,'One-use support',...help.map(i=>m.actions[i]));
        }else{
            scenes.splice(2,1);
            c.overview+=' No gathering. Go from Scene 2 to Scene 4.';
        }
        if(allies.length<4){
            ends[0].tags=ends[0].tags.filter(t=>!['Five Icons Redeemed','Found Family Complete'].includes(t));
            ends[0].description=ends[0].description.replace(/^(All five Icons redeemed|Final Scene: House Rainbow expanded|"Five Icons Redeemed"|"Found Family Complete").*$/gm,'');
        }
        if(foes.length||partial.length)ends[1].description=ends[1].description.replace(" The first Icon the PCs couldn't save.",'');
        c.innerSpace.description=info+'\n'+(flags.truth?'The team uncovered the True Fanatic.':'Keep the force behind Marcus mysterious until the intervention.')+'\n\n'+c.innerSpace.description;
    }
    if(n===5&&flags.truth)scenes.find(s=>s.number===4).tags.push('True Enemy Revealed');
    const where=new Set(scenes.map(s=>s.location)), who=new Set(scenes.flatMap(s=>s.npcs));
    if(n<=3)x.locations=x.locations.filter(p=>where.has(p.id)||p.id==='university-commons');
    if(n===5&&!allies.length)x.locations=x.locations.filter(p=>p.id!=='cafe-greenwich');
    x.npcs=x.npcs.filter(p=>who.has(p.id));
    for(const item of [...x.locations,...x.npcs]){
        const source=[...base.locations,...base.npcs].find(v=>v.id===item.id||(item.id==="danny-carbone"&&v.id==="danny-civilian"));
        if(source)item.imageUrl=source.imageUrl||'';
    }
    x.storyTags={opening:scenes[0].tags,investigation:[...new Set(scenes.slice(1).flatMap(s=>s.tags))],innerSpace:x.storyTags.innerSpace};
    if(n===4&&flags.warning)x.storyTags.innerSpace.push('Warning of Fanatic Marcus');


    const chosen=ends.find(o=>o.condition===arc.results[n]);
    if(chosen)x.storyTags.aftermath=chosen.tags;
    if(n===2){
        // Use the displayed Chapter 1 consequences rather than internal tag IDs.
        const consequences=base.storyTags?.consequences||[];
        const prior={redeemed:['Danny Becomes Ally','Tough Crowd Freed',"Moretti's Safe Space"],
            partial:['Tough Crowd Freed'],lost:['Danny Becomes Enemy','Tough Crowd Still Loyal',"Moretti's Danger Zone"]};
        x.storyTags.previous=prior[arc.results[1]].filter(tag=>consequences.includes(tag));
    }
    if(n>2){
        const previous=resolveCampaign(base,pack,arc,n-1,arc.pages[n-1]?.script?.flags);
        x.storyTags.previous=previous.storyTags.aftermath||[];
    }
    return x;
}

export function preparation(opening,letter,f){
    const ids=opening.anchorIds;
    const count=ids.filter(i=>f['anchor'+i]).length;
    const need={A:6,C:5,D:8,G:5,E:f.recruit0&&f.recruit1?7:f.recruit0||f.recruit1?4:0}[letter];
    const short=count<need||(letter==='E'&&need===7&&!f.anchor9);
    const shaky=short&&count>=need-2;
    const collapse=short&&!shaky&&'ADG'.includes(letter);
    const reverts=letter==='F'||(letter==='I'&&!f.noPierce)||
        ('ADGE'.includes(letter)&&(f.reverted||(!f.advisor&&f.shortcut&&collapse)));
    const message=letter==='F'?(count?'Credibility answered':'Parents −1 to Talk It Out')+' · '+(count*50)+' more children':
        letter==='B'?(count||f.care?'Danny steady':'Danny needs Care or an anchor'):
        !need?'':!short?'Stable':letter==='E'?'At risk · check each recruit’s anchors':
        shaky?'Shaky':collapse?'Pierce reverts on shortcut':'Danny freezes on shortcut';
    return {count,need,message,shaky,reverts};
}
