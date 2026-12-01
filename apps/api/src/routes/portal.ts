import { Router } from 'express';

const router = Router();

router.get('/:token', (req, res) => {
	res.status(501).json({
		message: 'Customer portal view not implemented yet',
		token: req.params.token,
	});
});

export default router;
