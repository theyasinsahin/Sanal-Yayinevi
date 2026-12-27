/* eslint-disable testing-library/no-node-access */
import React from 'react';
import { render } from '@testing-library/react';
import MasonryGrid, { assignColumns } from '.';

test('a card goes under the shortest column', () => {
  // Second column: two short cards beside one tall card.
  expect(assignColumns([300, 100, 100, 150], 2)).toEqual([0, 1, 1, 1]);
  expect(assignColumns([100, 100, 100], 3)).toEqual([0, 1, 2]);
});

test('placed cards keep their column when one grows and more are added', () => {
  expect(assignColumns([100, 400, 100, 50], 2, [0, 1, 0])).toEqual([0, 1, 0, 0]);
});

describe('layout', () => {
  const heights = { a: 300, b: 100, c: 100, d: 50 };
  let columns;
  beforeEach(() => {
    columns = '200px 200px';
    jest.spyOn(window, 'getComputedStyle').mockImplementation(() => ({ gridTemplateColumns: columns, columnGap: '20px' }));
    jest.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function height() { return heights[this.id] || 0; });
  });
  afterEach(() => jest.restoreAllMocks());
  const cards = ids => <MasonryGrid className="list">{ids.map(id => <p key={id} id={id}>{id}</p>)}</MasonryGrid>;
  const placed = container => [...container.firstChild.children].map(item => [item.id, item.style.gridColumn, item.style.gridRow]);

  test('keeps the reading order in the DOM and spans the card height plus the gap', () => {
    const { container, rerender } = render(cards(['a', 'b', 'c']));
    expect(container.firstChild).toHaveClass('masonry-grid', 'list', 'is-masonry');
    expect(placed(container)).toEqual([['a', '1', 'span 320'], ['b', '2', 'span 120'], ['c', '2', 'span 120']]);
    rerender(cards(['a', 'b', 'c', 'd']));
    expect(placed(container)[3]).toEqual(['d', '2', 'span 70']);
    // A new list (another sorting) is laid out from the start.
    rerender(cards(['b', 'a', 'c']));
    expect(placed(container).map(([, column]) => column)).toEqual(['1', '2', '1']);
  });

  test('a single column is a plain list', () => {
    columns = '320px';
    const { container } = render(cards(['a', 'b']));
    expect(container.firstChild).not.toHaveClass('is-masonry');
    expect(placed(container)).toEqual([['a', '', ''], ['b', '', '']]);
  });

  test('watches the cards, not the grid whose height it sets itself', () => {
    const observed = [];
    global.ResizeObserver = class { observe(element) { observed.push(element.id || 'grid'); } disconnect() {} };
    try { render(cards(['a', 'b'])); } finally { delete global.ResizeObserver; }
    expect(observed).toEqual(['a', 'b']);
  });

  test('a narrower window brings the list back to one column', () => {
    const { container } = render(cards(['a', 'b']));
    const grid = container.firstChild;
    // As in browsers: a card placed in column 2 keeps a second column alive.
    window.getComputedStyle.mockImplementation(() => ({ gridTemplateColumns: [...grid.children].some(item => item.style.gridColumn === '2') ? '200px 100px' : '320px', columnGap: '20px' }));
    jest.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(320);
    window.dispatchEvent(new Event('resize'));
    expect(grid).not.toHaveClass('is-masonry');
    expect(placed(container)).toEqual([['a', '', ''], ['b', '', '']]);
  });
});
