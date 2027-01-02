// Only the MC can write desk. Never fan out a player's question or notebook.
const text = (v, max) => typeof v === 'string' ? v.trim().slice(0, max) : '';
const token = v => typeof v === 'string' && /^[a-f0-9-]{36}$/i.test(v);
const delivery = (desk, uid) => (desk.to ??= {})[uid] ??= {};
function announce(desk, sheets, event) {
    const prepend = items => [event, ...(items || []).filter(e => e.id !== event.id)].slice(0, 12);
    desk.news = prepend(desk.news);
    for (const uid of Object.keys(sheets)) {
        const item = delivery(desk, uid);
        item.news = prepend(item.news);
    }
}

// Called inside the existing desk transaction. An acknowledgement survives
// repeated sheet writes, other MC edits and reconnects to the same table.
export function collect(desk, sheets, presence) {
    let changed = false;
    for (const [uid, hero] of Object.entries(sheets)) {
        const id = hero.characterId;
        if (!id) continue;
        const old = desk.to?.[uid];
        if (old?.inquiries && old.inquiries.hero !== id) {
            delete old.inquiries;
            changed = true;
        }
        if (!Object.values(presence?.[uid] || {}).includes(id)) continue;
        const signal = hero.formEvent;
        if (token(signal?.id) && signal.id !== old?.formReceipt && signal.hero === id) {
            delivery(desk,uid).formReceipt = signal.id;
            const name = text(hero.name,128);
            const line = signal.active === true
                ? [name + ' · Q-Factor activated', text(signal.item,80), text(signal.phrase,140)].filter(Boolean).join(' · ')
                : name + ' returned to civilian form.';
            announce(desk,sheets,{id:uid+'-'+signal.id, kind:'form', line});
            changed = true;
        }
        if (!Array.isArray(hero.questions)) continue;
        for (const q of hero.questions.slice(0, 12)) {
            const question = text(q?.question,400);
            if (!token(q?.id) || !question || q.hero !== id) continue;
            const box = delivery(desk,uid).inquiries ??= {hero:id, rows:{}};
            if (box.rows[q.id]) continue;
            box.rows[q.id] = {question, name:text(hero.name,128), time:Number(q.time)||0};
            changed = true;
        }
    }
    return changed;
}

export function decide(desk, sheets, action) {
    const {uid,hero,id,answer,tag,share,player} = action;
    const item = desk.to?.[uid];
    const box = item?.inquiries;
    const row = box?.rows?.[id];
    if (!row || box.hero !== hero || sheets[uid]?.characterId !== hero)
        throw Error('The sheet changed. Check who is connected.');
    if (!row.answer) {
        if (!answer) throw Error('Write an answer first.');
        row.answer = answer;
        row.public = share;
        if (share) announce(desk,sheets,{id:uid+'-'+id,kind:'discovery',line:answer});
    } else if (answer || !tag) {
        throw Error('Already answered. Check the inbox.');
    }
    if (tag) {
        if (row.tag || !player || player.sessionId !== uid || player.characterId !== hero)
            throw Error('Check the current hero and award.');
        if (item.player?.characterId !== hero) item.player = structuredClone(player);
        const tags = item.player.storyTags ??= [];
        if (tags.some(t => (t.name || t) === tag)) throw Error('This hero already has that tag.');
        tags.push(tag);
        row.tag = tag;
    }
}

const el = id => document.getElementById(id);
function make(tag, value, cls) {
    const node = document.createElement(tag);
    node.textContent = value;
    if (cls) node.className = cls;
    return node;
}
export function setupInbox({send, notify}) {
    const dialog = el('investigations');
    const rows = el('inboxRows');
    const launch = document.querySelectorAll('[data-inbox]');
    let current, lastEvent, total = 0;
    const cards = new Map();
    for (const b of launch) b.onclick = () => dialog.showModal();
    el('closeInbox').onclick = () => dialog.close();
    function card(q) {
        const form = make('form','');
        form.dataset.question = q.id;
        const headline = make('strong', q.name + ' · ' + q.uid.slice(-4));
        form.append(headline,make('p',q.question,'investigation-prompt'));
        function field(title, name, type, max) {
            const label = make('label',title);
            const control = make(type,'');
            control.name = name;
            control.maxLength = max;
            label.append(control);
            form.append(label);
            return control;
        }
        let reply, publish;
        if (q.answer) {
            form.append(make('small',q.public ? 'Answer shared with table' : 'Private answer'), make('p',q.answer));
            if (q.tag) {
                form.append(make('strong','Story tag awarded · '+q.tag));
                return form;
            }
        } else {
            reply = field('Answer','answer','textarea',800);
            reply.required = true;
            const audience = make('label','Share the answer with everyone at this table');
            publish = make('input','');
            publish.type = 'checkbox';
            publish.name = 'publish';
            audience.prepend(publish);
            form.append(audience);
        }
        const award = field(q.answer ? 'Award a story tag' : 'Story tag for this hero (optional)','tag','input',90);
        award.placeholder = 'e.g. Backstage pass';
        award.required = !!q.answer;
        const submit = make('button',q.answer?'Award discovery':'Send privately','grow-button gold');
        if (publish) publish.onchange = () => submit.textContent = publish.checked ? 'Share answer with table' : 'Send privately';
        const status = make('p','','grow-error');
        status.setAttribute('role','alert');
        form.append(submit,status);
        const table = current;
        form.onsubmit = async e => {
            e.preventDefault();
            if (submit.disabled || current !== table) return;
            const answer = reply?.value.trim() || '';
            const tag = award.value.trim().replaceAll('<','‹').replaceAll('>','›');
            if ((reply && !answer) || (!reply && !tag)) {
                status.textContent = reply ? 'Write an answer first.' : 'Name the story tag.';
                return;
            }
            submit.disabled = true;
            try {
                await send(table,{uid:q.uid,hero:q.hero,id:q.id,answer,tag,share:!!publish?.checked});
                if (current === table) el('inboxReceipt').textContent = tag ?
                    'Awarded '+tag+' to '+q.name+'.' : 'Answer sent to '+(publish.checked?'the table':q.name)+'.';
            } catch (error) {
                status.textContent = error.message;
                submit.disabled = false;
            }
        };
        return form;
    }
    return function refresh(table, desk = {}) {
        const initial = table !== current;
        if (initial || !table) {
            current = table;
            dialog.close();
            cards.clear();
            rows.replaceChildren();
            total = 0;
            lastEvent = null;
            el('inboxReceipt').textContent = '';
        }
        const news = desk.news || [];
        if (news[0] && lastEvent !== news[0].id && !initial) {
            const line = news[0].line;
            notify(line.length > 120 ? line.slice(0,120) + '… See Investigations.' : line);
        }
        lastEvent = news[0]?.id;
        el('inboxNews').replaceChildren(...news.map(n=>make('p',n.line)));
        el('inboxNews').parentElement.hidden = !news.length;
        const entries = [];
        for (const [uid,item] of Object.entries(desk.to || {})) {
            const box = item.inquiries;
            for (const [id,row] of Object.entries(box?.rows || {}))
                entries.push({...row,id,uid,hero:box.hero});
        }
        entries.sort((a,b)=>Number(!!a.answer)-Number(!!b.answer)||b.time-a.time);
        const count = entries.filter(q=>!q.answer).length;
        for (const b of launch) {
            b.disabled = !table;
            b.textContent = (b.id==='dockInbox'?'Clues':'Investigations')+' ('+count+')';
        }
        if (!initial && count > total) notify('New investigation question · '+entries[0].name);
        total = count;
        el('noQuestions').hidden = !!entries.length;
        // Update just the card that changed so incoming rolls never erase a draft.
        const keep = new Set();
        entries.forEach((q,index)=>{
            const key = JSON.stringify([q.uid,q.hero,q.id,q.answer,q.tag]);
            keep.add(key);
            if (!cards.has(key)) cards.set(key,card(q));
            const node = cards.get(key);
            if (rows.children[index] !== node) rows.insertBefore(node,rows.children[index] || null);
        });
        for (const [k,node] of cards) if (!keep.has(k)) { node.remove(); cards.delete(k); }
    };
}
