// ================================
// QUEERZ! MC COMPANION APP
// Firebase Configuration - COMPATIBLE WITH ALL FILES
// ================================

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getDatabase, ref, set, get, push, onValue } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';

// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyDOeJQjTm0xuFDAhhLaWP6d_kK_hNwRY58",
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
const listeners = new Set();
const failures = new Set();
window.currentUserId = null;

function refreshBadge() {
    const badge = document.getElementById('connBadge');
    if (!badge) return;
    const live = connected && window.currentUserId && !failures.size;
    badge.textContent = failures.size ? 'Sync error' : !connected ? 'Offline'
        : live ? 'Live sync' : 'Signing in…';
    badge.title = [...failures].join(', ');
}

export function syncError(source, error) {
    if (error) {
        failures.add(source);
        console.error(source, error);
    } else {
        failures.delete(source);
    }
    refreshBadge();
}

export function whenAuthenticated(start) {
    let stop;
    function restart() {
        stop?.();
        stop = window.currentUserId ? start() : null;
    }
    listeners.add(restart);
    restart();
    return () => { listeners.delete(restart); stop?.(); };
}

if (database) {
    auth = getAuth(app);
    onValue(ref(database, '.info/connected'), snapshot => {
        connected = snapshot.val() === true;
        refreshBadge();
    });
    onAuthStateChanged(auth, user => {
        window.currentUserId = user?.uid || null;
        syncError('Sign-in failed', null);
        listeners.forEach(restart => restart());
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
