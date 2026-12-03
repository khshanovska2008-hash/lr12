import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { supabaseConfig } from './config.js';

const TABLE_NAME = 'mediacenter_nodes_lab12';
const columns = 'id, name, node_type, segment';

const db = createClient(supabaseConfig.url, supabaseConfig.key, {
  auth: { storageKey: 'mediacenter-lab12-session-v2' }
});
const $ = (selector) => document.querySelector(selector);

const authStatus = $('#auth-status');
const authForms = $('#auth-forms');
const registerForm = $('#register-form');
const loginForm = $('#login-form');
const userPanel = $('#user-panel');
const userInfo = $('#user-info');
const logoutButton = $('#logout-button');

const searchInput = $('#search');
const typeFilter = $('#type-filter');
const sortSelect = $('#sort');
const statusEl = $('#status');
const listEl = $('#nodes');

const adminPanel = $('#admin-panel');
const formStatus = $('#form-status');
const nodeForm = $('#node-form');
const nodeIdInput = $('#node-id');
const nameInput = $('#name');
const nodeTypeInput = $('#node-type');
const segmentInput = $('#segment');
const saveButton = $('#save-button');
const cancelButton = $('#cancel-button');

let isAdmin = false;
let nodes = [];
let catalogReady = false;
let busy = false;

function setBusy(value) {
  busy = value;
  for (const button of document.querySelectorAll('button')) button.disabled = value;
}

function resetNodeForm() {
  nodeForm.reset();
  nodeIdInput.value = '';
  saveButton.textContent = 'Додати вузол';
  cancelButton.hidden = true;
}

function setAdminState(value) {
  isAdmin = value;
  adminPanel.hidden = !value;
  if (!value) {
    resetNodeForm();
    formStatus.textContent = '';
  }
}

function updateTypeFilter() {
  const previousValue = typeFilter.value;
  const uniqueTypes = [
    ...new Set(nodes.map((node) => node.node_type.trim()).filter(Boolean))
  ].sort((a, b) => a.localeCompare(b, 'uk'));

  typeFilter.replaceChildren(new Option('Усі типи', ''));
  for (const type of uniqueTypes) {
    typeFilter.append(new Option(type, type));
  }

  typeFilter.value = uniqueTypes.includes(previousValue) ? previousValue : '';
}

function renderNodes() {
  if (!catalogReady) return;
  const query = searchInput.value.trim().toLocaleLowerCase('uk');
  const selectedType = typeFilter.value;

  const matches = nodes.filter((node) => {
    const matchesName = node.name.toLocaleLowerCase('uk').includes(query);
    const matchesType = !selectedType || node.node_type.trim() === selectedType;
    return matchesName && matchesType;
  });

  if (sortSelect.value === 'name') {
    matches.sort((a, b) => a.name.localeCompare(b.name, 'uk'));
  } else if (sortSelect.value === 'segment') {
    matches.sort((a, b) => a.segment.localeCompare(b.segment, 'uk'));
  }

  listEl.replaceChildren();

  if (nodes.length === 0) {
    statusEl.textContent = 'У базі медіацентру поки немає мережевих вузлів.';
    return;
  }

  if (matches.length === 0) {
    statusEl.textContent = 'За цим пошуком і фільтром нічого не знайдено.';
    return;
  }

  for (const node of matches) {
    const item = document.createElement('li');
    for (const [field, label] of [['name', node.name], ['type', node.node_type], ['segment', node.segment]]) {
      const text = document.createElement('span');
      text.className = `node-${field}`;
      text.textContent = label;
      item.append(text);
    }

    if (isAdmin) {
      const actions = document.createElement('div');
      actions.className = 'node-actions';

      const editButton = document.createElement('button');
      editButton.type = 'button';
      editButton.className = 'secondary';
      editButton.disabled = busy;
      editButton.textContent = 'Редагувати';
      editButton.addEventListener('click', () => startEditing(node));

      const deleteButton = document.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'secondary danger-btn';
      deleteButton.disabled = busy;
      deleteButton.textContent = 'Видалити';
      deleteButton.addEventListener('click', () => deleteNode(node));

      actions.append(editButton, deleteButton);
      item.append(actions);
    }

    listEl.append(item);
  }

  statusEl.textContent = `Знайдено вузлів: ${matches.length}`;
}

async function loadNodes() {
  catalogReady = false;
  $('#retry').hidden = true;
  statusEl.textContent = 'Завантаження вузлів…';
  listEl.replaceChildren();

  try {
    const rows = [];
    for (let offset = 0; ; offset += 200) {
      const { data, error } = await db.from(TABLE_NAME).select(columns).order('id').range(offset, offset + 199)
        .abortSignal(AbortSignal.timeout(12000));
      if (error) throw error;
      rows.push(...data);
      if (data.length < 200) break;
    }
    nodes = rows;
    catalogReady = true;
    updateTypeFilter();
    renderNodes();
    return true;
  } catch (error) {
    console.error('Помилка читання:', error);
    nodes = [];
    updateTypeFilter();
    statusEl.textContent = 'Не вдалося завантажити каталог вузлів.';
    $('#retry').hidden = false;
    return false;
  }
}

async function updateAuthState() {
  setAdminState(false);
  $('#access-mode').textContent = 'Гість';
  userPanel.hidden = true;
  authForms.hidden = true;

  try {
    const { data, error } = await db.auth.getUser();
    if (error && error.name !== 'AuthSessionMissingError') throw error;
    if (!data?.user) {
      authForms.hidden = false;
      authStatus.textContent = 'Вхід не виконано. Доступний лише перегляд каталогу.';
      return;
    }

    userInfo.textContent = `Користувач: ${data.user.email}`;
    userPanel.hidden = false;
    $('#access-mode').textContent = 'Користувач';

    try {
      const { data: result, error: roleError } = await db.rpc('check_admin');
      if (roleError) throw roleError;

      setAdminState(result === true);
      if (isAdmin) $('#access-mode').textContent = 'Адміністратор';
      authStatus.textContent = isAdmin
        ? 'Виконано вхід адміністратора (повний доступ CRUD).'
        : 'Виконано вхід звичайного користувача (тільки перегляд).';
    } catch (roleError) {
      console.error('Помилка перевірки ролі:', roleError);
      authStatus.textContent = 'Вхід виконано, але роль не вдалося перевірити.';
    }
  } catch (error) {
    console.error('Помилка автентифікації:', error);
    authForms.hidden = false;
    authStatus.textContent = 'Не вдалося перевірити сеанс.';
  } finally {
    await loadNodes();
  }
}

registerForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy) return;
  setBusy(true);
  authStatus.textContent = 'Реєстрація…';

  try {
    const { data, error } = await db.auth.signUp({
      email: $('#register-email').value.trim(),
      password: $('#register-password').value,
      options: { emailRedirectTo: new URL('./', location.href).href }
    });

    if (error) throw error;

    registerForm.reset();
    if (data.session) {
      await updateAuthState();
    } else {
      authStatus.textContent = 'Перевірте електронну пошту для підтвердження реєстрації.';
    }
  } catch (error) {
    console.error('Помилка реєстрації:', error);
    authStatus.textContent = 'Не вдалося зареєструвати користувача.';
  } finally {
    setBusy(false);
  }
});

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy) return;
  setBusy(true);
  authStatus.textContent = 'Виконується вхід…';

  try {
    const { error } = await db.auth.signInWithPassword({
      email: $('#login-email').value.trim(),
      password: $('#login-password').value
    });

    if (error) throw error;

    loginForm.reset();
    await updateAuthState();
  } catch (error) {
    console.error('Помилка входу:', error);
    authStatus.textContent = 'Не вдалося виконати вхід. Перевірте електронну адресу та пароль.';
  } finally {
    setBusy(false);
  }
});

logoutButton.addEventListener('click', async () => {
  if (busy) return;
  setBusy(true);
  authStatus.textContent = 'Завершення сеансу…';

  try {
    const { error } = await db.auth.signOut({ scope: 'local' });
    if (error) throw error;
    await updateAuthState();
  } catch (error) {
    console.error('Помилка виходу:', error);
    authStatus.textContent = 'Не вдалося завершити сеанс.';
  } finally {
    setBusy(false);
  }
});

function startEditing(node) {
  if (!isAdmin || busy) return;
  nodeIdInput.value = String(node.id);
  nameInput.value = node.name;
  nodeTypeInput.value = node.node_type;
  segmentInput.value = node.segment;
  saveButton.textContent = 'Зберегти зміни';
  cancelButton.hidden = false;
  formStatus.textContent = `Редагування вузла № ${node.id}`;
  adminPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  nameInput.focus();
}

cancelButton.addEventListener('click', () => {
  resetNodeForm();
  formStatus.textContent = 'Редагування скасовано.';
});

nodeForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!isAdmin || busy) return;

  const name = nameInput.value.trim();
  const node_type = nodeTypeInput.value.trim();
  const segment = segmentInput.value.trim();
  const nodeId = nodeIdInput.value;

  if (
    !name || name.length > 150 ||
    !node_type || node_type.length > 150 ||
    !segment || segment.length > 150
  ) {
    formStatus.textContent = 'Перевірте заповнення полів (від 1 до 150 символів у кожному).';
    return;
  }

  setBusy(true);
  formStatus.textContent = 'Збереження запису…';

  try {
    const query = nodeId
      ? db.from(TABLE_NAME).update({ name, node_type, segment }).eq('id', nodeId)
      : db.from(TABLE_NAME).insert({ name, node_type, segment });

    const { error } = await query.select('id').single().abortSignal(AbortSignal.timeout(12000));
    if (error) throw error;

    resetNodeForm();
    const reloaded = await loadNodes();
    if (reloaded) {
      formStatus.textContent = nodeId ? 'Зміни збережено.' : 'Вузол мережі додано.';
    } else {
      formStatus.textContent = 'Запис збережено, але не вдалося оновити список.';
    }
  } catch (error) {
    console.error('Помилка збереження:', error);
    formStatus.textContent = 'Не вдалося зберегти запис.';
  } finally {
    setBusy(false);
  }
});

async function deleteNode(node) {
  if (!isAdmin || busy || !confirm(`Видалити вузол «${node.name}»?`)) return;

  setBusy(true);
  formStatus.textContent = 'Видалення вузла…';

  try {
    const { error } = await db.from(TABLE_NAME).delete().eq('id', node.id).select('id').single()
      .abortSignal(AbortSignal.timeout(12000));
    if (error) throw error;

    if (nodeIdInput.value === String(node.id)) {
      resetNodeForm();
    }

    const reloaded = await loadNodes();
    formStatus.textContent = reloaded
      ? 'Вузол видалено.'
      : 'Вузол видалено, але не вдалося оновити список.';
  } catch (error) {
    console.error('Помилка видалення:', error);
    formStatus.textContent = 'Не вдалося видалити вузол.';
  } finally {
    setBusy(false);
  }
}

searchInput.addEventListener('input', renderNodes);
typeFilter.addEventListener('change', renderNodes);
sortSelect.addEventListener('change', renderNodes);
$('#retry').addEventListener('click', async () => {
  if (busy) return;
  setBusy(true);
  try { await loadNodes(); } finally { setBusy(false); }
});

setBusy(true);
await updateAuthState();
setBusy(false);
