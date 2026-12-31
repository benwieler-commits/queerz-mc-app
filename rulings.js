// Validate a decision against the current private player summary, never a name.
export function validRuling(sheet,q,uid) {
  if(!sheet || q.uid!==uid || sheet.characterId!==q.characterId ||
     !/^[\w-]{1,64}$/.test(q.id||'') || !['approved','declined'].includes(q.state) ||
     !['care','slay','resist','get-a-clue','talk-it-out','be-vulnerable','strike-a-pose'].includes(q.move) ||
     !Array.isArray(q.tags))return false;
  const req=sheet.weaknessRequest;
  if((q.request||null)!==(req?.id||null) || (req && (req.move!==q.move||!Array.isArray(req.tags))))return false;
  if(q.state==='declined')return !!req && q.tags.length===0;
  return q.tags.length>0 && new Set(q.tags.map(t=>t?.key)).size===q.tags.length &&
    q.tags.every(t=>{
      if(!Number.isInteger(t?.i)||!Number.isInteger(t.j)||t.j<0||typeof t.name!=='string'||!t.name.trim())return false;
      const theme=sheet.themes[t.i];
      return theme && t.key==='theme'+t.i+'-weakness'+(t.j||'') &&
        (!req || req.tags.some(w=>w?.key===t.key&&w.name===t.name)) &&
        (t.j===0 ? !theme.burntWeakness && theme.weaknessTag===t.name : theme.moreWeaknesses?.[t.j-1]===t.name);
    });
}
