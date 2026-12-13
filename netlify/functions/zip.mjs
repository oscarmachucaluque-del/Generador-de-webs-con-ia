import JSZip from 'jszip';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export default async (req) => {
  if (req.method !== 'POST') return json({ error: 'Método no permitido' }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const files = Array.isArray(body.files) ? body.files : [];
    if (files.length === 0) return json({ error: 'No hay archivos para descargar' }, 400);
    const zip = new JSZip();
    for (const file of files) zip.file(file.path, file.content);
    const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    const title =
      String(body.title || 'mi-web').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') ||
      'mi-web';
    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${title}.zip"`,
      },
    });
  } catch (err) {
    console.error('[zip]', err.message);
    return json({ error: err.message || 'Error creando el ZIP' }, 500);
  }
};
