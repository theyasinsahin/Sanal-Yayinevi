import React from 'react';
import { Link } from 'react-router-dom';
import { LockOutlined } from '@mui/icons-material';
import { ENTITLEMENT_LABELS, PACKAGE_NAMES, plansFor } from '../../utils/packages';
import './Packages.css';

/** Shown where a right is missing: what it is, which packages have it and where they are. */
export default function EntitlementCard({ entitlement, plans = plansFor(entitlement), title, children }) {
  const names = plans.map(plan => PACKAGE_NAMES[plan]).filter(Boolean);
  return <aside className="entitlement-card" aria-label="Paket gerekiyor">
    <i className="reader-icon" aria-hidden="true"><LockOutlined fontSize="small" /></i>
    <h3>{title || ENTITLEMENT_LABELS[entitlement] || 'Bu özellik bir pakette'}</h3>
    {children}
    {names.length > 0 && <p>Bu özellik {names.join(' ve ')} {names.length > 1 ? 'paketlerinde' : 'paketinde'} var.</p>}
    <Link className="btn btn-primary btn-medium" to="/paketler">Paketlere bak</Link>
  </aside>;
}
