const rawClientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
const clientUrls = rawClientUrl
	.split(',')
	.map((u) => u.trim().replace(/\/+$/, ''))
	.filter(Boolean);

const isProduction = process.env.NODE_ENV === 'production';

const config = {
	env: process.env.NODE_ENV || 'development',
	port: parseInt(process.env.PORT || '4000', 10),
	host: process.env.HOST || (isProduction ? '0.0.0.0' : 'localhost'),
	clientUrl: clientUrls[0] || 'http://localhost:3000',
	clientUrls,
	logLevel: process.env.LOG_LEVEL || 'info',

	isDevelopment: process.env.NODE_ENV === 'development',
	isProduction,
	isTest: process.env.NODE_ENV === 'test',
} as const;

export default config;
