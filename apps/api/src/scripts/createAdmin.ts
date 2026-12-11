import { Algorithm, hash } from '@node-rs/argon2';
import {
	adminEmailSchema,
	adminRoleKeySchema,
	ROLES,
	type AdminRoleKey,
} from '@ka-book/shared';
import prisma from '@/db/prisma';

export interface CreateAdminCliArgs {
	email: string;
	name: string;
	password: string;
	roleKey: AdminRoleKey;
}

export function parseCreateAdminArgs(argv: string[]): CreateAdminCliArgs {
	const flags = new Map<string, string>();
	for (let i = 0; i < argv.length; i += 1) {
		const arg = argv[i];
		if (!arg || !arg.startsWith('--')) continue;
		const key = arg.slice(2);
		const val = argv[i + 1];
		if (val && !val.startsWith('--')) {
			flags.set(key, val);
			i += 1;
		}
	}

	const rawEmail = flags.get('email') ?? '';
	const email = adminEmailSchema.parse(rawEmail);

	const name = (flags.get('name') ?? '').trim();
	if (name.length < 2) {
		throw new Error('--name must be at least 2 characters.');
	}

	const password = flags.get('password') ?? '';
	if (password.length < 12) {
		throw new Error('--password must be at least 12 characters.');
	}

	const roleKey = adminRoleKeySchema.parse(flags.get('role') ?? 'admin');

	return { email, name, password, roleKey };
}

export async function createBootstrapAdmin(args: CreateAdminCliArgs) {
	const roleDef = ROLES[args.roleKey];

	await prisma.adminRole.upsert({
		where: { key: roleDef.key },
		update: { name: roleDef.name, description: roleDef.description },
		create: {
			key: roleDef.key,
			name: roleDef.name,
			description: roleDef.description,
		},
	});

	for (const permission of roleDef.permissions) {
		await prisma.adminRolePermission.upsert({
			where: {
				roleKey_permission: {
					roleKey: roleDef.key,
					permission,
				},
			},
			update: {},
			create: {
				roleKey: roleDef.key,
				permission,
			},
		});
	}

	const existing = await prisma.adminUser.findUnique({
		where: { email: args.email },
		select: { id: true },
	});

	if (existing) {
		throw new Error(`Admin user already exists for ${args.email}`);
	}

	const passwordHash = await hash(args.password, {
		algorithm: Algorithm.Argon2id,
	});

	const created = await prisma.$transaction(async (tx) => {
		const user = await tx.adminUser.create({
			data: {
				email: args.email,
				name: args.name,
				roleKey: args.roleKey,
				passwordHash,
				status: 'invited',
				createdBy: 'CLI',
			},
			select: {
				id: true,
				email: true,
				name: true,
				roleKey: true,
				status: true,
				createdAt: true,
			},
		});

		await tx.auditEvent.create({
			data: {
				shopId: null,
				actor: 'CLI',
				actorType: 'system',
				action: 'ADMIN_USER_CREATED',
				targetId: user.id,
				sensitive: true,
				metadata: {
					email: user.email,
					roleKey: user.roleKey,
				},
			},
		});

		return user;
	});

	return created;
}

if (require.main === module) {
	const parsed = parseCreateAdminArgs(process.argv.slice(2));
	createBootstrapAdmin(parsed)
		.then((user) => {
			console.log(
				`Created admin user ${user.email} (${user.roleKey}, status=${user.status}, id=${user.id}). Enroll MFA on first sign-in.`,
			);
		})
		.catch((err) => {
			console.error(
				'admin:create failed:',
				err instanceof Error ? err.message : err,
			);
			process.exit(1);
		})
		.finally(async () => {
			await prisma.$disconnect();
		});
}
