import { generateWebsite } from './_lib/ai.mjs';

export const config = { maxDuration: 26 };

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt) return json({ error: 'Describe la web que quieres generar.' }, 400);
    const apiKey =
      (req.headers.get('x-mistral-key') || body.mistralKey || '').trim() ||
      process.env.MISTRAL_API_KEY ||
      '';
    if (!apiKey) {
      return json({ error: 'Falta la clave de Mistral: configúrala en ⚙️ Clave IA.' }, 400);
    }
    const currentFiles = Array.isArray(body.files) ? body.files : [];
    const result = await generateWebsite({ prompt, currentFiles, apiKey });
    return json(result);
  } catch (err) {
    console.error('[generate]', err.message);
    return json({ error: err.message || 'Error generando la web' }, 500);
  }
};
