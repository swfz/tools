import React from 'react';
import { render } from '@testing-library/react';
import * as icons from '../icon';

describe('icon', () => {
  test.each(Object.entries(icons))('%s がパスを持つsvgとして描画される', (_name, Icon) => {
    const { container } = render(<Icon />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveClass('size-6');
    expect(svg?.querySelectorAll('path[d]').length).toBeGreaterThan(0);
  });

  test('アイコンごとに図形が異なる', () => {
    const shapes = Object.values(icons).map((Icon) => render(<Icon />).container.innerHTML);
    expect(new Set(shapes).size).toBe(shapes.length);
  });
});
