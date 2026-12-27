import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { MenuBookOutlined } from '@mui/icons-material';
import { PRINT_INTEREST, SET_PRINT_INTEREST } from '../../../graphql/publishing';
import { useAuth } from '../../../context/AuthContext';
import { useRegistration, useRestoredRegistration } from '../../../hooks/useRegistration';
import '../BookFollowButton/BookFollowButton.css';

/** "Basılsa alırım": interest without any obligation. Only finished, published books have it. */
export default function PrintInterestButton({ bookId, own = false }) {
  const { user } = useAuth();
  const requestRegistration = useRegistration();
  const restored = useRestoredRegistration('interest', { bookId });
  const button = useRef(null);
  useEffect(() => { if (restored) button.current?.focus(); }, [restored]);
  const { data } = useQuery(PRINT_INTEREST, { variables: { bookId }, skip: !bookId });
  const [save, { loading }] = useMutation(SET_PRINT_INTEREST);
  const [failure, setFailure] = useState('');
  const interest = data?.getBookById?.printInterest;
  if (!interest) return null;
  const toggle = async () => {
    if (!user) { requestRegistration({ action: 'interest', bookId }); return; }
    setFailure('');
    try { await save({ variables: { bookId, interested: !interest.mine } }); } catch (error) { setFailure(error.message); }
  };
  const count = interest.count.toLocaleString('tr-TR');
  return <div className="detail-follow-row print-interest">
    {!own && <button ref={button} type="button" className={`book-follow-btn book-follow-btn--prominent${interest.mine ? ' following' : ''}`} aria-pressed={interest.mine} disabled={loading} onClick={toggle}>
      <MenuBookOutlined fontSize="small" aria-hidden="true" /><span>Basılsa alırım</span></button>}
    <span className="detail-follow-hint">{interest.count > 0 ? `${count} kişi basılsa alırım dedi. ` : ''}{own
      ? 'Bu bir ilgi göstergesidir, satış ya da ön sipariş değildir.' : 'Ön sipariş değildir, seni hiçbir şeye bağlamaz. İstediğin zaman geri alabilirsin.'}</span>
    {failure && <span role="alert" className="detail-follow-hint">{failure}</span>}
  </div>;
}
