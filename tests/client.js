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

window.testCampaigns = () => import('/mc/campaign-manager-mc.js');
