import CompactNumber from '../../components/UI/CompactNumber';
import UserProfileLink from '../../components/UI/UserProfileLink';
import MentionInput from '../../components/Mentions/MentionInput';
import { sessionPath } from '../../utils/publicPaths';
import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { MainLayout } from '../../components/Layout/MainLayout';
import { PageMasthead } from '../../components/UI/PageMasthead';
import { Container } from '../../components/UI/Container';
import { Typography } from '../../components/UI/Typography';
import { Button } from '../../components/UI/Button';
import { Input } from '../../components/UI/Input';
import MasonryGrid from '../../components/UI/MasonryGrid';
import { Badge } from '../../components/UI/Badge';
import { Textarea } from '../../components/UI/Textarea';
import { useGetSessions, useCreateSession } from '../../hooks/useSessions';
import './SessionsPage.css';
import SessionCover from '../../components/Sessions/SessionCover';
import SessionCoverField from '../../components/Sessions/SessionCoverField';
import SocialShareButton from '../../components/Sharing/SocialShareButton';
import EntitlementCard from '../../components/Packages/EntitlementCard';
import useEntitlement from '../../hooks/useEntitlement';
import { lockedBy } from '../../utils/packages';
import Archive from '../../components/Sessions/Host/Archive';
import Upcoming from '../../components/Sessions/Host/Upcoming';
import FollowersOnlyNotice from '../../components/Sessions/FollowersOnlyNotice';
import useSessionAllowance from '../../hooks/useSessionAllowance';

const SESSION_TYPE_LABEL = {
  OPEN: 'Herkese Açık',
  FOLLOWERS_ONLY: 'Takipçilere Özel',
  PRIVATE: 'Özel',
};

const SESSION_TYPE_VARIANT = {
  OPEN: 'success',
  FOLLOWERS_ONLY: 'warning',
  PRIVATE: 'neutral',
};

/** With `beta`, the one private room an author opens for test readers. */
export const CreateSessionModal = ({ onClose, onCreate, creating = false, beta = false, monthly = false, types = ['OPEN', 'FOLLOWERS_ONLY', 'PRIVATE'] }) => {
  const [form, setForm] = useState({
    title: '',
    coverImageUrl: '',
    description: '',
    type: beta ? 'PRIVATE' : 'OPEN',
    accessCode: '',
    tags: [],
  });
  const [tagInput, setTagInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState({});

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: null }));
  };

  const handleAddTag = () => {
    const tag = tagInput.trim();
    if (tag && !form.tags.includes(tag)) {
      setForm((prev) => ({ ...prev, tags: [...prev.tags, tag] }));
      setTagInput('');
    }
  };

  const handleRemoveTag = (tag) => {
    setForm((prev) => ({ ...prev, tags: prev.tags.filter((t) => t !== tag) }));
  };

  const validate = () => {
    const errs = {};
    if (!form.title.trim()) errs.title = 'Başlık zorunludur.';
    if (form.type === 'PRIVATE' && form.accessCode.trim().length < 4) {
      errs.accessCode = 'Erişim kodu en az 4 karakter olmalıdır.';
    }
    return errs;
  };

  const handleSubmit = async () => {
    if (creating || uploading) return;
    const errs = validate();
    if (Object.keys(errs).length > 0) { setErrors(errs); return; }
    setErrors({});

    const input = {
      title: form.title.trim(),
      coverImageUrl: form.coverImageUrl,
      description: form.description.trim(),
      type: form.type,
      ...(beta && { purpose: 'BETA' }),
      tags: form.tags,
      ...(form.type === 'PRIVATE' && { accessCode: form.accessCode.trim() }),
    };
    try { await onCreate(input); onClose(); }
    catch (failure) { setErrors(previous => ({ ...previous, submit: failure.message, locked: lockedBy(failure) })); }
  };

  return (
    <div className="sessions-modal-overlay" onClick={() => { if (!creating) onClose(); }}>
      <div className="sessions-modal" role="dialog" aria-modal="true" aria-labelledby="create-session-title" onClick={(e) => e.stopPropagation()}>

        <div className="sessions-modal-header">
          <Typography variant="h5" weight="bold" id="create-session-title">{beta ? 'Beta Okur Odası Aç' : 'Yeni Oda Aç'}</Typography>
          <button type="button" className="sessions-modal-close" disabled={creating} onClick={onClose} aria-label="Kapat">✕</button>
        </div>

        <div className="sessions-modal-body">
          {beta && <p className="sessions-beta-note">Metnini yayınlamadan önce okuyacak kişiler için özel bir oda. Oda listesinde yalnızca sen görürsün; okurlarına odanın bağlantısını ve erişim kodunu sen verirsin. Aynı anda bir beta odan açık olabilir.</p>}
          <SessionCoverField value={form.coverImageUrl} onChange={coverImageUrl => setForm(previous => ({ ...previous, coverImageUrl }))} onLoadingChange={setUploading} disabled={creating || uploading} />
          <Input
            label="Başlık"
            name="title"
            placeholder="Oda konusu..."
            value={form.title}
            onChange={handleChange}
            error={errors.title}
          />

          <div className="sessions-field">
            <label className="sessions-label">Açıklama</label>
          <MentionInput as={Textarea}
              name="description"
              placeholder="Kısa bir açıklama ekleyin..."
              value={form.description}
              onChange={handleChange}
              rows={3}
            />
          </div>

          {!beta && <div className="sessions-field">
            <label className="sessions-label">Oda Tipi</label>
            <div className="sessions-type-selector">
              {['OPEN', 'FOLLOWERS_ONLY', 'PRIVATE'].map((type) => (
                <button
                  key={type}
                  disabled={!types.includes(type)}
                  className={`sessions-type-btn${form.type === type ? ' sessions-type-btn--active' : ''}`}
                  onClick={() => setForm((prev) => ({ ...prev, type }))}
                  type="button"
                >
                  {SESSION_TYPE_LABEL[type]}
                </button>
              ))}
            </div>
            {types.length < 3 && <p className="sessions-beta-note">Takipçilere özel ve kodla girilen odalar <Link to="/paketler">Ev Sahibi paketinde</Link> var.</p>}
            {monthly && <p className="sessions-beta-note">Ayda bir oda açabilirsin. Bu odayı kapatsan ya da silsen de yenisi için bir ay beklersin.</p>}
          </div>}

          {form.type === 'PRIVATE' && (
            <Input
              label="Erişim Kodu"
              name="accessCode"
              placeholder="En az 4 karakter..."
              value={form.accessCode}
              onChange={handleChange}
              error={errors.accessCode}
            />
          )}

          <div className="sessions-field">
            <label className="sessions-label">Etiketler</label>
            <div className="sessions-tag-input-row">
              <Input
                name="tagInput"
                placeholder="Etiket yazıp ekle..."
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddTag()}
              />
              <Button variant="secondary" size="small" onClick={handleAddTag}>
                Ekle
              </Button>
            </div>
            {form.tags.length > 0 && (
              <div className="sessions-tags">
                {form.tags.map((tag) => (
                  <Badge key={tag} variant="primary">
                    {tag}
                    <span
                      className="sessions-tag-remove"
                      onClick={() => handleRemoveTag(tag)}
                    >
                      ✕
                    </span>
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="sessions-modal-footer">
          {errors.submit && <p className="ui-notice" role="alert">{errors.submit} {errors.locked && <Link to="/paketler">Paketlere bak</Link>}</p>}
          <Button variant="ghost" disabled={creating} onClick={onClose}>İptal</Button>
          <Button variant="primary" disabled={uploading} isLoading={creating} onClick={handleSubmit}>Oda Aç</Button>
        </div>

      </div>
    </div>
  );
};

// Shown once per browser on the first visit: testers did not know what a "room" is for.
const ROOMS_INTRO_KEY = 'betik:rooms-intro-seen';
const introSeen = () => { try { return localStorage.getItem(ROOMS_INTRO_KEY) === '1'; } catch { return true; } };
function RoomsIntro() {
  const [visible, setVisible] = useState(() => !introSeen());
  if (!visible) return null;
  const dismiss = () => { try { localStorage.setItem(ROOMS_INTRO_KEY, '1'); } catch { /* storage blocked */ } setVisible(false); };
  return (
    <aside className="rooms-intro" aria-label="Odalar nedir?">
      <p><strong>Odalar nedir?</strong> Bir konu ya da kitap etrafında okurların ve yazarların birlikte yazıştığı ortak sayfalardır; bir odaya gir, düşünceni yaz, başkalarının yazdıklarını beğen.</p>
      <Button variant="outline" size="small" onClick={dismiss}>Anladım</Button>
    </aside>
  );
}

export const SessionCard = ({ session }) => {
  const { user } = useAuth();
  // O5: a followers-only room the viewer may not enter shows a warning instead of opening.
  const locked = session.type === 'FOLLOWERS_ONLY' && session.viewerCanEnter === false;
  const [showLock, setShowLock] = useState(false);
  const noticeId = `session-lock-${session.id}`;
  return (
  <article className={`session-card${locked ? ' is-locked' : ''}`}>
    <Link className="session-card-main" to={sessionPath(session)} aria-describedby={showLock ? noticeId : undefined}
      onClick={event => { if (!locked) return; event.preventDefault(); setShowLock(true); }}>
      <SessionCover src={session.coverImageUrl} title={session.title} className="session-card-cover" />
      <div className="session-card-body">
        <div className="session-card-header">
          <div className="session-card-meta">
            <Badge variant={SESSION_TYPE_VARIANT[session.type]}>
              {session.purpose === 'BETA' ? 'Beta okur odası' : SESSION_TYPE_LABEL[session.type]}
            </Badge>
            {!session.isActive && (
              <Badge variant="neutral">Kapalı</Badge>
            )}
          </div>
          <Typography variant="caption" color="muted">
            {new Date(session.createdAt).toLocaleDateString('tr-TR')}
          </Typography>
        </div>

        <Typography variant="h6" weight="bold" className="session-card-title">
          {session.title}
        </Typography>

        {session.description && (
          <Typography variant="caption" color="muted" className="session-card-desc">
            {session.description}
          </Typography>
        )}

        {session.tags?.length > 0 && (
          <div className="session-card-tags">
            {session.tags.map((tag) => (
              <span key={tag} className="session-card-tag">#{tag}</span>
            ))}
          </div>
        )}

      </div>
    </Link>
    <div className="session-card-footer">
      <div className="session-card-footer-meta">
        <div className="session-card-author">
          <div className="session-card-avatar">
            {session.createdBy?.profilePicture ? (
              <img src={session.createdBy.profilePicture} alt="" />
            ) : (
              <span>
                {(session.createdBy?.fullName || session.createdBy?.username || '?')
                  .charAt(0)
                  .toUpperCase()}
              </span>
            )}
          </div>
          <Typography variant="caption" color="muted">
            <UserProfileLink user={session.createdBy}>{session.createdBy?.fullName ?? session.createdBy?.username}</UserProfileLink>
          </Typography>
        </div>
        <Typography variant="caption" color="muted">
          <CompactNumber value={session.participantCount} /> katılımcı
        </Typography>
      </div>
      {session.type === 'OPEN' && session.isActive && <div className="session-card-actions"><SocialShareButton type="SESSION" id={session.id} label="Odayı paylaş" /></div>}
    </div>
    {showLock && <div className="session-card-lock"><FollowersOnlyNotice id={noticeId} creator={session.createdBy} requiresLogin={!user} onClose={() => setShowLock(false)} /></div>}
  </article>
  );
};

/** Reached from the writing desk with ?yeni=beta. */
function BetaRoom({ onCreate, creating, onClose }) {
  const entitled = useEntitlement('AUTHOR_BETA_ROOM'), navigate = useNavigate();
  const [locked, setLocked] = useState(null);
  const answered = useRef(false); // The form closes itself after an answer; the address is then left alone.
  if (!entitled || locked) return <EntitlementCard entitlement="AUTHOR_BETA_ROOM" {...locked}><p>Metnini yayınlamadan önce seçtiğin okurlarla konuşabileceğin, kodla girilen bir oda.</p></EntitlementCard>;
  return <CreateSessionModal beta creating={creating} onClose={() => { if (!answered.current) onClose(); }} onCreate={async input => {
    try { const room = await onCreate(input); answered.current = true; navigate(sessionPath(room)); }
    catch (error) { const lock = lockedBy(error); if (!lock) throw error; answered.current = true; setLocked(lock); }
  }} />;
}

const nextRoomDay = date => new Date(date).toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

const SessionsPage = () => {
  const { user } = useAuth();
  const { allowance, error: allowanceError, refetch: refreshAllowance } = useSessionAllowance(user);
  const canCreate = Boolean(allowance?.canOpen);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState('');

  const { sessions, loading, error, loadMore, hasMore } = useGetSessions();
  const { createSession, loading: creating } = useCreateSession();
  const [params, setParams] = useSearchParams();
  const closeBeta = () => setParams({}, { replace: true });
  useEffect(() => { setShowModal(false); }, [user?.id, canCreate]);

  const filtered = sessions.filter((s) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      s.title.toLowerCase().includes(q) ||
      s.description?.toLowerCase().includes(q) ||
      s.tags?.some((t) => t.toLowerCase().includes(q))
    );
  });

  return (
    <MainLayout>
      <div className="sessions-page">
        <Container maxWidth="4xl">

          <PageMasthead
            eyebrow="Odalar"
            title={<>Yazı <em>odaları</em></>}
            description="Bir konuya katıl, düşüncelerini paylaş."
          >
            {canCreate ? (
              <Button variant="primary" onClick={() => setShowModal(true)}>
                + Oda Aç
              </Button>
            ) : allowance?.closed ? (
              <p className="sessions-access-cta" role="status">Oda açman yönetici tarafından kapatıldı. Bir yanlışlık olduğunu düşünüyorsan <Link to="/contact">bize yaz</Link>.</p>
            ) : allowance?.nextAt ? (
              <EntitlementCard entitlement="HOST_MULTI_ROOMS" title="Bu ayki odanı açtın"><p>Yeni odanı {nextRoomDay(allowance.nextAt)} itibarıyla açabilirsin. Kapatılan ve silinen odalar da sayılır. Beklemeden yeni oda açmak pakete dahil.</p></EntitlementCard>
            ) : !user ? (
              <div className="sessions-access-cta"><p>Herkes ayda bir oda açabilir.</p><Link to="/login" className="ui-text-link">Oda açmak için giriş yap</Link></div>
            ) : allowanceError && !allowance ? (
              <div className="sessions-access-cta" role="alert"><p>Oda açıp açamayacağın kontrol edilemedi.</p><Button variant="outline" onClick={refreshAllowance}>Tekrar dene</Button></div>
            ) : null}
          </PageMasthead>

          <RoomsIntro />
          <Upcoming signedIn={Boolean(user)} />
          {user && (params.get('arsiv') ? <Archive /> : <p className="sessions-archive-link"><Link to="/odalar?arsiv=1">Kapanan odalarım</Link></p>)}
          {user && params.get('yeni') === 'beta' && <BetaRoom onCreate={createSession} creating={creating} onClose={closeBeta} />}

          <div className="sessions-search-wrapper">
            <Input
              name="search"
              placeholder="Başlık, açıklama veya etiket ara..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {loading && sessions.length === 0 && (
            <div className="sessions-skeleton-list">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="session-card-skeleton" />
              ))}
            </div>
          )}

          {error && (
            <Typography variant="body" color="muted">
              Odalar yüklenemedi.
            </Typography>
          )}

          {!loading && filtered.length === 0 && (
            <div className="sessions-empty">
              <Typography variant="h5" color="muted">Henüz oda yok</Typography>
              <Typography variant="body" color="muted">
                {search.trim()
                  ? 'Aramanıza uygun oda bulunamadı.'
                  : 'İlk odayı sen aç!'}
              </Typography>
            </div>
          )}

          <MasonryGrid className="sessions-grid">
            {filtered.map((session) => (
              <SessionCard
                key={session.id}
                session={session}
              />
            ))}
          </MasonryGrid>

          {hasMore && (
            <div className="sessions-load-more">
              <Button variant="outline" onClick={loadMore} disabled={loading}>
                Daha Fazla
              </Button>
            </div>
          )}

        </Container>
      </div>

      {showModal && canCreate && (
        <CreateSessionModal
          onClose={() => setShowModal(false)}
          onCreate={async input => { const room = await createSession(input); refreshAllowance(); return room; }}
          creating={creating}
          types={allowance?.types}
          monthly={!allowance?.unlimited}
        />
      )}
    </MainLayout>
  );
};

export default SessionsPage;
