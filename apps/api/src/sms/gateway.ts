export interface SmsMessage {
	to: string;
	body: string;
	senderId?: string;
}

export interface SmsDeliveryResult {
	messageId: string;
	status: 'QUEUED' | 'SENT' | 'FAILED';
}

export interface SmsGateway {
	send(message: SmsMessage): Promise<SmsDeliveryResult>;
}

export class StubSmsGateway implements SmsGateway {
	async send(message: SmsMessage): Promise<SmsDeliveryResult> {
		return {
			messageId: `sms_${Date.now()}_${message.to}`,
			status: 'QUEUED',
		};
	}
}
