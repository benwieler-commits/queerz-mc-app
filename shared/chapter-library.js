import {compileChapter} from './chapters.js';
import {chapters} from '../arc.js';

export const sample = `# Chapter 1: The Last Train
## Overview
Find out why the station goes silent at midnight.

## Scene 1: The platform
@location: Central Station
@npcs: The conductor | The traveller
@tags: Old timetable | Missing ticket
@guide: Offer a look at the timetable if the group needs a lead.
The last train arrives with every window dark.

## Scene 2: The carriage
@enemy: The conductor | 4
@move: Sound the whistle | disoriented-2 | The whistle drowns out every other sound.
The conductor asks for the ticket nobody could buy.

## Scene 3: Inner Space
@clocks: Trust | 6 | Withdrawal | 5
A child stands alone beside a departures board.

## Resolution Paths
### Success
@tags: A trusted guide
The conductor lets the train go.
### Partial Success
One passenger stays behind.
### Failure
The doors close.

## Scaling
For a small group, focus on the conductor.

## MC Notes
Ask whose name the child expected to see.
`;

const storageKey='queerz.mc.chapterSources.v1';
const el=id=>document.getElementById(id);
function node(tag,text) {
    const n=document.createElement(tag);
    n.textContent=text;
    return n;
}
function download(name,body) {
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([body],{type:'text/plain;charset=utf-8'}));
    a.download=name;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
export function mountChapters(templates,install,active,published) {
    const dialog=el('chapterLibrary'), file=el('chapterFile'), slot=el('chapterSlot');
    const preview=el('chapterPreview'), status=el('chapterReport'), saved=el('chapterList');
    const register=el('registerChapter'), exportBtn=el('chapterJson');
    const records=new Map();
    let source='', draft, read=0;
    templates.forEach((t,i)=>slot.add(new Option('The Fallen Icons · '+(i+1)+' · '+t.name,i+1)));
    function build(source,target){
        const template=target?templates[target-1]:null;
        if(target&&!template)throw Error('That chapter is unavailable. Refresh the desk.');
        const result=compileChapter(source,template);
        if(!target && published.has(result.data.id))result.warnings.push('This replaces a published chapter in this browser.');
        return {...result,source,target,id:target?'icons-'+target:result.data.id};
    }
    function list() {
        saved.replaceChildren();
        for(const record of records.values()){
            const row=node('div',(record.target?'Fallen Icons · ':'Independent · ')+record.data.name);
            const remove=node('button',record.target?'Restore bundled chapter':'Remove');
            const backup=node('button','Save Markdown');
            backup.onclick=()=>download(record.id+'.md',record.source);
            remove.onclick=()=>{
                if(!record.target && active()===record.id){
                    status.textContent='Choose another campaign before removing the open chapter.';return;
                }
                if(confirm('Remove this browser’s copy of '+record.data.name+'? Saved sessions are kept.'))commit(record,true);
            };
            row.append(backup,remove);
            saved.append(row);
        }
    }
    function commit(record,remove=false) {
        try {
            if (localStorage.getItem(storageKey)!==version) throw Error('Another tab updated this library. Refresh before making changes.');
            const next=new Map(records);
            if(remove)next.delete(record.id);else next.set(record.id,record);
            const serialized=JSON.stringify([...next.values()].map(({source,target})=>({source,target})));
            localStorage.setItem(storageKey,serialized);
            version=serialized;
            if(remove)records.delete(record.id);else records.set(record.id,record);
            install(record,remove,true);
            list();
            status.textContent=remove?'Local copy removed.':record.target?
                'Registered in The Fallen Icons. Previous endings still control chapter access.':
                'Registered. Select “Local · '+record.data.name+'” in Campaign.';
        } catch(error) { status.textContent=error.message; }
    }
    let version,problem='';
    try {
        version=localStorage.getItem(storageKey);
        for(const item of JSON.parse(version||'[]')){
            try{
                const record=build(item.source,item.target);
                install(record,false,false);
                records.set(record.id,record);
            }catch(e){problem='Could not reload one saved chapter. '+e.message;}
        }
    }catch(e){problem='Could not load the local library. '+e.message;}
    if(problem) {
        version=undefined; // Do not overwrite an unreadable library.
        el('openChapters').textContent='Chapters · Check library';
    }
    function review(){
        draft=null;
        register.disabled=exportBtn.disabled=true;
        preview.replaceChildren();
        status.textContent=problem;
        if(!source)return;
        try {
            draft=build(source,Number(slot.value));
            const {data,warnings,scenes}=draft, c=data.chapters[0];
            const count=scenes.filter(s=>s.encounter).length;
            const rows=[node('h3',data.name),node('p',c.scenes.length+' scenes'+(c.innerSpace?' + Inner Space':'')+
                ' · '+count+' encounters · '+(c.aftermath?.outcomes.length||0)+' outcomes · '+(c.mcNotes?'MC notes included':'No MC notes'))];
            if(!draft.target && templates[data.currentChapter-1]?.name===data.name)
                rows.push(node('p','This copy is independent. To keep chapter links and controls, select The Fallen Icons above.'));
            for(const warning of warnings)rows.push(node('p',warning));
            function inspect(title,body){
                const section=node('details','');
                section.append(node('summary',title),node('div',body));
                rows.push(section);
            }
            const variantIds=Object.keys(data.continuity?.openings||{});
            for(const [i,s] of scenes.entries()){
                const fight=(s.encounter?.enemies||[]).map(e=>e.name+' · '+e.ignoranceLimit+' · '+(e.moves||[]).map(m=>m.name).join(', '));
                inspect('Scene '+s.number+(variantIds[i]||'')+' · '+s.name+' · '+s.tags.length+' tags',[s.tags.join(' · '),...fight,s.content].filter(Boolean).join('\n\n'));
            }
            if(c.innerSpace)inspect((c.innerSpace.number?'Scene '+c.innerSpace.number+' · ':'')+(c.innerSpace.title||'Inner Space'),[...Object.values(c.innerSpace.counters||{}).map(v=>v.label+' · '+v.max),c.innerSpace.description].join('\n'));
            if(c.aftermath)inspect('Aftermath',[c.aftermath.notes,...c.aftermath.outcomes.map(o=>
                [o.label||o.condition,o.description,o.followUp,o.nextChapterImpact,o.tags?.join(' · ')].filter(Boolean).join('\n'))].filter(Boolean).join('\n\n'));
            if(c.scalingAndPacing)inspect('Scaling',c.scalingAndPacing.content);
            if(c.mcNotes)inspect('MC notes',c.mcNotes);
            preview.replaceChildren(...rows);
            exportBtn.disabled=false;
            register.disabled=!!problem;
            if(!problem) status.textContent=records.has(draft.id)?'A saved copy already exists. Review before replacing it.':'Review the chapter below.';
        } catch(e){status.textContent=e.message;}
    }
    el('openChapters').onclick=()=>{list();review();dialog.showModal();};
    el('closeChapters').onclick=()=>dialog.close();
    el('chapterSample').onclick=()=>{
        const template=templates[+slot.value-1];
        download('chapter-'+(slot.value||'0')+'-template.md',template?outline(template):sample);
    };
    slot.onchange=()=>{
        el('chapterSample').textContent=slot.value==='0'?'Download Markdown template':'Download this chapter’s Markdown outline';
        review();
    };
    file.onchange=async()=>{
        const token=++read, selected=file.files[0];
        source='';review();
        if(!selected)return;
        try{
            if(selected.size>1500000 || !/\.md$/i.test(selected.name))throw Error('Choose a .md chapter. For a saved game use Import progress.');
            const value=await selected.text();
            if(token!==read)return;
            if(!value.trim())throw Error('The file is empty.');
            source=value;
            review();
        }catch(e){if(token===read)status.textContent=e.message;}
        finally{if(token===read)file.value='';}
    };
    register.onclick=()=>{
        if(!draft)return;
        if((draft.target||records.has(draft.id)||published.has(draft.id))&&!confirm('Use this version of '+draft.data.name+' for all sessions in this browser? Existing progress stays in place.'))return;
        commit(draft);
    };
    exportBtn.onclick=()=>{
        if(!draft)return;
        const filename=draft.target===1?'jesters-last-laugh-campaign.json':chapters[draft.target-2]||draft.data.id+'.json';
        download(filename,JSON.stringify(draft.data,null,2)+'\n');
    };
}

// Use the registered scene slots, including all conditional openings. Leave
// optional mechanics in the base file unless the writer explicitly edits them.
export function outline(data) {
    const c=data.chapters[0], openings=data.continuity?.openings;
    const blocks=['# Chapter '+c.number+': '+c.name,c.overview];
    function scene(id,s){
        blocks.push('## Scene '+id+': '+s.name,s.content);
    }
    for(const s of c.scenes){
        if(s.number===1 && openings)for(const [letter,o] of Object.entries(openings))scene('1'+letter,o);
        else scene(s.number,s);
    }
    if(c.innerSpace)blocks.push(c.innerSpace.number ? '## Scene '+c.innerSpace.number+': '+c.innerSpace.title :
        '## Inner Space: '+c.innerSpace.title,c.innerSpace.description);
    blocks.push('## Resolution Paths');
    for(const o of c.aftermath.outcomes)blocks.push('### '+o.condition,o.description);
    if(c.scalingAndPacing?.content)blocks.push('## Scaling',c.scalingAndPacing.content);
    if(c.mcNotes)blocks.push('## MC Notes',c.mcNotes);
    return blocks.join('\n\n')+'\n';
}
