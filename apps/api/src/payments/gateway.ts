export interface PaymentRequest {
	reference: string;
	amountMinor: number;
	currency: string;
	customerPhone: string;
	callbackUrl?: string;
}

export interface PaymentResponse {
	providerReference: string;
	status: 'PENDING' | 'SUCCESS' | 'FAILED';
	checkoutUrl?: string;
}

export interface PaymentGateway {
	initiatePayment(request: PaymentRequest): Promise<PaymentResponse>;
	verifyPayment(reference: string): Promise<PaymentResponse>;
}

export class StubPaymentGateway implements PaymentGateway {
	async initiatePayment(request: PaymentRequest): Promise<PaymentResponse> {
		return {
			providerReference: `stub_${request.reference}`,
			status: 'PENDING',
		};
	}

	async verifyPayment(reference: string): Promise<PaymentResponse> {
		return {
			providerReference: reference,
			status: 'PENDING',
		};
	}
}
