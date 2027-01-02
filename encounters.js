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

// Danny's memory gives itself shutting-you-out-1. Equal tiers bump,
// lower tiers mark pips. Store the tier separately for existing saves.
export function shiftRejection(state, delta) {
    const step = state.ejection === 3 ? 4 :
        state.ejection === 2 && state.rejectionPip ? 3 : Number(state.ejection)||0;
    const next = Math.min(4, Math.max(0, step + Math.sign(delta)));
    state.ejection = [0,1,2,2,3][next];
    state.rejectionPip = next === 3;
}

// In older sessions the second counter measured opposition, never a rescue.
// Keep the old readings for the MC, and leave confirmed arc choices alone.
export function prepareRescue(state, clocks) {
    if (state.rescueEdition) return;
    if (clocks.proveYourWorth || state.ejection || state.moments?.length) {
        state.oldApartment = {rejection: clocks.proveYourWorth, ejection: state.ejection||0, moments:state.moments||[]};
        clocks.proveYourWorth = 0;
        state.ejection = 0;
        state.moments = [];
    }
    state.rescueEdition = true;
}

export function shiftPressure(state, max, delta) {
    state.ejection = Math.max(0, Math.min(max, (Number(state.ejection)||0) + delta));
}
