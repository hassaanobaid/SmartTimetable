const isLocalFrontendServer =
  ['localhost', '127.0.0.1'].includes(window.location.hostname) &&
  window.location.port !== '5000';

// Use the deployed origin, or the local Node server when using a separate dev server.
export const BACKEND_URL = isLocalFrontendServer ? 'http://localhost:5000' : window.location.origin;

const faqUrl = new URL('/faq', BACKEND_URL);
faqUrl.protocol = faqUrl.protocol === 'https:' ? 'wss:' : 'ws:';
export const FAQ_SOCKET_URL = faqUrl.toString();
