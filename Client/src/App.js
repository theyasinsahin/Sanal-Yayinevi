import PublicContentRoute from './components/Route/PublicContentRoute';
import ScoreUpdates from './components/Score/ScoreUpdates';
import React, { lazy } from 'react';
import { GOOGLE_CLIENT_ID } from './config/integrations';
import PageBoundary from './components/Route/PageBoundary';
import {
  ApolloClient,
  InMemoryCache,
  ApolloProvider,
  createHttpLink,
  split,                        
} from "@apollo/client";
import { GraphQLWsLink } from "@apollo/client/link/subscriptions"; 
import { createClient } from "graphql-ws";                         
import { getMainDefinition } from "@apollo/client/utilities";      
import { createAuthLink } from './utils/authLink';
import { createPersonalInfoLink } from './utils/personalInfoLink';
import { createBrowserRouter, RouterProvider, Navigate, Outlet, useParams } from "react-router-dom";

import { AuthProvider, useAuth } from './context/AuthContext';
import { FiltersProvider } from "./context/FiltersContext";
import { ToastProvider } from './context/ToastContext';

import NavigationBar from "./components/Navigation/NavigationBar";
import ScrollToTop from './components/ScrollToTop';
import InstallPrompt from './components/InstallPrompt';
import PersonalFoxes from './components/PersonalFoxes';
import RegistrationPrompt from './components/Registration/RegistrationPrompt';
import PersonalInfoPrompt from './components/Moderation/PersonalInfoPrompt';
import { sessionToken } from './utils/authSession';

import LandingPage from "./pages/Landing";

import AdminRoute from './components/Route/AdminRoute';
import PublisherRoute from './components/Route/PublisherRoute';

import { GoogleOAuthProvider } from '@react-oauth/google';

import { ReadingPreferencesProvider } from './context/ReadingPreferencesContext';
import { ThemeProvider } from './context/ThemeContext';


import { API_URL, WS_URL } from './config/api';

const AuthorsPage = lazy(() => import('./pages/Community').then(module => ({ default: module.AuthorsPage })));
const AboutPage = lazy(() => import('./pages/Community').then(module => ({ default: module.AboutPage })));
const ContactPage = lazy(() => import('./pages/Community').then(module => ({ default: module.ContactPage })));
const LegalPage = lazy(() => import('./pages/Community').then(module => ({ default: module.LegalPage })));
const NewsletterPage = lazy(() => import('./pages/Community').then(module => ({ default: module.NewsletterPage })));
const PrintedBooksPage = lazy(() => import('./pages/PrintedBooks'));
const FeedPage = lazy(() => import('./pages/Feed'));
const BookDetailPage = lazy(() => import('./pages/BookDetail'));
const BookReader = lazy(() => import('./pages/BookReader'));
const CreateBookPage = lazy(() => import('./pages/CreateBookPage'));
const BookDashboard = lazy(() => import('./pages/BookDashboard'));
const UserProfilePage = lazy(() => import('./pages/UserProfilePage'));
const LoginPage = lazy(() => import('./pages/Auth/Login'));
const RegisterPage = lazy(() => import('./pages/Auth/Register'));
const GoogleCallback = lazy(() => import('./pages/Auth/GoogleCallback'));
const PublisherPortal = lazy(() => import('./pages/PublisherPortal'));
const ForgotPasswordPage = lazy(() => import('./pages/Auth/ForgotPassword'));
const ResetPasswordPage = lazy(() => import('./pages/Auth/ResetPassword'));
const QuotesPage = lazy(() => import('./pages/QuotesPage'));
const QuoteDetail = lazy(() => import('./pages/QuoteDetail'));
const BookQuotesPage = lazy(() => import('./pages/BookQuotesPage'));
const LeaderboardPage = lazy(() => import('./pages/LeaderboardPage'));
const MessagesPage = lazy(() => import('./pages/MessagesPage'));
const SessionsPage = lazy(() => import('./pages/SessionsPage'));
const SessionDetail = lazy(() => import('./pages/SessionDetail'));
const NotebookPage = lazy(() => import('./pages/Notebook'));
const WeeklyReportPage = lazy(() => import('./pages/WeeklyReport'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const AdminDashboard = lazy(() => import('./pages/Admin/Dashboard'));
const AdminUsers = lazy(() => import('./pages/Admin/Users'));
const AdminBooks = lazy(() => import('./pages/Admin/Books'));
const AdminPrintedBooks = lazy(() => import('./pages/Admin/PrintedBooks'));
const AdminData = lazy(() => import('./pages/Admin/Data'));
const AdminModeration = lazy(() => import('./pages/Admin/Moderation'));
const ModerationDecisions = lazy(() => import('./pages/ModerationDecisions'));
const PackagesPage = lazy(() => import('./pages/Packages'));
const PackagePreview = lazy(() => import('./pages/Packages/Preview'));
const PackageCheckout = lazy(() => import('./pages/Packages/Checkout'));
const SubscriptionResult = lazy(() => import('./pages/Packages/Result'));
const AdminPublishers = lazy(() => import('./pages/Admin/Publishers'));
const YearInReviewPage = lazy(() => import('./pages/YearInReview'));
const RoadmapPage = lazy(() => import('./pages/Roadmap'));
const AdminRoadmap = lazy(() => import('./pages/Admin/Roadmap'));
const AdminSuccessFees = lazy(() => import('./pages/Admin/SuccessFees'));
const BeforeSigningPage = lazy(() => import('./pages/Community/BeforeSigning'));
const AdminSubscriptions = lazy(() => import('./pages/Admin/Subscriptions'));
const AdminSessionAccess = lazy(() => import('./pages/Admin/SessionAccess'));

// --- APOLLO SETUP ---

const httpLink = createHttpLink({
  uri: API_URL,
});

// WebSocket link — sadece subscription operasyonları buradan geçer
const wsClient = createClient({
    url: WS_URL,
    connectionParams: () => ({
      authorization: sessionToken()
        ? `Bearer ${sessionToken()}`
        : "",
    }),
    shouldRetry: () => !!sessionToken(),
    retryAttempts: 5,
  });
const wsLink = new GraphQLWsLink(wsClient);
const reconnectSubscriptions = () => wsClient.terminate();

// Subscription → wsLink, diğerleri → mevcut HTTP zinciri
const splitLink = split(
  ({ query }) => {
    const definition = getMainDefinition(query);
    return (
      definition.kind === "OperationDefinition" &&
      definition.operation === "subscription"
    );
  },
  wsLink,
  httpLink
);

const client = new ApolloClient({
  link: createAuthLink().concat(createPersonalInfoLink()).concat(splitLink),
  cache: new InMemoryCache({ typePolicies: { AdminRecord: { keyFields: false } } }),
});

// --- LAYOUT ---
const Layout = ({ children }) => (
  <div className="App">
    <NavigationBar />
    {children}
  </div>
);

// --- PROTECTED ROUTE ---
const ProtectedRoute = ({ children }) => {
  const { user, loading } = useAuth();
  if (loading) return <div>Yükleniyor...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
};

// --- KÖK LAYOUT (createBrowserRouter için) ---
// createBrowserRouter (<Routes>/<BrowserRouter> değil, "data router"
// API'si) kullanıldığında, tüm route'larda ortak çalışan bir şey
// (burada: her route değişiminde sayfayı en üste kaydırmak) istiyorsak
// bunu tek tek her sayfaya eklemek yerine, TÜM route'ları saran bir
// "kök route" tanımlayıp içine <ScrollToTop /> + <Outlet /> koyuyoruz.
// <Outlet />, o an eşleşen alt route'un element'ini (LandingPage,
// FeedPage, vb.) aynen eskisi gibi render eder — hiçbir sayfanın kendi
// davranışı değişmiyor, sadece hepsi artık ortak bu sarmalayıcının
// içinden geçiyor.
const RootLayout = () => (
  <>
    <RegistrationPrompt />
    <PersonalInfoPrompt />
    <ScrollToTop />
    <ScoreUpdates reconnect={reconnectSubscriptions} />
    <PageBoundary><Outlet /></PageBoundary>
    <PersonalFoxes />
    {/* Mobilde "Ana ekrana ekle" banner'ı — tüm sayfalarda tek yerden */}
    <InstallPrompt />
  </>
);

const BookRedirect = () => <Navigate to={`/book-detail/${encodeURIComponent(useParams().bookId)}`} replace />;

// --- ROUTER ---
const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      { path: "/", element: <LandingPage /> },
      { path: "/feed", element: <FeedPage /> },
      { path: "/authors", element: <AuthorsPage /> },
      { path: "/printed-books", element: <PrintedBooksPage /> },
      { path: "/about", element: <AboutPage /> },
      { path: "/contact", element: <ContactPage /> },
      { path: "/imza-oncesi", element: <BeforeSigningPage /> },
      { path: "/terms", element: <LegalPage kind="terms" /> },
      { path: "/privacy", element: <LegalPage kind="privacy" /> },
      { path: "/newsletter", element: <NewsletterPage /> },
      { path: "/yazar/:username", element: <PublicContentRoute type="PROFILE"><UserProfilePage /></PublicContentRoute> },
      { path: "/kitap/:slug", element: <PublicContentRoute type="BOOK"><BookDetailPage /></PublicContentRoute> },
      { path: "/kitap/:slug/oku", element: <Layout><PublicContentRoute type="BOOK" reader><BookReader /></PublicContentRoute></Layout> },
      { path: "/kitap/:slug/bolum/:chapterSlug", element: <Layout><PublicContentRoute type="BOOK" reader><BookReader /></PublicContentRoute></Layout> },
      { path: "/oturum/:slug", element: <PublicContentRoute type="SESSION"><SessionDetail /></PublicContentRoute> },
      { path: "/book-detail/:id", element: <PublicContentRoute type="BOOK" legacy><BookDetailPage /></PublicContentRoute> },
      { path: "/book-reader/:bookId", element: <Layout><PublicContentRoute type="BOOK" legacy reader><BookReader /></PublicContentRoute></Layout> },

      { path: "/create-book",
        element: <ProtectedRoute><CreateBookPage /></ProtectedRoute>
      },
      { path: "/dashboard/:bookId",
        element: <ProtectedRoute><BookDashboard /></ProtectedRoute>
      },
      { path: '/denetim-kararlari', element: <ProtectedRoute><ModerationDecisions /></ProtectedRoute> },
      { path: '/defterim', element: <ProtectedRoute><NotebookPage /></ProtectedRoute> },
      { path: '/karne', element: <ProtectedRoute><WeeklyReportPage /></ProtectedRoute> },
      { path: '/karne/:week', element: <ProtectedRoute><WeeklyReportPage /></ProtectedRoute> },
      { path: '/yilin', element: <ProtectedRoute><YearInReviewPage /></ProtectedRoute> },
      { path: '/yilin/:year', element: <ProtectedRoute><YearInReviewPage /></ProtectedRoute> },
      { path: '/yol-haritasi', element: <RoadmapPage /> },
      { path: '/paketler', element: <PackagesPage /> },
      { path: '/paketler/test', element: <PackagePreview /> },
      { path: '/paketler/odeme', element: <ProtectedRoute><PackageCheckout /></ProtectedRoute> },
      { path: '/abonelik/sonuc', element: <SubscriptionResult /> },
      { path: '/publisher', element: <PublisherRoute><PublisherPortal /></PublisherRoute> },
      { path: "/profile",
        element: <ProtectedRoute><UserProfilePage /></ProtectedRoute>
      },

      { path: "/user/:userId", element: <PublicContentRoute type="PROFILE" legacy><UserProfilePage /></PublicContentRoute> },
      { path: "/login", element: <LoginPage /> },
      { path: "/register", element: <RegisterPage /> },
      // Google'ın redirect akışında (ux_mode="redirect") backend
      // /auth/google/callback doğrulamayı bitirince tarayıcıyı buraya
      // ?token=...&user=... ile yönlendirir.
      { path: "/auth/callback", element: <GoogleCallback /> },
      { path: "/sifremi-unuttum", element: <ForgotPasswordPage /> },
      { path: "/forgot-password", element: <Navigate to="/sifremi-unuttum" replace /> },
      { path: "/reset-password/:token", element: <ResetPasswordPage /> },
      // Addresses of the removed print funding pages that were shared outside still open the book.
      { path: "/donate/:bookId", element: <BookRedirect /> },
      { path: "/print/:bookId", element: <BookRedirect /> },
      { path: "/quotes", element: <QuotesPage /> },
      { path: '/quotes/:quoteId', element: <QuoteDetail /> },
      { path: '/quotes/book/:bookId', element: <BookQuotesPage /> },
      { path: "/leaderboard", element: <LeaderboardPage /> },

      // Messages — ProtectedRoute ile sar, giriş yapılmamışsa login'e yönlendir
      { path: "/messages",
        element: <ProtectedRoute><MessagesPage /></ProtectedRoute>
      },
      { path: "/messages/:conversationId",
        element: <ProtectedRoute><MessagesPage /></ProtectedRoute>
      },

      { path: "/odalar", element: <SessionsPage /> },
      { path: "/sessions", element: <Navigate to="/odalar" replace /> },
      { path: "/sessions/:sessionId", element: <PublicContentRoute type="SESSION" legacy><SessionDetail /></PublicContentRoute> },

      { path: "/admin",
        element: <AdminRoute><AdminDashboard /></AdminRoute>
      },
      { path: '/admin/genres', element: <AdminRoute><AdminData resource="Genre" /></AdminRoute> },
      { path: '/admin/data', element: <AdminRoute><AdminData /></AdminRoute> },
      { path: '/admin/data/:resource', element: <AdminRoute><AdminData /></AdminRoute> },
      { path: '/admin/schemas', element: <AdminRoute><AdminData schema /></AdminRoute> },
      { path: "/admin/users",
        element: <AdminRoute><AdminUsers /></AdminRoute>
      },
      { path: "/admin/books",
        element: <AdminRoute><AdminBooks /></AdminRoute>
      },
      { path: '/admin/printed-books', element: <AdminRoute><AdminPrintedBooks /></AdminRoute> },
      { path: '/admin/moderation', element: <AdminRoute><AdminModeration /></AdminRoute> },
      { path: '/admin/subscriptions', element: <AdminRoute><AdminSubscriptions /></AdminRoute> },
      { path: '/admin/publishers', element: <AdminRoute><AdminPublishers /></AdminRoute> },
      { path: '/admin/roadmap', element: <AdminRoute><AdminRoadmap /></AdminRoute> },
      { path: '/admin/success-fees', element: <AdminRoute><AdminSuccessFees /></AdminRoute> },
      { path: '/admin/session-access', element: <AdminRoute><AdminSessionAccess /></AdminRoute> },
      { path: "*", element: <NotFoundPage /> }
    ]
  }
]);

function OptionalGoogleProvider({ children }) {
  return GOOGLE_CLIENT_ID
    ? <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>{children}</GoogleOAuthProvider>
    : <>{children}</>;
}

function App() {
  return (
    <ThemeProvider>
    <OptionalGoogleProvider>
      <ApolloProvider client={client}>
        <AuthProvider>
          <ReadingPreferencesProvider>
            <ToastProvider>
              <FiltersProvider>
                <RouterProvider router={router} future={{ v7_startTransition: true }} />
              </FiltersProvider>
            </ToastProvider>
          </ReadingPreferencesProvider>
        </AuthProvider>
      </ApolloProvider>
    </OptionalGoogleProvider>
    </ThemeProvider>
  );
}

export default App;
