const CONFIG = Object.freeze({
  owner: 'rafaleber',
  repo: 'icantstr',
  branch: 'main',
  storePath: 'data/store.json',
  mediaDir: 'assets/uploads',
  allowedAdmin: 'rafaleber'
});

const SESSION_KEY = 'icant_github_token_session_v3';
const VAULT_KEY = 'icant_github_token_vault_v3';
const API = 'https://api.github.com';
let currentToken = '';
let currentUser = null;

function utf8ToBase64(text) {
  const bytes = new TextEncoder().encode(String(text));
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

function base64ToUtf8(value) {
  const binary = atob(String(value || '').replace(/\n/g, ''));
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

function base64ToBytes(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function encodePath(path) {
  return String(path).split('/').filter(Boolean).map(encodeURIComponent).join('/');
}

function repoEndpoint(path = '') {
  return `${API}/repos/${encodeURIComponent(CONFIG.owner)}/${encodeURIComponent(CONFIG.repo)}${path}`;
}

function rawUrl(path, cacheBust = '') {
  const suffix = cacheBust ? `?v=${encodeURIComponent(cacheBust)}` : '';
  return `https://raw.githubusercontent.com/${encodeURIComponent(CONFIG.owner)}/${encodeURIComponent(CONFIG.repo)}/${encodeURIComponent(CONFIG.branch)}/${String(path).split('/').map(encodeURIComponent).join('/')}${suffix}`;
}

function errorMessage(status, data) {
  if (status === 401) return 'Token inválido ou expirado. Gere outro token no GitHub.';
  if (status === 403) return data?.message?.includes('rate limit') ? 'O GitHub limitou temporariamente as requisições. Aguarde alguns minutos.' : 'O token não tem permissão suficiente. Libere Contents: Read and write para o repositório icantstr.';
  if (status === 404) return 'Arquivo ou repositório não encontrado. Confira se o token tem acesso ao repositório icantstr.';
  if (status === 409 || status === 422) return 'O arquivo foi alterado ao mesmo tempo. Tente salvar novamente.';
  return data?.message || `GitHub respondeu com erro ${status}.`;
}

async function request(url, options = {}, token = currentToken) {
  if (!token) throw new Error('Conecte seu token do GitHub para usar o painel.');
  let response;
  try {
    response = await fetch(url, {
      ...options,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(options.headers || {})
      }
    });
  } catch {
    throw new Error('Falha de conexão com o GitHub. Confira sua internet e tente novamente.');
  }
  if (response.status === 204) return null;
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!response.ok) {
    const error = new Error(errorMessage(response.status, data));
    error.status = response.status;
    error.details = data;
    throw error;
  }
  return data;
}

async function deriveKey(pin, salt, usages) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 180000, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    usages
  );
}

async function encryptToken(token, pin) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pin, salt, ['encrypt']);
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(token)));
  return { v: 1, salt: bytesToBase64(salt), iv: bytesToBase64(iv), data: bytesToBase64(encrypted) };
}

async function decryptToken(vault, pin) {
  try {
    const salt = base64ToBytes(vault.salt);
    const iv = base64ToBytes(vault.iv);
    const data = base64ToBytes(vault.data);
    const key = await deriveKey(pin, salt, ['decrypt']);
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
    return new TextDecoder().decode(decrypted);
  } catch {
    throw new Error('PIN incorreto ou acesso salvo corrompido.');
  }
}

function setSessionToken(token) {
  currentToken = String(token || '').trim();
  if (currentToken) sessionStorage.setItem(SESSION_KEY, currentToken);
  else sessionStorage.removeItem(SESSION_KEY);
}

function loadSessionToken() {
  currentToken = sessionStorage.getItem(SESSION_KEY) || '';
  return currentToken;
}

async function saveAccess(token, { remember = false, pin = '' } = {}) {
  setSessionToken(token);
  if (remember) {
    if (String(pin).length < 4) throw new Error('Crie um PIN de pelo menos 4 dígitos para proteger o token neste dispositivo.');
    const vault = await encryptToken(token, String(pin));
    localStorage.setItem(VAULT_KEY, JSON.stringify(vault));
  }
}

function hasSavedAccess() {
  return Boolean(localStorage.getItem(VAULT_KEY));
}

async function unlockSavedAccess(pin) {
  let vault;
  try { vault = JSON.parse(localStorage.getItem(VAULT_KEY) || 'null'); } catch { vault = null; }
  if (!vault) throw new Error('Nenhum acesso salvo neste dispositivo.');
  const token = await decryptToken(vault, String(pin));
  setSessionToken(token);
  return token;
}

function clearAccess({ removeVault = false } = {}) {
  currentToken = '';
  currentUser = null;
  sessionStorage.removeItem(SESSION_KEY);
  if (removeVault) localStorage.removeItem(VAULT_KEY);
}

function getToken() {
  return currentToken || loadSessionToken();
}

async function verifyAccess(token = getToken()) {
  if (!token) throw new Error('Informe seu token do GitHub.');
  const user = await request(`${API}/user`, {}, token);
  if (String(user.login || '').toLowerCase() !== CONFIG.allowedAdmin.toLowerCase()) {
    throw new Error(`Acesso bloqueado. Este painel aceita somente a conta GitHub ${CONFIG.allowedAdmin}.`);
  }
  const repo = await request(repoEndpoint(), {}, token);
  if (repo.permissions && repo.permissions.push === false && repo.permissions.admin === false) {
    throw new Error('Sua conta não tem permissão de escrita neste repositório.');
  }
  currentToken = token;
  currentUser = user;
  return {
    login: user.login,
    name: user.name || user.login,
    avatar: user.avatar_url || '',
    repo: repo.full_name,
    private: Boolean(repo.private),
    defaultBranch: repo.default_branch,
    canPush: repo.permissions ? Boolean(repo.permissions.push || repo.permissions.admin) : true
  };
}

async function getFile(path, { ref = CONFIG.branch, optional = false } = {}) {
  try {
    return await request(`${repoEndpoint(`/contents/${encodePath(path)}`)}?ref=${encodeURIComponent(ref)}`);
  } catch (error) {
    if (optional && error.status === 404) return null;
    throw error;
  }
}

async function readText(path, options = {}) {
  const meta = await getFile(path, options);
  if (!meta) return null;
  if (Array.isArray(meta)) throw new Error(`${path} é uma pasta, não um arquivo.`);
  if (meta.content && meta.encoding === 'base64') return base64ToUtf8(meta.content);
  if (meta.download_url) {
    const response = await fetch(meta.download_url, { cache: 'no-store', headers: { Authorization: `Bearer ${getToken()}` } });
    if (!response.ok) throw new Error(`Não foi possível baixar ${path}.`);
    return response.text();
  }
  throw new Error(`O GitHub não retornou o conteúdo de ${path}.`);
}

async function readJSON(path, options = {}) {
  const text = await readText(path, options);
  if (text === null) return null;
  try { return JSON.parse(text); }
  catch { throw new Error(`O arquivo ${path} contém JSON inválido.`); }
}

async function putBase64(path, base64, message, sha = '') {
  return request(repoEndpoint(`/contents/${encodePath(path)}`), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, content: base64, branch: CONFIG.branch, ...(sha ? { sha } : {}) })
  });
}

async function writeBase64(path, base64, message) {
  let meta = await getFile(path, { optional: true });
  try {
    return await putBase64(path, base64, message, meta?.sha || '');
  } catch (error) {
    if (![409, 422].includes(error.status)) throw error;
    meta = await getFile(path, { optional: true });
    return putBase64(path, base64, message, meta?.sha || '');
  }
}

async function writeText(path, text, message) {
  return writeBase64(path, utf8ToBase64(text), message);
}

async function writeJSON(path, value, message) {
  return writeText(path, `${JSON.stringify(value, null, 2)}\n`, message);
}

async function deleteFile(path, message) {
  const meta = await getFile(path, { optional: true });
  if (!meta) return false;
  await request(repoEndpoint(`/contents/${encodePath(path)}`), {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, sha: meta.sha, branch: CONFIG.branch })
  });
  return true;
}

async function loadState() {
  const state = await readJSON(CONFIG.storePath);
  if (!state?.published || !state?.draft) throw new Error('data/store.json está ausente ou inválido no GitHub.');
  return state;
}

async function saveState(state, message) {
  state.updatedAt = new Date().toISOString();
  await writeJSON(CONFIG.storePath, state, message);
  return state;
}

async function uploadDataUrl({ name, mime, data }) {
  const base64 = String(data || '').includes(',') ? String(data).split(',').pop() : String(data || '');
  const safe = String(name || 'arquivo')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90) || 'arquivo';
  const path = `${CONFIG.mediaDir}/${Date.now()}-${crypto.getRandomValues(new Uint32Array(1))[0].toString(16)}-${safe}`;
  await writeBase64(path, base64, `ICANT: enviar mídia ${safe}`);
  return { path, url: `/${path}`, sourceUrl: rawUrl(path, Date.now()), mime, name, size: Math.floor(base64.length * 0.75), createdAt: new Date().toISOString() };
}

async function listCommits(limit = 20) {
  const data = await request(`${repoEndpoint('/commits')}?sha=${encodeURIComponent(CONFIG.branch)}&path=${encodeURIComponent(CONFIG.storePath)}&per_page=${Math.min(50, limit)}`);
  return (Array.isArray(data) ? data : []).map(item => ({
    id: item.sha,
    at: item.commit?.author?.date || item.commit?.committer?.date || null,
    label: item.commit?.message || 'Versão da loja',
    author: item.author?.login || item.commit?.author?.name || ''
  }));
}

async function loadStateAtCommit(sha) {
  return readJSON(CONFIG.storePath, { ref: sha });
}

export {
  CONFIG,
  rawUrl,
  request,
  saveAccess,
  hasSavedAccess,
  unlockSavedAccess,
  clearAccess,
  getToken,
  loadSessionToken,
  verifyAccess,
  loadState,
  saveState,
  uploadDataUrl,
  deleteFile,
  listCommits,
  loadStateAtCommit
};
