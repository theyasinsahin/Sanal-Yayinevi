import React from 'react';
import { MockedProvider } from '@apollo/client/testing';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import WarningSuggestions from './WarningSuggestions';
import { CHAPTER_WARNING_SUGGESTIONS, RESPOND_CHAPTER_WARNING_SUGGESTION } from '../../../graphql/moderation';

const term = (id, name) => ({ __typename: 'ClassificationTerm', id, name });
const suggestion = (warning, reason = null) => ({ __typename: 'ChapterWarningSuggestion', warning, chapters: [{ __typename: 'ChapterWarningSource', chapterId: 'c1', title: 'Birinci Bölüm', reason }] });
const violence = suggestion(term('w1', 'Şiddet'), 'Ayrıntılı savaş sahneleri var.'), language = suggestion(term('w2', 'Ağır Dil'));
const list = items => ({ request: { query: CHAPTER_WARNING_SUGGESTIONS, variables: { bookId: 'b1' } }, result: { data: { chapterWarningSuggestions: items } } });
const answer = (warningId, accept, outcome) => ({ request: { query: RESPOND_CHAPTER_WARNING_SUGGESTION, variables: { bookId: 'b1', warningId, accept } }, ...outcome });
const saved = names => ({ result: { data: { respondChapterWarningSuggestion: { __typename: 'Book', id: 'b1', contentWarnings: names } } } });
const show = mocks => render(<MockedProvider mocks={mocks}><WarningSuggestions bookId="b1" revision="1" /></MockedProvider>);

test('shows where each warning comes from and lets the author add or decline it', async () => {
  show([list([violence, language]), answer('w1', true, saved([term('w1', 'Şiddet')])), list([language]), answer('w2', false, saved([term('w1', 'Şiddet')])), list([])]);
  expect(await screen.findByText(/Ayrıntılı savaş sahneleri var/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Şiddet uyarısını kitaba ekle' }));
  await waitFor(() => expect(screen.queryByText('Şiddet')).not.toBeInTheDocument());
  fireEvent.click(await screen.findByRole('button', { name: 'Ağır Dil uyarısı gerekli değil' }));
  await waitFor(() => expect(screen.queryByRole('region')).not.toBeInTheDocument());
});

test('a refusal by the server is shown and the suggestion stays', async () => {
  show([list([violence]), answer('w1', true, { error: new Error('Kitap şu anda düzenlenemiyor.') }), list([violence])]);
  fireEvent.click(await screen.findByRole('button', { name: 'Şiddet uyarısını kitaba ekle' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Kitap şu anda düzenlenemiyor.');
  expect(screen.getByText('Şiddet')).toBeInTheDocument();
});
