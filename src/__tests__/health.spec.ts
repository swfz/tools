import type { NextApiRequest, NextApiResponse } from 'next';

import handler from 'pages/api/health';

// pages/ 配下に置くとテストファイルもルートとして扱われるため、src/ に置く
describe('GET /api/health', () => {
  it('200 と { status: "ok" } を返す', () => {
    const json = jest.fn();
    const status = jest.fn(() => ({ json }));

    handler({} as NextApiRequest, { status } as unknown as NextApiResponse);

    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith({ status: 'ok' });
  });
});
