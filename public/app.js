'use strict';

const state = {
  files: [],
  title: '',
  selectedFile: null,
  busy: false,
};

const $ = (id) => document.getElementById(id);

const els = {
  chat: $('chat'),
  form: $('prompt-form'),
  input: $('prompt-input'),
  generate: $('btn-generate'),
  preview: $('preview'),
  previewEmpty: $('preview-empty'),
  codeEmpty: document.querySelector('.code-empty'),
  codeArea: $('code-area'),
  fileChips: $('file-chips'),
  codeView: $('code-view'),
  codeFileName: $('code-file-name'),
  copy: $('btn-copy'),
  downloadFile: $('btn-download-file'),
  zip: $('btn-zip'),
  host: $('btn-host'),
  hostStatus: $('host-status'),
  publish: $('btn-publish'),
  dlgKey: $('dlg-key'),
  inKey: $('in-key'),
  saveKey: $('btn-save-key'),
  dlgHost: $('dlg-host'),
  inHostUrl: $('in-host-url'),
  inHostKey: $('in-host-key'),
  saveHost: $('btn-save-host'),
  dlgPublish: $('dlg-publish'),
  inSubdomain: $('in-subdomain'),
  subdomainSuffix: $('subdomain-suffix'),
  doPublish: $('btn-do-publish'),
  publishResult: $('publish-result'),
  btnTasks: $('btn-tasks'),
  dlgTasks: $('dlg-tasks'),
  inTaskDate: $('in-task-date'),
  inTaskTime: $('in-task-time'),
  inTaskSubdomain: $('in-task-subdomain'),
  inTaskDesc: $('in-task-desc'),
  createTask: $('btn-create-task'),
  tasksList: $('tasks-list'),
};

function store(key, value) {
  if (value === undefined) {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  }
  localStorage.setItem(key, JSON.stringify(value));
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function mistralHeaders() {
  const key = store('wf_mistral_key');
  return key ? { 'x-mistral-key': key } : {};
}

function addChatMessage(kind, html) {
  const div = document.createElement('div');
  div.className = `chat-msg ${kind}`;
  div.innerHTML = html;
  els.chat.appendChild(div);
  els.chat.scrollTop = els.chat.scrollHeight;
  return div;
}

function addTyping() {
  return addChatMessage('assistant', '<span class="typing"><span></span><span></span><span></span></span>');
}

async function api(path, body, method = 'POST') {
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', ...mistralHeaders() },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Error ${res.status}`);
  }
  return data;
}

function buildPreviewHtml(files) {
  const index = files.find((f) => f.path === 'index.html');
  if (!index) return '<h1 style="font-family:sans-serif">Sin index.html</h1>';
  let html = index.content;
  for (const file of files) {
    if (file.path === 'index.html') continue;
    const linkRe = new RegExp(`<link[^>]*href=["']${escapeRegExp(file.path)}["'][^>]*>`, 'gi');
    const scriptRe = new RegExp(`<script[^>]*src=["']${escapeRegExp(file.path)}["'][^>]*>\\s*</script>`, 'gi');
    if (linkRe.test(html)) {
      html = html.replace(linkRe, `<style>${file.content}</style>`);
    } else if (scriptRe.test(html)) {
      html = html.replace(scriptRe, `<script>${file.content}<\/script>`);
    }
  }
  return html;
}

function renderPreview() {
  if (state.files.length === 0) return;
  els.previewEmpty.hidden = true;
  els.preview.hidden = false;
  els.preview.srcdoc = buildPreviewHtml(state.files);
}

function renderCode() {
  if (state.files.length === 0) return;
  els.codeEmpty.hidden = true;
  els.codeArea.hidden = false;
  els.zip.hidden = false;
  els.fileChips.innerHTML = '';
  for (const file of state.files) {
    const chip = document.createElement('button');
    chip.className = 'file-chip' + (file.path === state.selectedFile ? ' active' : '');
    chip.textContent = file.path;
    chip.addEventListener('click', () => {
      state.selectedFile = file.path;
      renderCode();
    });
    els.fileChips.appendChild(chip);
  }
  const current = state.files.find((f) => f.path === state.selectedFile) || state.files[0];
  state.selectedFile = current.path;
  els.codeFileName.textContent = current.path;
  els.codeView.textContent = current.content;
}

function renderFiles() {
  if (state.files.length > 0 && !state.selectedFile) {
    state.selectedFile = 'index.html';
  }
  renderPreview();
  renderCode();
}

async function generate(prompt) {
  if (state.busy) return;
  state.busy = true;
  els.generate.disabled = true;
  addChatMessage('user', escapeHtml(prompt));
  const typing = addTyping();
  try {
    const result = await api('/api/generate', {
      prompt,
      files: state.files,
      title: state.title,
    });
    typing.remove();
    state.files = result.files;
    state.title = result.title;
    state.selectedFile = 'index.html';
    renderFiles();
    addChatMessage(
      'assistant',
      `✅ <strong>${escapeHtml(result.title)}</strong> lista. Archivos generados:<ul>${result.files
        .map((f) => `<li><code>${escapeHtml(f.path)}</code></li>`)
        .join('')}</ul><p class="hint">Pide cambios en el chat, revisa el código, descarga el ZIP o publica en tu alojamiento.</p>`
    );
  } catch (err) {
    typing.remove();
    addChatMessage('error', `⚠️ ${escapeHtml(err.message)}`);
  } finally {
    state.busy = false;
    els.generate.disabled = false;
  }
}

function refreshHostUi() {
  const host = store('wf_host');
  const connected = Boolean(host && host.url);
  els.hostStatus.hidden = !connected;
  els.publish.hidden = !connected;
  if (connected) {
    let label = 'conectado';
    if (/netlify/i.test(host.url)) label = 'Netlify';
    else if (/vercel/i.test(host.url)) label = 'Vercel';
    els.hostStatus.textContent = `🟢 ${label} conectado`;
  }
}

async function downloadZip() {
  if (state.files.length === 0) return;
  const res = await fetch('/api/zip', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ files: state.files, title: state.title }),
  });
  if (!res.ok) return;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(state.title || 'mi-web').toLowerCase().replace(/[^a-z0-9-]+/g, '-')}.zip`;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadCurrentFile() {
  const current = state.files.find((f) => f.path === state.selectedFile);
  if (!current) return;
  const blob = new Blob([current.content], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = current.path;
  a.click();
  URL.revokeObjectURL(url);
}

function subdomainSuffix() {
  const host = store('wf_host');
  if (!host) return '';
  if (/netlify/i.test(host.url)) return '.netlify.app';
  if (/vercel/i.test(host.url)) return '.vercel.app';
  return '';
}

function showPublishResult(kind, html) {
  els.publishResult.hidden = false;
  els.publishResult.className = `publish-result ${kind}`;
  els.publishResult.innerHTML = html;
}

async function publish() {
  const subdomain = els.inSubdomain.value.trim();
  if (!subdomain) {
    showPublishResult('err', 'Escribe el subdominio que quieres.');
    return;
  }
  els.doPublish.disabled = true;
  els.doPublish.textContent = 'Publicando…';
  try {
    const host = store('wf_host');
    const result = await api('/api/publish', { files: state.files, subdomain, host });
    if (result.url) {
      showPublishResult(
        'ok',
        `🎉 Tu web está publicada en <a href="${escapeHtml(result.url)}" target="_blank" rel="noopener">${escapeHtml(result.url)}</a>`
      );
    } else {
      showPublishResult('ok', `📦 ${escapeHtml(result.message || 'Despliegue enviado.')}`);
    }
    addChatMessage('success', `🚀 Web publicada${result.url ? ` en <a href="${escapeHtml(result.url)}" target="_blank" rel="noopener">${escapeHtml(result.url)}</a>` : ''}.`);
  } catch (err) {
    showPublishResult('err', `⚠️ ${escapeHtml(err.message)}`);
  } finally {
    els.doPublish.disabled = false;
    els.doPublish.textContent = 'Publicar ahora';
  }
}

els.form.addEventListener('submit', (e) => {
  e.preventDefault();
  const prompt = els.input.value.trim();
  if (!prompt) return;
  els.input.value = '';
  generate(prompt);
});

document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    const isPreview = tab.dataset.tab === 'preview';
    $('panel-preview').hidden = !isPreview;
    $('panel-code').hidden = isPreview;
  });
});

els.zip.addEventListener('click', downloadZip);
els.downloadFile.addEventListener('click', downloadCurrentFile);

els.copy.addEventListener('click', async () => {
  const current = state.files.find((f) => f.path === state.selectedFile);
  if (current) await navigator.clipboard.writeText(current.content);
  els.copy.textContent = '✅ Copiado';
  setTimeout(() => { els.copy.textContent = '📋 Copiar'; }, 1500);
});

$('btn-key').addEventListener('click', () => {
  els.inKey.value = store('wf_mistral_key') || '';
  els.dlgKey.showModal();
});

els.saveKey.addEventListener('click', () => {
  store('wf_mistral_key', els.inKey.value.trim());
  els.dlgKey.close();
  addChatMessage('assistant', '🔑 Clave de Mistral guardada en tu navegador.');
});

els.host.addEventListener('click', () => {
  const host = store('wf_host') || {};
  els.inHostUrl.value = host.url || '';
  els.inHostKey.value = host.apiKey || '';
  els.dlgHost.showModal();
});

els.saveHost.addEventListener('click', () => {
  store('wf_host', { url: els.inHostUrl.value.trim(), apiKey: els.inHostKey.value });
  els.dlgHost.close();
  refreshHostUi();
  addChatMessage('assistant', '🔌 Alojamiento conectado. Ya puedes usar el botón <strong>🚀 Publicar</strong>.');
});

els.publish.addEventListener('click', () => {
  if (state.files.length === 0) {
    addChatMessage('error', '⚠️ Genera primero una web antes de publicar.');
    return;
  }
  els.subdomainSuffix.textContent = subdomainSuffix();
  els.publishResult.hidden = true;
  els.dlgPublish.showModal();
});

els.inSubdomain.addEventListener('input', () => {
  const slug = els.inSubdomain.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  els.subdomainSuffix.textContent = slug + subdomainSuffix();
});

els.doPublish.addEventListener('click', publish);

document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => btn.closest('dialog').close());
});

const STATUS_META = {
  scheduled: { label: '⏳ Programada', cls: 'st-scheduled' },
  running: { label: '🔄 Generando y publicando…', cls: 'st-running' },
  done: { label: '✅ Publicada', cls: 'st-done' },
  error: { label: '❌ Error', cls: 'st-error' },
};

let tasksTimer = null;

function formatWhen(ms) {
  return new Date(ms).toLocaleString('es-ES', {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

function renderTasks(list) {
  els.tasksList.innerHTML = '';
  if (list.length === 0) {
    els.tasksList.innerHTML = '<p class="hint">Todavía no hay tareas programadas.</p>';
    return;
  }
  for (const task of list) {
    const meta = STATUS_META[task.status] || STATUS_META.scheduled;
    const item = document.createElement('div');
    item.className = 'task-item';
    const info = document.createElement('div');
    info.className = 'task-info';
    info.innerHTML = `
      <div class="task-head">
        <strong>${escapeHtml(task.subdomain)}${escapeHtml(subdomainSuffix())}</strong>
        <span class="task-status ${meta.cls}">${meta.label}</span>
      </div>
      <p class="task-desc">${escapeHtml(task.description)}</p>
      <p class="hint">⏰ ${formatWhen(task.runAt)}${task.result && task.result.url ? ` · 🌐 <a href="${escapeHtml(task.result.url)}" target="_blank" rel="noopener">${escapeHtml(task.result.url)}</a>` : ''}${task.error ? ` · ${escapeHtml(task.error)}` : ''}</p>
    `;
    const actions = document.createElement('div');
    actions.className = 'task-actions';
    if (task.status !== 'running') {
      const runBtn = document.createElement('button');
      runBtn.className = 'btn btn-ghost btn-sm';
      runBtn.textContent = '▶️ Ejecutar ahora';
      runBtn.addEventListener('click', async () => {
        try {
          await api(`/api/tasks/${task.id}/run`, {});
          refreshTasks();
        } catch (err) {
          alert(err.message);
        }
      });
      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-ghost btn-sm';
      delBtn.textContent = '🗑️';
      delBtn.addEventListener('click', async () => {
        try {
          await api(`/api/tasks/${task.id}`, undefined, 'DELETE');
          refreshTasks();
        } catch (err) {
          alert(err.message);
        }
      });
      actions.append(runBtn, delBtn);
    }
    item.append(info, actions);
    els.tasksList.appendChild(item);
  }
}

async function refreshTasks() {
  try {
    const data = await api('/api/tasks', undefined, 'GET');
    renderTasks(data.tasks);
  } catch (err) {
    els.tasksList.innerHTML = `<p class="hint">⚠️ ${escapeHtml(err.message)}</p>`;
  }
}

els.btnTasks.addEventListener('click', () => {
  if (!store('wf_host')) {
    addChatMessage('error', '⚠️ Conecta primero tu alojamiento para programar tareas.');
    return;
  }
  els.dlgTasks.showModal();
  refreshTasks();
  clearInterval(tasksTimer);
  tasksTimer = setInterval(refreshTasks, 10000);
});

els.dlgTasks.addEventListener('close', () => clearInterval(tasksTimer));

els.createTask.addEventListener('click', async () => {
  const date = els.inTaskDate.value;
  const time = els.inTaskTime.value;
  const description = els.inTaskDesc.value.trim();
  const subdomain = els.inTaskSubdomain.value.trim();
  if (!date || !time || !description || !subdomain) {
    alert('Rellena el día, la hora, la descripción y el subdominio.');
    return;
  }
  const host = store('wf_host');
  const mistralKey = store('wf_mistral_key');
  try {
    await api('/api/tasks', {
      runAt: new Date(`${date}T${time}`).toISOString(),
      description,
      subdomain,
      host,
      mistralKey,
    });
    els.inTaskDesc.value = '';
    els.inTaskSubdomain.value = '';
    refreshTasks();
    addChatMessage('assistant', '⏰ Tarea programada: generará y publicará la web a la hora indicada.');
  } catch (err) {
    alert(err.message);
  }
});

refreshHostUi();
