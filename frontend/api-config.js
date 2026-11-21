// Set to your public backend URL for a split deployment, or '' for same-origin hosting.
// Leave as null to use the local API on loopback and the same origin elsewhere.
const configuredApiBase = null;
const isLocalFrontend = ['localhost', '127.0.0.1', ''].includes(location.hostname);
window.FOUNDIT_API_BASE = configuredApiBase ?? (isLocalFrontend ? 'http://localhost:3000' : '');
