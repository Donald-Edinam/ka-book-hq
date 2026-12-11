import morgan from 'morgan';
import logger from '@/utils/logger';

export function redactPortalUrl(rawUrl: string): string {
	return rawUrl.replace(/(\/portal\/)([^/?#]+)/g, '$1[REDACTED]');
}

morgan.token('safe-url', (req) => {
	const reqWithOriginal = req as { originalUrl?: string; url?: string };
	return redactPortalUrl(reqWithOriginal.originalUrl ?? reqWithOriginal.url ?? '');
});

const morganMiddleware = morgan(
	':method :safe-url :status :res[content-length] - :response-time ms',
	{
		stream: {
			write: (message: string) => logger.info(message.trim()),
		},
	},
);

export default morganMiddleware;
