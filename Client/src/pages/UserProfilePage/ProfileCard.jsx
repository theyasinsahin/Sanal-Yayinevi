import React, { useEffect, useState } from 'react';
import { Person, Edit, Save, Cancel, Logout, Verified, Chat } from '@mui/icons-material';
import CompactNumber from '../../components/UI/CompactNumber';
import { Button } from '../../components/UI/Button';
import { Input } from '../../components/UI/Input';
import UsernameField from '../../components/Auth/UsernameField';
import { Textarea } from '../../components/UI/Textarea';
import ImageUpload from '../../components/ImageUpload';
import UserFollowButton from '../../components/Follow/UserFollowButton';
import AuthorBell from '../../components/Follow/AuthorBell';
import ReportButton from '../../components/Moderation/ReportButton';
import BlockButton from '../../components/Block/BlockButton';
import SocialShareButton from '../../components/Sharing/SocialShareButton';
import ContactDetails from './ContactDetails';
import ContactDetailsEditor from './ContactDetailsEditor';
import { PACKAGE_NAMES } from '../../utils/packages';

function Avatar({ src, name, frame, editing, editImage, onUpload }) {
  const [broken, setBroken] = useState(false);
  useEffect(() => { setBroken(false); }, [src]);
  if (editing) return <div className="profile-avatar is-editing"><ImageUpload currentImage={editImage} onUploadSuccess={onUpload} /></div>;
  const member = PACKAGE_NAMES[frame] && `${PACKAGE_NAMES[frame]} paketi üyesi`;
  return <div className={`profile-avatar${member ? ` package-frame package-frame--${frame.toLowerCase()}` : ''}`} title={member || undefined}>
    {src && !broken
      ? <img src={src} alt={name} referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      : <span className="profile-avatar-fallback"><Person aria-hidden="true" /></span>}
    {member && <span className="sr-only">{member}</span>}
  </div>;
}

function LedgerCell({ value, label, hidden, onClick }) {
  const content = <>
    <strong className={`profile-ledger-value${hidden ? ' is-hidden' : ''}`}>{hidden ? 'Gizli' : value}</strong>
    <span className="profile-ledger-label">{label}</span>
  </>;
  return <li>{onClick && !hidden
    ? <button type="button" className="profile-ledger-cell is-action" onClick={onClick}>{content}</button>
    : <div className="profile-ledger-cell">{content}</div>}</li>;
}

/**
 * Okuyucu kartı: kimlik, üç temel sayı ve eylemler tek bir sabit yüzeyde.
 * Masaüstünde içerik sütununun yanında sabit durur; telefonda içeriğin üstüne yatay bir kart olarak oturur.
 */
export default function ProfileCard({
  profile, targetId, isMe, canView, joined, score, badges,
  followerCount, followingCount, canViewFollowList,
  editing, form, onFormChange, onSave, onCancel, saving, onEdit, onLogout, onUsernameStatus,
  onOpenFollow, onFollowUpdate, showToast, onMessage, messaging,
}) {
  const goal = Number(profile.authorSettings?.weeklyWordGoal) || 0;
  const words = Number(profile.weeklyWritingWords) || 0;

  return <aside className={`profile-card profile-header-card${editing ? ' is-editing' : ''}`} aria-label="Profil kartı">
    <div className="profile-card-caption" aria-hidden="true">
      <span>Okuyucu kartı</span>
      {canView && joined && <span>Üye · {joined}</span>}
    </div>

    <div className="profile-card-body">
      <div className="profile-id-head">
        <Avatar src={profile.profilePicture} name={profile.fullName || profile.username} frame={profile.packageFrame} editing={editing}
          editImage={form.profilePicture} onUpload={url => onFormChange({ ...form, profilePicture: url })} />
        {!editing && <div className="profile-id-names">
          <h1 className="profile-name">{profile.fullName || profile.username}</h1>
          <p className="profile-handle">
            <span>@{profile.username}</span>
            {profile.isVerified && <span className="profile-verified"><Verified aria-hidden="true" />Doğrulanmış</span>}
            {profile.bundleBadge && <span className="profile-yerli" title="Betik Yerlisi paketi üyesi">Yerli</span>}
          </p>
        </div>}
      </div>

      {editing ? <div className="profile-edit">
        <Input label="Ad Soyad" value={form.fullName} onChange={event => onFormChange({ ...form, fullName: event.target.value })} />
        <UsernameField label="Kullanıcı Adı" name="profile-username" value={form.username} onChange={username => onFormChange({ ...form, username })}
          fullName={form.fullName} currentUsername={profile.username} changeAvailableAt={profile.usernameChangeAvailableAt} onStatusChange={onUsernameStatus} />
        <Textarea label="Hakkımda" value={form.bio} onChange={event => onFormChange({ ...form, bio: event.target.value })} rows={4} />
        <ContactDetailsEditor value={form.contactDetails} onChange={contactDetails => onFormChange({ ...form, contactDetails })} />
        <div className="profile-edit-actions">
          <Button variant="primary" onClick={onSave} isLoading={saving} icon={<Save fontSize="small" />}>Kaydet</Button>
          <Button variant="outline" onClick={onCancel} icon={<Cancel fontSize="small" />}>İptal</Button>
        </div>
      </div> : <>
        {profile.bio && <p className="profile-bio">{profile.bio}</p>}
        {badges.length > 0 && <ul className="profile-badges" aria-label="Rozetler">
          {badges.map(entry => <li key={entry.id} className="profile-badge" tabIndex={0} role="img"
            aria-label={`${entry.badge.name}: ${entry.badge.description}`} data-tooltip={`${entry.badge.name}: ${entry.badge.description}`}>
            <span aria-hidden="true">{entry.badge.icon}</span>
          </li>)}
        </ul>}
        <ContactDetails details={profile.contactDetails} />
      </>}
    </div>

    {!editing && <>
      <ul className="profile-ledger" aria-label="Özet">
        <LedgerCell value={<CompactNumber value={followerCount} />} label="Takipçi" hidden={!canViewFollowList} onClick={() => onOpenFollow('followers')} />
        <LedgerCell value={<CompactNumber value={followingCount} />} label="Takip" hidden={!canViewFollowList} onClick={() => onOpenFollow('following')} />
      </ul>

      {/* Okurlar puanın yanındaki yıldızı kitap puanı sandı; bu bir aktiflik puanı ve öyle adlandırılır. */}
      {canView && <p className="profile-points"><CompactNumber value={score?.totalPoints} /><span>aktiflik puanı</span></p>}

      {isMe && goal > 0 && <div className="profile-goal">
        <p><span>Haftalık yazı hedefi</span><span>{words.toLocaleString('tr-TR')} / {goal.toLocaleString('tr-TR')} kelime</span></p>
        <div className="profile-goal-track" role="progressbar" aria-label="Haftalık yazı hedefi" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(words, goal)}>
          <span style={{ width: `${Math.min(100, (words / goal) * 100)}%` }} />
        </div>
      </div>}

      <div className="profile-actions">
        {isMe ? <>
          <Button variant="outline" onClick={onEdit} icon={<Edit fontSize="small" />}>Profili düzenle</Button>
          <div className="profile-actions-row">
            <SocialShareButton type="PROFILE" id={targetId} label="Profili paylaş" />
          </div>
          <Button variant="ghost" size="small" className="profile-logout" onClick={onLogout} icon={<Logout fontSize="small" />}>Çıkış Yap</Button>
        </> : <>
          <UserFollowButton key={targetId} targetId={targetId} status={profile.followStatus} onUpdate={onFollowUpdate} showToast={showToast} />
          {profile.followStatus === 'PENDING' && <p className="profile-pending" role="status">Takip isteği onay bekliyor.</p>}
          <Button variant="outline" disabled={!profile.canMessage} isLoading={messaging} onClick={onMessage} icon={<Chat fontSize="small" />}
            title={!profile.canMessage ? 'Bu kullanıcı mesaj almayı sınırlandırmış.' : undefined}>Mesaj Gönder</Button>
          <AuthorBell authorId={targetId} authorName={profile.fullName || profile.username} showToast={showToast} />
          <div className="profile-actions-row"><SocialShareButton type="PROFILE" id={targetId} label="Profili paylaş" /></div>
          <ReportButton type="PROFILE" id={targetId} ownerId={targetId} label="Profili şikayet et" />
          <BlockButton key={targetId} userId={targetId} name={profile.fullName || profile.username} blocked={Boolean(profile.blockedByMe)} onChange={onFollowUpdate} showToast={showToast} />
        </>}
      </div>
    </>}
  </aside>;
}
