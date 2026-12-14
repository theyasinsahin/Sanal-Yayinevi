import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import ParagraphRenderer from './index';
jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useQuery: () => ({ data: { getParagraphCommentCounts: [] } }) }));
jest.mock('../ParagraphCommentPanel', () => ({ paragraphIndex }) => <div data-testid="open-comments">{paragraphIndex}</div>);
jest.mock('@mui/icons-material', () => Object.fromEntries(['ChatBubbleOutline', 'Bookmark', 'BookmarkBorder'].map(name => [name, () => null])));

beforeEach(() => { jest.useFakeTimers(); Element.prototype.scrollIntoView = jest.fn(); });
afterEach(() => { jest.useRealTimers(); });
const props = { bookId: 'book', chapterId: 'chapter', content: '<p>İlk paragraf</p><p>İkinci paragraf</p><p>Üçüncü paragraf</p>' };

test('a notification opens the requested paragraph comments and updates when its target changes', () => {
  const view = render(<ParagraphRenderer {...props} requestedParagraphIndex={0} />);
  expect(screen.getByTestId('open-comments')).toHaveTextContent('0');
  view.rerender(<ParagraphRenderer {...props} requestedParagraphIndex={2} />);
  expect(screen.getByTestId('open-comments')).toHaveTextContent('2');
});

test('a restored bookmark scrolls to its paragraph once after render', () => {
  const view = render(<ParagraphRenderer {...props} restoreParagraphIndex={1} />);
  act(() => jest.runOnlyPendingTimers());
  expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1);
  expect(Element.prototype.scrollIntoView.mock.instances[0].textContent).toContain('İkinci paragraf');
  view.rerender(<ParagraphRenderer {...props} restoreParagraphIndex={1} />);
  act(() => jest.runOnlyPendingTimers());
  expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1);
});

test('an obsolete paragraph index clamps to the last existing paragraph', () => {
  render(<ParagraphRenderer {...props} restoreParagraphIndex={99} />);
  act(() => jest.runOnlyPendingTimers());
  expect(Element.prototype.scrollIntoView.mock.instances[0].textContent).toContain('Üçüncü paragraf');
});

test('ordinary chapter opens do not jump to a bookmark unless restoration is requested', () => {
  render(<ParagraphRenderer {...props} bookmark={{ paragraphIndex: 1 }} />);
  act(() => jest.runOnlyPendingTimers());
  expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
});

test('only the first paragraph gets the drop-cap hook, even after a leading heading', () => {
  const { container } = render(<ParagraphRenderer {...props} content={'<h3>Ara başlık</h3><p>İlk paragraf</p><p>İkinci paragraf</p>'} />);
  // Inspect the decorative class hook; it has no accessible equivalent.
  // eslint-disable-next-line testing-library/no-container, testing-library/no-node-access
  const first = container.querySelectorAll('.paragraph-block--first');
  expect(first).toHaveLength(1);
  expect(first[0]).toHaveTextContent('İlk paragraf');
});

test('the bookmark names its paragraph and the buttons say what they do', () => {
  const onSetBookmark = jest.fn(), onRemoveBookmark = jest.fn();
  render(<ParagraphRenderer {...props} bookmark={{ paragraphIndex: 1 }} onSetBookmark={onSetBookmark} onRemoveBookmark={onRemoveBookmark} />);
  const marked = screen.getByLabelText('Ayraç: 2. paragraf, kaldığın yer');
  expect(marked).toHaveTextContent('Ayraç · Burada kaldın');
  expect(marked).toHaveTextContent('İkinci paragraf');
  expect(screen.getAllByRole('button', { name: 'Ayracı bu paragrafa koy' })).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Bu paragraftaki ayracı kaldır' }));
  expect(onRemoveBookmark).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getAllByRole('button', { name: 'Ayracı bu paragrafa koy' })[1]);
  expect(onSetBookmark).toHaveBeenCalledWith(2);
});

test('"Ayraca git" brings the bookmarked paragraph to the middle of the screen and focuses it', () => {
  const view = render(<ParagraphRenderer {...props} bookmark={{ paragraphIndex: 2 }} jumpTo={{ paragraphIndex: 2, at: 1 }} />);
  act(() => jest.runOnlyPendingTimers());
  expect(Element.prototype.scrollIntoView).toHaveBeenLastCalledWith({ block: 'center', behavior: 'smooth' });
  expect(Element.prototype.scrollIntoView.mock.instances.at(-1).textContent).toContain('Üçüncü paragraf');
  expect(screen.getByLabelText('Ayraç: 3. paragraf, kaldığın yer')).toHaveFocus();
  view.rerender(<ParagraphRenderer {...props} bookmark={{ paragraphIndex: 2 }} jumpTo={{ paragraphIndex: 2, at: 2 }} />);
  act(() => jest.runOnlyPendingTimers());
  expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(2);
});
