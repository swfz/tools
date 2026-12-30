import React from 'react';
import { render, renderHook } from '@testing-library/react';
import { GoogleAnalytics, usePageView } from '../GoogleAnalytics';

const mockEvents = { on: jest.fn(), off: jest.fn() };

jest.mock('next/router', () => ({ useRouter: () => ({ events: mockEvents }) }));
// next/script は jsdom では script 要素を描画しないので、props を確認できる要素に置き換える
jest.mock('next/script', () => ({
  __esModule: true,
  default: ({ id, src, dangerouslySetInnerHTML }: React.ComponentProps<'script'>) => (
    <div data-testid={id} data-src={src} dangerouslySetInnerHTML={dangerouslySetInnerHTML} />
  ),
}));
jest.mock('@/lib/gtag', () => ({ __esModule: true, GA_ID: 'G-TEST', existsGaId: true, pageview: jest.fn() }));

const gtag = jest.requireMock<{ existsGaId: boolean; pageview: jest.Mock }>('@/lib/gtag');

beforeEach(() => {
  gtag.existsGaId = true;
  jest.clearAllMocks();
});

describe('GoogleAnalytics', () => {
  test('GA IDがあればgtagの読み込みと初期化のScriptを出す', () => {
    const { getByTestId } = render(<GoogleAnalytics />);
    expect(getByTestId('gtag')).toHaveAttribute('data-src', 'https://www.googletagmanager.com/gtag/js?id=G-TEST');
    expect(getByTestId('innerhtml')).toHaveTextContent("gtag('config', 'G-TEST');");
  });

  test('GA IDがなければ何も出さない', () => {
    gtag.existsGaId = false;
    const { container } = render(<GoogleAnalytics />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('usePageView', () => {
  test('routeChangeCompleteを購読し、遷移先のパスでpageviewを送る', () => {
    renderHook(() => usePageView());
    expect(mockEvents.on).toHaveBeenCalledTimes(1);
    const [eventName, handler] = mockEvents.on.mock.calls[0];
    expect(eventName).toBe('routeChangeComplete');

    handler('/timer');
    expect(gtag.pageview).toHaveBeenCalledWith('/timer');
  });

  test('アンマウント時に購読したハンドラを解除する', () => {
    const { unmount } = renderHook(() => usePageView());
    const handler = mockEvents.on.mock.calls[0][1];
    expect(mockEvents.off).not.toHaveBeenCalled();

    unmount();
    expect(mockEvents.off).toHaveBeenCalledWith('routeChangeComplete', handler);
  });

  test('GA IDがなければ購読しない', () => {
    gtag.existsGaId = false;
    renderHook(() => usePageView());
    expect(mockEvents.on).not.toHaveBeenCalled();
  });
});
