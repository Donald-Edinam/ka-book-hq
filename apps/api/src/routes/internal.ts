import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { ERROR_CODES } from '@ka-book/shared';
import { runWorkerTick } from '@/jobs/worker';
import ApiError from '@/utils/ApiError';

function getWorkerSecret(): string {
	const configured = process.env.WORKER_SECRET?.trim();
	if (configured) return configured;
	if (process.env.NODE_ENV === 'production') {
		throw new ApiError(
			503,
			ERROR_CODES.INTERNAL_ERROR,
			'WORKER_SECRET is not configured.',
		);
	}
	return 'ka-book-dev-worker-secret';
}

const router = Router();

router.post('/worker-tick', async (req, res) => {
	const provided = req.get('x-worker-secret')?.trim();
	const expected = getWorkerSecret();

	if (!provided) {
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Missing x-worker-secret header.',
		);
	}

	const providedBuf = Buffer.from(provided, 'utf8');
	const expectedBuf = Buffer.from(expected, 'utf8');
	if (
		providedBuf.length !== expectedBuf.length ||
		!timingSafeEqual(providedBuf, expectedBuf)
	) {
		throw new ApiError(
			401,
			ERROR_CODES.UNAUTHORIZED,
			'Invalid worker secret.',
		);
	}

	const result = await runWorkerTick();
	res.status(200).json({ ok: true, ...result });
});

export default router;
