import './src/config/environment.js';
// Temel Kütüphaneler
import http from 'http';
import mongoose from 'mongoose';
import express from 'express';
import cors from 'cors';
import { expressMiddleware } from '@as-integrations/express4';
import { ApolloServer } from '@apollo/server';
import { ApolloServerPluginDrainHttpServer } from '@apollo/server/plugin/drainHttpServer';
import { WebSocketServer } from 'ws';
import { useServer } from 'graphql-ws/use/ws';
import { pubsub } from './src/config/pubsub.js';
import { configureHttpSecurity, allowedOrigins as getAllowedOrigins, requestShield, httpError, websocketAddress } from './src/security/httpSecurity.js';
import { graphqlSecurityPlugin, queryBudgetRule } from './src/security/graphqlSecurity.js';
import { websocketOptions } from './src/security/websocketSecurity.js';
import SecurityRateBucket from './src/models/securityRateBucket.js';

// Bizim Oluşturduğumuz Modüller
import connectDB from './src/config/db.js';
import schema from './src/graphql/schema.js';
import models from './src/models/index.js';
import { ensureBetikAccount } from './src/services/betikAccountService.js';
import { authenticateUser } from './src/utils/auth.js';
import formatError from './src/utils/formatError.js';
import googleAuthRoutes from './src/routes/googleAuthRoutes.js';
import socialShareRoutes from './src/routes/socialShareRoutes.js';
import { compressResponses, operationTiming } from './src/config/httpPerformance.js';
import { createLoaders } from './src/graphql/loaders.js';
import chapterMusicRoutes from './src/routes/chapterMusicRoutes.js';
import { startAiWorker } from './src/services/ai/jobs.js';
import './src/services/moderation/classifier.js';
import './src/services/insights/commentSummaries.js';
import './src/services/manuscript/reviewJob.js';
import { startScheduler } from './src/services/scheduler.js';
import './src/services/subscriptionJobs.js';
import './src/services/authorJobs.js';
import './src/services/offerJobs.js';
import './src/services/sessionJobs.js';
import bookExportRoutes from './src/routes/bookExportRoutes.js';
import './src/services/readerJobs.js';
import notebookRoutes from './src/routes/notebookRoutes.js';
import reportRoutes from './src/routes/reportRoutes.js';
import subscriptionRoutes, { subscriptionWebhook } from './src/routes/subscriptionRoutes.js';
import { startKeepAlive, KEEP_ALIVE_PATH } from './src/services/keepAlive.js';
import { validateServerEnvironment, startupFailure, requireDatabaseTransactions } from './src/config/startup.js';

// 2. PubSub instance — tüm uygulama bu tek instance'ı kullanır
// Dosya seviyesinde export ediyoruz ki servis ve resolver'lar import edebilsin
export { pubsub };

// 3. Sunucuyu Başlatma Fonksiyonu
const startServer = async () => {
  let httpServer, wsServer, serverCleanup, server, stopAiWorker, stopScheduler, stopKeepAlive;
  try {
    const { port: PORT } = validateServerEnvironment();
    const app = express();
    configureHttpSecurity(app);
    const revision = process.env.RENDER_GIT_COMMIT;
    if (/^[a-f0-9]{40}$/.test(revision || '')) {
      app.use((_req, res, next) => { res.setHeader('X-App-Revision', revision); next(); });
    }
    // Liveness for keep-alive pings, uptime monitors and Render health checks.
    // Registered before the rate shield and DB-backed middleware so it stays
    // cheap and never consumes a visitor's request budget.
    app.get(KEEP_ALIVE_PATH, (_req, res) => res.json({ status: 'ok' }));
    app.use(requestShield());
    app.use(compressResponses());

    await connectDB();
    await requireDatabaseTransactions(mongoose.connection);
    await SecurityRateBucket.createIndexes();
    await models.Notification.createIndexes();

    // A name clash must not keep the site down; sign-ups keep their welcome pending meanwhile.
    await ensureBetikAccount().catch(() => console.error('BETIK_ACCOUNT_UNAVAILABLE'));

    // CORS: geliştirme web istemcisi, CLIENT_URL ve CORS_ALLOWED_ORIGINS.
    // Flutter mobil uygulaması Origin başlığı göndermez.
    const allowedOrigins = getAllowedOrigins();

    app.use(cors({
      origin: (origin, callback) => callback(null, !origin || allowedOrigins.has(origin)),
      credentials: true,
      maxAge: 600,
      exposedHeaders: ['Server-Timing'],
    }));

    // Music uploads are read as raw bytes, so they come before JSON parsing.
    app.use('/api/chapters', chapterMusicRoutes);
    // Payment notifications are signed, so they are checked on their own, small body.
    app.post('/api/subscriptions/webhook', subscriptionWebhook);
    app.use(express.json({ limit: '2mb', inflate: false }));
    app.use(express.urlencoded({ extended: false, limit: '16kb', parameterLimit: 20, inflate: false }));
    app.use('/share', socialShareRoutes);
    app.use('/api/subscriptions', subscriptionRoutes);
    app.use('/api/exports', bookExportRoutes);
    app.use('/api/notebook', notebookRoutes);
    app.use('/api/reports', reportRoutes);
    // GraphQL answers on every other path, so an unknown REST address must stop here.
    app.use('/api', (_req, res) => res.status(404).json({ error: 'NOT_FOUND' }));

    // Google Identity Services'ın ux_mode="redirect" modunda POST ettiği
    // credential'ı karşılayan endpoint. Bu, tarayıcının gerçek bir sayfa
    // navigasyonu yaptığı bir form-POST'tur; window.postMessage kullanmaz,
    // bu yüzden Cross-Origin-Opener-Policy'den etkilenmez.
    app.use('/auth/google', googleAuthRoutes);

    // NOT: Burada daha önce bulunan
    //   app.use((req, res, next) => {
    //     res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    //     next();
    //   });
    // satırı kaldırıldı. Bu header'ın API sunucusuna eklenmesinin COOP/postMessage
    // sorununa hiçbir etkisi yoktu — asıl gereken yer, popup'ı açan FRONTEND
    // sayfasıydı. Artık login/register redirect akışına geçtiği için (yukarıdaki
    // /auth/google/callback), popup + postMessage'a hiç ihtiyaç kalmadı ve bu
    // header de gereksizleşti. Eğer ileride başka bir yerde popup tabanlı bir
    // Google akışı kullanmaya devam edersen, header'ı frontend'i sunan sunucuya
    // (dev server veya prod hosting) eklemen gerekir — API sunucusuna değil.

    // 4. HTTP sunucusunu oluştur
    httpServer = http.createServer(app);

    // 5. WebSocket sunucusu — HTTP sunucusuyla aynı port, /graphql path'i
    wsServer = new WebSocketServer({
      server: httpServer,
      path: '/graphql',
      maxPayload: 65536,
      perMessageDeflate: false,
      verifyClient: info => {
        info.req.ip = websocketAddress(app, info.req);
        return (!info.origin || allowedOrigins.has(info.origin)) && [...wsServer.clients].filter(client => client.betikIp === info.req.ip).length < 20;
      },
    });
    wsServer.on('connection', (socket, req) => { socket.betikIp = req.ip || req.socket.remoteAddress; });

    // 6. graphql-ws'i schema'ya bağla
    // useServer'ın döndürdüğü serverCleanup, Apollo kapanırken WS'i de temiz kapatır
    serverCleanup = useServer(
      websocketOptions(schema, models),
      wsServer
    );

    // 7. Apollo Server — WebSocket kapatma plugin'i eklendi
    server = new ApolloServer({
      schema,
      cache: 'bounded',
      introspection: process.env.NODE_ENV !== 'production',
      csrfPrevention: true,
      allowBatchedHttpRequests: false,
      includeStacktraceInErrorResponses: false,
      hideSchemaDetailsFromClientErrors: process.env.NODE_ENV === 'production',
      parseOptions: { maxTokens: 10000 },
      validationRules: [queryBudgetRule],
      plugins: [
        graphqlSecurityPlugin,
        operationTiming,
        ApolloServerPluginDrainHttpServer({ httpServer }),
        // Apollo kapanırken WebSocket sunucusunu da temiz kapat
        {
          async serverWillStart() {
            return {
              async drainServer() {
                await serverCleanup.dispose();
              },
            };
          },
        },
      ],
      formatError,
    });

    await server.start();

    // 8. Apollo HTTP middleware — mevcut context yapın korundu
    app.use(
      '/',
      expressMiddleware(server, {
        context: async ({ req }) => {
          const authHeader = req.headers.authorization;
          let user = null;

          if (authHeader && authHeader.startsWith('Bearer ')) {
            user = await authenticateUser(req, models.User);
          }

          return { ...models, user, req, currentUserId: user?._id ?? null, pubsub, loaders: createLoaders() };
        },
      })
    );
    app.use(httpError);
    httpServer.requestTimeout = 30000;
    httpServer.headersTimeout = 15000;
    httpServer.keepAliveTimeout = 5000;
    httpServer.maxRequestsPerSocket = 1000;

    await new Promise((resolve, reject) => {
      httpServer.once('error', reject);
      httpServer.listen({ port: PORT }, () => {
        httpServer.removeListener('error', reject);
        resolve();
      });
    });
    stopAiWorker = startAiWorker();
    stopScheduler = startScheduler();
    stopKeepAlive = startKeepAlive();
    console.log(`🚀 Server hazır: http://localhost:${PORT}`);
    console.log(`🔌 WebSocket hazır: ws://localhost:${PORT}/graphql`);

  } catch (e) {
    const failure = startupFailure(e);
    console.error(`Server başlatılamadı [${failure.code}].\n${failure.message}`);
    stopAiWorker?.();
    stopScheduler?.();
    stopKeepAlive?.();
    // A failed index build, Apollo startup or listen must release DB/WS handles.
    // Apollo's drain plugin disposes WebSockets too. Disposing twice can hang
    // startup failure cleanup (notably an occupied port with a real replica set).
    if (server) await server.stop().catch(() => {});
    else await serverCleanup?.dispose().catch(() => {});
    httpServer?.closeAllConnections();
    if (httpServer?.listening) await new Promise(resolve => httpServer.close(resolve));
    await mongoose.disconnect().catch(() => {});
    process.exitCode = 1;
  }
};

startServer();
