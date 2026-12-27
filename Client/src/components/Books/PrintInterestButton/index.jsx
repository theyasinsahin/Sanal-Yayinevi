import React, { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery } from '@apollo/client';
import { PRINT_INTEREST, SET_PRINT_INTEREST } from '../../../graphql/publishing';
import { useAuth } from '../../../context/AuthContext';
import { useRegistration, useRestoredRegistration } from '../../../hooks/useRegistration';
import './PrintInterestButton.css';

/**
 * "Bu kitabın basılmasını istiyorum": interest without any obligation. Only finished, published books have it.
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
  return <section className="print-interest" aria-labelledby="print-interest-title">
    <h2 id="print-interest-title">Bu kitabın basılmasını istiyorum</h2>
    <p id="print-interest-note">
      {interest.count > 0 && <><strong>{count} okur</strong> basılı kitabı görmek istiyor. </>}
      Bu ücretsiz ilgi bildirimi ödeme veya teslimat hakkı oluşturmaz.</p>
    {!own && <button ref={button} type="button" className={`btn btn-medium ${interest.mine ? 'btn-outline' : 'btn-primary'}`} aria-describedby="print-interest-note" disabled={loading} onClick={toggle}>
      {interest.mine ? 'Basım ilgimi geri çek' : 'Basılmasını istiyorum'}</button>}
    {failure && <p role="alert" className="print-interest__error">{failure}</p>}
  </section>;
}
