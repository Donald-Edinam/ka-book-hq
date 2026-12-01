import { Router } from 'express';
import { authRateLimiter } from '@/middleware/rateLimit';

const router = Router();

router.use(authRateLimiter);

router.post('/login', (_req, res) => {
	res.status(501).json({ message: 'Auth login not implemented yet' });
});

router.post('/register', (_req, res) => {
	res.status(501).json({ message: 'Auth register not implemented yet' });
});

export default router;
