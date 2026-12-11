import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';

import config from '@/config/environment';
import morganMiddleware from '@/middleware/morgan';
import { apiRateLimiter } from '@/middleware/rateLimit';
import { errorHandler, notFoundHandler } from '@/middleware/errors';
import docsRouter from '@/docs';
import router from '@/routes';

const app: Express = express();

// Trust reverse proxy headers (Koyeb / Cloudflare) for accurate rate limiting & IPs
app.set('trust proxy', 1);

// Logging
app.use(morganMiddleware);

// Security & Performance
app.use(helmet());
app.use(compression());
app.use(
	cors({
		origin: config.clientUrl,
		credentials: true,
	}),
);

// Webhooks require exact raw request body bytes for provider HMAC verification
app.use('/api/v1/webhooks', express.raw({ type: '*/*', limit: '100kb' }));

// Body & Cookie Parsing for all other routes
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
app.use(cookieParser());

// Global API rate limit
app.use(apiRateLimiter);

// Interactive Scalar OpenAPI Docs (enabled in dev/test, or opt-in via ENABLE_API_DOCS=true)
if (!config.isProduction || process.env.ENABLE_API_DOCS === 'true') {
	app.use('/api/v1', docsRouter);
}

// Routes
app.use('/api/v1', router);

// Error Handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
