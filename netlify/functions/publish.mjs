import { publishSite, detectProvider } from './_lib/publish.mjs';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const { files, subdomain, host } = body || {};
    if (!Array.isArray(files) || files.length === 0) {
      return json({ error: 'Genera primero una web antes de publicar.' }, 400);
    }
    const result = await publishSite({ host, subdomain, files });
    return json({ ...result, detectedProvider: detectProvider(host && host.url) });
  } catch (err) {
    console.error('[publish]', err.message);
    return json({ error: err.message || 'Error publicando la web' }, 500);
  }
};
