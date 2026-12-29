let localGpuQueue: Promise<void> = Promise.resolve();

/** 同一进程内串行使用本机 GPU，避免并发本地 GPU 任务同时驻留导致显存争用。 */
export function runExclusiveLocalGpu<T>(action: () => Promise<T>): Promise<T> {
  const run = localGpuQueue.then(action, action);
  localGpuQueue = run.then(() => undefined, () => undefined);
  return run;
}
