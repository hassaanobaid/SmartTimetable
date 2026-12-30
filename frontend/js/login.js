import { api, getToken, setToken, clearToken } from './api.js';
import { emailError } from './validators.js';
import { mountFaqWidget } from './faq-client.js';

// Already logged in? Go straight to the dashboard.
if (getToken()) {
  api('/auth/me').then(() => location.replace('index.html')).catch(() => clearToken());
}

mountFaqWidget();

const form = document.getElementById('form');
const err = document.getElementById('server-err');
const email = form.elements.email;
const password = form.elements.password;
const btn = document.getElementById('submit');

document.getElementById('toggle').addEventListener('click', (e) => {
  const show = password.type === 'password';
  password.type = show ? 'text' : 'password';
  e.target.textContent = show ? 'Hide' : 'Show';
});
email.addEventListener('blur', () => { document.getElementById('err-email').textContent = emailError(email.value.trim()); });

form.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  err.innerHTML = '';
  const eMsg = emailError(email.value.trim());
  const pMsg = password.value ? '' : 'Password is required';
  document.getElementById('err-email').textContent = eMsg;
  document.getElementById('err-password').textContent = pMsg;
  if (eMsg || pMsg) return;

  btn.disabled = true; btn.textContent = 'Logging in...';
  try {
    const data = await api('/auth/login', { method: 'POST', body: { email: email.value.trim(), password: password.value } });
    setToken(data.token);
    location.href = 'index.html';
  } catch (e) {
    err.innerHTML = '<div class="alert error"></div>';
    err.firstChild.textContent = e.message;
    btn.disabled = false; btn.textContent = 'Log in';
  }
});
