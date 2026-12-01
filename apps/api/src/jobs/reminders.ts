import logger from '@/utils/logger';

export async function scheduleDueReminders(): Promise<void> {
	logger.info('Checking overdue customer balances for reminders...');
	// TODO: Query customers with due balances and enqueue reminder SMS
}
