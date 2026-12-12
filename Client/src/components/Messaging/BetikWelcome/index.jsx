import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import '../MessageBubble/MessageBubble.css';
import './BetikWelcome.css';

/**
 * Instead of an empty inbox, a first message from Betik that says what messages are for and how to
 * start a conversation. It is shown in the page only; nothing is stored or sent.
 */
export default function BetikWelcome({ hasConversations = false }) {
  const { user } = useAuth();
  const firstName = (user?.fullName || '').trim().split(/\s+/)[0];
  return <section className="betik-welcome" aria-label="Betik'ten mesaj">
    <div className="bubble-row bubble-row--other">
      <div className="bubble-avatar betik-welcome-avatar" aria-hidden="true">B</div>
      <div className="bubble-wrapper">
        <div className="bubble bubble--other">
          <p className="betik-welcome-sender">Betik</p>
          {hasConversations
            ? <p className="bubble-text">Listeden bir konuşma seç ya da arama kutusuna bir okurun veya yazarın adını yazıp yeni bir konuşma başlat.</p>
            : <>
              <p className="bubble-text">Merhaba{firstName ? ` ${firstName}` : ''}, mesaj kutuna hoş geldin! Burada okurlar ve yazarlarla birebir yazışabilirsin.</p>
              <p className="bubble-text">Yeni bir konuşma için arama kutusuna birinin adını yaz ya da bir profilde <strong>Mesaj Gönder</strong>'e bas. Beğendiğin kitapları ve alıntıları paylaş düğmesiyle buraya da gönderebilirsin.</p>
              <p className="bubble-text">Kimlere yazabileceğini <Link to="/profile?sekme=settings" className="ui-text-link">profil ayarlarından</Link> belirleyebilirsin.</p>
            </>}
        </div>
      </div>
    </div>
  </section>;
}
