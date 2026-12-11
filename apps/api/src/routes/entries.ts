import { Router, type NextFunction, type Request, type Response } from 'express';
import {
	reverseLedgerEntrySchema,
	type ReverseLedgerEntryInput,
} from '@ka-book/shared';
import { requireOwner } from '@/middleware/auth';
import { shopWriteRateLimiter } from '@/middleware/rateLimit';
import { shopScope } from '@/middleware/shopScope';
import { validate } from '@/middleware/validate';
import { reverseOwnerLedgerEntry } from '@/services/ledger';

function attachIdempotencyKeyToBody(
	req: Request,
	_res: Response,
	next: NextFunction,
) {
	const headerKey = req.get('Idempotency-Key');
	if (
		headerKey &&
		req.body &&
		typeof req.body === 'object' &&
		!req.body.clientId
	) {
		req.body.clientId = headerKey;
	}
	next();
}

const router = Router();

router.use(requireOwner, shopScope);

router.post(
	'/:id/reverse',
	shopWriteRateLimiter,
	attachIdempotencyKeyToBody,
	validate({ body: reverseLedgerEntrySchema }),
	async (req, res) => {
		const input = req.validated?.body as ReverseLedgerEntryInput;
		const result = await reverseOwnerLedgerEntry({
			shopId: req.shopId!,
			entryId: String(req.params.id),
			actorId: req.owner!.id,
			input,
		});

		res.status(result.idempotentReplay ? 200 : 201).json({
			entry: result.entry,
			reversedEntryId: result.reversedEntryId,
			balancePesewas: result.balancePesewas,
		});
	},
);

export default router;
