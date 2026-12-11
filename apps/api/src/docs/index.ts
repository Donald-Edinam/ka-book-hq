import { Router } from 'express';
import { apiReference } from '@scalar/express-api-reference';
import openApiSpec from '@/docs/openapi';

const docsRouter = Router();

docsRouter.get('/openapi.json', (_req, res) => {
	res.status(200).json(openApiSpec);
});

docsRouter.use(
	'/docs',
	(_req, res, next) => {
		// Relax Helmet's strict CSP only for the interactive Scalar UI page
		res.removeHeader('Content-Security-Policy');
		next();
	},
	apiReference({
		url: '/api/v1/openapi.json',
		theme: 'kepler',
		layout: 'modern',
		metaData: {
			title: 'Ka Book API Reference',
		},
	}),
);

export default docsRouter;
