import { getStore } from '@netlify/blobs';
import { generateWebsite } from './ai.mjs';
import { publishSite, slugifySubdomain } from './publish.mjs';

const store = () =>
  getStore({
    name: 'generador-tasks',
    consistency: 'strong',
    siteID: process.env.NETLIFY_BLOBS_SITE_ID || undefined,
    token: process.env.NETLIFY_BLOBS_TOKEN || undefined,
  });

async function readTasks() {
  const tasks = await store().get('tasks', { type: 'json' });
  return Array.isArray(tasks) ? tasks : [];
}

function publicTask(task) {
  return {
    id: task.id,
    runAt: task.runAt,
    description: task.description,
    subdomain: task.subdomain,
    status: task.status,
    error: task.error || null,
    result: task.result || null,
    createdAt: task.createdAt,
    finishedAt: task.finishedAt || null,
    hasHostKey: Boolean(task.host && task.host.apiKey),
    hasMistralKey: Boolean(task.mistralKey),
  };
}

export async function listTasks() {
  return (await readTasks())
    .slice()
    .sort((a, b) => a.runAt - b.runAt)
    .map(publicTask);
}

export async function createTask({ runAt, description, subdomain, host, mistralKey }) {
  if (!description || typeof description !== 'string' || !description.trim()) {
    throw new Error('Falta la descripción de la web.');
  }
  const slug = slugifySubdomain(subdomain);
  const when = new Date(runAt).getTime();
  if (!Number.isFinite(when)) {
    throw new Error('Fecha y hora no válidas.');
  }
  if (!host || typeof host.url !== 'string' || !host.url.trim() || !host.apiKey) {
    throw new Error('Conecta primero el alojamiento: la tarea necesita su URL y API key.');
  }
  if (!mistralKey && !process.env.MISTRAL_API_KEY) {
    throw new Error('Configura tu clave de Mistral en ⚙️ Clave IA para poder generar en la nube.');
  }
  const task = {
    id: crypto.randomUUID(),
    runAt: when,
    description: description.trim(),
    subdomain: slug,
    host: { url: host.url.trim(), apiKey: host.apiKey },
    mistralKey: mistralKey || null,
    status: 'scheduled',
    error: null,
    result: null,
    createdAt: Date.now(),
    finishedAt: null,
  };
  const tasks = await readTasks();
  tasks.push(task);
  await store().setJSON('tasks', tasks);
  return publicTask(task);
}

export async function deleteTask(id) {
  const tasks = await readTasks();
  const index = tasks.findIndex((t) => t.id === id);
  if (index === -1) throw new Error('Tarea no encontrada.');
  if (tasks[index].status === 'running') {
    throw new Error('La tarea se está ejecutando ahora mismo, espera a que termine.');
  }
  tasks.splice(index, 1);
  await store().setJSON('tasks', tasks);
}

export async function enqueueRun(id) {
  const tasks = await readTasks();
  const task = tasks.find((t) => t.id === id);
  if (!task) throw new Error('Tarea no encontrada.');
  if (task.status === 'running') throw new Error('La tarea ya se está ejecutando.');
  task.status = 'scheduled';
  task.runAt = Date.now();
  task.error = null;
  await store().setJSON('tasks', tasks);
  return publicTask(task);
}

async function executeTask(id) {
  const tasks = await readTasks();
  const task = tasks.find((t) => t.id === id);
  if (!task || task.status !== 'running') return;
  try {
    const generation = await generateWebsite({
      prompt: task.description,
      currentFiles: [],
      apiKey: task.mistralKey || process.env.MISTRAL_API_KEY,
    });
    const published = await publishSite({
      host: task.host,
      subdomain: task.subdomain,
      files: generation.files,
    });
    task.status = 'done';
    task.result = {
      url: published.url || null,
      message: published.message || null,
      title: generation.title,
      files: generation.files.map((f) => f.path),
    };
    task.error = null;
  } catch (err) {
    task.status = 'error';
    task.error = err.message || 'Error desconocido ejecutando la tarea';
    task.result = null;
  } finally {
    task.finishedAt = Date.now();
    await store().setJSON('tasks', tasks);
  }
}

export async function executeDueTasks() {
  const tasks = await readTasks();
  const now = Date.now();
  const due = tasks.filter((t) => t.status === 'scheduled' && t.runAt <= now);
  if (due.length === 0) return [];
  for (const task of due) task.status = 'running';
  await store().setJSON('tasks', tasks);
  for (const task of due) {
    await executeTask(task.id);
  }
  return due.map((t) => t.id);
}
