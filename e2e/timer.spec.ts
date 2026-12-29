import { test, expect, Page } from '@playwright/test';

const installCanvasMock = async (page: Page) => {
  await page.addInitScript(() => {
    const calls: string[] = [];
    Object.defineProperty(window, '__timerTextCalls', { value: calls });
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value: () => ({
        clearRect() {},
        fillRect() {},
        strokeRect() {},
        fillText(value: string) {
          calls.push(value);
        },
        createLinearGradient: () => ({ addColorStop() {} }),
      }),
    });

    // タイマーは 200ms(TIMER_TICK_MS)の setTimeout を描画のたびに張り直して進む。張り直した回数を数え、
    // 時計を進めたあとにページ側の再描画が済んだかを待てるようにする。
    // ページ内で実行されるため外側の定数は参照できず、値を直接書く
    let armed = 0;
    const originalSetTimeout = window.setTimeout;
    window.setTimeout = ((handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
      if (timeout === 200) armed += 1;
      return originalSetTimeout(handler, timeout, ...args);
    }) as typeof window.setTimeout;
    Object.defineProperty(window, '__timerArmCount', { get: () => armed });
  });
};

const TIMER_TICK_MS = 200;

// 一時停止した時計を ms だけ進める。runFor は React の再描画を待たずに時計を進めるため、
// 再描画で張り直された次のタイマーが範囲内でも実行されないことがある。1 tick ずつ進めて張り直しを待つ。
// 進めた範囲でタイマーが張り直される(一時停止中でない)ときだけ使う
const advanceTimer = async (page: Page, ms: number) => {
  for (let elapsed = 0; elapsed < ms; elapsed += TIMER_TICK_MS) {
    const step = Math.min(TIMER_TICK_MS, ms - elapsed);
    const before = await page.evaluate(() => window.__timerArmCount);
    await page.clock.runFor(step);
    if (step === TIMER_TICK_MS) {
      await expect.poll(() => page.evaluate(() => window.__timerArmCount)).toBeGreaterThan(before);
    }
  }
};

test.describe('Timer ページ', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
    await installCanvasMock(page);
  });

  test('開始・一時停止・再開・タイムアップ・リセットを処理する', async ({ page }) => {
    await page.goto('/timer');
    // next dev は requestAnimationFrame で body を表示してからハイドレーションする。その前に時計を止めると
    // body が非表示のまま固まるので、ハイドレーション後の effect がタイマーを張るまで待つ
    await expect.poll(() => page.evaluate(() => window.__timerArmCount)).toBeGreaterThan(0);
    // install() のままだと時計が実時間でも進む。CI が遅いと確認する前に 3 秒を使い切り、
    // 00:00:02 を見逃して 00:00:00 になる。止めてテストから進めた分だけ経過させる
    await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'));
    await page.locator('select').nth(2).selectOption('3');
    await page.getByRole('button', { name: 'Start' }).click();
    await expect.poll(() => page.evaluate(() => window.__timerTextCalls.at(-1))).toBe('00:00:03');
    await advanceTimer(page, 1100);
    await expect.poll(() => page.evaluate(() => window.__timerTextCalls.at(-1))).toBe('00:00:02');

    await page.getByRole('button', { name: 'Pause' }).click();
    await page.clock.runFor(2000);
    await expect.poll(() => page.evaluate(() => window.__timerTextCalls.at(-1))).toBe('00:00:02');

    await page.getByRole('button', { name: 'Replay' }).click();
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    // 一時停止前の 1.1 秒と合わせて 1.9 秒。一時停止中の時間や経過時間の二重加算があると先に進む
    await advanceTimer(page, 800);
    await expect.poll(() => page.evaluate(() => window.__timerTextCalls.at(-1))).toBe('00:00:02');
    await advanceTimer(page, 1300);
    await expect.poll(() => page.evaluate(() => window.__timerTextCalls.at(-1))).toBe('00:00:00');

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.locator('select').nth(2)).toHaveValue('0');
    await expect.poll(() => page.evaluate(() => window.__timerTextCalls.at(-1))).toBe('00:00:00');
  });

  test('通常PiPの非対応環境では操作を無効化する', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', { value: undefined, configurable: true });
      Object.defineProperty(HTMLVideoElement.prototype, 'requestPictureInPicture', {
        value: undefined,
        configurable: true,
      });
    });
    await page.goto('/timer');
    await expect(page.getByRole('button', { name: 'Picture in Picture', exact: true })).toBeDisabled();
  });

  test('通常PiPの対応環境では映像を生成してPiPを開く', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, '__pipRequests', { value: 0, writable: true });
      HTMLCanvasElement.prototype.captureStream = () => new MediaStream();
      HTMLMediaElement.prototype.play = async () => {};
      HTMLVideoElement.prototype.requestPictureInPicture = async function () {
        window.__pipRequests += 1;
        return {} as PictureInPictureWindow;
      };
    });
    await page.goto('/timer');
    await page.getByRole('button', { name: 'Picture in Picture', exact: true }).click();
    await page.locator('video').dispatchEvent('loadedmetadata');
    await expect.poll(() => page.evaluate(() => window.__pipRequests)).toBe(1);
  });
});

test.describe('Document Picture in Picture', () => {
  test('Worker でカウントダウンし、一時停止・再開・リセットを処理する', async ({ page }) => {
    // Worker 内のタイマーは page.clock の影響を受けないため実時間で進める
    await page.goto('/timer-dpip');
    // 既存の挙動: マウント時の paused effect が count 0 のまま resume を送り、最初の 1 秒は Worker のタイマーが動いている。
    // その間の start は無視されるため、初回の done が終わるのを待ってから開始する
    await page.waitForTimeout(1500);
    const display = page.locator('#dpinp').getByText(/^\d{2}:\d{2}:\d{2}$/);
    await page.getByRole('spinbutton').nth(2).fill('3');
    await page.getByRole('button', { name: 'Start' }).click();
    await expect(display).toHaveText('00:00:02', { timeout: 3000 });

    await page.getByRole('button', { name: 'Pause' }).click();
    const pausedAt = await display.textContent();
    await page.waitForTimeout(1500);
    await expect(display).toHaveText(pausedAt ?? '');

    await page.getByRole('button', { name: 'Resume' }).click();
    await expect(display).toHaveText('00:00:00', { timeout: 5000 });

    await page.getByRole('button', { name: 'Reset' }).click();
    await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
    await expect(display).toHaveText('00:00:00');
  });

  test('非対応環境では両ページの操作を無効化する', async ({ page }) => {
    await page.addInitScript(() => Reflect.deleteProperty(window, 'documentPictureInPicture'));

    await page.goto('/timer-dpip');
    await expect(page.getByRole('button', { name: 'Picture in Picture' })).toBeDisabled();
    await page.goto('/document-pinp-react-portal');
    await expect(page.getByRole('button', { name: 'Document PinP' })).toBeDisabled();
  });

  test('対応環境ではウィンドウを開閉する', async ({ page }) => {
    await page.addInitScript(() => {
      let closeCount = 0;
      let requestCount = 0;
      Object.defineProperty(window, '__documentPipCloseCount', { get: () => closeCount });
      Object.defineProperty(window, '__documentPipRequestCount', { get: () => requestCount });
      Object.defineProperty(window, 'documentPictureInPicture', {
        configurable: true,
        value: {
          requestWindow: async () => {
            requestCount += 1;
            const body = document.createElement('div');
            body.id = 'mock-pip-window';
            document.body.appendChild(body);
            return {
              document: { body, head: document.head },
              addEventListener() {},
              close() {
                closeCount += 1;
                body.remove();
              },
            };
          },
        },
      });
    });
    await page.goto('/document-pinp-react-portal');
    const button = page.getByRole('button', { name: 'Document PinP' });
    await expect(button).toBeEnabled();
    await button.click();
    await expect.poll(() => page.evaluate(() => window.__documentPipRequestCount)).toBe(1);
    await button.click();
    await expect.poll(() => page.evaluate(() => window.__documentPipCloseCount)).toBe(1);
    await expect(page.locator('#mock-pip-window')).toHaveCount(0);
  });
});
