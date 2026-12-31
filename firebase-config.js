import { tableConnection, activeTable } from './table-session.js';
// ================================
// QUEERZ! MC COMPANION APP
// Firebase Configuration - COMPATIBLE WITH ALL FILES
// ================================

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getDatabase, ref, set, get, push, onValue } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';

// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyAk8cxSvK2l2Tn3DV788j3cqrqYa9gBMHc",
  authDomain: "queerz-mc-live.firebaseapp.com",
  databaseURL: "https://queerz-mc-live-default-rtdb.firebaseio.com",
  projectId: "queerz-mc-live",
  storageBucket: "queerz-mc-live.firebasestorage.app",
  messagingSenderId: "155846709409",
  appId: "1:155846709409:web:8c12204dc7d502586a20e0"
};

// Initialize Firebase
let app;
let database;
let db; // Alias for compatibility with firebase-broadcast.js

try {
    app = initializeApp(firebaseConfig);
    database = getDatabase(app);
    db = database; // Make db point to the same database
    
    console.log('✅ Firebase initialized successfully - MC App connected to queerz-mc-live');
    
    // Make database available globally for app-MC.js
    window.firebaseDatabase = database;
    window.firebaseRef = ref;
    window.firebaseSet = set;
    
} catch (error) {
    console.error('❌ Firebase initialization failed:', error);
}

// Start and tear down live reads with the Firebase auth session. Calling
// goOnline() alone says nothing about whether sign-in or reads succeeded.
let auth;
let connected = false;
let serverTimeOffset = 0;
const failures = new Set();
window.currentUserId = null;

export function serverNow() {
    return Date.now() + serverTimeOffset;
}

function refreshBadge() {
    const badge = document.getElementById('connBadge');
    if (!badge) return;
    const state = activeTable?.syncState;
    badge.textContent = failures.size ? 'Sync error' : !connected ? 'Offline'
        : state === 'failed' ? 'Sync error' : state === 'waiting' ? 'Syncing…'
        : state === 'ready' ? 'Live sync' : window.currentUserId ? 'Local session' : 'Signing in…';
    badge.title = [...failures].join(', ');
}

window.addEventListener('tableSyncChanged', refreshBadge);

export function syncError(source, error) {
    if (error) {
        failures.add(source);
        console.error(source, error.code || error.name);
    } else {
        failures.delete(source);
    }
    refreshBadge();
}

export function resetSyncStatus() {
    failures.clear();
    refreshBadge();
}

if (database) {
    auth = getAuth(app);
    onValue(ref(database, '.info/connected'), snapshot => {
        connected = snapshot.val() === true;
        tableConnection(window.currentUserId, connected);
        refreshBadge();
    });
    onValue(ref(database, '.info/serverTimeOffset'), snapshot => {
        const offset = snapshot.val();
        serverTimeOffset = Number.isFinite(offset) ? offset : 0;
    });
    onAuthStateChanged(auth, user => {
        window.currentUserId = user?.uid || null;
        syncError('Sign-in failed', null);
        tableConnection(window.currentUserId, connected);
        if (user) {
            window.dispatchEvent(new CustomEvent('firebaseAuthReady', {
                detail: { userId: user.uid }
            }));
        } else {
            signInAnonymously(auth).catch(error => syncError('Sign-in failed', error));
        }
    }, error => syncError('Sign-in failed', error));
}

export { database, db, ref, set, get, push, onValue, auth };
