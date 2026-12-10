import type { MomoNetwork } from '@ka-book/shared';

export interface MomoNameCheckRequest {
	momoNumber: string;
	momoNetwork: MomoNetwork;
}

export interface MomoNameCheckResult {
	verified: boolean;
	accountName: string | null;
	momoNumber: string;
	momoNetwork: MomoNetwork;
	source: 'mock' | 'sandbox';
}

export interface MomoNameCheckAdapter {
	resolveAccountName(request: MomoNameCheckRequest): Promise<MomoNameCheckResult>;
}

export class MockMomoNameCheckAdapter implements MomoNameCheckAdapter {
	async resolveAccountName(
		request: MomoNameCheckRequest,
	): Promise<MomoNameCheckResult> {
		const last4 = request.momoNumber.slice(-4);
		return {
			verified: true,
			accountName: `Ka Book Merchant (${request.momoNetwork} ${last4})`,
			momoNumber: request.momoNumber,
			momoNetwork: request.momoNetwork,
			source: 'mock',
		};
	}
}

let activeAdapter: MomoNameCheckAdapter = new MockMomoNameCheckAdapter();

export function setMomoNameCheckAdapter(adapter: MomoNameCheckAdapter): void {
	activeAdapter = adapter;
}

export async function checkMomoAccountName(
	request: MomoNameCheckRequest,
): Promise<MomoNameCheckResult> {
	return activeAdapter.resolveAccountName(request);
}
