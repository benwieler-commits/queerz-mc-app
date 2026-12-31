// Presets are campaign suggestions. Awarded tags belong to a player and persist separately.
export function awardGroups(campaign) {
    const source = campaign?.storyTags;
    if (!source || typeof source !== 'object') return [];
    const groups = Array.isArray(source) ? { general: source } : source;
    return Object.entries(groups).flatMap(([key, list]) => {
        if (!Array.isArray(list)) return [];
        const tags = [...new Set(list.filter(tag => typeof tag === 'string').map(tag => tag.trim()).filter(Boolean))];
        const title = key.replace(/[_-]+/g, ' ').trim() || 'General';
        return tags.length ? [{ title: title[0].toUpperCase() + title.slice(1), tags }] : [];
    });
}
