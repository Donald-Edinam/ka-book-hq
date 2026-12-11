export function maskGhanaPhone(phone: string | null | undefined): string | null {
	if (!phone) return null;
	const digits = phone.replace(/\D/g, '');
	if (digits.length === 12 && digits.startsWith('233')) {
		const local = `0${digits.slice(3)}`;
		return `${local.slice(0, 3)} ••• ${local.slice(-4)}`;
	}
	if (digits.length >= 10) {
		return `${digits.slice(0, 3)} ••• ${digits.slice(-4)}`;
	}
	if (digits.length >= 4) {
		return `••• ${digits.slice(-4)}`;
	}
	return '•••';
}

export function maskSecretTail(
	secret: string | null | undefined,
): string | null {
	if (!secret) return null;
	const trimmed = secret.trim();
	if (trimmed.length <= 4) return '••••';
	return `••••${trimmed.slice(-4)}`;
}
