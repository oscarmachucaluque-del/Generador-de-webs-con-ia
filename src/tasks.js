'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const { generateWebsite } = require('./ai');
const { publishSite, slugifySubdomain } = require('./publish');

const DATA_DIR = path.join(__dirname, '..', 'data');
const TASKS_FILE = path.join(DATA_DIR, 'tasks.json');
const CHECK_INTERVAL_MS = 20000;

function loadTasks() {
  try {
    const list = JSON.parse(fs.readFileSync(TASKS_FILE, 'utf8'));
    if (!Array.isArray(list)) return [];
    for (const task of list) {
      if (task.status === 'running') {
        task.status = 'scheduled';
      }
    }
    return list;
  } catch {
    return [];
  }
}

const tasks = loadTasks();

function saveTasks() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(TASKS_FILE, JSON.stringify(tasks, null, 2));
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

function listTasks() {
  return tasks
    .slice()
    .sort((a, b) => a.runAt - b.runAt)
    .map(publicTask);
}

function createTask({ runAt, description, subdomain, host, mistralKey }) {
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
  tasks.push(task);
  saveTasks();
  return publicTask(task);
}

function deleteTask(id) {
  const index = tasks.findIndex((t) => t.id === id);
  if (index === -1) {
    throw new Error('Tarea no encontrada.');
  }
  if (tasks[index].status === 'running') {
    throw new Error('La tarea se está ejecutando ahora mismo, espera a que termine.');
  }
  tasks.splice(index, 1);
  saveTasks();
}

function getTask(id) {
  return tasks.find((t) => t.id === id) || null;
}

async function executeTask(task) {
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
    saveTasks();
  }
}

function runNow(id) {
  const task = getTask(id);
  if (!task) {
    throw new Error('Tarea no encontrada.');
  }
  if (task.status === 'running') {
    throw new Error('La tarea ya se está ejecutando.');
  }
  task.status = 'running';
  task.error = null;
  saveTasks();
  executeTask(task);
  return publicTask(task);
}

function checkDueTasks() {
  const now = Date.now();
  for (const task of tasks) {
    if (task.status === 'scheduled' && task.runAt <= now) {
      task.status = 'running';
      saveTasks();
      executeTask(task);
    }
  }
}

function startScheduler() {
  setInterval(checkDueTasks, CHECK_INTERVAL_MS);
  checkDueTasks();
}

module.exports = { listTasks, createTask, deleteTask, runNow, startScheduler };
