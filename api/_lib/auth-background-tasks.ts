import { AsyncLocalStorage } from "node:async_hooks";

const requestTasks = new AsyncLocalStorage<Promise<unknown>[]>();

export function enqueueAuthBackgroundTask(task: Promise<unknown>): void {
  const tasks = requestTasks.getStore();
  if (tasks) tasks.push(task);
  else void task;
}

export async function withAuthBackgroundTasks<T>(work: () => Promise<T>): Promise<T> {
  const tasks: Promise<unknown>[] = [];
  return requestTasks.run(tasks, async () => {
    const result = await work();
    for (let index = 0; index < tasks.length;) {
      const batch = tasks.slice(index);
      await Promise.all(batch);
      index += batch.length;
    }
    return result;
  });
}
