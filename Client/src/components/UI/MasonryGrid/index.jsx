import React, { useCallback, useLayoutEffect, useRef } from 'react';
import './MasonryGrid.css';

/** Puts each new item in the shortest column; items that already have a column stay there. */
export function assignColumns(heights, count, kept = []) {
  const totals = new Array(count).fill(0);
  return heights.map((height, index) => {
    const column = kept[index] ?? totals.indexOf(Math.min(...totals));
    totals[column] += height;
    return column;
  });
}

/**
 * A grid whose cards follow each other in their own column, without the gap that a taller neighbour
 * leaves in a normal grid row. The column count and the spacing come from the grid-template-columns
 * and column-gap of `className`; the DOM (reading and tab) order stays the order of the children.
 */
export default function MasonryGrid({ className = '', children }) {
  const grid = useRef(null);
  const layout = useRef({ items: [], columns: [], count: 0, width: 0 });

  const arrange = useCallback(() => {
    const element = grid.current;
    if (!element) return;
    const items = [...element.children], width = element.clientWidth;
    // A card placed in a later column would keep that column alive after the grid became narrower.
    if (width !== layout.current.width) items.forEach(item => { item.style.gridColumn = ''; });
    const style = getComputedStyle(element);
    const count = style.gridTemplateColumns.split(' ').filter(value => parseFloat(value) > 0).length;
    if (count < 2) {
      element.classList.remove('is-masonry');
      items.forEach(item => { item.style.gridColumn = ''; item.style.gridRow = ''; });
      layout.current = { items, columns: [], count, width };
      return;
    }
    element.classList.add('is-masonry');
    const gap = parseFloat(style.columnGap) || 0;
    const spans = items.map(item => Math.ceil(item.offsetHeight + gap));
    // Cards keep their column when more are added at the end or one of them grows (opened comments).
    const previous = layout.current;
    const same = previous.count === count && previous.items.every((item, index) => item === items[index]);
    const columns = assignColumns(spans, count, same ? previous.columns : []);
    items.forEach((item, index) => { item.style.gridColumn = String(columns[index] + 1); item.style.gridRow = `span ${spans[index]}`; });
    layout.current = { items, columns, count, width };
  }, []);

  useLayoutEffect(() => {
    arrange();
    // Runs before the observer in the same frame, so a new window width is already laid out there.
    window.addEventListener('resize', arrange);
    // Only the cards: arrange changes the height of the grid, and watching that would be a loop.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(arrange);
    [...grid.current.children].forEach(item => observer?.observe(item));
    return () => { window.removeEventListener('resize', arrange); observer?.disconnect(); };
  }, [arrange, children]);

  return <div ref={grid} className={`masonry-grid ${className}`.trim()}>{children}</div>;
}
