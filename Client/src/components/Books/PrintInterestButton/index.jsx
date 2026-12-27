import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { AutoStoriesOutlined, Check } from '@mui/icons-material';
import { PRINT_INTEREST, SET_PRINT_INTEREST } from '../../../graphql/publishing';
import { useAuth } from '../../../context/AuthContext';
import { useRegistration, useRestoredRegistration } from '../../../hooks/useRegistration';
import './PrintInterestButton.css';

/**
 * "Basılsa alırım": interest without any obligation. Only finished, published books have it.
 * Renders a button and its note side by side in the row of the main action ("Kitabı Oku").
 */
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
  return <>
    {!own && <button ref={button} type="button" className={`btn btn-large print-interest-btn${interest.mine ? ' is-active' : ''}`} aria-pressed={interest.mine} aria-describedby="print-interest-note" disabled={loading} onClick={toggle}>
      {interest.mine ? <Check aria-hidden="true" /> : <AutoStoriesOutlined aria-hidden="true" />}Basılsa alırım</button>}
    <p id="print-interest-note" className="print-interest-note">
      {interest.count > 0 && <strong>{count} kişi basılsa alırım dedi. </strong>}
      {own ? 'Bu bir ilgi göstergesidir, satış ya da ön sipariş değildir.' : 'Ön sipariş değildir, istediğin zaman geri alabilirsin.'}</p>
    {failure && <p role="alert" className="print-interest-note print-interest-note--error">{failure}</p>}
  </>;
}
