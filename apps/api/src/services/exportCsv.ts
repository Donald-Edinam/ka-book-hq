import { formatGhs } from '@ka-book/shared';

const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;

/**
 * Escapes a CSV text cell according to RFC 4180 and neutralizes spreadsheet
 * formula injection (=, +, -, @, tab, CR) by prefixing with a single quote.
 */
export function escapeCsvText(value: string | null | undefined): string {
	if (value === null || value === undefined) {
		return '';
	}
	const sanitized = FORMULA_TRIGGER_RE.test(value) ? `'${value}` : value;
	if (/[",\r\n]/.test(sanitized)) {
		return `"${sanitized.replace(/"/g, '""')}"`;
	}
	return sanitized;
}

export interface ShopBookExportRow {
	id: string;
	createdAt: Date | string;
	customerName: string;
	customerPhone: string;
	type: string;
	amountPesewas: number;
	source: string;
	note: string | null;
	reversesId: string | null;
}

const CSV_HEADERS = [
	'Date',
	'Customer Name',
	'Customer Phone',
	'Entry Type',
	'Amount (Pesewas)',
	'Amount (GHS)',
	'Source',
	'Note',
	'Entry ID',
	'Reverses ID',
];

export function buildShopBookCsv(rows: readonly ShopBookExportRow[]): string {
	const lines: string[] = [CSV_HEADERS.join(',')];

	for (const row of rows) {
		const isoDate =
			row.createdAt instanceof Date
				? row.createdAt.toISOString()
				: String(row.createdAt);

		const cells = [
			escapeCsvText(isoDate),
			escapeCsvText(row.customerName),
			escapeCsvText(row.customerPhone),
			escapeCsvText(row.type),
			String(row.amountPesewas),
			escapeCsvText(formatGhs(row.amountPesewas)),
			escapeCsvText(row.source),
			escapeCsvText(row.note),
			escapeCsvText(row.id),
			escapeCsvText(row.reversesId),
		];
		lines.push(cells.join(','));
	}

	return `${lines.join('\r\n')}\r\n`;
}
