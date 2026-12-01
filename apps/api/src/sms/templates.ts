export function paymentReminderTemplate(params: {
	customerName: string;
	shopName: string;
	formattedBalance: string;
	portalUrl?: string;
}): string {
	const link = params.portalUrl ? ` View details: ${params.portalUrl}` : '';
	return `Hi ${params.customerName}, reminder from ${params.shopName}: your current balance is ${params.formattedBalance}.${link}`;
}
