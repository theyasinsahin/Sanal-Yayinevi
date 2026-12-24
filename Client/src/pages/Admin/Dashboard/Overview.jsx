import React from 'react';
import { Link } from 'react-router-dom';
import { useLazyQuery, useQuery } from '@apollo/client';
import AdminLayout from '../../../components/Admin/AdminLayout';
import { GET_ADMIN_NETWORK_DIAGNOSTICS, GET_ADMIN_OVERVIEW, GET_AI_USAGE_SUMMARY } from '../../../graphql/admin';
import { adminDate } from '../../../utils/admin';
import '../Data/AdminData.css';

function NetworkDiagnostics() {
  const [load, { data, loading, error }] = useLazyQuery(GET_ADMIN_NETWORK_DIAGNOSTICS, { fetchPolicy: 'network-only' });
  const info = data?.getAdminNetworkDiagnostics;
  return <section className="admin-record-panel"><h2>İstemci IP teşhisi</h2>
    <p>Hız sınırları kullanıcıları IP adresiyle ayırır. Aşağıdaki adres kendi genel IP adresinle aynı değilse sunucu proxy ayarı düzeltilmelidir.</p>
    <button className="ui-text-link" onClick={() => load()} disabled={loading}>{loading ? 'Ölçülüyor...' : 'Bu isteği ölç'}</button>
    {error && <p className="ui-notice ui-notice--error" role="alert">{error.message}</p>}
    {info && <dl>
      <dt>Sunucunun gördüğü IP</dt><dd>{info.clientIp}</dd>
      <dt>Doğrudan bağlantı</dt><dd>{info.socketAddress}</dd>
      <dt>Proxy güven ayarı</dt><dd>{info.trustMode === 'HOPS' ? `${info.trustedHops} hop` : info.trustMode === 'CIDRS' ? 'CIDR listesi' : 'Kapalı'}</dd>
      <dt>X-Forwarded-For</dt><dd>{info.forwardedFor.length ? info.forwardedFor.join(', ') : 'Yok'}</dd>
      {info.candidates.length > 0 && <><dt>Hop sayısına göre IP</dt><dd><ul>{info.candidates.map(item => <li key={item.hops}>TRUSTED_PROXY_HOPS={item.hops} → {item.ip}</li>)}</ul></dd></>}
    </dl>}
  </section>;
}

const AI_FEATURE_LABELS = { READER_INSIGHTS: 'Okur analizi özetleri', MANUSCRIPT_REVIEW: 'Ön değerlendirme', MODERATION: 'İçerik denetimi' };
const usd = value => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'USD', maximumFractionDigits: value > 0 && value < 0.01 ? 4 : 2 }).format(value);

function AiUsage() {
  const { data, loading, error, refetch } = useQuery(GET_AI_USAGE_SUMMARY, { fetchPolicy: 'network-only' });
  const usage = data?.aiUsageSummary;
  return <section className="admin-record-panel"><h2>Yapay zekâ kullanımı</h2>
    {loading && <p role="status">Kullanım yükleniyor...</p>}
    {error && <p className="ui-notice ui-notice--error" role="alert">{error.message} <button className="ui-text-link" onClick={() => refetch()}>Tekrar dene</button></p>}
    {usage && <>
      <p>Bu ay {usd(usage.budgetUsd)} bütçenin {usd(usage.spentUsd)} kadarı harcandı. Kullanılan model: {usage.model}</p>
      {usage.pausedJobs > 0 && <p className="ui-notice ui-notice--error" role="status">Aylık bütçe dolduğu için {usage.pausedJobs} iş bekliyor. Ay başında veya bütçe yükseltilince devam eder.</p>}
      <ul>{usage.features.map(item => <li key={item.feature}>{AI_FEATURE_LABELS[item.feature] || item.feature}: {item.enabled ? 'açık' : 'kapalı'} · {item.requests} istek · {usd(item.costUsd)}</li>)}</ul>
      <p>{usage.waitingJobs} iş sırada, {usage.failedJobs} iş tamamlanamadı.</p>
    </>}
  </section>;
}

export default function AdminOverview() {
  const { data, loading, error, refetch } = useQuery(GET_ADMIN_OVERVIEW, { fetchPolicy: 'network-only' });
  const summary = data?.getAdminOverview;
  return <AdminLayout title="Yönetim Paneli">
    {loading && <p role="status">Yönetim özeti yükleniyor...</p>}
    {error && <p className="ui-notice ui-notice--error" role="alert">{error.message} <button className="ui-text-link" onClick={() => refetch()}>Tekrar dene</button></p>}
    {summary && <>
      <div className="admin-overview-cards">{summary.counts.map(item => <Link key={item.resource} className="admin-overview-card" to={`/admin/data/${item.resource}`}><span>{item.label}</span><strong>{item.total}</strong><small>{item.active} aktif / arşiv dışı kayıt</small></Link>)}</div>
      <section className="admin-record-panel"><h2>İnceleme bekleyenler</h2><p><Link className="ui-text-link" to="/admin/moderation">{summary.pendingModeration} içerik denetimi</Link></p><p><Link className="ui-text-link" to="/admin/print-funding">{summary.pendingPrintApplications} basım başvurusu</Link></p><p><Link className="ui-text-link" to="/admin/printed-books">{summary.pendingBooks} basılı kitap katalog isteği · {summary.pendingClaims} yazar hak talebi</Link></p><p><Link className="ui-text-link" to="/admin/session-access">{summary.pendingSessionAccess} oturum oluşturma izni başvurusu</Link></p></section>
      <section className="admin-record-panel"><h2>Başarılı ödemeler</h2>{summary.revenue.length ? summary.revenue.map(item => <p key={item.currency}>{new Intl.NumberFormat('tr-TR', { style: 'currency', currency: item.currency }).format(item.amount)} · {item.count} işlem</p>) : <p>Henüz başarılı ödeme yok.</p>}<Link className="ui-text-link" to="/admin/transactions">Finansal kayıtları incele</Link></section>
      <section className="admin-record-panel"><h2>Son yönetim işlemleri</h2>{summary.recent.length ? <ul>{summary.recent.map(item => <li key={item.id}><Link className="ui-text-link" to={`/admin/data/${item.values.resource}?record=${item.values.recordId}`}>{item.values.resource} · {item.values.action === 'CREATE' ? 'Oluşturuldu' : 'Güncellendi'}</Link> — {item.values.reason} <small>{adminDate(item.values.createdAt)}</small></li>)}</ul> : <p>Henüz kaydedilmiş yönetim işlemi yok.</p>}<Link className="ui-text-link" to="/admin/data/AdminAudit">İşlem geçmişinin tamamı</Link></section>
      <AiUsage />
      <NetworkDiagnostics />
    </>}
  </AdminLayout>;
}
