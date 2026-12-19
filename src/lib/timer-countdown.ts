export type TimerCommand =
  | { command: 'start'; payload: { count: number; interval?: number } }
  | { command: 'pause' }
  | { command: 'resume' }
  | { command: 'reset' };

export type TimerEvent = { type: 'tick' | 'done' | 'reset'; count: number };

type IntervalId = ReturnType<typeof setInterval>;

export interface TimerScheduler {
  setInterval: (callback: () => void, ms: number) => IntervalId;
  clearInterval: (id: IntervalId) => void;
}

const defaultScheduler: TimerScheduler = {
  setInterval: (callback, ms) => setInterval(callback, ms),
  clearInterval: (id) => clearInterval(id),
};

// timer-worker が受け取るコマンドを処理するカウントダウン本体。Worker に依存しないので単体でテストできる
export const createTimerCountdown = (
  post: (event: TimerEvent) => void,
  scheduler: TimerScheduler = defaultScheduler,
) => {
  let timerId: IntervalId | null = null;
  let count = 0;
  let interval = 1000;

  const stop = () => {
    if (timerId) {
      scheduler.clearInterval(timerId);
      timerId = null;
    }
  };

  return (message: TimerCommand) => {
    switch (message.command) {
      case 'start':
        if (timerId) return;

        count = message.payload.count;
        interval = message.payload.interval || 1000;

        timerId = scheduler.setInterval(() => {
          count -= 1;

          post({ type: 'tick', count });

          if (count <= 0) {
            stop();
            post({ type: 'done', count: 0 });
          }
        }, interval);
        return;

      case 'pause':
        stop();
        return;

      case 'resume':
        if (timerId) return;

        timerId = scheduler.setInterval(() => {
          count -= 1;

          if (count <= 0) {
            stop();
            post({ type: 'done', count });
          } else {
            post({ type: 'tick', count });
          }
        }, interval);
        return;

      case 'reset':
        stop();
        count = 0;
        post({ type: 'reset', count });
        return;
    }
  };
};
