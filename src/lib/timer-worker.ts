import { createTimerCountdown, type TimerCommand, type TimerEvent } from './timer-countdown';

export type { TimerCommand, TimerEvent } from './timer-countdown';

// tsconfig の lib は dom のみで DedicatedWorkerGlobalScope の型が無いため、使う分だけ型を付ける
const scope = self as unknown as {
  onmessage: ((event: MessageEvent<TimerCommand>) => void) | null;
  postMessage: (message: TimerEvent) => void;
};

const handle = createTimerCountdown((message) => scope.postMessage(message));

scope.onmessage = (event) => handle(event.data);
