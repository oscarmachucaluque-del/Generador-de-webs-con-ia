import crypto from 'node:crypto';
import JSZip from 'jszip';

const TIMEOUT_MS = 120000;

async function buildZipBuffer(files) {
  const zip = new JSZip();
  for (const file of files) zip.file(file.path, file.content);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

function slugifySubdomain(subdomain) {
  const slug = String(subdomain || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  if (!slug) {
    throw new Error('Subdominio no válido: usa letras, números y guiones.');
  }
  return slug;
}

function detectProvider(rawUrl) {
  const url = String(rawUrl || '').toLowerCase();
  if (url.includes('api.netlify.com')) return 'netlify';
  if (url.includes('api.vercel.com')) return 'vercel';
  return 'generic';
}

async function request(url, options) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { ok: res.ok, status: res.status, body };
}

function describeError(provider, status, body) {
  const detail =
    typeof body === 'string' ? body.slice(0, 300) : JSON.stringify(body)?.slice(0, 300);
  if (status === 401 || status === 403) {
    return `El alojador rechazó la API key (${status}). Revísala en Conectar alojamiento.`;
  }
  return `Error del alojador ${provider} (${status}): ${detail || 'sin detalles'}`;
}

async function publishToNetlify({ baseUrl, apiKey, slug, files }) {
  let created = await request(`${baseUrl}/api/v1/sites`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({ name: slug }),
  });

  if (!created.ok && created.status === 422) {
    const listed = await request(
      `${baseUrl}/api/v1/sites?name=${encodeURIComponent(slug)}&filter=all`,
      { headers: { Authorization: `Bearer ${apiKey}` } }
    );
    const existing = Array.isArray(listed.body) ? listed.body.find((s) => s.name === slug) : null;
    if (!existing) {
      throw new Error(`El subdominio "${slug}" no está disponible en Netlify. Prueba otro nombre.`);
    }
    created = { ok: true, status: 200, body: existing };
  }

  if (!created.ok) {
    throw new Error(describeError('Netlify', created.status, created.body));
  }

  const site = created.body;
  const zip = await buildZipBuffer(files);
  const deploy = await request(`${baseUrl}/api/v1/sites/${site.id}/deploys`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/zip', Authorization: `Bearer ${apiKey}` },
    body: zip,
  });

  if (!deploy.ok) {
    throw new Error(describeError('Netlify', deploy.status, deploy.body));
  }

  const url = site.ssl_url || site.url || `https://${slug}.netlify.app`;
  return { url, provider: 'netlify' };
}

async function publishToVercel({ baseUrl, apiKey, slug, files }) {
  const prepared = files.map((f) => {
    const content = Buffer.from(f.content, 'utf8');
    return {
      file: f.path,
      content: f.content,
      size: content.byteLength,
      sha: crypto.createHash('sha1').update(content).digest('hex'),
    };
  });

  for (const file of prepared) {
    const upload = await request(`${baseUrl}/v2/files`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'x-vercel-digest': file.sha },
      body: file.content,
    });
    if (!upload.ok) {
      throw new Error(describeError('Vercel', upload.status, upload.body));
    }
  }

  const deployment = await request(`${baseUrl}/v13/deployments?skipAutoDetectionConfirmation=1`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      name: slug,
      target: 'production',
      files: prepared.map(({ file, size, sha }) => ({ file, size, sha })),
    }),
  });

  if (!deployment.ok) {
    throw new Error(describeError('Vercel', deployment.status, deployment.body));
  }

  return { url: `https://${slug}.vercel.app`, provider: 'vercel' };
}

async function publishGeneric({ baseUrl, apiKey, slug, files }) {
  const res = await request(baseUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'x-api-key': apiKey,
    },
    body: JSON.stringify({
      subdomain: slug,
      files: files.map((f) => ({ path: f.path, content: f.content })),
    }),
  });

  if (!res.ok) {
    throw new Error(describeError('genérico', res.status, res.body));
  }

  let url = null;
  if (res.body && typeof res.body === 'object') {
    url = res.body.url || res.body.domain || res.body.site_url || null;
    if (url && !/^https?:\/\//.test(url)) url = `https://${url}`;
  }
  return {
    url,
    provider: 'generic',
    message: url
      ? undefined
      : 'Despliegue enviado. Tu alojador no devolvió una URL; consulta su panel para verla.',
  };
}

export async function publishSite({ host, subdomain, files }) {
  if (!host || typeof host.url !== 'string' || !host.url.trim()) {
    throw new Error('Falta la URL del alojamiento. Conéctalo desde "Conectar alojamiento".');
  }
  if (!host.apiKey) {
    throw new Error('Falta la API key del alojamiento. Conéctalo desde "Conectar alojamiento".');
  }
  const slug = slugifySubdomain(subdomain);
  const baseUrl = host.url.trim().replace(/\/+$/, '');
  const provider = detectProvider(baseUrl);
  const args = { baseUrl, apiKey: host.apiKey, slug, files };

  if (provider === 'netlify') return publishToNetlify(args);
  if (provider === 'vercel') return publishToVercel(args);
  return publishGeneric(args);
}

export { slugifySubdomain, detectProvider };
