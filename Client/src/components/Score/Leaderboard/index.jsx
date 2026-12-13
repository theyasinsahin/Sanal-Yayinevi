import React, { useState } from 'react';
import { useSubscription } from '@apollo/client';
import { Link } from 'react-router-dom';
import { Person } from '@mui/icons-material';
import { LEADERBOARD_UPDATED } from '../ScoreUpdates';
import { notifyScoreChanged } from '../../../utils/scoreUpdates';
import { useLiveScoreQuery } from '../../../hooks/useLiveScoreQuery';
import { profilePath } from '../../../utils/publicPaths';
import { GET_LEADERBOARD, GET_USER_RANK } from '../../../graphql/queries/score';
import { useAuth } from '../../../context/AuthContext';
import { PageMasthead } from '../../UI/PageMasthead';
import CompactNumber from '../../UI/CompactNumber';
import './Leaderboard.css';

const PERIODS = [
  { key: 'total',   label: 'Genel' },
  { key: 'monthly', label: 'Aylık' },
  { key: 'weekly',  label: 'Haftalık' },
  { key: 'daily',   label: 'Günlük' },
];

const PODIUM_ORDER = [2, 1, 3]; // ortada birinci
const TITLE = <>Betik'te <em>kim ne yapmış</em></>;
const DESCRIPTION = 'Yazılan bölümler, okunan dakikalar, düşülen notlar: hepsi puan';

// Google profil fotoğrafları referer görünce reddedilir; yüklenemeyen fotoğraf gizlenir,
// yerine kişi simgesi görünür.
const SafeAvatar = ({ src, alt, className, placeholderClassName, placeholderSize = 'small' }) => {
  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        className={className}
        referrerPolicy="no-referrer"
        onError={(e) => {
          e.target.onerror = null;
          e.target.style.display = 'none';
        }}
      />
    );
  }
  return (
    <div className={placeholderClassName}>
      <Person fontSize={placeholderSize} />
    </div>
  );
};

/**
 * Aktiflik tablosu. `variant="page"` kendi sayfasında h1 künyesiyle,
 * `variant="section"` profil sekmesi gibi bir sayfanın içinde h2 başlıkla çizilir.
 */
const Leaderboard = ({ variant = 'page' }) => {
  const { user } = useAuth();
  useSubscription(LEADERBOARD_UPDATED, { onData: notifyScoreChanged });
  const [period, setPeriod] = useState('total');

  const { data, loading } = useLiveScoreQuery(GET_LEADERBOARD, {
    variables: { period },
    fetchPolicy: 'network-only',
  });

  const { data: rankData } = useLiveScoreQuery(GET_USER_RANK, {
    variables: { userId: user?.id, period },
    skip: !user,
  });

  const entries = data?.getLeaderboard || [];
  const userRank = rankData?.getUserRank;
  const headingId = `leaderboard-title-${variant}`;
  // The top three stand on the podium (also when fewer than three have points); the list starts at fourth place.
  const showPodium = !loading && entries.length > 0;
  const listEntries = showPodium ? entries.slice(3) : entries;

  return (
    <section className={`leaderboard leaderboard--${variant}`} aria-labelledby={headingId}>
      {variant === 'page' ? (
        <PageMasthead eyebrow="Aktiflik tablosu" titleId={headingId} title={TITLE} description={DESCRIPTION} />
      ) : (
        <header className="leaderboard-heading">
          <p className="type-label">Aktiflik tablosu</p>
          <h2 id={headingId} className="leaderboard-heading__title">{TITLE}</h2>
          <p className="leaderboard-heading__description">{DESCRIPTION}</p>
        </header>
      )}

      <div className="leaderboard-periods" role="group" aria-label="Dönem">
        {PERIODS.map(p => (
          <button
            type="button"
            key={p.key}
            className={`leaderboard-tab${period === p.key ? ' active' : ''}`}
            aria-pressed={period === p.key}
            onClick={() => setPeriod(p.key)}
          >
            {p.label}
          </button>
        ))}
      </div>

      {showPodium && (
        <ol className="leaderboard-podium" aria-label="İlk üç">
          {PODIUM_ORDER.filter(rank => entries[rank - 1]).map(rank => {
            const entry = entries[rank - 1];
            return (
              <li key={entry.user?.id} className={`podium-item podium-item--${rank}`}>
                <span className="stamp podium-stamp">{rank}. sıra</span>
                <Link to={profilePath(entry.user)} className="podium-avatar-link" tabIndex={-1} aria-hidden="true">
                  <SafeAvatar
                    src={entry.user?.profilePicture}
                    alt=""
                    className="podium-avatar"
                    placeholderClassName="podium-avatar-placeholder"
                    placeholderSize="medium"
                  />
                </Link>
                <Link to={profilePath(entry.user)} className="podium-username">
                  @{entry.user?.username}
                </Link>
                <span className="podium-points"><CompactNumber value={entry.points} /> puan</span>
              </li>
            );
          })}
        </ol>
      )}

      {/* Podyumdaki ilk üç kişi listede tekrar edilmez; liste dördüncüden devam eder. */}
      <ol className="leaderboard-list" aria-busy={loading} start={showPodium ? 4 : undefined}>
        {loading ? (
          [...Array(10)].map((_, i) => <li key={i} className="leaderboard-skeleton" aria-hidden="true" />)
        ) : (
          listEntries.map(entry => {
            const isCurrentUser = user?.id === entry.user?.id;
            return (
              <li key={entry.user?.id} className={`leaderboard-row${isCurrentUser ? ' is-me' : ''}${entry.rank <= 3 ? ' is-top' : ''}`}>
                <span className="leaderboard-rank">#{entry.rank}</span>
                <Link to={profilePath(entry.user)} className="leaderboard-user">
                  <SafeAvatar
                    src={entry.user?.profilePicture}
                    alt=""
                    className="leaderboard-avatar"
                    placeholderClassName="leaderboard-avatar-placeholder"
                    placeholderSize="small"
                  />
                  <span className="leaderboard-names">
                    <span className="leaderboard-fullname">{entry.user?.fullName}</span>
                    <span className="leaderboard-username">@{entry.user?.username}</span>
                  </span>
                </Link>
                <span className="leaderboard-points"><CompactNumber value={entry.points} /> puan</span>
              </li>
            );
          })
        )}
      </ol>

      {/* Okurun kendi sırası, listede yoksa */}
      {user && userRank && !entries.find(e => e.user?.id === user.id) && (
        <div className="leaderboard-my-rank">
          <span className="leaderboard-rank">#{userRank.rank}</span>
          <span className="leaderboard-my-rank-label">Senin sıran</span>
          <span className="leaderboard-points"><CompactNumber value={userRank.points} /> puan</span>
        </div>
      )}
    </section>
  );
};

export default Leaderboard;
