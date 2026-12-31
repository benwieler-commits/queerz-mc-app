// An inactive encounter retains its scene key so checking the script never costs progress.
export function changeEncounter(previous, scene, campaignId, chapter) {
    const enemies = scene?.encounter?.enemies;
    if (!enemies?.length) return { ...previous, active:false, enemies:[] };
    const sceneId = campaignId + '-scene-' + scene.number;
    const same = previous.sceneId === sceneId && previous.campaignId === campaignId &&
        (previous.chapter == null || previous.chapter === chapter);
    const selected = same && enemies[previous.selectedEnemyIndex] ? previous.selectedEnemyIndex : 0;
    const enemyTrackers = Object.fromEntries(enemies.map(enemy => {
        const key = getEnemyKey(enemy);
        const prior = same && previous.enemyTrackers?.[key]?.ignorance;
        return [key, {ignorance:Math.min(enemy.ignoranceLimit,Math.max(0,Number(prior)||0))}];
    }));
    return {active:true, sceneId, campaignId, chapter, enemies, selectedEnemyIndex:selected, enemyTrackers};
}

export function getEnemyKey(enemy) {
    return enemy.count > 1 ? enemy.name + '-collective' : enemy.name;
}

export function resolution(data, clocks, state) {
    const paths = Object.values(data?.counters || {});
    const totals = [clocks.youAreEnough, clocks.proveYourWorth];
    const full = paths.slice(0,2).filter((p,i) => totals[i] >= p.max).map(p=>p.outcome || (p === paths[0] ? 'redeemed' : 'lost'));
    if (data?.ejection && state.ejection >= data.ejection.max) full.push('lost');
    return full.length > 1 ? 'review' : full[0] || '';
}

export function shiftPressure(state, max, delta) {
    state.ejection = Math.max(0, Math.min(max, (Number(state.ejection)||0) + delta));
}
