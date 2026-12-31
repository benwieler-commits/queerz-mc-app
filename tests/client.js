// Installed only by the local test server, before either real application.
window.alerts = [];
window.alert = text => alerts.push(text);
window.confirm = () => true;
window.prompt = () => '1';
window.onerror = (message, url, line) => parent.errors.push(message + ' ' + url + ':' + line);
window.onunhandledrejection = event => parent.errors.push(String(event.reason));
window.plays = 0;
HTMLMediaElement.prototype.play = async function() { window.plays++; };
URL.createObjectURL = blob => { window.exported = blob; return 'blob:local'; };
HTMLAnchorElement.prototype.click = () => {};

// Only available in the local test frames. Use the SDK instance belonging
// to this frame, so the other players and the host stay online.
window.setTestOnline = async online => {
    const sdk = await import('/sdk/firebase-database.js');
    (online ? sdk.goOnline : sdk.goOffline)(sdk.getDatabase());
};

window.testCampaigns = () => import('/mc/campaign-manager-mc.js');
