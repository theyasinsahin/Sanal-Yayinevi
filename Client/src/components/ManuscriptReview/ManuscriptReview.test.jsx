import React from 'react';
import { MockedProvider } from '@apollo/client/testing';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ManuscriptReview from './index';
import AdminManuscriptReview from './AdminManuscriptReview';
import PublisherManuscriptReview from './PublisherManuscriptReview';
import { MY_ENTITLEMENTS } from '../../hooks/useEntitlement';
import * as api from '../../graphql/manuscriptReview';

const metrics = { __typename: 'ManuscriptMetrics', words: 52000, chapters: 12, estimatedPages: 208, averageSentenceWords: 11.4, readability: 72, dialogueRatio: 0.31, lexicalDiversity: 0.64 };
const common = { summary: 'Bir fener bekçisinin hikâyesi.', strengths: ['Canlı betimlemeler'], risks: ['Orta bölüm yavaş'], consistencyIssues: [{ __typename: 'Issue', type: 'TIMELINE', chapterRefs: [2, 5], note: 'Mevsim değişiyor' }],
  rubric: ['PLOT', 'CHARACTER', 'LANGUAGE', 'ORIGINALITY', 'MARKET'].map((key, index) => ({ __typename: 'Rubric', key, score: index + 1, reason: `Gerekçe ${key}` })), comparableTitles: [{ __typename: 'Comparable', bookId: 'p1', title: 'Deniz Feneri', author: 'V. Woolf', reason: 'Ortak tür' }] };
const report = { __typename: 'ManuscriptReport', ...common, genreSuggestions: [{ __typename: 'Term', id: 'g1', name: 'Roman' }], audienceSuggestion: { __typename: 'Term', id: 'a1', name: 'Yetişkin' }, contentWarningSuggestions: [] };
const review = (values = {}) => ({ __typename: 'ManuscriptReview', id: 'r1', bookId: 'b1', state: 'DONE', failure: null, canRetry: false, source: 'CHAPTERS', outdated: false, estimatedUsd: 0.2, costUsd: null, sharedWithPublishers: false, createdAt: '2026-12-26T20:00:00.000Z', finishedAt: '2026-12-26T20:05:00.000Z', metrics, report, myEditorScore: null, ...values });
const consent = accepted => ({ __typename: 'Consent', version: 'taslak-1', text: 'Onay metni taslağı', accepted, acceptedAt: accepted ? '2026-12-26T19:00:00.000Z' : null });
const estimate = (values = {}) => ({ __typename: 'Estimate', enabled: true, source: 'CHAPTERS', estimatedUsd: 0.2, limitUsd: 0.5, withinLimit: true, alreadyReviewed: false, metrics, consent: consent(false), ...values });
const variables = { bookId: 'b1' };
const reads = (current, guess) => [{ request: { query: api.MANUSCRIPT_REVIEW, variables }, result: { data: { manuscriptReview: current } } }, { request: { query: api.MANUSCRIPT_REVIEW_ESTIMATE, variables }, result: { data: { manuscriptReviewEstimate: guess } } }];
const show = (mocks, element = <ManuscriptReview bookId="b1" />) => render(<MockedProvider mocks={mocks}><MemoryRouter>{element}</MemoryRouter></MockedProvider>);
const open = () => { const details = screen.getByRole('group'); details.open = true; fireEvent(details, new Event('toggle')); };

test('asks for consent once, before the first request', async () => {
  const consented = jest.fn(() => ({ data: { setManuscriptReviewConsent: consent(true) } }));
  const requested = jest.fn(() => ({ data: { requestManuscriptReview: review({ state: 'PENDING', report: null, finishedAt: null }) } }));
  show([...reads(null, estimate()), { request: { query: api.SET_MANUSCRIPT_REVIEW_CONSENT, variables: { accept: true, version: 'taslak-1' } }, result: consented },
    { request: { query: api.REQUEST_MANUSCRIPT_REVIEW, variables }, result: requested }, ...reads(review({ state: 'PENDING', report: null, finishedAt: null }), estimate({ alreadyReviewed: true, consent: consent(true) }))]);
  const button = await screen.findByRole('button', { name: 'Ön değerlendirme iste' });
  expect(screen.getByText(/Bu bir yayın kararı değildir/)).toBeInTheDocument();
  expect(screen.getByText(/en fazla 0,20 USD/)).toBeInTheDocument();
  expect(button).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(button);
  expect(await screen.findByText(/^Sırada\./)).toBeInTheDocument();
  expect(consented).toHaveBeenCalledTimes(1); expect(requested).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Ön değerlendirme iste' })).not.toBeInTheDocument());
});

test('without the package nothing is asked for, not even consent, and an earlier report stays readable', async () => {
  show([{ request: { query: MY_ENTITLEMENTS }, result: { data: { me: { __typename: 'User', id: 'u1', entitlements: [] } } } }, ...reads(review({ outdated: true }), estimate())]);
  expect(await screen.findByRole('complementary', { name: 'Paket gerekiyor' })).toHaveTextContent('Yazar ve Betik Yerlisi');
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Ön değerlendirme iste' })).not.toBeInTheDocument();
  expect(screen.getByText('Bir fener bekçisinin hikâyesi.')).toBeInTheDocument();
});

test('a text over the cost limit cannot be sent', async () => {
  show(reads(null, estimate({ withinLimit: false, estimatedUsd: 0.9, consent: consent(true) })));
  expect(await screen.findByText(/sınır 0,50 USD/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Ön değerlendirme iste' })).toBeDisabled();
});

test('shows the report and shares it only after a confirmation', async () => {
  const shared = jest.fn(() => ({ data: { setManuscriptReviewSharing: review({ sharedWithPublishers: true }) } }));
  const guess = estimate({ alreadyReviewed: true, consent: consent(true) });
  show([...reads(review(), guess), { request: { query: api.SET_MANUSCRIPT_REVIEW_SHARING, variables: { bookId: 'b1', shared: true } }, result: shared }, ...reads(review({ sharedWithPublishers: true }), guess)]);
  expect(await screen.findByText(/yayın kararı değildir. Yapay zekâ hazırladı/)).toBeInTheDocument();
  expect(screen.getByRole('row', { name: /Dil 3\/5 Gerekçe LANGUAGE/ })).toBeInTheDocument();
  expect(screen.getByText(/bölüm 2, 5/)).toHaveTextContent('Zaman çizelgesi (bölüm 2, 5): Mevsim değişiyor');
  expect(screen.getByRole('link', { name: 'Deniz Feneri' })).toHaveAttribute('href', '/book-detail/p1');
  fireEvent.click(screen.getByRole('button', { name: 'Yayınevleriyle paylaş' }));
  expect(shared).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Paylaş' }));
  expect(await screen.findByRole('button', { name: 'Paylaşımı durdur' })).toBeInTheDocument();
});

test('a failed review explains itself and a closed feature offers nothing to send', async () => {
  show(reads(review({ state: 'FAILED', failure: 'Yanıt anlaşılamadı.', report: null, finishedAt: null }), estimate({ enabled: false })));
  expect(await screen.findByText(/Yanıt anlaşılamadı/)).toBeInTheDocument();
  expect(screen.getByText(/şu anda kapalı/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Yeniden dene' })).not.toBeInTheDocument();
});

test('an editor reads the report and saves scores in the same rubric', async () => {
  const saved = jest.fn(() => ({ data: { saveManuscriptEditorScore: { __typename: 'EditorScore', scores: [], note: '', updatedAt: '2026-12-26T21:00:00.000Z' } } }));
  const scores = ['PLOT', 'CHARACTER', 'LANGUAGE', 'ORIGINALITY', 'MARKET'].map(key => ({ key, score: 4 }));
  const [read] = reads(review({ costUsd: 0.1234 }));
  show([read, { request: { query: api.SAVE_MANUSCRIPT_EDITOR_SCORE, variables: { reviewId: 'r1', note: 'İyi', scores } }, result: saved }, read], <AdminManuscriptReview bookId="b1" />);
  open();
  expect(await screen.findByText(/0,1234 USD/)).toBeInTheDocument();
  ['Kurgu', 'Karakter', 'Dil', 'Özgünlük', 'Pazar uygunluğu'].forEach(label => fireEvent.change(screen.getByLabelText(label), { target: { value: '4' } }));
  fireEvent.change(screen.getByLabelText(/^Not/), { target: { value: 'İyi' } });
  fireEvent.click(screen.getByRole('button', { name: 'Puanı kaydet' }));
  expect(await screen.findByText('Puanların kaydedildi.')).toBeInTheDocument();
  expect(saved).toHaveBeenCalledTimes(1);
});

test('a publisher reads a shared report, and a refusal shows nothing of it', async () => {
  const mock = answer => ({ request: { query: api.PUBLISHER_MANUSCRIPT_REVIEW, variables }, ...answer });
  const { unmount } = show([mock({ result: { data: { publisherManuscriptReview: { __typename: 'PublisherReview', bookId: 'b1', title: 'Fener', finishedAt: '2026-12-26T20:05:00.000Z', metrics, ...common, genres: ['Roman'], audience: 'Yetişkin', contentWarnings: ['Şiddet'] } } } })], <PublisherManuscriptReview bookId="b1" />);
  open();
  expect(await screen.findByText(/İçerik uyarısı: Şiddet/)).toBeInTheDocument();
  unmount();
  show([mock({ error: new Error('Bu rapora erişemezsin.') })], <PublisherManuscriptReview bookId="b1" />);
  open();
  expect(await screen.findByRole('alert')).toHaveTextContent('Bu rapora erişemezsin.');
  expect(screen.queryByText('Özet')).not.toBeInTheDocument();
});
