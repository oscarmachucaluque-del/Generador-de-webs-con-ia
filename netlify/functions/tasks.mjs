import { listTasks, createTask, deleteTask, enqueueRun } from './_lib/tasks.mjs';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

export default async (req) => {
  const parts = new URL(req.url).pathname.split('/').filter(Boolean);
  const idx = parts.indexOf('tasks');
  const id = parts[idx + 1] || '';
  const action = parts[idx + 2] || '';

  try {
    if (req.method === 'GET') {
      return json({ tasks: await listTasks() });
    }
    if (req.method === 'POST') {
      if (action === 'run') {
        return json({ task: await enqueueRun(id) });
      }
      return json({ task: await createTask(await req.json().catch(() => ({}))) });
    }
    if (req.method === 'DELETE') {
      if (!id) return json({ error: 'Falta el id de la tarea' }, 400);
      await deleteTask(id);
      return json({ ok: true });
    }
    return json({ error: 'Método no permitido' }, 405);
  } catch (err) {
    console.error('[tasks]', err.message);
    return json({ error: err.message }, 400);
  }
};
