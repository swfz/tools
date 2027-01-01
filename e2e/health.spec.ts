import { test, expect } from '@playwright/test';

test.describe('ヘルスチェック', () => {
  test('/api/health が 200 と { status: "ok" } を返す', async ({ request }) => {
    const response = await request.get('/api/health');

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  test('存在しないパスは 404 を返す(通知テストで失敗させるために使う)', async ({ request }) => {
    const response = await request.get('/api/health-not-found');

    expect(response.status()).toBe(404);
  });
});
