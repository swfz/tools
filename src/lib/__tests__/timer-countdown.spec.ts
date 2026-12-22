import { createTimerCountdown, type TimerEvent } from '../timer-countdown';

describe('createTimerCountdown', () => {
  let events: TimerEvent[];
  let handle: ReturnType<typeof createTimerCountdown>;

  beforeEach(() => {
    jest.useFakeTimers();
    events = [];
    handle = createTimerCountdown((event) => events.push(event));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('start は interval ごとに tick を送り、0 になったら tick の後に done を送って止まる', () => {
    handle({ command: 'start', payload: { count: 3, interval: 1000 } });

    jest.advanceTimersByTime(999);
    expect(events).toEqual([]);

    jest.advanceTimersByTime(1);
    expect(events).toEqual([{ type: 'tick', count: 2 }]);

    jest.advanceTimersByTime(2000);
    expect(events).toEqual([
      { type: 'tick', count: 2 },
      { type: 'tick', count: 1 },
      { type: 'tick', count: 0 },
      { type: 'done', count: 0 },
    ]);

    jest.advanceTimersByTime(5000);
    expect(events).toHaveLength(4);
    expect(jest.getTimerCount()).toBe(0);
  });

  test('interval を省略すると 1000ms 間隔になる', () => {
    handle({ command: 'start', payload: { count: 5 } });

    jest.advanceTimersByTime(1000);
    expect(events).toEqual([{ type: 'tick', count: 4 }]);
  });

  test('動作中の start は無視する', () => {
    handle({ command: 'start', payload: { count: 5, interval: 1000 } });
    handle({ command: 'start', payload: { count: 100, interval: 10 } });

    jest.advanceTimersByTime(1000);
    expect(events).toEqual([{ type: 'tick', count: 4 }]);
    expect(jest.getTimerCount()).toBe(1);
  });

  test('pause で止まり、resume で残りから再開する', () => {
    handle({ command: 'start', payload: { count: 3, interval: 1000 } });
    jest.advanceTimersByTime(1000);

    handle({ command: 'pause' });
    jest.advanceTimersByTime(5000);
    expect(events).toEqual([{ type: 'tick', count: 2 }]);

    handle({ command: 'resume' });
    jest.advanceTimersByTime(1000);
    expect(events).toEqual([
      { type: 'tick', count: 2 },
      { type: 'tick', count: 1 },
    ]);
  });

  test('resume 後は 0 になった時点で tick を送らずに done だけを送る', () => {
    handle({ command: 'start', payload: { count: 2, interval: 1000 } });
    handle({ command: 'pause' });
    handle({ command: 'resume' });

    jest.advanceTimersByTime(2000);
    expect(events).toEqual([
      { type: 'tick', count: 1 },
      { type: 'done', count: 0 },
    ]);
    expect(jest.getTimerCount()).toBe(0);
  });

  test('resume は start で指定した interval を引き継ぐ', () => {
    handle({ command: 'start', payload: { count: 5, interval: 500 } });
    handle({ command: 'pause' });
    handle({ command: 'resume' });

    jest.advanceTimersByTime(500);
    expect(events).toEqual([{ type: 'tick', count: 4 }]);
  });

  test('動作中の resume と停止中の pause は何もしない', () => {
    handle({ command: 'pause' });
    handle({ command: 'start', payload: { count: 5, interval: 1000 } });
    handle({ command: 'resume' });

    expect(jest.getTimerCount()).toBe(1);
    jest.advanceTimersByTime(1000);
    expect(events).toEqual([{ type: 'tick', count: 4 }]);
  });

  test('reset はタイマーを止めて count 0 の reset を送る', () => {
    handle({ command: 'start', payload: { count: 5, interval: 1000 } });
    jest.advanceTimersByTime(1000);

    handle({ command: 'reset' });
    expect(events.at(-1)).toEqual({ type: 'reset', count: 0 });

    jest.advanceTimersByTime(5000);
    expect(events).toHaveLength(2);
    expect(jest.getTimerCount()).toBe(0);
  });

  test('reset 後の resume は 0 から数えるので最初の間隔で done を送る', () => {
    handle({ command: 'start', payload: { count: 5, interval: 1000 } });
    handle({ command: 'reset' });
    handle({ command: 'resume' });

    jest.advanceTimersByTime(1000);
    expect(events.at(-1)).toEqual({ type: 'done', count: -1 });
  });
});
