import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { MockedProvider } from '@apollo/client/testing';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { ApolloError } from '@apollo/client';
import ReaderInsights from './index';
import { BOOK_READER_INSIGHTS } from '../../graphql/readerInsights';

const hidden = { readers: null, estimatedReaders: null, completedReaders: null, lossRate: null, averageSeconds: null, medianSeconds: null, secondsPerWord: null, skimmed: null, activity: null, summary: null };
const chapter = (order, values = {}) => ({ __typename: 'ChapterReaderInsight', chapterId: `c${order}`, order, title: `Bölüm ${order}`, wordCount: 900, enoughData: true, ...hidden, readers: 10, averageSeconds: 200, medianSeconds: 90, secondsPerWord: 0.1, skimmed: false,
  activity: { __typename: 'ChapterActivity', paragraphCount: 3, commentCount: 0, quoteCount: 0, unplacedCount: 0, paragraphs: [] }, ...values });
const summary = { __typename: 'ReaderCommentSummary', themes: ['Kapı sahnesi'], praise: ['Akıcı dil'], criticism: [], confusionPoints: [{ __typename: 'ReaderConfusion', paragraphIndex: 1, note: 'Kapıyı kim açtı' }], sentiment: { __typename: 'ReaderSentiment', positive: 0.6, mixed: 0.3, negative: 0.1 },
  representativeQuotes: ['çok iyiydi'], commentCount: 200, readCount: 120, generatedAt: '2026-12-26T20:00:00.000Z' };
const show = (values, error) => render(<MockedProvider mocks={[{ request: { query: BOOK_READER_INSIGHTS, variables: { bookId: 'b1' } }, ...(error ? { error } : { result: { data: { bookReaderInsights: { __typename: 'BookReaderInsights', minReaders: 5, readers: 10, summariesEnabled: true, generatedAt: '2026-12-26T20:00:00.000Z', summary: null, chapters: [], ...values } } } }) }]}><MemoryRouter><ReaderInsights bookId="b1" /></MemoryRouter></MockedProvider>);

test('shows the funnel in words and hides chapters with too few readers', async () => {
  show({ chapters: [chapter(1), chapter(2, { readers: 8, lossRate: 0.2, completedReaders: 6, skimmed: true, estimatedReaders: 7 }), chapter(3, { ...hidden, enoughData: false })] });
  const [, first, second, third] = within(await screen.findByRole('table')).getAllByRole('row');
  expect(first).toHaveTextContent('10');
  expect(second).toHaveTextContent('%20');
  expect(second).toHaveTextContent('+7 tahmini');
  expect(second).toHaveTextContent('Hızlı geçilmiş');
  expect(third).toHaveTextContent('Yeterli veri yok (5 okurdan az)');
  expect(screen.queryByRole('option', { name: /Bölüm 3/ })).not.toBeInTheDocument();
});

test('shows the activity and the summary of the chosen chapter', async () => {
  show({ chapters: [chapter(1), chapter(2, { summary, activity: { __typename: 'ChapterActivity', paragraphCount: 3, commentCount: 4, quoteCount: 2, unplacedCount: 1, paragraphs: [{ __typename: 'ParagraphActivity', paragraphIndex: 1, excerpt: 'Kapı açıldı.', comments: 3, quotes: 2 }] } })] });
  expect(await screen.findByText(/herkese açık yorum veya alıntı yok/)).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Bölüm'), { target: { value: 'c2' } });
  expect(screen.getByText('2. paragraf: 3 yorum, 2 alıntı')).toBeInTheDocument();
  expect(screen.getByText('2. paragraf: Kapıyı kim açtı')).toBeInTheDocument();
  expect(screen.getByText(/200 yorumdan 120 tanesi okunarak/)).toBeInTheDocument();
  expect(screen.getByText('çok iyiydi')).toBeInTheDocument();
});

test('a refusal is shown with a way to try again', async () => {
  show({}, new Error('Okur analizini yalnızca kitabın yazarı görebilir.'));
  expect(await screen.findByRole('alert')).toHaveTextContent('yalnızca kitabın yazarı');
  expect(screen.getByRole('button', { name: 'Yeniden dene' })).toBeInTheDocument();
});

test('without the package the card says which one has the analysis', async () => {
  show({}, new ApolloError({ graphQLErrors: [{ message: 'Bu özellik hesabında açık değil.', extensions: { code: 'ENTITLEMENT_REQUIRED', entitlement: 'AUTHOR_CHAPTER_ANALYTICS', plans: ['AUTHOR', 'BUNDLE'] } }] }));
  expect(await screen.findByRole('complementary', { name: 'Paket gerekiyor' })).toHaveTextContent('Yazar ve Betik Yerlisi');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
