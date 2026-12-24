import type { NextApiRequest, NextApiResponse } from 'next';

type Data = {
  status: 'ok';
};

// 外形監視(.github/workflows/healthcheck.yml)が定期的に叩く
export default function handler(_req: NextApiRequest, res: NextApiResponse<Data>) {
  res.status(200).json({ status: 'ok' });
}
