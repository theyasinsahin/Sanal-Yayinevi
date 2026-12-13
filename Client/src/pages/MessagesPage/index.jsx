import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

import { MainLayout } from '../../components/Layout/MainLayout';
import { Container } from '../../components/UI/Container';
import ConversationList from '../../components/Messaging/ConversationList';
import ChatWindow from '../../components/Messaging/ChatWindow';
import BetikWelcome from '../../components/Messaging/BetikWelcome';
import { useGetConversations } from '../../hooks/useMessages';

import './MessagesPage.css';

const MessagesPage = () => {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const [mobileView, setMobileView] = useState('list'); // 'list' | 'chat'
  const { conversations, loading: conversationsLoading } = useGetConversations();

  // conversationId URL'de varsa chat view'a geç (mobil)
  useEffect(() => {
    if (conversationId) setMobileView('chat');
    else setMobileView('list');
  }, [conversationId]);

  const handleSelectConversation = (id) => {
    navigate(`/messages/${id}`);
  };

  const handleBack = () => {
    navigate('/messages');
  };

  return (
    <MainLayout>
      <div className="messages-page-wrapper">
        <Container maxWidth="6xl">
          <div className="messages-layout">

            {/* SOL — Konuşma listesi */}
            <aside className={`messages-sidebar${mobileView === 'chat' ? ' messages-sidebar--hidden' : ''}`}>
              <ConversationList
                activeConversationId={conversationId}
                onSelect={handleSelectConversation}
              />
            </aside>

            {/* SAĞ — Chat penceresi */}
            <main className={`messages-main${mobileView === 'list' && !conversationId ? ' messages-main--empty' : ''}`}>
              {conversationId ? (
                <ChatWindow
                  conversationId={conversationId}
                  onBack={handleBack}
                />
              ) : (
                !conversationsLoading && <BetikWelcome hasConversations={conversations.length > 0} />
              )}
            </main>

          </div>
        </Container>
      </div>
    </MainLayout>
  );
};

export default MessagesPage;