'use strict';

const path = require('path');
const express = require('express');

const { generateWebsite } = require('./src/ai');
const { publishSite, detectProvider } = require('./src/publish');
const { buildZipBuffer } = require('./src/zip');
const tasks = require('./src/tasks');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '4mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

function resolveMistralKey(req) {
  const fromClient = req.get('x-mistral-key') || (req.body && req.body.mistralKey);
  return (fromClient && String(fromClient).trim()) || process.env.MISTRAL_API_KEY || '';
}

app.post('/api/generate', async (req, res) => {
  try {
    const prompt = req.body && typeof req.body.prompt === 'string' ? req.body.prompt.trim() : '';
    if (!prompt) {
      return res.status(400).json({ error: 'Describe la web que quieres generar.' });
    }
    const apiKey = resolveMistralKey(req);
    if (!apiKey) {
      return res.status(400).json({
        error: 'Falta la clave de Mistral: configúrala en ⚙️ Clave IA o en la variable MISTRAL_API_KEY.',
      });
    }
    const currentFiles = Array.isArray(req.body.files) ? req.body.files : [];
    const result = await generateWebsite({ prompt, currentFiles, apiKey });
    res.json(result);
  } catch (err) {
    console.error('[generate]', err.message);
    res.status(500).json({ error: err.message || 'Error generando la web' });
  }
});

app.post('/api/zip', async (req, res) => {
  try {
    const files = Array.isArray(req.body && req.body.files) ? req.body.files : [];
    if (files.length === 0) {
      return res.status(400).json({ error: 'No hay archivos para descargar' });
    }
    const zip = await buildZipBuffer(files);
    const title = String((req.body && req.body.title) || 'mi-web')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'mi-web';
    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${title}.zip"`,
    });
    res.send(zip);
  } catch (err) {
    console.error('[zip]', err.message);
    res.status(500).json({ error: err.message || 'Error creando el ZIP' });
  }
});

app.post('/api/publish', async (req, res) => {
  try {
    const { files, subdomain, host } = req.body || {};
    if (!Array.isArray(files) || files.length === 0) {
      return res.status(400).json({ error: 'Genera primero una web antes de publicar.' });
    }
    const result = await publishSite({ host, subdomain, files });
    res.json({ ...result, detectedProvider: detectProvider(host && host.url) });
  } catch (err) {
    console.error('[publish]', err.message);
    res.status(500).json({ error: err.message || 'Error publicando la web' });
  }
});

app.get('/api/tasks', (req, res) => {
  res.json({ tasks: tasks.listTasks() });
});

app.post('/api/tasks', (req, res) => {
  try {
    const task = tasks.createTask(req.body || {});
    res.json({ task });
  } catch (err) {
    console.error('[tasks:create]', err.message);
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/tasks/:id', (req, res) => {
  try {
    tasks.deleteTask(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    console.error('[tasks:delete]', err.message);
    res.status(400).json({ error: err.message });
  }
});

app.post('/api/tasks/:id/run', (req, res) => {
  try {
    res.json({ task: tasks.runNow(req.params.id) });
  } catch (err) {
    console.error('[tasks:run]', err.message);
    res.status(400).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Generador de webs con IA en http://localhost:${PORT}`);
  tasks.startScheduler();
});
