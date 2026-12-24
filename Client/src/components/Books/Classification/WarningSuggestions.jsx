import React from 'react';
import { useQuery } from '@apollo/client';
import { BOOK_WARNING_SUGGESTIONS } from '../../../graphql/moderation';

/** Content warnings that the published chapters seem to need; the author decides whether to add them. */
export default function WarningSuggestions({ bookId, revision }) {
  const { data, refetch } = useQuery(BOOK_WARNING_SUGGESTIONS, { variables: { id: bookId }, fetchPolicy: 'network-only' });
  const seen = React.useRef(revision);
  React.useEffect(() => { if (seen.current !== revision) { seen.current = revision; refetch().catch(() => {}); } }, [revision, refetch]);
  const suggestions = data?.getBookById?.contentWarningSuggestions || [];
  if (!suggestions.length) return null;
  return <p className="ui-notice" role="note">Bölümlerin şu içerik uyarılarını gerektirebilir: <strong>{suggestions.map(item => item.name).join(', ')}</strong>. Uygun bulursan “Sınıflandırmayı düzenle” bölümünden ekleyebilirsin; metnin yayında kalır.</p>;
}
