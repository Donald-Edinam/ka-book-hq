import { ERROR_CODES } from '@ka-book/shared';

const errorRef = { $ref: '#/components/schemas/ApiErrorResponse' };
const ownerSecurity = [{ sessionCookie: [] }];

function jsonContent(schema: Record<string, unknown>, example?: unknown) {
	return {
		'application/json': {
			schema,
			...(example !== undefined ? { example } : {}),
		},
	};
}

function errorResponse(description: string) {
	return {
		description,
		content: jsonContent(errorRef),
	};
}

export const openApiSpec = {
	openapi: '3.1.0',
	info: {
		title: 'Ka Book API',
		version: '0.1.0',
		description: [
			'Express.js JSON REST API for **Ka Book** — offline-first shop credit ledger (PWA) and customer portal for Ghanaian shops.',
			'',
			'### Conventions',
			'- **Money:** All monetary amounts are **integer pesewas** (`GH₵ 1.00 = 100`). Formatting happens only in the UI.',
			'- **Append-only ledger:** Entries are never updated or deleted. Corrections use `REVERSAL` entries.',
			'- **Idempotency:** Ledger writes accept `clientId` (UUID) in the body or `Idempotency-Key` header.',
			'- **Errors:** Every error returns `{ "error": { "code": "STABLE_CODE", "message": "Plain English" } }`.',
			'- **Phone numbers:** Ghanaian numbers (`024...` or `+23324...`) are normalized to E.164 (`+233XXXXXXXXX`).',
			'',
			'*Currently documents all endpoints implemented through Milestone M34 (System, Auth & Session, Shop & Settings, Customers, Ledger, Dashboard & Notifications, Offline Sync, Products, Credit Orders, Reminders & SMS, and Webhooks/Worker).*',
		].join('\n'),
	},
	servers: [
		{ url: '/api/v1', description: 'Current server (/api/v1)' },
		{ url: 'http://localhost:4000/api/v1', description: 'Local development' },
	],
	tags: [
		{ name: 'System', description: 'Health and uptime checks' },
		{
			name: 'Auth & Session',
			description: 'Phone OTP sign-in, Argon2id 4-digit PIN, and 30-day sliding HttpOnly sessions',
		},
		{
			name: 'Shop & Settings',
			description: 'Shop profile, credit terms, MoMo payout number, CSV export, and account closure',
		},
		{
			name: 'Customers',
			description: 'Overdue-first customer book, contact import, archiving, portal links, and Ghana Act 843 erasure',
		},
		{
			name: 'Ledger',
			description: 'Append-only CREDIT, PAYMENT_CASH, and REVERSAL entries with idempotency, audit trail, and transactional SMS outbox',
		},
		{
			name: 'Dashboard & Notifications',
			description: 'Owner book aggregates (owed total, overdue, due soon, paid this week in GMT) and notification bell',
		},
		{
			name: 'Offline Sync',
			description: 'Batch offline outbox push (max 50 mutations) and monotonic server-cursor pull',
		},
		{
			name: 'Products',
			description: 'Shop product catalogue (no stock tracking) and Cloudflare R2 signed photo uploads',
		},
		{
			name: 'Payments',
			description: 'MoMo payment history, signed webhook settlement, and stale-payment reconciliation',
		},
		{
			name: 'Customer Portal',
			description: 'Token-gated customer balance view (zero phone exposure) and 15-minute last-4-digit action pass for MoMo & credit orders',
		},
		{
			name: 'Admin Auth & MFA',
			description: 'Staff sign-in (@kabook.app), mandatory TOTP/WebAuthn/backup-code MFA, 12h non-sliding kb_admin sessions, and invite acceptance',
		},
		{
			name: 'Admin Team & Audit',
			description: 'Staff role management, 48h @kabook.app invites, session revocation on disable, and append-only audit log',
		},
		{
			name: 'Admin Operations',
			description: 'Platform overview, shop pause/flag/sign-out, reason-logged customer lookup, phone reveal, and read-only transactions',
		},
		{
			name: 'Admin Payments, SMS & Settings',
			description: 'Gateway payment recheck/settle, SMS monitoring/retry, masked provider settings, data exports, and Act 843 privacy requests',
		},
		{
			name: 'Orders',
			description: 'Customer credit orders review, transactional accept-to-ledger, and decline flows',
		},
		{
			name: 'Reminders & SMS',
			description: 'Payment reminders (24h cooldown, 20:00–07:00 GMT quiet hours), bulk preview/send, SMS delivery history, and failed-message retries',
		},
		{
			name: 'Webhooks & Worker',
			description: 'Signed provider webhooks (raw body HMAC verification) and background worker cron tick',
		},
	],
	components: {
		securitySchemes: {
			sessionCookie: {
				type: 'apiKey',
				in: 'cookie',
				name: 'kabook_session',
				description:
					'HttpOnly 30-day sliding session cookie set by POST /auth/verify or POST /auth/pin/reset. Protected routes also enforce a 15-minute PIN unlock window.',
			},
		},
		parameters: {
			customerId: {
				name: 'id',
				in: 'path',
				required: true,
				schema: { type: 'string' },
				description: 'Customer ID (scoped strictly to the authenticated shop)',
			},
			entryId: {
				name: 'id',
				in: 'path',
				required: true,
				schema: { type: 'string' },
				description: 'Ledger entry ID (scoped strictly to the authenticated shop)',
			},
			productId: {
				name: 'id',
				in: 'path',
				required: true,
				schema: { type: 'string' },
				description: 'Product ID (scoped strictly to the authenticated shop)',
			},
			orderId: {
				name: 'id',
				in: 'path',
				required: true,
				schema: { type: 'string' },
				description: 'Order ID (scoped strictly to the authenticated shop)',
			},
			smsId: {
				name: 'id',
				in: 'path',
				required: true,
				schema: { type: 'string' },
				description: 'SMS message ID (scoped strictly to the authenticated shop)',
			},
			idempotencyKey: {
				name: 'Idempotency-Key',
				in: 'header',
				required: false,
				schema: { type: 'string', format: 'uuid' },
				description: 'Optional UUID fallback for body.clientId to guarantee idempotent retries',
			},
		},
		schemas: {
			ErrorCode: {
				type: 'string',
				enum: Object.values(ERROR_CODES),
			},
			ApiErrorResponse: {
				type: 'object',
				required: ['error'],
				properties: {
					error: {
						type: 'object',
						required: ['code', 'message'],
						properties: {
							code: { $ref: '#/components/schemas/ErrorCode' },
							message: { type: 'string' },
						},
					},
				},
				example: {
					error: {
						code: 'VALIDATION_ERROR',
						message: 'phone: Enter a valid Ghana phone number',
					},
				},
			},
			Language: { type: 'string', enum: ['en', 'tw'] },
			MomoNetwork: { type: 'string', enum: ['MTN', 'TELECEL', 'AT'] },
			CustomerStatus: {
				type: 'string',
				enum: ['overdue', 'due_soon', 'current', 'paid'],
			},
			LedgerEntryType: {
				type: 'string',
				enum: ['CREDIT', 'PAYMENT_CASH', 'PAYMENT_MOMO', 'REVERSAL'],
			},
			Shop: {
				type: 'object',
				properties: {
					id: { type: 'string' },
					name: { type: 'string', example: "Auntie Ama's Provision Shop" },
					area: { type: ['string', 'null'], example: 'Madina' },
					kind: { type: ['string', 'null'], example: 'Provision Shop' },
					momoNumber: { type: ['string', 'null'], example: '+233241234567' },
					momoNetwork: {
						oneOf: [{ $ref: '#/components/schemas/MomoNetwork' }, { type: 'null' }],
					},
					language: { $ref: '#/components/schemas/Language' },
					voiceGuide: { type: 'boolean' },
					creditTermsDays: { type: 'integer', minimum: 1, maximum: 365, example: 30 },
					dailySmsCap: { type: 'integer', example: 100 },
					createdAt: { type: 'string', format: 'date-time' },
					updatedAt: { type: 'string', format: 'date-time' },
				},
			},
			CustomerSummary: {
				type: 'object',
				properties: {
					id: { type: 'string' },
					shopId: { type: 'string' },
					name: { type: 'string', example: 'Kofi Boateng' },
					phone: { type: 'string', example: '+233245551212' },
					creditLimit: { type: ['integer', 'null'], example: 50000 },
					balancePesewas: { type: 'integer', example: 12500 },
					oldestUnpaidAt: { type: ['string', 'null'], format: 'date-time' },
					status: { $ref: '#/components/schemas/CustomerStatus' },
					creditLeftPesewas: { type: ['integer', 'null'], example: 37500 },
					lastReminderAt: { type: ['string', 'null'], format: 'date-time' },
					archivedAt: { type: ['string', 'null'], format: 'date-time' },
					createdAt: { type: 'string', format: 'date-time' },
					updatedAt: { type: 'string', format: 'date-time' },
				},
			},
			LedgerItem: {
				type: 'object',
				required: ['name', 'quantity'],
				properties: {
					name: { type: 'string', example: 'Perfumed Rice (5kg)' },
					quantity: { type: 'integer', minimum: 1, maximum: 999, example: 1 },
					unitPricePesewas: { type: 'integer', minimum: 0, example: 11500 },
				},
			},
			LedgerEntry: {
				type: 'object',
				properties: {
					id: { type: 'string' },
					shopId: { type: 'string' },
					customerId: { type: 'string' },
					type: { $ref: '#/components/schemas/LedgerEntryType' },
					amount: {
						type: 'integer',
						description: 'Signed integer pesewas (+ CREDIT, - PAYMENT, opposite REVERSAL)',
						example: 12500,
					},
					note: { type: ['string', 'null'], example: 'Weekly provisions' },
					items: {
						type: ['array', 'null'],
						items: { $ref: '#/components/schemas/LedgerItem' },
					},
					clientId: { type: 'string', format: 'uuid' },
					source: { type: 'string', enum: ['OWNER', 'ORDER', 'MOMO_WEBHOOK', 'SYNC', 'REVERSAL'] },
					createdBy: { type: ['string', 'null'] },
					reversesId: { type: ['string', 'null'] },
					reversedBy: {
						type: ['object', 'null'],
						properties: {
							id: { type: 'string' },
							createdAt: { type: 'string', format: 'date-time' },
						},
					},
					createdAt: { type: 'string', format: 'date-time' },
				},
			},
			DashboardSummary: {
				type: 'object',
				properties: {
					totalOwedPesewas: { type: 'integer', example: 48500 },
					overdueCount: { type: 'integer', example: 2 },
					overdueTotalPesewas: { type: 'integer', example: 32000 },
					dueSoonCount: { type: 'integer', example: 1 },
					dueSoonTotalPesewas: { type: 'integer', example: 16500 },
					paidThisWeekPesewas: { type: 'integer', example: 15000 },
					activeCustomerCount: { type: 'integer', example: 12 },
					overdueCustomers: {
						type: 'array',
						items: { $ref: '#/components/schemas/CustomerSummary' },
					},
					weekStartAt: { type: 'string', format: 'date-time' },
					asOf: { type: 'string', format: 'date-time' },
				},
			},
			NotificationItem: {
				type: 'object',
				properties: {
					id: { type: 'string', example: 'order:ord_1' },
					type: { type: 'string', enum: ['NEW_ORDER', 'MOMO_PAYMENT', 'FAILED_SMS'] },
					title: { type: 'string', example: 'New order from Kofi Mechanic' },
					body: { type: 'string' },
					customerId: { type: ['string', 'null'] },
					customerName: { type: ['string', 'null'] },
					targetId: { type: 'string' },
					amountPesewas: { type: ['integer', 'null'], example: 5000 },
					createdAt: { type: 'string', format: 'date-time' },
					read: { type: 'boolean', example: false },
				},
			},
			Product: {
				type: 'object',
				properties: {
					id: { type: 'string', example: 'prod_1' },
					shopId: { type: 'string', example: 'shop_1' },
					name: { type: 'string', example: 'Perfumed Rice (5kg)' },
					category: { type: 'string', example: 'Grains & Staples' },
					pricePesewas: { type: 'integer', example: 12500 },
					photoUrl: { type: ['string', 'null'], example: 'https://media.kabook.app/shops/shop_1/products/abc.jpg' },
					active: { type: 'boolean', example: true },
					createdAt: { type: 'string', format: 'date-time' },
					updatedAt: { type: 'string', format: 'date-time' },
				},
			},
			OrderLineSnapshot: {
				type: 'object',
				properties: {
					productId: { type: 'string' },
					name: { type: 'string', example: 'Perfumed Rice (5kg)' },
					unitPricePesewas: { type: 'integer', example: 12500 },
					quantity: { type: 'integer', example: 2 },
					lineTotalPesewas: { type: 'integer', example: 25000 },
				},
			},
			Order: {
				type: 'object',
				properties: {
					id: { type: 'string', example: 'ord_1' },
					shopId: { type: 'string', example: 'shop_1' },
					customerId: { type: 'string', example: 'cust_1' },
					status: { type: 'string', enum: ['NEW', 'ACCEPTED', 'DECLINED'] },
					lines: {
						type: 'array',
						items: { $ref: '#/components/schemas/OrderLineSnapshot' },
					},
					totalPesewas: { type: 'integer', example: 25000 },
					declineReason: { type: ['string', 'null'] },
					decidedAt: { type: ['string', 'null'], format: 'date-time' },
					ledgerEntryId: { type: ['string', 'null'] },
					createdAt: { type: 'string', format: 'date-time' },
					updatedAt: { type: 'string', format: 'date-time' },
				},
			},
		},
	},
	paths: {
		'/health': {
			get: {
				tags: ['System'],
				summary: 'API & database uptime check',
				responses: {
					'200': {
						description: 'API and PostgreSQL are healthy',
						content: jsonContent(
							{
								type: 'object',
								properties: {
									status: { type: 'string', example: 'OK' },
									db: { type: 'string', example: 'connected' },
									timestamp: { type: 'string', format: 'date-time' },
								},
							},
						),
					},
					'503': {
						description: 'Database unreachable',
						content: jsonContent({
							type: 'object',
							properties: {
								status: { type: 'string', example: 'DEGRADED' },
								db: { type: 'string', example: 'disconnected' },
								timestamp: { type: 'string', format: 'date-time' },
							},
						}),
					},
				},
			},
		},

		/* -------------------- Auth & Session -------------------- */
		'/auth/otp': {
			post: {
				tags: ['Auth & Session'],
				summary: 'Send 6-digit sign-in OTP via SMS',
				description: 'Rate-limited to 5 requests/phone/hour and 20 requests/IP/hour. Invalidates prior active codes.',
				requestBody: {
					required: true,
					content: jsonContent(
						{
							type: 'object',
							required: ['phone'],
							properties: { phone: { type: 'string', example: '024 123 4567' } },
						},
					),
				},
				responses: {
					'200': {
						description: 'OTP enqueued',
						content: jsonContent({
							type: 'object',
							properties: {
								sent: { type: 'boolean', example: true },
								channel: { type: 'string', example: 'sms' },
								expiresInSeconds: { type: 'integer', example: 600 },
							},
						}),
					},
					'400': errorResponse('Invalid phone number'),
					'429': errorResponse('Phone or IP rate limit exceeded'),
				},
			},
		},
		'/auth/otp/call': {
			post: {
				tags: ['Auth & Session'],
				summary: 'Send 6-digit sign-in OTP via voice call ("Call me instead")',
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['phone'],
						properties: { phone: { type: 'string', example: '024 123 4567' } },
					}),
				},
				responses: {
					'200': {
						description: 'Voice OTP requested',
						content: jsonContent({
							type: 'object',
							properties: {
								sent: { type: 'boolean', example: true },
								channel: { type: 'string', example: 'call' },
								expiresInSeconds: { type: 'integer', example: 600 },
							},
						}),
					},
					'400': errorResponse('Invalid phone number'),
					'429': errorResponse('Rate limit exceeded'),
				},
			},
		},
		'/auth/verify': {
			post: {
				tags: ['Auth & Session'],
				summary: 'Verify 6-digit OTP and start a 30-day HttpOnly session',
				description: 'Provisions a new Shop + Owner on first sign-up; reuses existing Owner otherwise. 5 wrong guesses permanently invalidate the OTP.',
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['phone', 'code'],
						properties: {
							phone: { type: 'string', example: '024 123 4567' },
							code: { type: 'string', pattern: '^\\d{6}$', example: '123456' },
						},
					}),
				},
				responses: {
					'200': {
						description: 'Authenticated; sets kabook_session cookie',
						content: jsonContent({
							type: 'object',
							properties: {
								isNewOwner: { type: 'boolean' },
								needsPinSetup: { type: 'boolean' },
								owner: {
									type: 'object',
									properties: {
										id: { type: 'string' },
										phone: { type: 'string' },
										shopId: { type: 'string' },
									},
								},
								shop: {
									type: 'object',
									properties: {
										id: { type: 'string' },
										name: { type: 'string' },
										language: { $ref: '#/components/schemas/Language' },
										voiceGuide: { type: 'boolean' },
									},
								},
							},
						}),
					},
					'400': errorResponse('Invalid or expired OTP'),
					'429': errorResponse('OTP attempts exhausted'),
				},
			},
		},
		'/auth/pin': {
			post: {
				tags: ['Auth & Session'],
				summary: 'Set initial 4-digit PIN (Argon2id)',
				security: ownerSecurity,
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['pin'],
						properties: { pin: { type: 'string', pattern: '^\\d{4}$', example: '1357' } },
					}),
				},
				responses: {
					'200': {
						description: 'PIN configured',
						content: jsonContent({
							type: 'object',
							properties: { pinSet: { type: 'boolean', example: true } },
						}),
					},
					'401': errorResponse('Missing or expired session'),
					'409': errorResponse('PIN already configured (use /auth/pin/reset)'),
				},
			},
		},
		'/auth/pin/unlock': {
			post: {
				tags: ['Auth & Session'],
				summary: 'Unlock a sleeping session with the 4-digit PIN',
				description: '5 wrong tries lock PIN unlock for 15 minutes (429 PIN_LOCKED); 10 wrong tries revoke all sessions and clear the cookie.',
				security: ownerSecurity,
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['pin'],
						properties: { pin: { type: 'string', pattern: '^\\d{4}$', example: '1357' } },
					}),
				},
				responses: {
					'200': {
						description: 'Session unlocked for 15 minutes',
						content: jsonContent({
							type: 'object',
							properties: { unlocked: { type: 'boolean', example: true } },
						}),
					},
					'401': errorResponse('Incorrect PIN or sessions revoked after 10 wrong tries'),
					'429': errorResponse('PIN locked for 15 minutes'),
				},
			},
		},
		'/auth/pin/reset': {
			post: {
				tags: ['Auth & Session'],
				summary: 'Reset forgotten PIN using a fresh SMS OTP',
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['phone', 'code', 'newPin'],
						properties: {
							phone: { type: 'string', example: '024 123 4567' },
							code: { type: 'string', pattern: '^\\d{6}$', example: '654321' },
							newPin: { type: 'string', pattern: '^\\d{4}$', example: '2468' },
						},
					}),
				},
				responses: {
					'200': {
						description: 'PIN reset; old sessions revoked and fresh cookie issued',
						content: jsonContent({
							type: 'object',
							properties: { pinReset: { type: 'boolean', example: true } },
						}),
					},
					'400': errorResponse('Invalid or expired OTP'),
					'404': errorResponse('Account not found'),
				},
			},
		},
		'/auth/me': {
			get: {
				tags: ['Auth & Session'],
				summary: 'Get current owner, shop summary, PIN unlock state, and plan flags',
				security: ownerSecurity,
				responses: {
					'200': {
						description: 'Current owner session state',
						content: jsonContent({
							type: 'object',
							properties: {
								owner: {
									type: 'object',
									properties: {
										id: { type: 'string' },
										phone: { type: 'string' },
										shopId: { type: 'string' },
										hasPin: { type: 'boolean' },
										pinUnlocked: { type: 'boolean' },
									},
								},
								shop: { $ref: '#/components/schemas/Shop' },
								plan: {
									type: 'object',
									properties: {
										tier: { type: 'string', example: 'free' },
										multiStaff: { type: 'boolean', example: false },
										livePayments: { type: 'boolean', example: false },
									},
								},
							},
						}),
					},
					'401': errorResponse('Not signed in'),
				},
			},
		},
		'/auth/logout': {
			post: {
				tags: ['Auth & Session'],
				summary: 'End current device session',
				security: ownerSecurity,
				responses: {
					'200': {
						description: 'Logged out and cookie cleared',
						content: jsonContent({
							type: 'object',
							properties: { loggedOut: { type: 'boolean', example: true } },
						}),
					},
					'401': errorResponse('Not signed in'),
				},
			},
		},
		'/auth/logout-all': {
			post: {
				tags: ['Auth & Session'],
				summary: 'Revoke all active sessions on all devices',
				security: ownerSecurity,
				responses: {
					'200': {
						description: 'All sessions revoked',
						content: jsonContent({
							type: 'object',
							properties: {
								loggedOutAll: { type: 'boolean', example: true },
								revokedCount: { type: 'integer', example: 2 },
							},
						}),
					},
					'401': errorResponse('Not signed in'),
				},
			},
		},

		/* -------------------- Shop & Settings -------------------- */
		'/shop': {
			get: {
				tags: ['Shop & Settings'],
				summary: 'Get authenticated shop profile and settings',
				security: ownerSecurity,
				responses: {
					'200': {
						description: 'Shop profile',
						content: jsonContent({
							type: 'object',
							properties: { shop: { $ref: '#/components/schemas/Shop' } },
						}),
					},
					'401': errorResponse('Unauthorized or PIN_REQUIRED'),
				},
			},
			patch: {
				tags: ['Shop & Settings'],
				summary: 'Update shop profile, language, voice guide, or credit terms',
				security: ownerSecurity,
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						properties: {
							name: { type: 'string', example: "Auntie Ama's Provision Shop" },
							area: { type: ['string', 'null'], example: 'Madina' },
							kind: { type: ['string', 'null'], example: 'Provision Shop' },
							language: { $ref: '#/components/schemas/Language' },
							voiceGuide: { type: 'boolean' },
							creditTermsDays: { type: 'integer', minimum: 1, maximum: 365, example: 30 },
						},
					}),
				},
				responses: {
					'200': {
						description: 'Updated shop profile',
						content: jsonContent({
							type: 'object',
							properties: { shop: { $ref: '#/components/schemas/Shop' } },
						}),
					},
					'400': errorResponse('Validation error'),
					'401': errorResponse('Unauthorized or PIN_REQUIRED'),
				},
			},
			delete: {
				tags: ['Shop & Settings'],
				summary: 'Close shop account (requires a fresh SMS OTP)',
				security: ownerSecurity,
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['code'],
						properties: { code: { type: 'string', pattern: '^\\d{6}$', example: '123456' } },
					}),
				},
				responses: {
					'200': {
						description: 'Shop soft-closed and all sessions revoked',
						content: jsonContent({
							type: 'object',
							properties: { closed: { type: 'boolean', example: true } },
						}),
					},
					'400': errorResponse('Invalid or expired OTP'),
					'401': errorResponse('Unauthorized or PIN_REQUIRED'),
				},
			},
		},
		'/shop/momo': {
			put: {
				tags: ['Shop & Settings'],
				summary: 'Set shop Mobile Money number and network',
				security: ownerSecurity,
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['momoNumber', 'momoNetwork'],
						properties: {
							momoNumber: { type: 'string', example: '024 987 6543' },
							momoNetwork: { $ref: '#/components/schemas/MomoNetwork' },
						},
					}),
				},
				responses: {
					'200': {
						description: 'Updated shop MoMo details',
						content: jsonContent({
							type: 'object',
							properties: { shop: { $ref: '#/components/schemas/Shop' } },
						}),
					},
					'400': errorResponse('Validation error'),
				},
			},
		},
		'/shop/momo/name-check': {
			post: {
				tags: ['Shop & Settings'],
				summary: 'Resolve account name for MoMo number ("Is this you?")',
				security: ownerSecurity,
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['momoNumber', 'momoNetwork'],
						properties: {
							momoNumber: { type: 'string', example: '055 111 2233' },
							momoNetwork: { $ref: '#/components/schemas/MomoNetwork' },
						},
					}),
				},
				responses: {
					'200': {
						description: 'Resolved MoMo account details',
						content: jsonContent({
							type: 'object',
							properties: {
								verified: { type: 'boolean', example: true },
								accountName: { type: ['string', 'null'], example: 'Ka Book Merchant (MTN 2233)' },
								momoNumber: { type: 'string', example: '+233551112233' },
								momoNetwork: { $ref: '#/components/schemas/MomoNetwork' },
								source: { type: 'string', enum: ['mock', 'sandbox'] },
							},
						}),
					},
				},
			},
		},
		'/shop/export': {
			get: {
				tags: ['Shop & Settings'],
				summary: 'Download entire shop ledger book as CSV',
				description: 'RFC 4180 CSV with formula-injection neutralization (=, +, -, @) scoped strictly to the authenticated shop.',
				security: ownerSecurity,
				responses: {
					'200': {
						description: 'CSV export file',
						content: {
							'text/csv': {
								schema: { type: 'string' },
							},
						},
					},
					'401': errorResponse('Unauthorized or PIN_REQUIRED'),
				},
			},
		},

		/* -------------------- Customers -------------------- */
		'/customers': {
			get: {
				tags: ['Customers'],
				summary: 'List shop customers sorted overdue-first with live balances',
				security: ownerSecurity,
				parameters: [
					{
						name: 'status',
						in: 'query',
						schema: { type: 'string', enum: ['overdue', 'due_soon', 'paid'] },
					},
					{ name: 'q', in: 'query', schema: { type: 'string' }, description: 'Search by name or phone' },
					{ name: 'cursor', in: 'query', schema: { type: 'string' } },
					{ name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 } },
					{ name: 'includeArchived', in: 'query', schema: { type: 'boolean' } },
				],
				responses: {
					'200': {
						description: 'Overdue-first customer list',
						content: jsonContent({
							type: 'object',
							properties: {
								customers: {
									type: 'array',
									items: { $ref: '#/components/schemas/CustomerSummary' },
								},
								nextCursor: { type: ['string', 'null'] },
							},
						}),
					},
					'401': errorResponse('Unauthorized or PIN_REQUIRED'),
				},
			},
			post: {
				tags: ['Customers'],
				summary: 'Add one customer to the shop book',
				security: ownerSecurity,
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['name', 'phone'],
						properties: {
							name: { type: 'string', example: 'Kofi Mechanic' },
							phone: { type: 'string', example: '024 555 1212' },
							creditLimit: { type: ['integer', 'null'], example: 30000 },
						},
					}),
				},
				responses: {
					'201': {
						description: 'Customer created with hashed portal link token',
						content: jsonContent({
							type: 'object',
							properties: { customer: { $ref: '#/components/schemas/CustomerSummary' } },
						}),
					},
					'409': errorResponse('Duplicate phone number in this shop (DUPLICATE_PHONE)'),
				},
			},
		},
		'/customers/import': {
			post: {
				tags: ['Customers'],
				summary: 'Bulk import contacts during onboarding',
				security: ownerSecurity,
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['customers'],
						properties: {
							customers: {
								type: 'array',
								minItems: 1,
								maxItems: 200,
								items: {
									type: 'object',
									required: ['name', 'phone'],
									properties: {
										name: { type: 'string' },
										phone: { type: 'string' },
										creditLimit: { type: ['integer', 'null'] },
									},
								},
							},
						},
					}),
				},
				responses: {
					'201': {
						description: 'Contacts imported with duplicate report',
						content: jsonContent({
							type: 'object',
							properties: {
								created: {
									type: 'array',
									items: { $ref: '#/components/schemas/CustomerSummary' },
								},
								skippedDuplicates: {
									type: 'array',
									items: {
										type: 'object',
										properties: {
											name: { type: 'string' },
											phone: { type: 'string' },
										},
									},
								},
							},
						}),
					},
				},
			},
		},
		'/customers/{id}': {
			get: {
				tags: ['Customers'],
				summary: 'Get single customer detail with balance, aging, and credit left',
				security: ownerSecurity,
				parameters: [{ $ref: '#/components/parameters/customerId' }],
				responses: {
					'200': {
						description: 'Customer detail',
						content: jsonContent({
							type: 'object',
							properties: { customer: { $ref: '#/components/schemas/CustomerSummary' } },
						}),
					},
					'404': errorResponse('Customer not found in this shop'),
				},
			},
			patch: {
				tags: ['Customers'],
				summary: 'Edit customer name, phone, or credit limit',
				security: ownerSecurity,
				parameters: [{ $ref: '#/components/parameters/customerId' }],
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						properties: {
							name: { type: 'string' },
							phone: { type: 'string' },
							creditLimit: { type: ['integer', 'null'] },
						},
					}),
				},
				responses: {
					'200': {
						description: 'Customer updated',
						content: jsonContent({
							type: 'object',
							properties: { customer: { $ref: '#/components/schemas/CustomerSummary' } },
						}),
					},
					'404': errorResponse('Customer not found'),
					'409': errorResponse('Duplicate phone (DUPLICATE_PHONE)'),
				},
			},
		},
		'/customers/{id}/archive': {
			post: {
				tags: ['Customers'],
				summary: 'Archive customer from active lists',
				description: 'Rejects customers with balance > 0 (`409 CUSTOMER_HAS_BALANCE`) unless `confirmWithBalance: true`.',
				security: ownerSecurity,
				parameters: [{ $ref: '#/components/parameters/customerId' }],
				requestBody: {
					required: false,
					content: jsonContent({
						type: 'object',
						properties: { confirmWithBalance: { type: 'boolean', example: false } },
					}),
				},
				responses: {
					'200': {
						description: 'Customer archived',
						content: jsonContent({
							type: 'object',
							properties: { customer: { $ref: '#/components/schemas/CustomerSummary' } },
						}),
					},
					'409': errorResponse('Customer still has unpaid balance (CUSTOMER_HAS_BALANCE)'),
				},
			},
		},
		'/customers/{id}/restore': {
			post: {
				tags: ['Customers'],
				summary: 'Restore an archived customer',
				security: ownerSecurity,
				parameters: [{ $ref: '#/components/parameters/customerId' }],
				responses: {
					'200': {
						description: 'Customer restored',
						content: jsonContent({
							type: 'object',
							properties: { customer: { $ref: '#/components/schemas/CustomerSummary' } },
						}),
					},
					'409': errorResponse('Cannot restore an anonymised customer'),
				},
			},
		},
		'/customers/{id}/portal-link': {
			post: {
				tags: ['Customers'],
				summary: 'Rotate customer private portal link (invalidates old link immediately)',
				security: ownerSecurity,
				parameters: [{ $ref: '#/components/parameters/customerId' }],
				responses: {
					'200': {
						description: 'Fresh 32-byte URL-safe portal token returned once (stored hashed)',
						content: jsonContent({
							type: 'object',
							properties: {
								portalToken: { type: 'string' },
								portalPath: { type: 'string', example: '/p/...' },
							},
						}),
					},
				},
			},
		},
		'/customers/{id}/personal-data': {
			delete: {
				tags: ['Customers'],
				summary: 'Ghana Act 843 personal data erasure (anonymises PII, preserves ledger totals)',
				security: ownerSecurity,
				parameters: [{ $ref: '#/components/parameters/customerId' }],
				responses: {
					'200': {
						description: 'Customer PII removed and portal links invalidated',
						content: jsonContent({
							type: 'object',
							properties: {
								deleted: { type: 'boolean', example: true },
								customerId: { type: 'string' },
							},
						}),
					},
				},
			},
		},

		/* -------------------- Ledger -------------------- */
		'/customers/{id}/entries': {
			get: {
				tags: ['Ledger'],
				summary: 'List customer ledger history (newest first, cursor-paged)',
				security: ownerSecurity,
				parameters: [
					{ $ref: '#/components/parameters/customerId' },
					{ name: 'cursor', in: 'query', schema: { type: 'string' } },
					{ name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 } },
				],
				responses: {
					'200': {
						description: 'Paged ledger entries',
						content: jsonContent({
							type: 'object',
							properties: {
								entries: {
									type: 'array',
									items: { $ref: '#/components/schemas/LedgerEntry' },
								},
								nextCursor: { type: ['string', 'null'] },
							},
						}),
					},
					'404': errorResponse('Customer not found'),
				},
			},
			post: {
				tags: ['Ledger'],
				summary: 'Append CREDIT or PAYMENT_CASH entry (idempotent on clientId)',
				description: 'Rate-limited to 30 writes/min per shop. Writes LedgerEntry and queues SMS receipt in one transaction; replays return 200 with zero duplicate SMS.',
				security: ownerSecurity,
				parameters: [
					{ $ref: '#/components/parameters/customerId' },
					{ $ref: '#/components/parameters/idempotencyKey' },
				],
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['type', 'amountPesewas', 'clientId'],
						properties: {
							type: { type: 'string', enum: ['CREDIT', 'PAYMENT_CASH'], example: 'CREDIT' },
							amountPesewas: { type: 'integer', minimum: 1, example: 12500 },
							note: { type: 'string', maxLength: 280, example: 'Bag of rice' },
							items: {
								type: 'array',
								items: { $ref: '#/components/schemas/LedgerItem' },
							},
							clientId: {
								type: 'string',
								format: 'uuid',
								example: '550e8400-e29b-41d4-a716-446655440001',
							},
						},
					}),
				},
				responses: {
					'201': {
						description: 'Entry created and SMS receipt enqueued',
						content: jsonContent({
							type: 'object',
							properties: {
								entry: { $ref: '#/components/schemas/LedgerEntry' },
								balancePesewas: { type: 'integer', example: 12500 },
							},
						}),
					},
					'200': {
						description: 'Idempotent replay of existing clientId (no duplicate write or SMS)',
						content: jsonContent({
							type: 'object',
							properties: {
								entry: { $ref: '#/components/schemas/LedgerEntry' },
								balancePesewas: { type: 'integer', example: 12500 },
							},
						}),
					},
					'400': errorResponse('Validation error (non-integer pesewas or disallowed type)'),
					'409': errorResponse('Customer is archived (CUSTOMER_ARCHIVED)'),
					'429': errorResponse('Shop write rate limit exceeded (30/min)'),
				},
			},
		},
		'/entries/{id}/reverse': {
			post: {
				tags: ['Ledger'],
				summary: 'Reverse a manual CREDIT or PAYMENT_CASH ledger entry (append-only)',
				description:
					'Appends an opposite-signed REVERSAL entry linked via `reversesId` and writes a `LEDGER_REVERSED` audit event in one transaction. Original entry rows are never mutated or deleted. Rejects already-reversed entries (`409 ALREADY_REVERSED`), reversal entries (`400 VALIDATION_ERROR`), and settled `PAYMENT_MOMO` entries (`409 CONFLICT`).',
				security: ownerSecurity,
				parameters: [
					{ $ref: '#/components/parameters/entryId' },
					{ $ref: '#/components/parameters/idempotencyKey' },
				],
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['reason'],
						properties: {
							reason: {
								type: 'string',
								minLength: 2,
								maxLength: 280,
								example: 'Entered wrong amount (GH₵50 instead of GH₵5)',
							},
							clientId: {
								type: 'string',
								format: 'uuid',
								description: 'Optional client-generated UUID for idempotent retries',
								example: '550e8400-e29b-41d4-a716-446655440099',
							},
						},
					}),
				},
				responses: {
					'201': {
						description: 'Reversal entry appended and audit event recorded',
						content: jsonContent({
							type: 'object',
							properties: {
								entry: { $ref: '#/components/schemas/LedgerEntry' },
								reversedEntryId: { type: 'string', example: 'entry_1' },
								balancePesewas: { type: 'integer', example: 0 },
							},
						}),
					},
					'200': {
						description: 'Idempotent replay of an existing reversal clientId',
						content: jsonContent({
							type: 'object',
							properties: {
								entry: { $ref: '#/components/schemas/LedgerEntry' },
								reversedEntryId: { type: 'string', example: 'entry_1' },
								balancePesewas: { type: 'integer', example: 0 },
							},
						}),
					},
					'400': errorResponse('Validation error (missing/short reason or attempting to reverse a REVERSAL)'),
					'401': errorResponse('Unauthorized or PIN_REQUIRED'),
					'404': errorResponse('Ledger entry not found in this shop'),
					'409': errorResponse('Already reversed (ALREADY_REVERSED) or settled MoMo payment (CONFLICT)'),
					'429': errorResponse('Shop write rate limit exceeded (30/min)'),
				},
			},
		},

		/* -------------------- Dashboard & Notifications -------------------- */
		'/dashboard': {
			get: {
				tags: ['Dashboard & Notifications'],
				summary: 'Get owner dashboard totals and overdue preview',
				description:
					'Computes `totalOwedPesewas` (sum of positive active customer balances; overpaid surpluses never reduce others), overdue/due-soon counts and totals, `paidThisWeekPesewas` (GMT Monday-to-Sunday window, `PAYMENT_CASH` + `PAYMENT_MOMO` net of payment reversals), and up to 5 top overdue customers.',
				security: ownerSecurity,
				responses: {
					'200': {
						description: 'Shop dashboard summary',
						content: jsonContent({
							type: 'object',
							properties: {
								dashboard: { $ref: '#/components/schemas/DashboardSummary' },
							},
						}),
					},
					'401': errorResponse('Unauthorized or PIN_REQUIRED'),
				},
			},
		},
		'/notifications': {
			get: {
				tags: ['Dashboard & Notifications'],
				summary: 'List owner bell notifications (new orders, MoMo payments, failed SMS)',
				security: ownerSecurity,
				responses: {
					'200': {
						description: 'Newest-first notifications and unread counter',
						content: jsonContent({
							type: 'object',
							properties: {
								notifications: {
									type: 'array',
									items: { $ref: '#/components/schemas/NotificationItem' },
								},
								unreadCount: { type: 'integer', example: 3 },
							},
						}),
					},
					'401': errorResponse('Unauthorized or PIN_REQUIRED'),
				},
			},
		},
		'/notifications/read': {
			post: {
				tags: ['Dashboard & Notifications'],
				summary: 'Mark specific notification IDs or all notifications as read',
				security: ownerSecurity,
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						properties: {
							ids: {
								type: 'array',
								maxItems: 100,
								items: { type: 'string' },
								example: ['order:ord_1', 'payment:pay_2'],
							},
							all: { type: 'boolean', example: true },
						},
					}),
				},
				responses: {
					'200': {
						description: 'Notifications marked as read',
						content: jsonContent({
							type: 'object',
							properties: {
								markedAll: { type: 'boolean', example: true },
								markedCount: { type: 'integer', example: 2 },
								readAt: { type: 'string', format: 'date-time' },
							},
						}),
					},
					'400': errorResponse('Validation error (neither ids nor all=true provided)'),
					'401': errorResponse('Unauthorized or PIN_REQUIRED'),
				},
			},
		},

		/* -------------------- Offline Sync -------------------- */
		'/sync': {
			post: {
				tags: ['Offline Sync'],
				summary: 'Push queued offline mutations (max 50) and pull changes since cursor',
				description:
					'Processes mutations in client chronological order. Ledger entries are idempotent on `(shopId, clientId)` and enqueue SMS receipts in the same transaction; customer edits use last-write-wins with `AuditEvent`. Invalid/archived items land in `rejected` without aborting the rest of the batch. Returns monotonic server `(timestamp, id)` `nextCursor` immune to phone clock skew.',
				security: ownerSecurity,
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['mutations'],
						properties: {
							cursor: {
								type: 'string',
								description: 'Opaque base64url cursor returned by previous sync response',
							},
							mutations: {
								type: 'array',
								maxItems: 50,
								items: {
									type: 'object',
									required: ['clientId', 'entity', 'action', 'createdAt', 'payload'],
									properties: {
										clientId: { type: 'string', format: 'uuid' },
										entity: { type: 'string', enum: ['entry', 'customer'] },
										action: { type: 'string', enum: ['create', 'update'] },
										createdAt: { type: 'string', format: 'date-time' },
										payload: { type: 'object' },
									},
								},
							},
						},
					}),
				},
				responses: {
					'200': {
						description: 'Batch sync results and server delta changes',
						content: jsonContent({
							type: 'object',
							properties: {
								accepted: {
									type: 'array',
									items: {
										type: 'object',
										properties: {
											clientId: { type: 'string', format: 'uuid' },
											entity: { type: 'string', enum: ['entry', 'customer'] },
											action: { type: 'string', enum: ['create', 'update'] },
											serverId: { type: 'string' },
											idempotentReplay: { type: 'boolean' },
										},
									},
								},
								rejected: {
									type: 'array',
									items: {
										type: 'object',
										properties: {
											clientId: { type: 'string', format: 'uuid' },
											entity: { type: 'string', enum: ['entry', 'customer'] },
											action: { type: 'string', enum: ['create', 'update'] },
											code: { $ref: '#/components/schemas/ErrorCode' },
											message: { type: 'string' },
										},
									},
								},
								changes: {
									type: 'object',
									properties: {
										customers: {
											type: 'array',
											items: { $ref: '#/components/schemas/CustomerSummary' },
										},
										entries: {
											type: 'array',
											items: { $ref: '#/components/schemas/LedgerEntry' },
										},
									},
								},
								nextCursor: { type: 'string' },
								syncedAt: { type: 'string', format: 'date-time' },
							},
						}),
					},
					'400': errorResponse('Validation error (batch > 50 items or malformed cursor)'),
					'401': errorResponse('Unauthorized or PIN_REQUIRED'),
					'429': errorResponse('Shop write rate limit exceeded (30/min)'),
				},
			},
		},

		/* -------------------- Products -------------------- */
		'/products': {
			get: {
				tags: ['Products'],
				summary: 'List all active and hidden products for the shop',
				security: ownerSecurity,
				parameters: [
					{
						name: 'category',
						in: 'query',
						schema: { type: 'string' },
						description: 'Optional case-insensitive category filter',
					},
				],
				responses: {
					'200': {
						description: 'Shop product catalogue',
						content: jsonContent({
							type: 'object',
							properties: {
								products: {
									type: 'array',
									items: { $ref: '#/components/schemas/Product' },
								},
							},
						}),
					},
					'401': errorResponse('Unauthorized or PIN_REQUIRED'),
				},
			},
			post: {
				tags: ['Products'],
				summary: 'Add a product to the shop catalogue (integer pesewas, no stock tracking)',
				security: ownerSecurity,
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['name', 'category', 'pricePesewas'],
						properties: {
							name: { type: 'string', example: 'Perfumed Rice (5kg)' },
							category: { type: 'string', minLength: 1, maxLength: 80, example: 'Grains & Staples' },
							pricePesewas: { type: 'integer', minimum: 1, example: 12500 },
							photoUrl: { type: ['string', 'null'], format: 'uri' },
						},
					}),
				},
				responses: {
					'201': {
						description: 'Product created',
						content: jsonContent({
							type: 'object',
							properties: {
								product: { $ref: '#/components/schemas/Product' },
							},
						}),
					},
					'400': errorResponse('Validation error'),
					'401': errorResponse('Unauthorized or PIN_REQUIRED'),
				},
			},
		},
		'/products/{id}': {
			patch: {
				tags: ['Products'],
				summary: 'Edit product details or hide with active=false (never hard-deleted)',
				security: ownerSecurity,
				parameters: [{ $ref: '#/components/parameters/productId' }],
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						properties: {
							name: { type: 'string' },
							category: { type: 'string', minLength: 1, maxLength: 80 },
							pricePesewas: { type: 'integer', minimum: 1 },
							photoUrl: { type: ['string', 'null'], format: 'uri' },
							active: { type: 'boolean', example: false },
						},
					}),
				},
				responses: {
					'200': {
						description: 'Product updated',
						content: jsonContent({
							type: 'object',
							properties: {
								product: { $ref: '#/components/schemas/Product' },
							},
						}),
					},
					'400': errorResponse('Validation error'),
					'404': errorResponse('Product not found in this shop'),
				},
			},
		},
		'/uploads/product-photo': {
			post: {
				tags: ['Products'],
				summary: 'Generate a short-lived Cloudflare R2 signed PUT upload URL (JPEG/PNG/WebP, max 2 MB)',
				description:
					'Returns an AWS S3v4 presigned PUT URL targeting Cloudflare R2 with `Content-Type` and `Content-Length` locked into `X-Amz-SignedHeaders` (5-minute expiry). Upload directly from the browser, then save `publicUrl` on the product.',
				security: ownerSecurity,
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['contentType', 'sizeBytes'],
						properties: {
							contentType: {
								type: 'string',
								enum: ['image/jpeg', 'image/png', 'image/webp'],
								example: 'image/jpeg',
							},
							sizeBytes: {
								type: 'integer',
								minimum: 1,
								maximum: 2097152,
								example: 245760,
							},
						},
					}),
				},
				responses: {
					'201': {
						description: 'Presigned Cloudflare R2 PUT upload details',
						content: jsonContent({
							type: 'object',
							properties: {
								upload: {
									type: 'object',
									properties: {
										provider: { type: 'string', example: 'r2' },
										method: { type: 'string', example: 'PUT' },
										uploadUrl: { type: 'string', format: 'uri' },
										publicUrl: { type: 'string', format: 'uri' },
										key: { type: 'string' },
										headers: { type: 'object' },
										expiresInSeconds: { type: 'integer', example: 300 },
									},
								},
							},
						}),
					},
					'400': errorResponse('Invalid MIME type or file size exceeds 2 MB'),
					'401': errorResponse('Unauthorized or PIN_REQUIRED'),
				},
			},
		},

		/* -------------------- Orders -------------------- */
		'/orders': {
			get: {
				tags: ['Orders'],
				summary: 'List credit orders for the shop (newest first, filterable by status)',
				security: ownerSecurity,
				parameters: [
					{
						name: 'status',
						in: 'query',
						schema: { type: 'string', enum: ['new', 'accepted', 'declined'] },
					},
					{ name: 'cursor', in: 'query', schema: { type: 'string' } },
					{ name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 } },
				],
				responses: {
					'200': {
						description: 'Paged orders list',
						content: jsonContent({
							type: 'object',
							properties: {
								orders: {
									type: 'array',
									items: { $ref: '#/components/schemas/Order' },
								},
								nextCursor: { type: ['string', 'null'] },
							},
						}),
					},
					'401': errorResponse('Unauthorized or PIN_REQUIRED'),
				},
			},
		},
		'/orders/{id}': {
			get: {
				tags: ['Orders'],
				summary: 'Get order detail with snapshot lines and customer credit left',
				security: ownerSecurity,
				parameters: [{ $ref: '#/components/parameters/orderId' }],
				responses: {
					'200': {
						description: 'Order detail with live customer balance and credit left',
						content: jsonContent({
							type: 'object',
							properties: {
								order: { $ref: '#/components/schemas/Order' },
								customerBalancePesewas: { type: 'integer', example: 15000 },
								customerCreditLeftPesewas: { type: ['integer', 'null'], example: 35000 },
							},
						}),
					},
					'404': errorResponse('Order not found in this shop'),
				},
			},
		},
		'/orders/{id}/accept': {
			post: {
				tags: ['Orders'],
				summary: 'Accept a NEW credit order (transactional CREDIT entry + ORDER_UPDATE SMS)',
				description:
					'Re-verifies snapshot line totals, atomically transitions `NEW` → `ACCEPTED`, appends a `CREDIT` `LedgerEntry` (`source: ORDER`), and queues an `ORDER_UPDATE` SMS in one transaction. Repeating returns `409 ORDER_ALREADY_DECIDED`.',
				security: ownerSecurity,
				parameters: [{ $ref: '#/components/parameters/orderId' }],
				responses: {
					'200': {
						description: 'Order accepted and added to customer credit book',
						content: jsonContent({
							type: 'object',
							properties: {
								order: { $ref: '#/components/schemas/Order' },
								entry: { $ref: '#/components/schemas/LedgerEntry' },
								balancePesewas: { type: 'integer', example: 40000 },
							},
						}),
					},
					'404': errorResponse('Order not found'),
					'409': errorResponse('Order already decided (ORDER_ALREADY_DECIDED) or snapshot total mismatch'),
				},
			},
		},
		'/orders/{id}/decline': {
			post: {
				tags: ['Orders'],
				summary: 'Decline a NEW credit order with optional reason (never writes to ledger)',
				security: ownerSecurity,
				parameters: [{ $ref: '#/components/parameters/orderId' }],
				requestBody: {
					required: false,
					content: jsonContent({
						type: 'object',
						properties: {
							reason: { type: 'string', maxLength: 280, example: 'Out of 5kg bags today' },
						},
					}),
				},
				responses: {
					'200': {
						description: 'Order declined and customer notified via SMS outbox',
						content: jsonContent({
							type: 'object',
							properties: {
								order: { $ref: '#/components/schemas/Order' },
							},
						}),
					},
					'404': errorResponse('Order not found'),
					'409': errorResponse('Order already decided (ORDER_ALREADY_DECIDED)'),
				},
			},
		},

		/* -------------------- Reminders & SMS -------------------- */
		'/customers/{id}/remind': {
			post: {
				tags: ['Reminders & SMS'],
				summary: 'Send a polite payment reminder SMS to one customer (1 per 24h limit)',
				description:
					'Enforces a 24-hour per-customer cooldown (`429 REMINDER_COOLDOWN`), daily shop SMS cap (`429 SMS_DAILY_CAP_REACHED`), and Ghana quiet hours (`20:00–07:00 GMT` -> schedules `sendAfter` for `07:00 GMT`).',
				security: ownerSecurity,
				parameters: [{ $ref: '#/components/parameters/customerId' }],
				responses: {
					'201': {
						description: 'Reminder SMS queued in outbox',
						content: jsonContent({
							type: 'object',
							properties: {
								sms: { type: 'object' },
								delayedByQuietHours: { type: 'boolean', example: false },
							},
						}),
					},
					'404': errorResponse('Customer not found'),
					'409': errorResponse('Customer archived or owes no balance'),
					'429': errorResponse('24h cooldown (REMINDER_COOLDOWN) or daily cap (SMS_DAILY_CAP_REACHED)'),
				},
			},
		},
		'/reminders/bulk': {
			post: {
				tags: ['Reminders & SMS'],
				summary: 'Preview or send bulk reminders to overdue customers',
				security: ownerSecurity,
				requestBody: {
					required: false,
					content: jsonContent({
						type: 'object',
						properties: {
							customerIds: { type: 'array', items: { type: 'string' } },
							preview: { type: 'boolean', example: true },
						},
					}),
				},
				responses: {
					'200': { description: 'Preview summary with sample messages and skipped counts' },
					'201': { description: 'Bulk reminders queued for eligible customers' },
				},
			},
		},
		'/sms': {
			get: {
				tags: ['Reminders & SMS'],
				summary: 'List SMS message history with delivery status for the shop',
				security: ownerSecurity,
				parameters: [
					{ name: 'customerId', in: 'query', schema: { type: 'string' } },
					{ name: 'cursor', in: 'query', schema: { type: 'string' } },
					{ name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100 } },
				],
				responses: {
					'200': {
						description: 'Paged SMS history',
						content: jsonContent({
							type: 'object',
							properties: {
								messages: { type: 'array', items: { type: 'object' } },
								nextCursor: { type: ['string', 'null'] },
							},
						}),
					},
				},
			},
		},
		'/sms/{id}/retry': {
			post: {
				tags: ['Reminders & SMS'],
				summary: 'Requeue a FAILED or UNDELIVERED SMS message for immediate retry',
				security: ownerSecurity,
				parameters: [{ $ref: '#/components/parameters/smsId' }],
				responses: {
					'200': { description: 'SMS requeued' },
					'404': errorResponse('SMS message not found'),
					'409': errorResponse('Only FAILED or UNDELIVERED messages can be retried'),
				},
			},
		},

		/* -------------------- Payments -------------------- */
		'/payments': {
			get: {
				tags: ['Payments'],
				summary: 'List MoMo payment attempts for the authenticated shop',
				security: ownerSecurity,
				parameters: [
					{
						name: 'status',
						in: 'query',
						schema: {
							type: 'string',
							enum: ['PENDING', 'SUCCESS', 'FAILED', 'EXPIRED', 'REVIEW_REQUIRED'],
						},
					},
					{
						name: 'customerId',
						in: 'query',
						schema: { type: 'string' },
					},
					{
						name: 'cursor',
						in: 'query',
						schema: { type: 'string' },
					},
					{
						name: 'limit',
						in: 'query',
						schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
					},
				],
				responses: {
					'200': { description: 'Paginated shop payment history' },
					'401': errorResponse('Owner authentication required'),
				},
			},
		},

		/* -------------------- Customer Portal -------------------- */
		'/portal/{token}': {
			get: {
				tags: ['Customer Portal'],
				summary: 'View customer portal summary (first name, balance, oldest unpaid, recent entries)',
				parameters: [
					{ name: 'token', in: 'path', required: true, schema: { type: 'string' } },
				],
				responses: {
					'200': { description: 'Customer portal summary (no full phone exposure)' },
					'404': errorResponse('Portal link not found or expired'),
				},
			},
		},
		'/portal/{token}/entries': {
			get: {
				tags: ['Customer Portal'],
				summary: 'Paginated ledger history for the portal customer',
				parameters: [
					{ name: 'token', in: 'path', required: true, schema: { type: 'string' } },
					{ name: 'cursor', in: 'query', schema: { type: 'string' } },
					{ name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 } },
				],
				responses: {
					'200': { description: 'Paginated ledger entries' },
					'404': errorResponse('Portal link not found or expired'),
				},
			},
		},
		'/portal/{token}/products': {
			get: {
				tags: ['Customer Portal'],
				summary: 'List active shop products available for credit orders',
				parameters: [
					{ name: 'token', in: 'path', required: true, schema: { type: 'string' } },
				],
				responses: {
					'200': { description: 'Active shop products' },
					'404': errorResponse('Portal link not found or expired'),
				},
			},
		},
		'/portal/{token}/orders/{id}': {
			get: {
				tags: ['Customer Portal'],
				summary: 'Get status of a credit order placed by this customer',
				parameters: [
					{ name: 'token', in: 'path', required: true, schema: { type: 'string' } },
					{ name: 'id', in: 'path', required: true, schema: { type: 'string' } },
				],
				responses: {
					'200': { description: 'Order status and line snapshot' },
					'404': errorResponse('Order or portal link not found'),
				},
			},
		},
		'/portal/{token}/payments/{id}': {
			get: {
				tags: ['Customer Portal'],
				summary: 'Poll MoMo payment status for this customer',
				parameters: [
					{ name: 'token', in: 'path', required: true, schema: { type: 'string' } },
					{ name: 'id', in: 'path', required: true, schema: { type: 'string' } },
				],
				responses: {
					'200': { description: 'Payment status' },
					'404': errorResponse('Payment or portal link not found'),
				},
			},
		},
		'/portal/{token}/check': {
			post: {
				tags: ['Customer Portal'],
				summary: 'Verify last 4 digits of phone to unlock a 15-minute action pass (locks 1h after 5 failures)',
				parameters: [
					{ name: 'token', in: 'path', required: true, schema: { type: 'string' } },
				],
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['lastFourDigits'],
						properties: {
							lastFourDigits: { type: 'string', example: '4567' },
						},
					}),
				},
				responses: {
					'200': { description: 'Signed 15-minute actionPass returned' },
					'401': errorResponse('Last 4 digits do not match'),
					'429': errorResponse('PORTAL_LOCKED (1 hour after 5 failed attempts)'),
				},
			},
		},
		'/portal/{token}/orders': {
			post: {
				tags: ['Customer Portal'],
				summary: 'Submit a credit order (requires x-portal-pass header)',
				parameters: [
					{ name: 'token', in: 'path', required: true, schema: { type: 'string' } },
					{ name: 'x-portal-pass', in: 'header', required: true, schema: { type: 'string' } },
				],
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['lines'],
						properties: {
							lines: {
								type: 'array',
								items: {
									type: 'object',
									required: ['productId', 'quantity'],
									properties: {
										productId: { type: 'string' },
										quantity: { type: 'integer', minimum: 1 },
									},
								},
							},
						},
					}),
				},
				responses: {
					'201': { description: 'Credit order created (NEW)' },
					'401': errorResponse('Valid 15-minute actionPass required'),
				},
			},
		},
		'/portal/{token}/payments': {
			post: {
				tags: ['Customer Portal'],
				summary: 'Initiate a MoMo payment toward owed balance (requires x-portal-pass header)',
				parameters: [
					{ name: 'token', in: 'path', required: true, schema: { type: 'string' } },
					{ name: 'x-portal-pass', in: 'header', required: true, schema: { type: 'string' } },
				],
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['amountPesewas'],
						properties: {
							amountPesewas: { type: 'integer', minimum: 100, example: 2500 },
							momoNumber: { type: 'string', example: '+233241234567' },
							momoNetwork: { type: 'string', enum: ['MTN', 'TELECEL', 'AIRTELTIGO'] },
						},
					}),
				},
				responses: {
					'201': { description: 'PENDING MoMo payment initiated with prompt instructions' },
					'401': errorResponse('Valid 15-minute actionPass required'),
					'409': errorResponse('Amount exceeds current balance'),
				},
			},
		},

		/* -------------------- Admin Auth & MFA -------------------- */
		'/admin/auth/google': {
			get: {
				tags: ['Admin Auth & MFA'],
				summary: 'Start @kabook.app Google Workspace OIDC sign-in',
				responses: { '200': { description: 'Authorize URL and state' } },
			},
		},
		'/admin/auth/google/callback': {
			get: {
				tags: ['Admin Auth & MFA'],
				summary: 'Google OIDC callback (sets kb_admin cookie, requires MFA step next)',
				responses: {
					'200': { description: 'First factor passed; MFA required' },
					'403': errorResponse('Non-@kabook.app account rejected'),
				},
			},
		},
		'/admin/auth/password': {
			post: {
				tags: ['Admin Auth & MFA'],
				summary: 'Admin email + password sign-in (sets kb_admin cookie; locks 15m after 5 failures)',
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['email', 'password'],
						properties: {
							email: { type: 'string', example: 'donald@kabook.app' },
							password: { type: 'string' },
						},
					}),
				},
				responses: {
					'200': { description: 'First factor passed; MFA required' },
					'401': errorResponse('Invalid credentials'),
					'429': errorResponse('Account locked for 15 minutes'),
				},
			},
		},
		'/admin/auth/totp': {
			post: {
				tags: ['Admin Auth & MFA'],
				summary: 'Complete two-step MFA with 6-digit TOTP code',
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['code'],
						properties: {
							code: { type: 'string', example: '123456' },
							trustDevice: { type: 'boolean' },
						},
					}),
				},
				responses: {
					'200': { description: 'MFA verified; admin session active' },
					'401': errorResponse('Invalid code or missing session'),
					'429': errorResponse('Account locked for 15 minutes'),
				},
			},
		},
		'/admin/auth/webauthn/options': {
			post: {
				tags: ['Admin Auth & MFA'],
				summary: 'Get WebAuthn assertion challenge and allowed credentials',
				responses: {
					'200': { description: 'WebAuthn challenge options' },
					'401': errorResponse('Admin session required'),
				},
			},
		},
		'/admin/auth/webauthn/verify': {
			post: {
				tags: ['Admin Auth & MFA'],
				summary: 'Verify WebAuthn security key assertion',
				responses: {
					'200': { description: 'MFA verified via WebAuthn' },
					'401': errorResponse('Invalid security key assertion'),
				},
			},
		},
		'/admin/auth/backup-code': {
			post: {
				tags: ['Admin Auth & MFA'],
				summary: 'Complete two-step MFA with a single-use backup code',
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						required: ['code'],
						properties: {
							code: { type: 'string', example: 'A1B2-C3D4' },
							trustDevice: { type: 'boolean' },
						},
					}),
				},
				responses: {
					'200': { description: 'Backup code accepted (consumed)' },
					'401': errorResponse('Invalid or already used backup code'),
				},
			},
		},
		'/admin/invites/{token}/accept': {
			post: {
				tags: ['Admin Auth & MFA'],
				summary: 'Accept 48-hour admin invite (requires MFA enrollment before activation)',
				parameters: [
					{ name: 'token', in: 'path', required: true, schema: { type: 'string' } },
				],
				responses: {
					'200': { description: 'Invite accepted; enroll MFA to activate' },
					'404': errorResponse('Invite invalid or expired'),
				},
			},
		},
		'/admin/me/mfa/totp': {
			post: {
				tags: ['Admin Auth & MFA'],
				summary: 'Generate or verify & enroll a TOTP authenticator factor',
				responses: { '200': { description: 'TOTP setup secret or enrolled factor + backup codes' } },
			},
		},
		'/admin/me/mfa/webauthn': {
			post: {
				tags: ['Admin Auth & MFA'],
				summary: 'Enroll a WebAuthn security key factor',
				responses: { '200': { description: 'WebAuthn factor enrolled' } },
			},
		},
		'/admin/me/mfa/{id}': {
			delete: {
				tags: ['Admin Auth & MFA'],
				summary: 'Remove an MFA factor (cannot remove last active factor)',
				parameters: [
					{ name: 'id', in: 'path', required: true, schema: { type: 'string' } },
				],
				responses: {
					'200': { description: 'MFA factor removed' },
					'409': errorResponse('Cannot remove last active MFA factor'),
				},
			},
		},
		'/admin/me': {
			get: {
				tags: ['Admin Auth & MFA'],
				summary: 'Get current admin profile, role, and permission list',
				responses: {
					'200': { description: 'Admin profile & permissions' },
					'401': errorResponse('Admin session required'),
				},
			},
		},
		'/admin/auth/logout': {
			post: {
				tags: ['Admin Auth & MFA'],
				summary: 'Revoke current kb_admin session and clear cookie',
				responses: { '200': { description: 'Logged out' } },
			},
		},

		/* -------------------- Admin Operations -------------------- */
		'/admin/overview': {
			get: {
				tags: ['Admin Operations'],
				summary: 'Platform-wide overview metrics (overview.read)',
				parameters: [
					{ name: 'range', in: 'query', schema: { type: 'string', enum: ['7d', '30d', 'all'] } },
				],
				responses: { '200': { description: 'Platform overview' } },
			},
		},
		'/admin/shops': {
			get: {
				tags: ['Admin Operations'],
				summary: 'List shops with masked owner phones (shops.read)',
				responses: { '200': { description: 'Paginated shop list' } },
			},
		},
		'/admin/shops/{id}': {
			get: {
				tags: ['Admin Operations'],
				summary: 'Shop detail with metrics and masked owner phone (shops.read)',
				parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
				responses: { '200': { description: 'Shop detail' }, '404': errorResponse('Shop not found') },
			},
		},
		'/admin/shops/{id}/pause': {
			post: {
				tags: ['Admin Operations'],
				summary: 'Pause a shop read-only (shops.pause + step-up + reason)',
				parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
				responses: { '200': { description: 'Shop paused' }, '401': errorResponse('STEP_UP_REQUIRED') },
			},
		},
		'/admin/shops/{id}/unpause': {
			post: {
				tags: ['Admin Operations'],
				summary: 'Unpause a shop back to ACTIVE (shops.pause + step-up + reason)',
				parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
				responses: { '200': { description: 'Shop unpaused' }, '401': errorResponse('STEP_UP_REQUIRED') },
			},
		},
		'/admin/shops/{id}/flag': {
			post: {
				tags: ['Admin Operations'],
				summary: 'Flag a shop for review (shops.pause + reason)',
				parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
				responses: { '200': { description: 'Shop flagged' } },
			},
			delete: {
				tags: ['Admin Operations'],
				summary: 'Clear flag on a shop (shops.pause + reason)',
				parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
				responses: { '200': { description: 'Shop unflagged' } },
			},
		},
		'/admin/shops/{id}/sign-out-owner': {
			post: {
				tags: ['Admin Operations'],
				summary: 'Revoke all active owner sessions for a shop (shops.reset_owner_sessions + reason)',
				parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
				responses: { '200': { description: 'Owner sessions revoked' } },
			},
		},
		'/admin/customers': {
			get: {
				tags: ['Admin Operations'],
				summary: 'Reason-logged customer lookup with masked phones (customers.read + reason)',
				parameters: [
					{ name: 'phone', in: 'query', schema: { type: 'string' } },
					{ name: 'query', in: 'query', schema: { type: 'string' } },
					{ name: 'reason', in: 'query', required: true, schema: { type: 'string' } },
				],
				responses: {
					'200': { description: 'Masked customer matches' },
					'400': errorResponse('Reason (5-300 chars) required'),
				},
			},
		},
		'/admin/customers/{id}': {
			get: {
				tags: ['Admin Operations'],
				summary: 'Customer detail with masked phone and recent entries (customers.read)',
				parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
				responses: { '200': { description: 'Customer detail (phone masked)' } },
			},
		},
		'/admin/customers/{id}/phone': {
			post: {
				tags: ['Admin Operations'],
				summary: 'Reveal full E.164 phone number with reason (customers.read_phone + reason)',
				parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
				responses: {
					'200': { description: 'Full phone revealed and logged' },
					'403': errorResponse('Missing customers.read_phone permission'),
				},
			},
		},
		'/admin/transactions': {
			get: {
				tags: ['Admin Operations'],
				summary: 'Read-only platform ledger stream with masked customer phones (ledger.read)',
				responses: { '200': { description: 'Paginated read-only ledger entries' } },
			},
		},

		/* -------------------- Admin Team & Audit -------------------- */
		'/admin/team': {
			get: {
				tags: ['Admin Team & Audit'],
				summary: 'List admin staff, pending invites, and role permission definitions (team.read)',
				responses: {
					'200': { description: 'Team members, pending invites, and roles' },
					'403': errorResponse('Missing team.read permission'),
				},
			},
		},
		'/admin/team/invites': {
			post: {
				tags: ['Admin Team & Audit'],
				summary: 'Invite a new @kabook.app staff member with 48h token (team.manage + step-up)',
				responses: {
					'201': { description: 'Invite created' },
					'401': errorResponse('STEP_UP_REQUIRED'),
					'403': errorResponse('Missing team.manage permission'),
				},
			},
		},
		'/admin/team/invites/{id}/resend': {
			post: {
				tags: ['Admin Team & Audit'],
				summary: 'Rotate invite token and extend 48h expiry (team.manage)',
				parameters: [
					{ name: 'id', in: 'path', required: true, schema: { type: 'string' } },
				],
				responses: {
					'200': { description: 'Invite rotated' },
					'404': errorResponse('Pending invite not found'),
				},
			},
		},
		'/admin/team/{id}/role': {
			patch: {
				tags: ['Admin Team & Audit'],
				summary: 'Change a staff member role (team.manage + step-up; blocks self-change and last admin)',
				parameters: [
					{ name: 'id', in: 'path', required: true, schema: { type: 'string' } },
				],
				responses: {
					'200': { description: 'Role updated' },
					'403': errorResponse('Cannot change own role or missing permission'),
					'409': errorResponse('LAST_ADMIN'),
				},
			},
		},
		'/admin/team/{id}/disable': {
			post: {
				tags: ['Admin Team & Audit'],
				summary: 'Disable staff member and revoke all active sessions (team.manage + step-up)',
				parameters: [
					{ name: 'id', in: 'path', required: true, schema: { type: 'string' } },
				],
				responses: {
					'200': { description: 'Member disabled and sessions revoked' },
					'403': errorResponse('Cannot disable self or missing permission'),
					'409': errorResponse('LAST_ADMIN'),
				},
			},
		},
		'/admin/audit': {
			get: {
				tags: ['Admin Team & Audit'],
				summary: 'Cursor-paginated platform & shop audit log (audit.read)',
				parameters: [
					{ name: 'who', in: 'query', schema: { type: 'string' } },
					{ name: 'area', in: 'query', schema: { type: 'string' } },
					{ name: 'from', in: 'query', schema: { type: 'string' } },
					{ name: 'to', in: 'query', schema: { type: 'string' } },
					{ name: 'sensitive', in: 'query', schema: { type: 'boolean' } },
					{ name: 'cursor', in: 'query', schema: { type: 'string' } },
					{ name: 'limit', in: 'query', schema: { type: 'integer' } },
				],
				responses: {
					'200': { description: 'Paginated audit events' },
					'403': errorResponse('Missing audit.read permission'),
				},
			},
		},

		/* -------------------- Admin Payments, SMS & Settings -------------------- */
		'/admin/payments': {
			get: {
				tags: ['Admin Payments, SMS & Settings'],
				summary: 'List platform MoMo payments with masked customer phones (payments.read)',
				responses: { '200': { description: 'Paginated payments' } },
			},
		},
		'/admin/payments/recheck': {
			post: {
				tags: ['Admin Payments, SMS & Settings'],
				summary: 'Recheck pending MoMo payments with gateway (payments.recheck)',
				responses: { '200': { description: 'Reconciliation summary' } },
			},
		},
		'/admin/payments/{id}/settle': {
			post: {
				tags: ['Admin Payments, SMS & Settings'],
				summary: 'Verify gateway status and settle stuck payment via shared webhook handler (payments.recheck)',
				parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
				responses: { '200': { description: 'Payment settled or terminal status updated' } },
			},
		},
		'/admin/sms': {
			get: {
				tags: ['Admin Payments, SMS & Settings'],
				summary: 'List platform SMS messages with masked recipient phones (sms.read)',
				responses: { '200': { description: 'Paginated SMS messages' } },
			},
		},
		'/admin/sms/summary': {
			get: {
				tags: ['Admin Payments, SMS & Settings'],
				summary: 'SMS delivery status counts and active provider (sms.read)',
				responses: { '200': { description: 'SMS summary' } },
			},
		},
		'/admin/sms/{id}/retry': {
			post: {
				tags: ['Admin Payments, SMS & Settings'],
				summary: 'Re-queue a failed or undelivered SMS (sms.retry)',
				parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
				responses: { '200': { description: 'SMS re-queued' } },
			},
		},
		'/admin/settings': {
			get: {
				tags: ['Admin Payments, SMS & Settings'],
				summary: 'Read-only provider config (secrets masked to last 4 chars) & security policy (settings.read)',
				responses: { '200': { description: 'Masked settings' } },
			},
		},
		'/admin/settings/security': {
			patch: {
				tags: ['Admin Payments, SMS & Settings'],
				summary: 'Update admin security policy (settings.security.manage + step-up)',
				responses: { '200': { description: 'Security settings updated' } },
			},
		},
		'/admin/exports': {
			post: {
				tags: ['Admin Payments, SMS & Settings'],
				summary: 'Queue a CSV data export (data.export + step-up)',
				responses: { '202': { description: 'Export queued' } },
			},
		},
		'/admin/privacy-requests': {
			get: {
				tags: ['Admin Payments, SMS & Settings'],
				summary: 'List Ghana Act 843 privacy requests (settings.read)',
				responses: { '200': { description: 'Privacy requests' } },
			},
		},
		'/admin/privacy-requests/{id}/complete': {
			post: {
				tags: ['Admin Payments, SMS & Settings'],
				summary: 'Complete a privacy request and run Act 843 anonymisation if delete (privacy_requests.manage + step-up)',
				parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
				responses: { '200': { description: 'Privacy request completed' } },
			},
		},

		/* -------------------- Webhooks & Worker -------------------- */
		'/webhooks/payments': {
			post: {
				tags: ['Webhooks & Worker'],
				summary: 'Signed MoMo payment webhook (settles PAYMENT_MOMO + receipt SMS)',
				description:
					'Verifies provider signature against the exact `express.raw()` body, checks amount integrity (`REVIEW_REQUIRED` on mismatch), and atomically writes `PAYMENT_MOMO` + `PAYMENT_RECEIPT` SMS in one transaction.',
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						properties: {
							providerRef: { type: 'string', example: 'mock_pay_123' },
							status: { type: 'string', enum: ['SUCCESS', 'FAILED', 'EXPIRED'] },
							amountPesewas: { type: 'integer', example: 5000 },
							currency: { type: 'string', example: 'GHS' },
						},
					}),
				},
				responses: {
					'200': { description: 'Payment webhook processed (idempotent)' },
					'401': errorResponse('Missing or invalid provider webhook signature'),
				},
			},
		},
		'/webhooks/sms': {
			post: {
				tags: ['Webhooks & Worker'],
				summary: 'Signed SMS delivery report webhook (updates DELIVERED / UNDELIVERED)',
				description:
					'Verifies provider signature against the exact `express.raw()` body and updates the matching `SmsMessage` status.',
				requestBody: {
					required: true,
					content: jsonContent({
						type: 'object',
						properties: {
							providerId: { type: 'string', example: 'mock_sms_123' },
							status: { type: 'string', enum: ['DELIVERED', 'UNDELIVERED'] },
						},
					}),
				},
				responses: {
					'200': { description: 'Delivery report processed' },
					'401': errorResponse('Missing or invalid provider webhook signature'),
				},
			},
		},
		'/internal/worker-tick': {
			post: {
				tags: ['Webhooks & Worker'],
				summary: 'Trigger one background worker tick (SMS outbox, reminders, reconciliation)',
				description: 'Protected by `x-worker-secret` header matching `WORKER_SECRET`.',
				parameters: [
					{
						name: 'x-worker-secret',
						in: 'header',
						required: true,
						schema: { type: 'string' },
					},
				],
				responses: {
					'200': { description: 'Worker tick completed' },
					'401': errorResponse('Missing or invalid worker secret'),
				},
			},
		},
	},
} as const;

export default openApiSpec;
