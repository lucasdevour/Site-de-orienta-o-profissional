const API_URL = 'https://site-de-orienta-o-profissional-2.onrender.com/api';

const loginBox = document.getElementById('login-box');
const actionBox = document.getElementById('action-box');
const userLabel = document.getElementById('user-label');
const statusEl = document.getElementById('status');

function setStatus(msg, isError = false) {
  statusEl.style.color = isError ? '#fb7185' : '#34d399';
  statusEl.textContent = msg;
}

function updateUI(email, token) {
  if (email && token) {
    loginBox.style.display = 'none';
    actionBox.style.display = 'block';
    userLabel.textContent = `Conectado: ${email}`;
  } else {
    loginBox.style.display = 'block';
    actionBox.style.display = 'none';
  }
}

chrome.storage.local.get(['email', 'token'], (res) => {
  updateUI(res.email, res.token);
});

document.getElementById('btn-login').addEventListener('click', async () => {
  const email = document.getElementById('email').value.trim();
  const senha = document.getElementById('senha').value;
  if (!email || !senha) return setStatus('Informe e-mail e senha.', true);
  setStatus('Conectando...');
  try {
    const resp = await fetch(`${API_URL}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, senha })
    });
    const text = await resp.text();
    let data = {};
    try {
      data = JSON.parse(text);
    } catch {
      return setStatus('Servidor inicializando. Tente novamente em 15 segundos.', true);
    }
    if (!resp.ok || !data.token) {
      return setStatus(data.detail || 'Falha no login. Verifique seu e-mail e senha.', true);
    }
    chrome.storage.local.set({ email: data.email, token: data.token }, () => {
      updateUI(data.email, data.token);
      setStatus('Conta conectada com segurança!');
    });
  } catch (e) {
    setStatus('Erro ao conectar ao servidor.', true);
  }
});

document.getElementById('btn-logout').addEventListener('click', () => {
  chrome.storage.local.remove(['email', 'token'], () => {
    updateUI(null, null);
    setStatus('Desconectado.');
  });
});

document.getElementById('btn-fill').addEventListener('click', async () => {
  setStatus('Buscando seu currículo...');
  chrome.storage.local.get(['email', 'token'], async (res) => {
    if (!res.email || !res.token) return setStatus('Faça login primeiro.', true);
    try {
      const resp = await fetch(`${API_URL}/curriculo/${encodeURIComponent(res.email)}`, {
        headers: { Authorization: `Bearer ${res.token}` }
      });
      if (!resp.ok) return setStatus('Sessão expirada. Entre novamente.', true);
      const curriculo = await resp.json();

      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js']
      });
      chrome.tabs.sendMessage(tab.id, { action: 'FILL_FORM', curriculo }, (reply) => {
        if (chrome.runtime.lastError) {
          setStatus('Recarregue a página da vaga e tente novamente.', true);
        } else {
          setStatus(`Preenchidos ${reply?.preenchidos || 0} campos! Revise antes de enviar.`);
        }
      });
    } catch (e) {
      setStatus('Erro ao preencher formulário.', true);
    }
  });
});
