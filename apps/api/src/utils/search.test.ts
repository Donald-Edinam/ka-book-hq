import { describe, expect, it } from 'vitest';
import {
	expandPhoneSearchTokens,
	smartFilter,
} from '@ka-book/shared';

interface SampleCustomer {
	id: string;
	name: string;
	phone: string;
	status: string;
	balance: string;
}

const CUSTOMERS: SampleCustomer[] = [
	{
		id: '1',
		name: 'Kofi Bonsi',
		phone: '+233245550142',
		status: 'overdue',
		balance: '1418.00',
	},
	{
		id: '2',
		name: 'Ama Serwaa',
		phone: '+233551234567',
		status: 'due soon',
		balance: '250.00',
	},
	{
		id: '3',
		name: 'Alice Frontend 😇😊',
		phone: '+233209876543',
		status: 'settled',
		balance: '0.00',
	},
	{
		id: '4',
		name: 'Kwame Nkrumah',
		phone: '+233277001122',
		status: 'current',
		balance: '45.50',
	},
];

function searchCustomers(query: string): string[] {
	return smartFilter(CUSTOMERS, query, (c) => ({
		primary: c.name,
		phones: [c.phone],
		secondary: [c.status, c.balance],
	})).map((c) => c.name);
}

describe('Comprehensive Smart Search (@ka-book/shared)', () => {
	it('expands Ghana phone numbers across +233, local 0XX, and 9-digit core', () => {
		const tokens = expandPhoneSearchTokens('+233245550142');
		expect(tokens).toContain('233245550142');
		expect(tokens).toContain('0245550142');
		expect(tokens).toContain('245550142');
	});

	it('matches phone numbers regardless of local 0XX, +233, spaces, or last 4 digits', () => {
		expect(searchCustomers('024 555 0142')).toEqual(['Kofi Bonsi']);
		expect(searchCustomers('024555')).toEqual(['Kofi Bonsi']);
		expect(searchCustomers('+233 55 123')).toEqual(['Ama Serwaa']);
		expect(searchCustomers('6543')).toEqual(['Alice Frontend 😇😊']);
	});

	it('matches reversed word order and mixed name + phone queries', () => {
		expect(searchCustomers('serwaa ama')).toEqual(['Ama Serwaa']);
		expect(searchCustomers('bonsi kofi')).toEqual(['Kofi Bonsi']);
		expect(searchCustomers('ama 055')).toEqual(['Ama Serwaa']);
	});

	it('tolerates spelling typos and adjacent letter swaps', () => {
		expect(searchCustomers('kofi bosi')).toEqual(['Kofi Bonsi']);
		expect(searchCustomers('am serwa')).toEqual(['Ama Serwaa']);
		expect(searchCustomers('frontnd')).toEqual(['Alice Frontend 😇😊']);
		expect(searchCustomers('nkrumha')).toEqual(['Kwame Nkrumah']);
	});

	it('matches initials / acronyms and secondary fields like status or amount', () => {
		expect(searchCustomers('kb')).toEqual(['Kofi Bonsi']);
		expect(searchCustomers('overdue')).toEqual(['Kofi Bonsi']);
		expect(searchCustomers('1418')).toEqual(['Kofi Bonsi']);
	});
});
