import { FAQ_SOCKET_URL } from './config.js';

export function mountFaqWidget() {
  if (document.querySelector('.faq-widget')) return;

  const root = document.createElement('section');
  root.className = 'faq-widget';
  root.innerHTML = `
    <section class="faq-panel" id="faq-panel" aria-label="Project FAQs" hidden>
      <header class="faq-header">
        <div><strong>Project FAQs</strong><small id="faq-status">Connecting…</small></div>
        <button class="btn small" id="faq-close" type="button" aria-label="Close FAQs">Close</button>
      </header>
      <div class="faq-suggestions" id="faq-suggestions" aria-label="Frequently asked questions"></div>
      <div class="faq-chat" id="faq-chat" role="log" aria-live="polite"></div>
      <form class="faq-form" id="faq-form">
        <label class="sr-only" for="faq-question">Ask a project question</label>
        <input id="faq-question" maxlength="500" placeholder="Ask about this project…" autocomplete="off" required>
        <button class="btn primary" type="submit">Send</button>
      </form>
    </section>
    <button class="faq-toggle btn primary" id="faq-toggle" type="button" aria-controls="faq-panel" aria-expanded="false">
      Project FAQ
    </button>`;
  document.body.append(root);

  const panel = root.querySelector('#faq-panel');
  const toggle = root.querySelector('#faq-toggle');
  const status = root.querySelector('#faq-status');
  const chat = root.querySelector('#faq-chat');
  const suggestions = root.querySelector('#faq-suggestions');
  const form = root.querySelector('#faq-form');
  const input = root.querySelector('#faq-question');
  let socket;

  const addMessage = (text, kind) => {
    const bubble = document.createElement('p');
    bubble.className = `faq-bubble ${kind}`;
    bubble.textContent = text;
    chat.append(bubble);
    chat.scrollTop = chat.scrollHeight;
  };

  const connect = () => {
    if (socket && (socket.readyState === WebSocket.CONNECTING || socket.readyState === WebSocket.OPEN)) return;
    status.textContent = 'Connecting…';
    socket = new WebSocket(FAQ_SOCKET_URL);
    socket.addEventListener('open', () => {
      status.textContent = 'Connected';
      socket.send(JSON.stringify({ type: 'list' }));
    });
    socket.addEventListener('message', (event) => {
      let response;
      try {
        response = JSON.parse(event.data);
      } catch {
        addMessage('The FAQ server sent an unreadable response. Please try again.', 'faq-error');
        return;
      }

      if (response.type === 'faqs' && Array.isArray(response.questions)) {
        suggestions.replaceChildren();
        response.questions.forEach((question) => {
          const button = document.createElement('button');
          button.className = 'faq-suggestion';
          button.type = 'button';
          button.textContent = question;
          button.addEventListener('click', () => ask(question));
          suggestions.append(button);
        });
      } else if (response.type === 'answer') {
        addMessage(response.answer, 'faq-answer');
      } else if (response.type === 'error') {
        addMessage(response.error, 'faq-error');
      }
    });
    socket.addEventListener('close', () => {
      status.textContent = 'Disconnected';
    });
    socket.addEventListener('error', () => {
      status.textContent = 'Unavailable';
    });
  };

  function ask(question) {
    const trimmed = question.trim();
    if (!trimmed) return;
    addMessage(trimmed, 'faq-question');
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      addMessage('FAQ service is not connected. Check that the Node.js server is running, then reopen this panel.', 'faq-error');
      return;
    }
    socket.send(JSON.stringify({ type: 'question', question: trimmed }));
  }

  toggle.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) {
      connect();
      input.focus();
    }
  });
  root.querySelector('#faq-close').addEventListener('click', () => {
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.focus();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    ask(input.value);
    input.value = '';
    input.focus();
  });
}
