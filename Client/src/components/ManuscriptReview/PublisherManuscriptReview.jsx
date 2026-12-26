import React, { useState } from 'react';
import { useQuery } from '@apollo/client';
import { PUBLISHER_MANUSCRIPT_REVIEW } from '../../graphql/manuscriptReview';
import ManuscriptReport from './ManuscriptReport';

/** A report the author chose to share with publishers. */
export default function PublisherManuscriptReview({ bookId }) {
  const [open, setOpen] = useState(false);
  const { data, loading, error } = useQuery(PUBLISHER_MANUSCRIPT_REVIEW, { variables: { bookId }, skip: !open, fetchPolicy: 'no-cache' });
  const review = error ? null : data?.publisherManuscriptReview;
  return <details className="publisher-review" onToggle={event => setOpen(event.currentTarget.open)}><summary>Yazarın paylaştığı ön değerlendirme</summary>
    {loading && <p role="status">Rapor yükleniyor…</p>}{error && <p role="alert">{error.message}</p>}
    {review && <ManuscriptReport report={review} metrics={review.metrics} />}
  </details>;
}
