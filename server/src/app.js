import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import { errorHandler } from './middleware/util.js';
import auth from './routes/auth.js';
import admin, { superRouter } from './routes/admin.js';
import { app as clientApp, pub } from './routes/public.js';
import { handleUpdate } from './bot.js';
import { webhookPath, webhookSecret } from './telegram.js';

/** Express ilovasi (DB ulanishsiz): testlar va ishga tushirish uchun umumiy */
export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  // ?a[$ne]=x kabi so'rovlar Mongo operatoriga aylanmasligi uchun
  app.set('query parser', 'simple');
  app.disable('x-powered-by');
  app.use(compression());
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", 'https://telegram.org'], // Telegram WebApp SDK
          styleSrc: ["'self'", "'unsafe-inline'"],
          fontSrc: ["'self'", 'data:'],
          imgSrc: ["'self'", 'data:', 'https:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          // Mini App Telegram Web ichida iframe'da ochiladi
          frameAncestors: ["'self'", 'https://web.telegram.org', 'https://webk.telegram.org', 'https://webz.telegram.org'],
          formAction: ["'self'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      // X-Frame-Options faqat SAMEORIGIN/DENY biladi va Telegram Web iframe'ini to'sib qo'yishi mumkin; frame-ancestors yetarli
      xFrameOptions: false,
    })
  );
  app.use(express.json({ limit: '50kb' }));
  app.use(cookieParser());

  const limiter = (windowMin, max) =>
    rateLimit({ windowMs: windowMin * 60e3, max, standardHeaders: true, legacyHeaders: false, message: { error: "Juda ko'p so'rov, birozdan keyin urinib ko'ring" } });

  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  // Bot webhook'i maxfiy token sarlavhasi bilan himoyalangan
  app.post(webhookPath, (req, res) => {
    if (!config.telegramToken) return res.status(404).end();
    if (req.get('x-telegram-bot-api-secret-token') !== webhookSecret()) return res.status(403).end();
    res.status(200).end(); // Telegram'ga darhol javob, qayta ishlash orqa fonda
    handleUpdate(req.body).catch((e) => console.error('[bot] webhook:', e.message));
  });

  app.post(['/api/auth/otp/request'], limiter(15, 20));
  app.post(['/api/auth/otp/verify', '/api/auth/telegram/verify'], limiter(15, 60));
  app.post('/api/auth/telegram/start', limiter(15, 60));
  app.use('/api/auth', auth);
  app.use('/api/public', limiter(1, 300), pub);
  app.use('/api/app', limiter(1, 120), clientApp);
  app.use('/api/admin', admin);
  app.use('/api/super', superRouter);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Topilmadi' }));

  // Productionda React build'ini (Mini App + panel) shu server beradi: bitta manzil
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
  if (fs.existsSync(path.join(dist, 'index.html'))) {
    app.use(
      express.static(dist, {
        index: false,
        setHeaders: (res, file) => res.setHeader('Cache-Control', file.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'public, max-age=3600'),
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(dist, 'index.html'));
    });
  }
  app.use(errorHandler);
  return app;
}
