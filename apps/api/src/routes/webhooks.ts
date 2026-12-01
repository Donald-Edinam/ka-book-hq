import { Router } from 'express';

const router = Router();

router.post('/payments', (_req, res) => {
	res.status(501).json({ message: 'Payment webhook handler not implemented yet' });
});

router.post('/sms', (_req, res) => {
	res.status(501).json({ message: 'SMS webhook handler not implemented yet' });
});

export default router;
