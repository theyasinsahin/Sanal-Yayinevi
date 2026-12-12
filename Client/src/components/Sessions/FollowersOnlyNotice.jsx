import React from 'react';
import { Link } from 'react-router-dom';
import { profilePath } from '../../utils/publicPaths';
import './FollowersOnlyNotice.css';

/**
 * Explains why a followers-only room cannot be entered, without sending the visitor into it.
 * `creator` is the room founder ({ id, username, fullName }); guests are also asked to sign in.
 */
export default function FollowersOnlyNotice({ creator, requiresLogin = false, onClose, id }) {
  const name = creator?.fullName || creator?.username || 'odanın kurucusu';
  return (
    <div className="followers-only-notice" role="alert" id={id}>
      <strong>Bu oda yalnızca {name} kişisinin takipçilerine açık.</strong>
      <p>{requiresLogin
        ? `Girmek için giriş yapıp ${name} kişisini takip etmelisin.`
        : `${name} kişisini takip etmen gerekiyor; takip isteğin kabul edilince odaya girebilirsin.`}</p>
      <div className="followers-only-notice__actions">
        {requiresLogin && <Link to="/login" className="btn btn-primary btn-small">Giriş yap</Link>}
        {creator?.username && <Link to={profilePath(creator)} className={`btn ${requiresLogin ? 'btn-outline' : 'btn-primary'} btn-small`}>{name} profiline git</Link>}
        {onClose && <button type="button" className="btn btn-ghost btn-small" onClick={onClose}>Kapat</button>}
      </div>
    </div>
  );
}
