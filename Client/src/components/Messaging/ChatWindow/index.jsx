import UserProfileLink from '../../UI/UserProfileLink';
import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import { Typography } from '../../UI/Typography';
import MessageBubble from '../MessageBubble';
import {
  useGetMessages,
  useSendMessage,
  useNewMessageSubscription,
  useMarkAsRead,
  useGetConversations,
} from '../../../hooks/useMessages';
import './ChatWindow.css';

const getOtherParticipant = (conversation, currentUserId) => {
  return conversation?.participants?.find((p) => p.id !== currentUserId) ?? null;
};

const getInitials = (user) => {
  if (!user) return '?';
  const name = user.fullName || user.username || '';
  return name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);
};

// The message box grows with the text up to about six lines, then scrolls.
const MAX_INPUT_HEIGHT = 160;

const ChatWindow = ({ conversationId, onBack }) => {
  const { user: currentUser } = useAuth();
  const currentUserId = currentUser?.id ?? currentUser?._id;

  const [inputValue, setInputValue]     = useState('');
  const [sendError, setSendError] = useState('');

  const messagesContainerRef = useRef(null);
  const inputRef             = useRef(null);
  const prevMessageCountRef  = useRef(0);
  const prevConversationId   = useRef(null);

  const { messages, loading, error, loadOlderMessages, hasMore } = useGetMessages(conversationId);
  const { sendMessage, sending } = useSendMessage();
  const markAsRead = useMarkAsRead();
  const { conversations } = useGetConversations();

  useNewMessageSubscription(conversationId);

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = 'auto';
    const height = Math.min(input.scrollHeight, MAX_INPUT_HEIGHT);
    if (height) input.style.height = `${height}px`;
    input.style.overflowY = input.scrollHeight > MAX_INPUT_HEIGHT ? 'auto' : 'hidden';
  }, [inputValue]);

  const conversation = conversations.find((c) => c.id === conversationId);
  const otherUser    = getOtherParticipant(conversation, currentUserId);

  // Okundu işaretle
  useEffect(() => {
    if (conversationId) markAsRead(conversationId);
  }, [conversationId]);

  // Scroll mantığı:
  // - Farklı bir konuşmaya geçilince → scroll yok (kullanıcı en üstten okusun)
  // - Aynı konuşmada yeni mesaj gelince → en alta scroll
  useEffect(() => {
    const currentCount = messages.length;
    const prevCount    = prevMessageCountRef.current;
    const isNewConversation = prevConversationId.current !== conversationId;

    if (!isNewConversation && currentCount > prevCount) {
      // Yeni mesaj geldi, en alta kaydır
      const container = messagesContainerRef.current;
      if (container) {
        container.scrollTop = container.scrollHeight;
      }
    }

    prevMessageCountRef.current  = currentCount;
    prevConversationId.current   = conversationId;
  }, [messages, conversationId]);

  // Betik's messages are long and one-way: open the newest one at its greeting, not at its end.
  const readOnly = conversation?.canReply === false;
  useEffect(() => {
    const container = messagesContainerRef.current;
    const newest = container?.lastElementChild;
    if (readOnly && newest) container.scrollTop += newest.getBoundingClientRect().top - container.getBoundingClientRect().top - 16;
  }, [readOnly, conversationId, loading]);

  // --- MESAJ GÖNDER ---
  const handleSend = async () => {
    const content = inputValue.trim();
    if (!content) return;
    setInputValue('');
    setSendError('');
    try {
      await sendMessage({ conversationId, content, type: 'TEXT' });
    } catch (err) {
      setSendError(err.message || 'Mesaj gönderilemedi.');
      setInputValue(content);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // --- YÜKLENİYOR ---
  if (loading && messages.length === 0) {
    return (
      <div className="chat-window">
        <div className="chat-header">
          <div className="chat-header-skeleton-avatar" />
          <div className="chat-header-skeleton-name" />
        </div>
        <div className="chat-messages">
          {[...Array(5)].map((_, i) => (
            <div
              key={i}
              className={`chat-bubble-skeleton${i % 2 === 0 ? ' chat-bubble-skeleton--in' : ' chat-bubble-skeleton--out'}`}
            />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="chat-window chat-window--error">
        <Typography variant="body" color="muted">Mesajlar yüklenemedi.</Typography>
      </div>
    );
  }

  return (
    <div className="chat-window">

      {/* HEADER */}
      <div className="chat-header">
        <button className="chat-back-btn" onClick={onBack} aria-label="Geri">
          ←
        </button>

        <UserProfileLink user={otherUser} className="chat-header-user">
          <div className="chat-header-avatar">
            {otherUser?.profilePicture ? (
              <img src={otherUser.profilePicture} alt={otherUser.fullName} />
            ) : (
              <span>{getInitials(otherUser)}</span>
            )}
          </div>
          <div>
            <Typography variant="caption" weight="medium">
              {otherUser?.fullName ?? otherUser?.username ?? 'Yükleniyor...'}
            </Typography>
            {otherUser?.username && (
              <Typography variant="caption" color="muted">
                @{otherUser.username}
              </Typography>
            )}
          </div>
        </UserProfileLink>
      </div>

      {/* MESAJLAR */}
      <div className="chat-messages" ref={messagesContainerRef}>

        {hasMore && (
          <div className="chat-load-more">
            <button onClick={loadOlderMessages} disabled={loading}>
              {loading ? 'Yükleniyor...' : 'Daha eski mesajlar'}
            </button>
          </div>
        )}

        {messages.length === 0 && !loading && (
          <div className="chat-no-messages">
            <Typography variant="caption" color="muted">
              {otherUser ? `${otherUser.fullName || otherUser.username} ile konuşmanız burada başlıyor. İlk mesajı sen yaz.` : 'Henüz mesaj yok. İlk mesajı sen yaz.'}
            </Typography>
          </div>
        )}

        {messages.map((message) => (
          <MessageBubble
            key={message.id}
            message={message}
            isOwn={message.sender?.id === currentUserId}
            conversationId={conversationId}
          />
        ))}
      </div>

      {readOnly ? (
        <p className="chat-no-reply">Bu hesap yalnızca mesaj gönderir. Bize <Link to="/contact" className="ui-text-link">İletişim</Link> sayfasından ulaşabilirsin.</p>
      ) : <>
        {sendError && <p role="alert">{sendError}</p>}
        {/* INPUT */}
        <div className="chat-input-area">
          <textarea
            ref={inputRef}
            className="chat-input"
            aria-label="Mesaj"
            placeholder="Mesaj yaz..."
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={1}
          />
          <button
            className="chat-send-btn"
            onClick={handleSend}
            disabled={!inputValue.trim() || sending}
            aria-label="Gönder"
          >
            ↑
          </button>
        </div>
      </>}

    </div>
  );
};

export default ChatWindow;