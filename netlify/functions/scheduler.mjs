import { executeDueTasks } from './_lib/tasks.mjs';

export const config = { schedule: '* * * * *' };

export default async () => {
  const ids = await executeDueTasks();
  console.log(`[scheduler] tareas ejecutadas: ${ids.length ? ids.join(', ') : 'ninguna'}`);
  return new Response('ok');
};
