import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import ShowMore from './index';

test('nothing is shown when nothing remains', () => {
  const { container } = render(<ShowMore remaining={0} onClick={jest.fn()} />);
  expect(container).toBeEmptyDOMElement();
});

test('the button names the next batch and calls back when pressed', () => {
  const onClick = jest.fn();
  const { rerender } = render(<ShowMore remaining={12} onClick={onClick} />);
  fireEvent.click(screen.getByRole('button', { name: 'Devamını gör (+5)' }));
  expect(onClick).toHaveBeenCalledTimes(1);
  rerender(<ShowMore remaining={2} onClick={onClick} />);
  expect(screen.getByRole('button', { name: 'Devamını gör (+2)' })).toBeInTheDocument();
});
