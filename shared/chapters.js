// Markdown is data. Build only known fields, never spread an uploaded object
// into the desk or turn a file name into a URL or an inline handler.
const need = (ok,message) => { if (!ok) throw Error(message); };
const plain = text => text.replace(/^#+[ \t]+|^---[ \t]*$|\*\*|(?<!\w)\*|\*(?!\w)/gm,'').trim();
const unique = items => [...new Set(items)];
const key = text => text.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
const endings = {success:'redeemed',redeemed:'redeemed','partial success':'partial',partial:'partial',
    failure:'lost',lost:'lost',save:'save',finish:'finish',seal:'seal',transformed:'transformed'};

function sections(markdown) {
    need(typeof markdown==='string' && markdown.length<=500000,'Choose a Markdown chapter under 500,000 characters.');
    const lines=markdown.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim().split('\n');
    need(!/[<>\u0000]/.test(markdown),'Use plain Markdown. Remove angle brackets or embedded HTML before importing.');
    const title=lines.shift().trim().match(/^#\s+Chapter\s+([1-9]\d?)\s*[:–—-]\s*(.+)$/i);
    need(title,'Start with # Chapter 1: Your title');
    const parts=new Map();
    let current;
    function begin(id,name) {
        need(!parts.has(id),'Duplicate section · '+id);
        current={id,name,lines:[],tags:[],enemies:[],notes:[],roles:[]};
        parts.set(id,current);
    }
    begin('overview',title[2]);
    for (const [i,raw] of lines.entries()) {
        const line=raw.trim();
        const heading=line.match(/^#{1,4}\s+(.+)$/)?.[1];
        if (heading) {
            const scene=heading.match(/^Scene\s+([1-9]\d?)([A-I]?)\s*[:–—-]\s*(.+)$/i);
            if (scene) {
                const inner=/^(?:The )?Inner Space\b/i.test(scene[3]);
                begin(inner?'inner':scene[1]+scene[2].toUpperCase(),scene[3]);
                current.number=Number(scene[1]);
                continue;
            }
            need(!/^Scene\s+\d/i.test(heading),'Check the scene number and title on line '+(i+2)+'.');
            if (/^(?:The )?Inner Space(?:$| ?[:–—-])/i.test(heading)) {begin('inner',heading);continue;}
            if (/^Resolution Paths?$|^Outcomes$/i.test(heading)) {begin('resolution',heading);continue;}
            if (/^Aftermath\b/i.test(heading)) {begin('aftermath',heading);continue;}
            if (/^Scaling\b/i.test(heading)) {begin('scaling',heading);continue;}
            if (/^MC Notes\b/i.test(heading)) {begin('notes',heading);continue;}
            const end=heading.match(/^(Partial Success|Partial|Success|Failure|Redeemed|Lost|Save|Finish|Seal|Transformed)(?:\s*[:–—-]|$)/i);
            if (end && !current.number) {begin(endings[end[1].toLowerCase()],heading);continue;}
        }
        const directive=line.match(/^@([\w-]+)\s*:\s*(.*)$/);
        if (line.startsWith('@')) {
            const error='Check line '+(i+2)+' · '+line;
            need(directive,error);
            const values=directive[2].split('|').map(v=>v.trim());
            need(values.every(v=>v && v.length<=250),error);
            const [name,value,effect]=values;
            switch(directive[1].toLowerCase()){
                case 'tags': current.tags.push(...values);break;
                case 'guide': current.notes.push(...values);break;
                case 'location': need((current.number||current.id==='inner') && values.length===1,error);current.location=name;break;
                case 'npcs': need(current.number||current.id==='inner',error);current.roles.push(...values);break;
                case 'enemy':
                    need(current.number && current.id!=='inner' && values.length===2 && /^(?:[1-9]|1\d|20)$/.test(value) &&
                        !current.enemies.some(e=>e.name===name),error);
                    current.enemies.push({name,type:'Encounter',ignoranceLimit:Number(value),moves:[]});break;
                case 'move':
                    need(current.enemies.length && values.length===3 && /^.+-[1-6]$/.test(value),error);
                    current.enemies.at(-1).moves.push({name,statusApplied:[value],effect});break;
                case 'clocks':
                    need(current.id==='inner' && values.length===4 && [value,values[3]].every(n=>/^(?:[1-9]|1\d|20)$/.test(n)),error);
                    current.clocks=values;break;
                default: throw Error(error);
            }
            continue;
        }
        // Preserve the whole paragraph. Only explicit tag lists get buttons.
        const tag=line.match(/^[-*]\s+\*\*["“]?(.+?)["”]?\*\*\s+\((?:ongoing|environmental|temporary)\)/i);
        const earned=line.match(/\*\*Story Tag: ["“](.+?)["”]\*\*/i);
        if(earned)current.tags.push(earned[1]);
        if (tag) current.tags.push(tag[1].replace(/["”](?=-\d+$)/,''));
        current.lines.push(raw);
    }
    for (const part of parts.values()) {
        part.text=plain(part.lines.join('\n'));
        if (/^\d/.test(part.id) || part.id==='inner' || Object.values(endings).includes(part.id))
            need(part.text,'Empty section · '+part.name);
    }
    return {number:Number(title[1]),name:title[2],parts};
}

export function compileChapter(markdown,template) {
    const {number,name,parts}=sections(markdown);
    const linked=!!template;
    need(linked||key(name),'Include a letter or number in the title for the campaign filename.');
    const data=linked ? structuredClone(template) : {
        id:'chapter-'+number+'-'+(key(name)||'custom'),name,arc:'Independent',currentChapter:number,
        description:name,theme:'',locations:[],npcs:[],music:[],storyTags:{},statusTags:{beneficial:[],harmful:[]},
        chapters:[{number,name,scenes:[]}],checkpoints:[]
    };
    const c=data.chapters[0];
    need(!linked || (number===c.number && key(name)===key(c.name)),'The chapter number and title must match the selected Fallen Icons chapter.');
    const originals=c.scenes;
    const variants=data.continuity?.openings;
    const ids=[...parts.keys()].filter(k=>/^\d/.test(k));
    const expected=linked ? originals.flatMap(s=>s.number===1 && variants ?
        Object.keys(variants).map(k=>'1'+k) : [String(s.number)]) : ids.map((_,i)=>String(i+1));
    need(ids.length && ids.join()===expected.join(),'Expected scenes in order · '+(expected.join(', ')||'1, 2, …')+'. Use the matching Fallen Icons slot for branching openings.');
    const inner=parts.get('inner');
    need(!inner?.number || inner.number===parts.get(ids.at(-1)).number+1,'Inner Space must be the next numbered scene.');
    const warnings=[];
    const asset=(list,label)=>{
        let item=list.find(v=>v.name===label || v.id===label);
        if (!item) {
            item={id:'local-'+(list.length+1),name:label,imageUrl:''};
            list.push(item);
        }
        return item.id;
    };
    const apply=(s,p)=>{
        if (p.id!=='inner') s.name=p.name;
        s.content=p.text;
        s.tags=unique(p.tags.length?p.tags:s.tags||[]);
        if(linked && number===1 && p.id==='3' && p.text.includes('The Journal') && !s.tags.includes("Read Danny's Journal"))s.tags.push("Read Danny's Journal");
        if (p.location) s.location=asset(data.locations,p.location);
        if (p.roles.length) s.npcs=p.roles.map(label=>asset(data.npcs,label));
        if (p.notes.length) s.mcGuide={...s.mcGuide,importantNPCNotes:p.notes.join('\n')};
        if (p.enemies.length) {
            if (linked && number>=3 && s.encounter)need(p.enemies.length===s.encounter.enemies.length,
                'Keep the original enemy slots in scene '+p.number+' so previous outcomes can modify the encounter.');
            const harmful=unique(p.enemies.flatMap(e=>e.moves.flatMap(m=>m.statusApplied)));
            s.encounter={type:'combat',enemies:p.enemies,environmentalTags:[],quickStatusEffects:{helpful:[],harmful}};
        }
        if (!s.tags.length) warnings.push(p.name+' · No story tags. Add @tags: if needed.');
        if (!s.encounter && /Ignorance Limit|Combat Encounter/i.test(p.text))
            warnings.push(p.name+' · Combat text only. Add @enemy: and @move: for controls.');
        return s;
    };
    const scenes=ids.map(id=>{
        const p=parts.get(id);
        const original=variants && id.length>1 && /^1[A-I]$/.test(id) ? variants[id[1]] : originals.find(s=>s.number===p.number);
        return apply(original||{number:p.number,npcs:[],music:[]},p);
    });
    c.scenes=variants?[structuredClone(variants.A),...scenes.filter(s=>s.number!==1)]:scenes;
    const intro=parts.get('overview').text;
    if (intro && !/^Full Campaign Narrative\s*Opening: The Setup$/i.test(intro)) c.overview=intro;
    c.overview ||= name;
    if (inner) {
        const space=c.innerSpace??={};
        apply(space,inner);
        space.title=inner.name.replace(/^Inner Space:\s*/i,'');
        if (inner.number) space.number=inner.number;
        space.description=inner.text;
        if (linked && number===1 && inner.clocks)need(inner.clocks[1]==='6'&&inner.clocks[3]==='5','The linked Jester chapter uses limits 6 and 5.');
        if (inner.clocks) {
            const [label,a,opposition,b]=inner.clocks;
            const old=Object.values(space.counters||{});
            space.counters={progress:{...old[0],label,max:+a,outcome:old[0]?.outcome||'redeemed'},
                opposition:{...old[1],label:opposition,max:+b,outcome:old[1]?.outcome||'partial'}};
        }
        if (!space.counters) {
            const limits=[...inner.text.matchAll(/^(.{1,60}) Limit:\s*(\d{1,2})\s*$/gm)];
            if (limits.length===2 && limits.every(m=>+m[2]>0 && +m[2]<=20))
                space.counters=Object.fromEntries(limits.map((m,i)=>['clock'+i,{label:m[1],max:+m[2],outcome:i?'partial':'redeemed'}]));
            else warnings.push('Inner Space has no clock limits. Use @clocks: to add both.');
        }
        data.storyTags.innerSpace=space.tags;
    }
    for(const p of parts.values()){
        if(p.id==='inner'||/^\d/.test(p.id))continue;
        need(!p.enemies.length && !p.notes.length && !p.roles.length && !p.location,'Put encounter and guide controls inside a scene.');
        need(!p.tags.length || Object.values(endings).includes(p.id) || p.id==='aftermath','Put tags inside a scene or an ending.');
    }
    const outcomes=[...parts.values()].filter(p=>Object.values(endings).includes(p.id));
    if (outcomes.length) {
        const old=c.aftermath?.outcomes||[];
        if(linked) need(old.length===outcomes.length && old.every(o=>parts.has(o.condition)),
            'Supply all outcome headings · '+old.map(o=>o.condition).join(', '));
        const ordered=linked?old.map(o=>parts.get(o.condition)):outcomes;
        const ends=ordered.map(p=>{
            const prior=old.find(o=>o.condition===p.id);
            return {...prior,condition:p.id,description:p.name.toLowerCase()===p.id ? p.text : p.name+'\n\n'+p.text,tags:unique(p.tags.length?p.tags:prior?.tags||[])};
        });
        c.aftermath={...c.aftermath,outcomes:ends};
    }
    const tail=parts.get('aftermath')?.text;
    if (tail && number===1 && linked && tail.startsWith('If Danny is Redeemed') && tail.includes('Story Tags for Future Chapters')) {
        const [follow,awards]=tail.split('Story Tags for Future Chapters');
        const split=awards.split(/If (?:Successful|Partial Success|Failed):/);
        need(split.length===4,'Check the three future tag sections.');
        c.aftermath.outcomes.forEach((end,i)=>{
            end.followUp=i?'':follow.trim();
            end.nextChapterImpact=['If Successful:','If Partial Success:','If Failed:'][i]+'\n'+split[i+1].trim();
            end.tags=unique([...(i?[]:['Reformed Comedian Ally']),...[...split[i+1].matchAll(/^- ["“](.+?)["”](-\d+)? /gm)].map(m=>m[1]+(m[2]||''))]);
            need(end.tags.length,'Check the future story tag list for '+end.condition);
        });
    } else if(tail || parts.get('resolution')?.text) {
        c.aftermath??={outcomes:[]};
        c.aftermath.notes=[parts.get('resolution')?.text,tail].filter(Boolean).join('\n\n');
    }
    if(c.aftermath && JSON.stringify(c.aftermath)!==JSON.stringify(template?.chapters[0].aftermath)){
        const descriptions=c.aftermath.outcomes.map(o=>
            [o.description,o.followUp,o.nextChapterImpact].filter(Boolean).join('\n\n'));
        c.aftermath.content=[c.aftermath.notes,...descriptions].filter(Boolean).join('\n\n');
    }
    const notes=parts.get('notes');
    if(notes?.text)c.mcNotes=/^MC Notes$/i.test(notes.name)?notes.text:notes.name+'\n\n'+notes.text;
    const scale=parts.get('scaling');
    const scaling=scale && (/^Scaling$/i.test(scale.name)?scale.text:scale.name+'\n\n'+scale.text);
    if(scaling && scaling!==c.scalingAndPacing?.content)
        c.scalingAndPacing={title:'Scaling & Pacing',content:scaling};
    if(!linked || [...parts.values()].some(p=>p.enemies.length))c.combatEncounters=scenes.filter(s=>s.encounter).map(s=>({name:s.name,scene:s.number,location:s.location,...s.encounter}));
    if(!linked) data.checkpoints=scenes.map(s=>({description:s.name,optional:false}));
    if(!linked || [...parts.values()].some(p=>p.tags.length)){
        const groups=linked && number===1 ? {
            opening:scenes[0].tags,investigation:unique([...scenes[1].tags,...scenes[2].tags]),confrontation:scenes[3].tags
        } : Object.fromEntries(ids.map((k,i)=>['scene '+k,scenes[i].tags]));
        data.storyTags={...groups,innerSpace:c.innerSpace?.tags||[]};
    }
    if (!linked || [...parts.values()].some(p=>p.enemies.length)){
        data.statusTags??={beneficial:[]};
        data.statusTags.harmful=unique(c.combatEncounters.flatMap(e=>e.quickStatusEffects?.harmful||[]));
    }
    if (linked) {
        warnings.unshift('Keeps existing media, checkpoints, route logic and any unspecified controls. Review the inherited mechanics before play.');
        const unchanged=[!inner&&'Inner Space',!outcomes.length&&'endings',!parts.has('notes')&&'MC notes',!parts.has('scaling')&&'scaling'].filter(Boolean);
        if(unchanged.length)warnings.push('Using bundled '+unchanged.join(', ')+'.');
    } else if(!outcomes.length)warnings.push('No outcome headings found. Use ### Success, ### Partial Success and ### Failure.');
    return {data,warnings,scenes};
}
