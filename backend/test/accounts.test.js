
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';

const secret = 'account-test-secret-with-at-least-thirty-two-bytes';

const config = {
  JWT_SECRET: secret,
  JWT_EXPIRES_IN: '10m',
};

const validAccountInput = {
  memberId: 20,
  username: 'new-member',
  email: 'new-member@example.test',
  password: 'temporary-password-123',
};

let app;
let accounts;
let lastFindManyArgs;
let lastCountArgs;
let memberForCreation;
let existingAccount;
let createdAccount;
let createdPasswordHash;
let createError;
let prismaMock;

function makeAccount(id, role, member = null, isActive = true) {
  const base = Date.now();

  return {
    id,
    username: `account-${id}`,
    email: `account-${id}@example.test`,
    role,
    isActive,
    memberId: member?.id ?? null,
    member,
    createdAt: new Date(base - id * 1000),
    updatedAt: new Date(base - id * 1000),
  };
}

function authHeader(userId = 99) {
  const token = jwt.sign({}, secret, {
    subject: String(userId),
    jwtid: `123e4567-e89b-42d3-a456-426614174${String(userId).padStart(3, '0')}`,
    expiresIn: '5m',
  });

  return `Bearer ${token}`;
}

beforeEach(() => {
  const now = Date.now();

  accounts = [
    makeAccount(1, 'ADMIN'),
    makeAccount(2, 'ANGGOTA', {
      id: 10,
      fullName: 'Active Member',
      division: 'FOTOGRAFI',
      createdAt: new Date(now - 10_000),
      updatedAt: new Date(now - 10_000),
      assignments: [{
        event: {
          startTime: new Date(now - 60_000),
          endTime: new Date(now + 60_000),
        },
      }],
    }),
    makeAccount(3, 'ANGGOTA', {
      id: 11,
      fullName: 'Upcoming Member',
      division: 'VIDEOGRAFI',
      createdAt: new Date(now - 10_000),
      updatedAt: new Date(now - 10_000),
      assignments: [{
        event: {
          startTime: new Date(now + 3_600_000),
          endTime: new Date(now + 7_200_000),
        },
      }],
    }),
  ];

  memberForCreation = {
    id: 20,
    fullName: 'New Account Member',
    division: 'FOTOGRAFI',
  };

  existingAccount = null;
  createdAccount = null;
  createdPasswordHash = null;
  createError = null;
  lastFindManyArgs = null;
  lastCountArgs = null;

  prismaMock = {
    revokedToken: {
      findUnique: async () => null,
    },

    member: {
        findUnique: async ({ where }) => {
            if (where.id === memberForCreation.id) {
            return memberForCreation;
            }

            const existingAccount = accounts.find(
            ({ memberId }) => memberId === where.id,
            );

            if (existingAccount?.member) {
            return {
                id: existingAccount.member.id,
                fullName: existingAccount.member.fullName,
                division: existingAccount.member.division,
            };
            }

            return null;
        },
        },

    user: {
      findUnique: async ({ where }) => {
        const target = accounts.find(({ id }) => id === where.id);
        if (target) return target;

        const role = where.id === 99
          ? 'ADMIN'
          : where.id === 100
            ? 'ANGGOTA'
            : null;

        if (!role) return null;

        return {
          id: where.id,
          name: 'Test User',
          username: 'test-user',
          email: 'test@example.test',
          role,
          isActive: true,
        };
      },

      findFirst: async ({ where }) => {
        if (where.memberId !== undefined) {
          return accounts.find(
            ({ memberId }) => memberId === where.memberId,
          ) ?? null;
        }

        if (where.OR) {
          return existingAccount ?? accounts.find((account) => (
            where.OR.some((condition) => {
              if (condition.username !== undefined) {
                return account.username === condition.username;
              }

              if (condition.email !== undefined) {
                return account.email === condition.email;
              }

              return false;
            })
          )) ?? null;
        }

        return null;
      },

      create: async ({ data }) => {
        if (createError) throw createError;
        createdPasswordHash = data.passwordHash;

        createdAccount = {
          id: 100,
          name: data.name,
          username: data.username,
          email: data.email,
          passwordHash: data.passwordHash,
          role: data.role,
          isActive: data.isActive,
          mustChangePassword: data.mustChangePassword,
          memberId: data.memberId,
          member: {
            id: memberForCreation.id,
            fullName: memberForCreation.fullName,
            division: memberForCreation.division,
          },
          createdAt: new Date(),
          updatedAt: new Date(),
        };

        return {
          id: createdAccount.id,
          username: createdAccount.username,
          email: createdAccount.email,
          role: createdAccount.role,
          isActive: createdAccount.isActive,
          memberId: createdAccount.memberId,
          member: createdAccount.member,
          createdAt: createdAccount.createdAt,
          updatedAt: createdAccount.updatedAt,
        };
      },

      update: async ({ where, data }) => {
        assert.equal(where.role, 'ANGGOTA');
        const account = accounts.find(
          ({ id, role }) => id === where.id && role === where.role,
        );

        if (!account) {
          const error = new Error('Record not found');
          error.code = 'P2025';
          throw error;
        }

        Object.assign(account, data);
        account.updatedAt = new Date();

        return {
          id: account.id,
          username: account.username,
          email: account.email,
          role: account.role,
          isActive: account.isActive,
          memberId: account.memberId,
          member: account.member
            ? {
                id: account.member.id,
                fullName: account.member.fullName,
                division: account.member.division,
              }
            : null,
          createdAt: account.createdAt,
          updatedAt: account.updatedAt,
        };
      },

      findMany: async (args) => {
        lastFindManyArgs = args;

        return [...accounts]
          .filter(({ role }) => args.where.role.in.includes(role))
          .sort((a, b) => b.createdAt - a.createdAt || b.id - a.id)
          .slice(args.skip, args.skip + args.take)
          .map((account) => ({
            ...account,
            member: account.member
              ? {
                  ...account.member,
                  assignments: account.member.assignments.filter(
                    ({ event }) => (
                      event.endTime >
                      args.select.member.select.assignments.where.event.is.endTime.gt
                    ),
                  ),
                }
              : null,
          }));
      },

      count: async (args) => {
        lastCountArgs = args;

        return accounts.filter(
          ({ role }) => args.where.role.in.includes(role),
        ).length;
      },
    },

    $transaction: async (callback) => callback(prismaMock),
  };

  app = createApp({
    prismaClient: prismaMock,
    config,
  });
});

describe('/api/admin/accounts', () => {
  describe('GET /api/admin/accounts', () => {
    it('lists accounts with dynamic member statuses', async () => {
      const response = await request(app)
        .get('/api/admin/accounts')
        .set('Authorization', authHeader());

      assert.equal(response.status, 200);
      assert.deepEqual(response.body.data.pagination, {
        page: 1,
        limit: 20,
        total: 3,
        totalPages: 1,
      });

      const memberById = Object.fromEntries(
        response.body.data.items
          .filter(({ member }) => member)
          .map(({ member }) => [member.id, member]),
      );

      assert.equal(memberById[10].status, 'BERTUGAS');
      assert.equal(memberById[11].status, 'AKAN_BERTUGAS');
      assert.equal(memberById[10].hasActiveAccount, true);
      assert.equal(memberById[10].upcomingAssignmentsCount, 0);
      assert.equal('assignments' in memberById[10], false);
      assert.equal('phone' in memberById[10], false);
      assert.equal('phone' in memberById[11], false);
      assert.equal(response.body.data.items.find(({ role }) => role === 'ADMIN').member, null);
      assert.deepEqual(Object.keys(memberById[10]).sort(), [
        'createdAt',
        'division',
        'fullName',
        'hasActiveAccount',
        'id',
        'status',
        'upcomingAssignmentsCount',
        'updatedAt',
      ]);
    });

    it('selects only schema-supported fields for related members and excludes credentials', async () => {
      const response = await request(app)
        .get('/api/admin/accounts')
        .set('Authorization', authHeader());

      assert.equal(response.status, 200);
      assert.deepEqual(Object.keys(lastFindManyArgs.select.member.select).sort(), [
        'assignments',
        'createdAt',
        'division',
        'fullName',
        'id',
        'updatedAt',
      ]);
      assert.equal('password' in lastFindManyArgs.select, false);
      assert.equal('passwordHash' in lastFindManyArgs.select, false);
    });

    it('applies pagination to the Prisma query', async () => {
      const response = await request(app)
        .get('/api/admin/accounts?page=2&limit=1')
        .set('Authorization', authHeader());

      assert.equal(response.status, 200);
      assert.equal(response.body.data.items.length, 1);
      assert.deepEqual(response.body.data.pagination, {
        page: 2,
        limit: 1,
        total: 3,
        totalPages: 3,
      });

      assert.equal(lastFindManyArgs.skip, 1);
      assert.equal(lastFindManyArgs.take, 1);
      assert.deepEqual(lastFindManyArgs.where, lastCountArgs.where);
    });

    it('rejects invalid pagination', async () => {
      const response = await request(app)
        .get('/api/admin/accounts?limit=101')
        .set('Authorization', authHeader());

      assert.equal(response.status, 400);
      assert.equal(response.body.error.code, 'VALIDATION_ERROR');
    });

    it('requires authentication', async () => {
      const response = await request(app)
        .get('/api/admin/accounts');

      assert.equal(response.status, 401);
      assert.equal(
        response.body.error.code,
        'AUTHENTICATION_REQUIRED',
      );
    });

    it('rejects access from ANGGOTA', async () => {
      const response = await request(app)
        .get('/api/admin/accounts')
        .set('Authorization', authHeader(100));

      assert.equal(response.status, 403);
      assert.equal(response.body.error.code, 'FORBIDDEN');
    });

    it('does not expose password fields', async () => {
      const response = await request(app)
        .get('/api/admin/accounts')
        .set('Authorization', authHeader());

      assert.equal(response.status, 200);

      for (const account of response.body.data.items) {
        assert.equal('password' in account, false);
        assert.equal('passwordHash' in account, false);
      }
    });
  });

  describe('POST /api/admin/accounts', () => {
    it('allows ADMIN to create an ANGGOTA account', async () => {
      const response = await request(app)
        .post('/api/admin/accounts')
        .set('Authorization', authHeader())
        .send(validAccountInput);

      assert.equal(response.status, 201);
      assert.equal(response.body.success, true);
      assert.equal(response.body.data.username, validAccountInput.username);
      assert.equal(response.body.data.email, validAccountInput.email);
      assert.equal(response.body.data.role, 'ANGGOTA');
      assert.equal(response.body.data.memberId, validAccountInput.memberId);
      assert.equal(response.body.data.member.fullName, 'New Account Member');
    });

    it('hashes the password before saving it', async () => {
      const response = await request(app)
        .post('/api/admin/accounts')
        .set('Authorization', authHeader())
        .send(validAccountInput);

      assert.equal(response.status, 201);
      assert.ok(createdPasswordHash);
      assert.notEqual(createdPasswordHash, validAccountInput.password);

      const passwordMatches = await bcrypt.compare(
        validAccountInput.password,
        createdPasswordHash,
      );

      assert.equal(passwordMatches, true);
    });

    it('requires the member to change the temporary password', async () => {
      const response = await request(app)
        .post('/api/admin/accounts')
        .set('Authorization', authHeader())
        .send(validAccountInput);

      assert.equal(response.status, 201);
      assert.equal(createdAccount.mustChangePassword, true);
    });

    it('returns 404 when the member does not exist', async () => {
      const response = await request(app)
        .post('/api/admin/accounts')
        .set('Authorization', authHeader())
        .send({
          ...validAccountInput,
          memberId: 999,
        });

      assert.equal(response.status, 404);
      assert.equal(response.body.success, false);
    });

    it('returns USERNAME_OR_EMAIL_TAKEN when username already exists', async () => {
      existingAccount = accounts[0];

      const response = await request(app)
        .post('/api/admin/accounts')
        .set('Authorization', authHeader())
        .send({
          ...validAccountInput,
          username: existingAccount.username,
        });

      assert.equal(response.status, 409);
      assert.equal(
        response.body.error.code,
        'USERNAME_OR_EMAIL_TAKEN',
      );
    });

    it('returns MEMBER_ALREADY_HAS_ACCOUNT when member already has an account', async () => {
      const response = await request(app)
        .post('/api/admin/accounts')
        .set('Authorization', authHeader())
        .send({
          ...validAccountInput,
          memberId: 10,
        });

      assert.equal(response.status, 409);
      assert.equal(
        response.body.error.code,
        'MEMBER_ALREADY_HAS_ACCOUNT',
      );
    });

    it('maps concurrent account relation and member uniqueness violations', async () => {
      for (const [error, status, code] of [
        [{ code: 'P2003' }, 404, 'MEMBER_NOT_FOUND'],
        [{ code: 'P2002', meta: { target: 'users_member_id_key' } }, 409, 'MEMBER_ALREADY_HAS_ACCOUNT'],
      ]) {
        createError = Object.assign(new Error('constraint'), error);
        const response = await request(app).post('/api/admin/accounts').set('Authorization', authHeader()).send(validAccountInput);
        assert.equal(response.status, status);
        assert.equal(response.body.error.code, code);
      }
    });

    it('rejects account creation by ANGGOTA', async () => {
      const response = await request(app)
        .post('/api/admin/accounts')
        .set('Authorization', authHeader(100))
        .send(validAccountInput);

      assert.equal(response.status, 403);
      assert.equal(response.body.error.code, 'FORBIDDEN');
    });

    it('does not expose password fields in the creation response', async () => {
      const response = await request(app)
        .post('/api/admin/accounts')
        .set('Authorization', authHeader())
        .send(validAccountInput);

      assert.equal(response.status, 201);
      assert.equal('password' in response.body.data, false);
      assert.equal('passwordHash' in response.body.data, false);
    });

    it('rejects invalid account input', async () => {
      const response = await request(app)
        .post('/api/admin/accounts')
        .set('Authorization', authHeader())
        .send({
          ...validAccountInput,
          password: 'short',
        });

      assert.equal(response.status, 400);
      assert.equal(response.body.error.code, 'VALIDATION_ERROR');
    });
  });

  describe('PATCH /api/admin/accounts/:id', () => {
    it('rejects deactivation and password resets targeting ADMIN without changing the account', async () => {
      const original = structuredClone(accounts[0]);
      for (const body of [{ isActive: false }, { newPassword: 'new-test-password-123' }]) {
        const response = await request(app)
          .patch('/api/admin/accounts/1')
          .set('Authorization', authHeader())
          .send(body);
        assert.equal(response.status, 403);
        assert.equal(response.body.error.code, 'FORBIDDEN');
        assert.deepEqual(accounts[0], original);
      }
    });

    it('allows ADMIN to deactivate an account', async () => {
      const response = await request(app)
        .patch('/api/admin/accounts/2')
        .set('Authorization', authHeader())
        .send({ isActive: false });

      assert.equal(response.status, 200);
      assert.equal(response.body.success, true);
      assert.equal(response.body.data.id, 2);
      assert.equal(response.body.data.isActive, false);
      assert.equal(accounts[1].isActive, false);
      assert.ok(accounts[1].sessionVersion);
      assert.equal(accounts[1].sessionKeeperJti, null);
    });

    it('allows ADMIN to reactivate an account', async () => {
      accounts[1].isActive = false;

      const response = await request(app)
        .patch('/api/admin/accounts/2')
        .set('Authorization', authHeader())
        .send({ isActive: true });

      assert.equal(response.status, 200);
      assert.equal(response.body.data.isActive, true);
    });

    it('resets the password and requires the member to change it', async () => {
      const newPassword = 'new-temporary-password-456';

      const response = await request(app)
        .patch('/api/admin/accounts/2')
        .set('Authorization', authHeader())
        .send({ newPassword });

      assert.equal(response.status, 200);
      assert.equal(response.body.success, true);
      assert.equal(accounts[1].mustChangePassword, true);
      assert.ok(accounts[1].sessionVersion);
      assert.equal(accounts[1].sessionKeeperJti, null);
      assert.ok(accounts[1].passwordHash);
      assert.notEqual(accounts[1].passwordHash, newPassword);

      const passwordMatches = await bcrypt.compare(
        newPassword,
        accounts[1].passwordHash,
      );

      assert.equal(passwordMatches, true);
      assert.equal('passwordHash' in response.body.data, false);
      assert.equal('password' in response.body.data, false);
    });

    it('allows ADMIN to update account status and password together', async () => {
      const newPassword = 'combined-temporary-password';

      const response = await request(app)
        .patch('/api/admin/accounts/2')
        .set('Authorization', authHeader())
        .send({
          isActive: false,
          newPassword,
        });

      assert.equal(response.status, 200);
      assert.equal(response.body.data.isActive, false);
      assert.equal(accounts[1].mustChangePassword, true);

      assert.equal(
        await bcrypt.compare(newPassword, accounts[1].passwordHash),
        true,
      );
    });

    it('rejects an invalid account ID', async () => {
      const response = await request(app)
        .patch('/api/admin/accounts/abc')
        .set('Authorization', authHeader())
        .send({ isActive: false });

      assert.equal(response.status, 400);
      assert.equal(response.body.error.code, 'VALIDATION_ERROR');
    });

    it('rejects an empty update body', async () => {
      const response = await request(app)
        .patch('/api/admin/accounts/2')
        .set('Authorization', authHeader())
        .send({});

      assert.equal(response.status, 400);
      assert.equal(response.body.error.code, 'VALIDATION_ERROR');
    });

    it('rejects unknown update fields', async () => {
      const response = await request(app)
        .patch('/api/admin/accounts/2')
        .set('Authorization', authHeader())
        .send({
          isActive: false,
          role: 'ADMIN',
        });

      assert.equal(response.status, 400);
      assert.equal(response.body.error.code, 'VALIDATION_ERROR');
    });

    it('rejects temporary passwords above 72 UTF-8 bytes on create and reset, and invalid member IDs', async () => {
      const longPassword = 'é'.repeat(37);
      for (const input of [
        { ...validAccountInput, password: longPassword },
        { ...validAccountInput, memberId: 2_147_483_648 },
      ]) {
        const response = await request(app).post('/api/admin/accounts').set('Authorization', authHeader()).send(input);
        assert.equal(response.status, 400);
        assert.equal(response.body.error.code, 'VALIDATION_ERROR');
        assert.equal(createdAccount, null);
      }
      const reset = await request(app).patch('/api/admin/accounts/2').set('Authorization', authHeader()).send({ newPassword: longPassword });
      assert.equal(reset.status, 400);
      assert.equal(reset.body.error.code, 'VALIDATION_ERROR');
      assert.equal(accounts[1].sessionVersion, undefined);
    });

    it('rejects a password shorter than eight characters', async () => {
      const response = await request(app)
        .patch('/api/admin/accounts/2')
        .set('Authorization', authHeader())
        .send({ newPassword: 'short' });

      assert.equal(response.status, 400);
      assert.equal(response.body.error.code, 'VALIDATION_ERROR');
    });

    it('returns 404 when the account does not exist', async () => {
      const response = await request(app)
        .patch('/api/admin/accounts/999')
        .set('Authorization', authHeader())
        .send({ isActive: false });

      assert.equal(response.status, 404);
      assert.equal(response.body.success, false);
      assert.equal(response.body.error.code, 'ACCOUNT_NOT_FOUND');
    });

    it('rejects PATCH requests from ANGGOTA', async () => {
      const response = await request(app)
        .patch('/api/admin/accounts/2')
        .set('Authorization', authHeader(100))
        .send({ isActive: false });

      assert.equal(response.status, 403);
      assert.equal(response.body.error.code, 'FORBIDDEN');
    });

    it('requires authentication for PATCH', async () => {
      const response = await request(app)
        .patch('/api/admin/accounts/2')
        .send({ isActive: false });

      assert.equal(response.status, 401);
      assert.equal(
        response.body.error.code,
        'AUTHENTICATION_REQUIRED',
      );
    });
  });
});
