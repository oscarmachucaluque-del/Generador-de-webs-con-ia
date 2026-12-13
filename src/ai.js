'use strict';

const MISTRAL_API_URL = process.env.MISTRAL_API_URL || 'https://api.mistral.ai/v1/chat/completions';
const MODEL_FALLBACKS = [
  process.env.MISTRAL_MODEL,
  'mistral-large-latest',
  'mistral-medium-latest',
  'mistral-small-latest',
].filter(Boolean);

const SYSTEM_PROMPT = `You are an elite web developer AI. The user describes a website and you generate it completely.

Return STRICT JSON only, with no markdown fences and no text outside the JSON:
{
  "title": "short site title",
  "files": [
    { "path": "index.html", "content": "..." },
    { "path": "styles.css", "content": "..." },
    { "path": "script.js", "content": "..." }
  ]
}

Rules:
- Generate exactly these three files: index.html, styles.css, script.js.
- index.html must reference the others with relative paths: <link rel="stylesheet" href="styles.css"> and <script src="script.js"></script>.
- The result must be a complete, self-contained static website: no build step, no npm, no server code.
- World-class visual quality: modern layout with flex/grid, cohesive color palette, gradients, shadows, rounded corners, Google Fonts via <link>, hover states, transitions and scroll animations in vanilla JS, fully responsive (mobile-first), accessible (semantic HTML, alt texts, contrast).
- All visible content must be real and specific to the user's request (no lorem ipsum), written in the user's language (Spanish by default).
- When the user provides an existing version of the site plus a change request, apply the change and return the full updated files.
- Escape all content correctly so the JSON is valid.`;

function extractJson(text) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1) {
    throw new Error('La IA no devolvió JSON válido');
  }
  return JSON.parse(candidate.slice(start, end + 1));
}

function sanitizeFiles(files) {
  const allowed = new Set(['index.html', 'styles.css', 'script.js']);
  const cleaned = (Array.isArray(files) ? files : [])
    .filter((f) => f && typeof f.path === 'string' && typeof f.content === 'string')
    .map((f) => ({ path: f.path.replace(/^\/+/, ''), content: f.content }))
    .filter((f) => {
      const p = f.path;
      return allowed.has(p) && !p.includes('..');
    });
  if (!cleaned.some((f) => f.path === 'index.html')) {
    throw new Error('La IA no generó un index.html válido');
  }
  return cleaned;
}

function buildUserMessage(prompt, currentFiles) {
  if (!currentFiles || currentFiles.length === 0) {
    return `Website request: ${prompt}`;
  }
  const current = currentFiles
    .map((f) => `--- ${f.path} ---\n${f.content}`)
    .join('\n\n');
  return `Here is the current version of the website:\n\n${current}\n\nApply this change and return the full updated JSON: ${prompt}`;
}

async function callMistral(model, { prompt, currentFiles, apiKey }) {
  const res = await fetch(MISTRAL_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.6,
      max_tokens: 8192,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserMessage(prompt, currentFiles) },
      ],
    }),
    signal: AbortSignal.timeout(180000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    const err = new Error(`Error de Mistral (${res.status}): ${body.slice(0, 300)}`);
    err.status = res.status;
    err.body = body;
    throw err;
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

async function generateWebsite({ prompt, currentFiles, apiKey }) {
  let lastError = null;
  for (const model of MODEL_FALLBACKS) {
    try {
      const content = await callMistral(model, { prompt, currentFiles, apiKey });
      const parsed = extractJson(content);
      const files = sanitizeFiles(parsed.files);
      return {
        title: typeof parsed.title === 'string' && parsed.title ? parsed.title : 'Mi web',
        files,
        model,
      };
    } catch (err) {
      const tierError = err.status === 403 && /tier_not_allowed|not available in your subscription/i.test(err.body || '');
      const notFound = err.status === 404 || /model.*not.*found/i.test(err.body || '');
      if (tierError || notFound) {
        lastError = err;
        continue;
      }
      if (err.status === 401) {
        throw new Error('Clave de Mistral inválida. Revísala en ⚙️ Clave IA.');
      }
      if (err.status === 429) {
        throw new Error('Límite de peticiones de Mistral alcanzado, espera un momento e inténtalo de nuevo.');
      }
      throw err;
    }
  }
  throw new Error(
    'Ningún modelo de Mistral está disponible con tu clave (' +
      (lastError ? lastError.message.slice(0, 150) : 'sin detalles') +
      '). Prueba con otro plan o define MISTRAL_MODEL.'
  );
}

module.exports = { generateWebsite };
