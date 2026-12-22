import dotenv from 'dotenv';
import app from './app';
import config from '@/config/environment';
import { startWorkerLoop, stopWorkerLoop } from '@/jobs/worker';
import { assertSandboxPaymentCredentials } from '@/payments/adapter';
import logger from '@/utils/logger';
import { initSentry } from '@/utils/sentry';

dotenv.config();

// Fail fast if live real-money payment credentials are ever configured
assertSandboxPaymentCredentials();

// Initialize optional Sentry telemetry (no-op in local/offline dev when SENTRY_DSN is unset)
initSentry();

// Start server (bind explicitly to config.host — 0.0.0.0 in production for Render/Koyeb)
const server = app.listen(config.port, config.host, () => {
	logger.info(`Server running at http://${config.host}:${config.port}`);
	if (!config.isProduction || process.env.ENABLE_API_DOCS === 'true') {
		logger.info(
			`API docs (Scalar) at http://${config.host}:${config.port}/api/v1/docs`,
		);
	}
	if (process.env.ENABLE_IN_PROCESS_WORKER !== 'false') {
		startWorkerLoop();
	}
});

// Graceful shutdown
const shutdown = (signal: string) => {
	logger.info(`${signal} received. Shutting down gracefully...`);
	stopWorkerLoop();
	server.close(() => {
		logger.info('Server closed.');
		process.exit(0);
	});
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
