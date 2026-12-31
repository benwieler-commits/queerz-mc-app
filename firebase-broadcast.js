import {sendPrivate, safeSnapshot} from './desk.js';
// ================================
// FIREBASE BROADCAST - MC APP
// COMPLETE REWRITE - Proper Tag Formatting
// Story Tags: example-tag (no modifier, always ongoing)
// Status Tags: example-tag-1 through example-tag-6 (negative modifier, always ongoing)
// ================================

import { syncError, serverNow } from './firebase-config.js';
import { activeTable } from './table-session.js';
import { update, query, limitToLast, orderByKey } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';

// ================================
// TAG FORMAT UTILITIES
// ================================

/**
 * Format a STATUS tag for broadcast
 * INPUT: Any format like "Shaken (-1 Ongoing)", "Wounded", "guilty-2", "Trapped (3)"
 * OUTPUT: "shaken-1", "wounded-2", "guilty-2", "trapped-3" (format: kebab-case-number)
 * 
 * STATUS TAGS are ALWAYS:
 * - Ongoing (until removed by MC)
 * - Negative modifier (applied as penalty to Power)
 * - Range 1-6 for the numerical suffix
 * 
 * @param {string} status - The status text in any format
 * @returns {string} Formatted tag like "example-status-2"
 */
export function formatStatusTag(status) {
  if (status && typeof status === 'object') {
    const name = status.name || status.text || status.rawString;
    if (typeof name !== 'string' || !name.trim()) return '';
    const tier = Math.abs(Number(status.modifier ?? status.tier));
    return formatStatusTag(tier >= 1 && tier <= 6 ? name.replace(/-[1-6]$/, '') + '-' + tier : name);
  }
  if (!status || typeof status !== 'string' || !status.trim()) return '';
  
  // Normalize: trim and convert to lowercase for pattern matching
  const normalized = status.trim().toLowerCase();
  
  // Already in correct format? (ends with -1 through -6, all lowercase)
  if (/^[a-z0-9-]+-[1-6]$/.test(normalized)) {
    return normalized;
  }
  
  // ================================
  // STEP 1: Extract the modifier number FIRST (before cleaning the name)
  // This ensures we capture the modifier before any text manipulation
  // ================================
  let modifier = null; // Start with null, we'll default to 2 only if nothing found
  
  // Priority order for finding modifier:
  // 1. Explicit format: "tag-1" at end
  // 2. Parenthetical: "(-1)" or "(1)" or "(-1 Ongoing)"
  // 3. Tier notation: "Tier 1" or "tier 1"
  // 4. Space + number at end: "tag 1"
  
  // Check for -1 through -6 at end of string (highest priority)
  const endNumberMatch = status.match(/-([1-6])(?:\s|$)/);
  if (endNumberMatch) {
    modifier = parseInt(endNumberMatch[1]);
  }
  
  // Check for parenthetical modifier: (-1), (1), (-2 Ongoing), etc.
  if (modifier === null) {
    const parenMatch = status.match(/\(\s*-?\s*([1-6])\s*(?:ongoing|to|penalty)?\s*\)/i);
    if (parenMatch) {
      modifier = parseInt(parenMatch[1]);
    }
  }
  
  // Check for "Tier X" notation
  if (modifier === null) {
    const tierMatch = status.match(/tier\s*([1-6])/i);
    if (tierMatch) {
      modifier = parseInt(tierMatch[1]);
    }
  }
  
  // Check for just a number at the end after space
  if (modifier === null) {
    const spaceNumMatch = status.match(/\s([1-6])$/);
    if (spaceNumMatch) {
      modifier = parseInt(spaceNumMatch[1]);
    }
  }
  
  // Default to 2 if no modifier found
  if (modifier === null) {
    modifier = 2;
    console.log(`ℹ️ No modifier found in "${status}", defaulting to -2`);
  }
  
  // ================================
  // STEP 2: Extract the base name (remove modifiers, parentheticals, etc.)
  // ================================
  let baseName = status
    .replace(/\s*\([^)]*\)/g, '')     // Remove anything in parentheses
    .replace(/\s*tier\s*\d+/gi, '')   // Remove "Tier X"
    .replace(/-[1-6](?:\s|$)/g, '')   // Remove -1 through -6 at word boundary
    .replace(/\s+[1-6]$/g, '')        // Remove trailing space + number
    .trim();
  
  // If baseName is empty after cleaning, use the original (minus parentheses)
  if (!baseName) {
    baseName = status.replace(/\s*\([^)]*\)/g, '').trim();
  }
  
  // ================================
  // STEP 3: Convert to kebab-case
  // ================================
  const kebabCase = baseName
    .toLowerCase()
    .replace(/[''`]/g, '')          // Remove apostrophes and backticks
    .replace(/\s+/g, '-')           // Spaces to hyphens
    .replace(/[^\p{L}\p{M}\p{N}\p{So}-]/gu, '')
    .replace(/-+/g, '-')            // Collapse multiple hyphens
    .replace(/^-|-$/g, '');         // Remove leading/trailing hyphens
  
  // Return formatted tag: "kebab-case-number"
  const result = `${kebabCase || baseName}-${modifier}`;
  console.log(`📌 Formatted status: "${status}" → "${result}"`);
  return result;
}

/**
 * Format a STORY tag for broadcast
 * INPUT: Any format like "Mama Jay's Blessing", "investigating the crime", "CLUE-REMINDER"
 * OUTPUT: "mama-jays-blessing", "investigating-the-crime", "clue-reminder"
 * 
 * STORY TAGS are ALWAYS:
 * - Ongoing (until removed by MC)
 * - NO modifier (used as clue reminders, not power bonuses)
 * 
 * @param {string} tag - The story tag text
 * @returns {string} Formatted tag like "example-story-tag"
 */
export function formatStoryTag(tag) {
  if (!tag || typeof tag !== 'string') return '';
  
  // Already in correct format? (all lowercase with hyphens, no numbers at end)
  if (/^[a-z][a-z0-9-]*[a-z0-9]$/.test(tag) && !/\d$/.test(tag)) {
    return tag;
  }
  
  // Convert to kebab-case
  return tag
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/\s+/g, '-')           // Spaces to hyphens
    .replace(/[^\p{L}\p{M}\p{N}\p{So}-]/gu, '')
    .replace(/-+/g, '-')            // Collapse multiple hyphens
    .replace(/^-|-$/g, '')          // Remove leading/trailing hyphens
    .replace(/-\d+$/, '');          // Remove trailing numbers (story tags don't have modifiers)
}

/**
 * Parse a STATUS tag back to display format
 * INPUT: "shaken-2"
 * OUTPUT: { name: "Shaken", tier: 2, modifier: -2 }
 * 
 * @param {string} tag - Formatted status tag
 * @returns {Object} { name, tier, modifier }
 */
export function parseStatusTag(tag) {
  if (!tag) return { name: '', tier: 0, modifier: 0 };
  
  const match = tag.match(/^(.+)-([1-6])$/);
  
  if (match) {
    const [, namePart, tierStr] = match;
    const tier = parseInt(tierStr);
    
    // Convert kebab-case to Title Case
    const displayName = namePart
      .split('-')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
    
    return {
      name: displayName,
      tier: tier,
      modifier: -tier // Status tags are always negative
    };
  }
  
  // Fallback for malformed tags
  return { name: tag, tier: 2, modifier: -2 };
}

/**
 * Parse a STORY tag back to display format
 * INPUT: "investigating-the-crime"
 * OUTPUT: { name: "Investigating The Crime" }
 * 
 * @param {string} tag - Formatted story tag
 * @returns {Object} { name }
 */
export function parseStoryTag(tag) {
  if (!tag) return { name: '' };
  
  // Convert kebab-case to Title Case
  const displayName = tag
    .split('-')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
  
  return { name: displayName };
}

// Make format functions globally available for MC App
window.formatStatusTag = formatStatusTag;
window.formatStoryTag = formatStoryTag;
window.parseStatusTag = parseStatusTag;
window.parseStoryTag = parseStoryTag;

// Legacy alias for compatibility
window.formatStatusForBroadcast = formatStatusTag;

// ================================
// BROADCAST TO PLAYERS
// ================================

/**
 * Main broadcast function - sends complete scene data to all players
 * @param {Object} payload - Complete broadcast payload
 * @returns {Promise}
 */
export async function broadcast(payload) {
  const table = activeTable;
  if (!payload || !table) throw new Error('Create or resume a table first.');
  // Patch only changed children. A spotlight, NPC or downtime update must
  // not erase the location and audio that a late joiner needs.
  const { environment, ...patch } = payload;
  if ('environment' in payload) patch.location = environment;
  if ('spotlightedPlayer' in patch) {
    if (!('spotlight' in patch)) patch.spotlight = null;
    if (!('spotlightedSessionId' in patch)) patch.spotlightedSessionId = null;
  }
  // Only an explicit music command stops or changes the track on a table.
  if (patch.location && !('sceneOutcome' in patch)) patch.sceneOutcome = null;
  if ('music' in patch && patch.music && typeof patch.music === 'object') {
    const track = patch.music;
    if (!track.url) {
      delete patch.music;
    } else if (!track.id || !Number.isFinite(track.since)) {
      patch.music = {
        id: track.id || (typeof crypto?.randomUUID === 'function' ? crypto.randomUUID() : String(Date.now())),
        name: track.name || 'Track',
        url: track.url,
        isPlaying: track.isPlaying !== false,
        loop: !!(track.loop || track.isLooping),
        position: Number.isFinite(track.position) ? Math.max(0, track.position) : 0,
        since: serverNow()
      };
    }
  }
  patch.tagsOnly = !!payload.tagsOnly;
  patch.timestamp = Date.now();
  try {
    await sendPrivate(table,patch);
    await update(table.ref('mcBroadcast'), JSON.parse(JSON.stringify(patch)));
    if (table !== activeTable) return;
    syncError('Broadcast failed', null);
  } catch (error) {
    if (table !== activeTable) return;
    syncError('Broadcast failed', error);
    throw error;
  }
}

/**
 * Broadcast location/scene information
 * Sending just a location keeps table music running.
 */
export function broadcastLocation(locationData) {
  return broadcast({
    location: {
      name: locationData.name || 'Unknown Location',
      description: locationData.description || '',
      imageUrl: locationData.imageUrl || '',
      tags: locationData.tags || []
    }
    // No music command = keep the current track.
  });
}

/**
 * Broadcast NPC information (does NOT affect music)
 */
export function broadcastNPC(npcData) {
  const payload = {
    npc: {
      name: npcData.name || 'Unknown NPC',
      description: npcData.description || '',
      portraitUrl: npcData.portraitUrl || npcData.imageUrl || ''
    },
    tagsOnly: true  // Prevents music reset
  };
  
  return broadcast(payload);
}

/**
 * Broadcast music information
 */
export function broadcastMusic(musicData) {
  return broadcast({
    music: {
      name: musicData.name || 'Unknown Track',
      url: musicData.url || '',
      isPlaying: !!musicData.isPlaying,
      loop: !!musicData.loop,
      isLooping: !!musicData.isLooping
    }
  });
}

/**
 * Broadcast tags (status and story) to players
 * Uses the `players[]` array structure that Player App expects
 * 
 * STATUS TAGS: format "example-tag-1" through "example-tag-6" (negative modifier, ongoing)
 * STORY TAGS: format "example-tag" (ongoing, helps or hinders when relevant)
 * 
 * @param {Object} tagData - { status: [], story: [] }
 * @param {string|null} targetPlayerName - Specific player or null for all
 */
export function broadcastTags(tagData, targetPlayerName = null) {
  if (!tagData || (!tagData.status && !tagData.story)) {
    console.warn('⚠️ No tags to broadcast');
    return Promise.resolve();
  }
  
  // Format status tags to "example-tag-1" format
  const formattedStatuses = (tagData.status || []).map(status => {
    return formatStatusTag(status);
  }).filter(tag => tag); // Remove empty
  
  // Format story tags to "example-tag" format
  const formattedStoryTags = (tagData.story || []).map(tag => {
    return formatStoryTag(tag);
  }).filter(tag => tag); // Remove empty
  
  const playersPayload = [];
  
  if (targetPlayerName) {
    // Send to specific player
    playersPayload.push({
      name: targetPlayerName,
      storyTags: formattedStoryTags,
      currentStatuses: formattedStatuses
    });
  } else {
    // Send to all players
    playersPayload.push({
      name: "ALL_PLAYERS",
      storyTags: formattedStoryTags,
      currentStatuses: formattedStatuses
    });
  }
  
  const payload = {
    players: playersPayload,
    spotlightedPlayer: targetPlayerName || null,
    tagsOnly: true,  // Prevents music/location reset
    timestamp: Date.now()
  };
  
  console.log('🏷️ Broadcasting tags:', payload);
  console.log('   Status tags formatted:', formattedStatuses);
  console.log('   Story tags formatted:', formattedStoryTags);
  
  return broadcast(payload);
}

/**
 * Broadcast character spotlight (does NOT affect music)
 */
export function broadcastSpotlight(characterName, characterData = {}) {
  const payload = {
    spotlight: {
      characterName: characterName,
      portraitUrl: characterData.portraitUrl || '',
      themeColor: characterData.themeColor || '#4A7C7E'
    },
    spotlightedPlayer: characterName,
    tagsOnly: true  // Prevents music reset
  };
  
  return broadcast(payload);
}

/**
 * Broadcast complete scene (location + NPC + music + tags)
 * This is a convenience function for updating everything at once
 */
export function broadcastCompleteScene(sceneData) {
  const payload = {
    timestamp: Date.now()
  };
  
  if (sceneData.location) {
    payload.location = {
      name: sceneData.location.name || 'Unknown Location',
      description: sceneData.location.description || '',
      imageUrl: sceneData.location.imageUrl || '',
      tags: sceneData.location.tags || []
    };
  }
  
  if (sceneData.npc) {
    payload.npc = {
      name: sceneData.npc.name || 'Unknown NPC',
      description: sceneData.npc.description || '',
      portraitUrl: sceneData.npc.portraitUrl || ''
    };
  }
  
  if (sceneData.music) {
    payload.music = {
      name: sceneData.music.name || 'Unknown Track',
      url: sceneData.music.url || '',
      isPlaying: !!sceneData.music.isPlaying,
      loop: !!sceneData.music.loop
    };
  }
  
  if (sceneData.tags) {
    // Format tags properly before broadcasting
    const formattedPlayers = [];
    
    if (sceneData.spotlight?.characterName) {
      formattedPlayers.push({
        name: sceneData.spotlight.characterName,
        storyTags: (sceneData.tags.story || []).map(formatStoryTag),
        currentStatuses: (sceneData.tags.status || []).map(formatStatusTag)
      });
    } else {
      formattedPlayers.push({
        name: "ALL_PLAYERS",
        storyTags: (sceneData.tags.story || []).map(formatStoryTag),
        currentStatuses: (sceneData.tags.status || []).map(formatStatusTag)
      });
    }
    
    payload.players = formattedPlayers;
  }
  
  if (sceneData.spotlight) {
    payload.spotlight = {
      characterName: sceneData.spotlight.characterName || '',
      portraitUrl: sceneData.spotlight.portraitUrl || '',
      themeColor: sceneData.spotlight.themeColor || '#4A7C7E'
    };
    payload.spotlightedPlayer = sceneData.spotlight.characterName;
  }
  
  console.log('📡 Broadcasting complete scene:', payload);
  
  return broadcast(payload);
}

// ================================
// LISTEN FROM PLAYERS
// ================================

// A roster update and a roll event can arrive in either order. The app
// merges them using the same event ID, including on reconnect.
export function listenToPlayers(callback) {
  const table = activeTable;
  if (!table) return () => {};
  return table.listen(table.ref('playerCharacters'), snapshot => {
    syncError('Player list unavailable', null);
    callback(safeSnapshot(snapshot.val() || {}));
  }, error => syncError('Player list unavailable', error));
}

export function listenToPlayerRolls(uid, callback) {
  // Keep reads scoped to this player. Allow room for the old flat fields
  // alongside push keys until the last legacy client is retired.
  const table = activeTable;
  if (!table) return () => {};
  const source = query(table.ref('playerRolls/' + uid), orderByKey(), limitToLast(25));
  const label = 'Rolls unavailable for ' + uid.slice(-4);
  let first = true;
  return table.listen(source, snapshot => {
    syncError(label, null);
    const data = safeSnapshot(snapshot.val() || {});
    const rolls = Object.values(data).filter(row => row && typeof row === 'object' && row.timestamp);
    if (data.timestamp && (data.total != null || data.roll != null)) {
      const { characterName, roll, total, result, move, modifier, timestamp } = data;
      rolls.push({ characterName, total: total ?? roll, result, move, power: modifier, timestamp });
    }
    callback(rolls, first);
    first = false;
  }, error => syncError(label, error));
}

/**
 * Listen for player-created tags (tags created by players, not MC)
 */
export function listenToPlayerTags(callback) {
  return listenToPlayers(data => {
    
    if (!data) return;

    // Extract player-created tags from all players
    Object.entries(data).forEach(([userId, playerData]) => {
      // Only look at player-created tags (not MC-created)
      const playerCreatedStatuses = playerData.currentStatuses || [];
      const playerCreatedStory = playerData.storyTags || [];
      
      if (playerCreatedStatuses.length > 0 || playerCreatedStory.length > 0) {
        console.log('🏷️ Player tags from', playerData.name, {
          statuses: playerCreatedStatuses.length,
          story: playerCreatedStory.length
        });

        if (callback) {
          callback({
            userId,
            playerName: playerData.name,
            currentStatuses: playerCreatedStatuses,
            storyTags: playerCreatedStory
          });
        }
      }
    });
  });
}

// ================================
// MAKE GLOBALLY AVAILABLE
// ================================

window.broadcast = broadcast;
window.broadcastLocation = broadcastLocation;
window.broadcastNPC = broadcastNPC;
window.broadcastMusic = broadcastMusic;
window.broadcastTags = broadcastTags;
window.broadcastSpotlight = broadcastSpotlight;
window.broadcastCompleteScene = broadcastCompleteScene;
window.listenToPlayers = listenToPlayers;
window.listenToPlayerRolls = listenToPlayerRolls;
window.listenToPlayerTags = listenToPlayerTags;

console.log('✅ mc-firebase-broadcast.js loaded (REWRITTEN)');
console.log('   📡 MC broadcasts → current table');
console.log('   📥 MC listens to the current roster and rolls');
console.log('   🏷️ STATUS TAGS: "example-tag-1" through "example-tag-6"');
console.log('   📖 STORY TAGS: "example-tag" (no modifier)');
console.log('   🎵 Music only stops on LOCATION change');
console.log('   🎲 Roll events plus legacy character snapshots');
console.log('   ⚡ Move prompts: 6- = Hard Move, 7-9 = Soft Move, 10+ = Success');
