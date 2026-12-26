import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { CHAPTER_WARNING_SUGGESTIONS, RESPOND_CHAPTER_WARNING_SUGGESTION } from '../../../graphql/moderation';
import { Button } from '../../UI/Button';

/** Content warnings that the published chapters seem to need; the author adds or declines each one. */
export default function WarningSuggestions({ bookId, revision }) {
  const { data, refetch } = useQuery(CHAPTER_WARNING_SUGGESTIONS, { variables: { bookId }, fetchPolicy: 'network-only' });
  const [respond, { loading }] = useMutation(RESPOND_CHAPTER_WARNING_SUGGESTION);
  const [error, setError] = useState('');
  const seen = useRef(revision);
  useEffect(() => { if (seen.current !== revision) { seen.current = revision; refetch().catch(() => {}); } }, [revision, refetch]);
  const suggestions = data?.chapterWarningSuggestions || [];
  if (!suggestions.length) return null;

  const answer = async (warningId, accept) => {
    if (loading) return;
    setError('');
    try { await respond({ variables: { bookId, warningId, accept } }); } catch (failure) { setError(failure.message); }
    await refetch().catch(() => {});
  };
  return <section className="ui-notice warning-suggestions" aria-label="İçerik uyarısı önerileri">
    <p>Yayındaki bölümlerin şu içerik uyarılarını gerektirebilir. Karar senin; metnin yayında kalır.</p>
    <ul>{suggestions.map(({ warning, chapters }) => <li key={warning.id}>
      <strong>{warning.name}</strong>
      <details><summary>{chapters.length} bölüm</summary>
        <ul>{chapters.map(chapter => <li key={chapter.chapterId}>{chapter.title || 'Adsız bölüm'}{chapter.reason && `: ${chapter.reason}`}</li>)}</ul>
      </details>
      <div className="warning-suggestions__actions">
        <Button type="button" variant="outline" size="small" disabled={loading} aria-label={`${warning.name} uyarısını kitaba ekle`} onClick={() => answer(warning.id, true)}>Kitaba ekle</Button>
        <Button type="button" variant="outline" size="small" disabled={loading} aria-label={`${warning.name} uyarısı gerekli değil`} onClick={() => answer(warning.id, false)}>Gerekli değil</Button>
      </div>
    </li>)}</ul>
    {error && <p role="alert">{error}</p>}
  </section>;
}
