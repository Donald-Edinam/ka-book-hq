import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { normalizeGhanaPhone } from '@ka-book/shared';
import {
	createSmsAdapterFromEnv,
	isPhoneAllowedByStagingWhitelist,
} from '@/sms';

const envProdPath = path.resolve(process.cwd(), '.env.production');
const envPath = fs.existsSync(envProdPath)
	? envProdPath
	: path.resolve(process.cwd(), '.env');

dotenv.config({ path: envPath, override: true });

async function main() {
	const rawPhone = process.argv[2];
	const customMsg = process.argv.slice(3).join(' ').trim();

	if (!rawPhone) {
		console.error(
			'Usage: bun --filter @ka-book/api sms:test <ghana-phone> [optional message]',
		);
		console.error(
			'Example: bun --filter @ka-book/api sms:test 0241234567 "Test from Ka Book"',
		);
		process.exit(1);
	}

	const to = normalizeGhanaPhone(rawPhone);
	if (!to) {
		console.error(`Invalid Ghana phone number: ${rawPhone}`);
		process.exit(1);
	}

	const provider = (process.env.SMS_PROVIDER || 'mock').trim().toLowerCase();
	const senderId = process.env.SMS_SENDER_ID || 'KaBook';
	const appEnv = process.env.APP_ENV || 'unset';
	const keyRaw =
		provider === 'agoosms'
			? process.env.AGOOSMS_API_KEY
			: provider === 'arkesel'
				? process.env.ARKESEL_API_KEY
				: '';
	const maskedKey = keyRaw
		? `${keyRaw.slice(0, 10)}...(${keyRaw.length} chars)`
		: '(EMPTY)';

	console.log('--- Ka Book SMS Diagnostic ---');
	console.log(`Env file:        ${path.basename(envPath)}`);
	console.log(`APP_ENV:         ${appEnv}`);
	console.log(`SMS_PROVIDER:    ${provider}`);
	console.log(`SMS_SENDER_ID:   ${senderId}`);
	console.log(`API Key:         ${maskedKey}`);
	console.log(`Recipient:       ${to}`);
	console.log(
		`Whitelist pass:  ${isPhoneAllowedByStagingWhitelist(to) ? 'YES' : 'NO (BLOCKED!)'}`,
	);

	const adapter = createSmsAdapterFromEnv(process.env);
	const body =
		customMsg ||
		`Ka Book SMS test (${provider}) at ${new Date().toISOString().slice(11, 19)} UTC.`;

	console.log(`Sending via ${adapter.providerName}...`);
	const result = await adapter.send({ to, body, senderId });
	console.log('Result:', JSON.stringify(result, null, 2));

	if (result.status === 'FAILED') {
		process.exit(1);
	}
}

void main().catch((err) => {
	console.error('SMS test threw an error:', err);
	process.exit(1);
});
