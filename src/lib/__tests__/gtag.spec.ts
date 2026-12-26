type Gtag = typeof import('../gtag');

const originalGaId = process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS_ID;

// GA ID はモジュール読み込み時に確定するので、環境変数を変えるたびに読み直す
const loadGtag = (gaId?: string): Gtag => {
  if (gaId === undefined) {
    delete process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS_ID;
  } else {
    process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS_ID = gaId;
  }
  jest.resetModules();
  return jest.requireActual<Gtag>('../gtag');
};

describe('gtag', () => {
  const gtagMock = jest.fn();

  beforeEach(() => {
    gtagMock.mockClear();
    window.gtag = gtagMock;
  });

  afterAll(() => {
    if (originalGaId === undefined) {
      delete process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS_ID;
    } else {
      process.env.NEXT_PUBLIC_GOOGLE_ANALYTICS_ID = originalGaId;
    }
  });

  test('GA IDがあればexistsGaIdがtrueになる', () => {
    const gtag = loadGtag('G-TEST');
    expect(gtag.GA_ID).toBe('G-TEST');
    expect(gtag.existsGaId).toBe(true);
  });

  test('GA IDがなければexistsGaIdがfalseになる', () => {
    const gtag = loadGtag();
    expect(gtag.GA_ID).toBe('');
    expect(gtag.existsGaId).toBe(false);
  });

  test('pageviewがGA IDとパスをconfigで送る', () => {
    loadGtag('G-TEST').pageview('/timer');
    expect(gtagMock).toHaveBeenCalledTimes(1);
    expect(gtagMock).toHaveBeenCalledWith('config', 'G-TEST', { page_path: '/timer' });
  });

  test('eventがlabelをJSON文字列にしてvalueと一緒に送る', () => {
    loadGtag('G-TEST').event({ action: 'start', category: 'timer', label: { minutes: 3 }, value: 180 });
    expect(gtagMock).toHaveBeenCalledTimes(1);
    expect(gtagMock).toHaveBeenCalledWith('event', 'start', {
      event_category: 'timer',
      event_label: '{"minutes":3}',
      value: 180,
    });
  });

  test('eventのlabelとvalueを省略すると空文字で送る', () => {
    loadGtag('G-TEST').event({ action: 'add_row', category: 'timeline' });
    expect(gtagMock).toHaveBeenCalledWith('event', 'add_row', {
      event_category: 'timeline',
      event_label: '',
      value: '',
    });
  });

  test('GA IDがなければeventは何も送らない', () => {
    loadGtag().event({ action: 'start', category: 'timer' });
    expect(gtagMock).not.toHaveBeenCalled();
  });
});
