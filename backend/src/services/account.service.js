
import bcrypt from 'bcryptjs';
import { HttpError } from '../utils/httpError.js';
import { createSessionState } from '../utils/sessionState.js';

const ACCOUNT_SELECT = {
  id: true,
  username: true,
  email: true,
  role: true,
  isActive: true,
  memberId: true,
  member: {
    select: {
      id: true,
      fullName: true,
      division: true,
    },
  },
  createdAt: true,
  updatedAt: true,
};

export function createAccountService({ prisma }) {
  return {
    async createAccount({ memberId, username, email, password }) {
      try {
        return await prisma.$transaction(async (tx) => {
          const member = await tx.member.findUnique({
            where: { id: memberId },
            select: {
              id: true,
              fullName: true,
            },
          });

          if (!member) {
            throw new HttpError(
              404,
              'MEMBER_NOT_FOUND',
              'Anggota tidak ditemukan.',
            );
          }

          const existingMemberAccount = await tx.user.findFirst({
            where: { memberId },
            select: { id: true },
          });

          if (existingMemberAccount) {
            throw new HttpError(
              409,
              'MEMBER_ALREADY_HAS_ACCOUNT',
              'Anggota sudah memiliki akun.',
            );
          }

          const existingCredential = await tx.user.findFirst({
            where: {
              OR: [
                { username },
                { email },
              ],
            },
            select: { id: true },
          });

          if (existingCredential) {
            throw new HttpError(
              409,
              'USERNAME_OR_EMAIL_TAKEN',
              'Username atau email sudah digunakan.',
            );
          }

          const passwordHash = await bcrypt.hash(password, 12);

          return tx.user.create({
            data: {
              name: member.fullName,
              username,
              email,
              passwordHash,
              role: 'ANGGOTA',
              memberId,
              isActive: true,
              mustChangePassword: true,
            },
            select: ACCOUNT_SELECT,
          });
        });
      } catch (error) {
        if (error instanceof HttpError) {
          throw error;
        }

        if (error?.code === 'P2003') {
          throw new HttpError(404, 'MEMBER_NOT_FOUND', 'Anggota tidak ditemukan.');
        }

        if (error?.code === 'P2002') {
          const target = error.meta?.target;
          const targets = Array.isArray(target)
            ? target
            : [target];

          if (targets.some((field) => (
            typeof field === 'string' &&
            field.toLowerCase().replace(/[^a-z]/g, '').includes('memberid')
          ))) {
            throw new HttpError(
              409,
              'MEMBER_ALREADY_HAS_ACCOUNT',
              'Anggota sudah memiliki akun.',
            );
          }

          throw new HttpError(
            409,
            'USERNAME_OR_EMAIL_TAKEN',
            'Username atau email sudah digunakan.',
          );
        }

        throw error;
      }
    },

    async listAccounts({ page, limit }) {
      const now = new Date();
      const skip = (page - 1) * limit;

      const accountSelect = {
        ...ACCOUNT_SELECT,
        member: {
          select: {
            id: true,
            fullName: true,
            division: true,
            createdAt: true,
            updatedAt: true,
            assignments: {
              where: {
                event: {
                  is: {
                    endTime: { gt: now },
                  },
                },
              },
              select: {
                event: {
                  select: {
                    startTime: true,
                    endTime: true,
                  },
                },
              },
            },
          },
        },
      };

      const accountFilter = {
        role: { in: ['ADMIN', 'ANGGOTA'] },
      };

      const [accounts, total] = await Promise.all([
        prisma.user.findMany({
          where: accountFilter,
          skip,
          take: limit,
          orderBy: [
            { createdAt: 'desc' },
            { id: 'desc' },
          ],
          select: accountSelect,
        }),
        prisma.user.count({
          where: accountFilter,
        }),
      ]);

      const items = accounts.map((account) => {
        if (!account.member) {
          return account;
        }

        const { assignments, ...member } = account.member;
        const events = assignments.map(({ event }) => event);

        const isWorking = events.some(
          ({ startTime, endTime }) => (
            startTime <= now && now < endTime
          ),
        );

        const upcomingAssignments = events.filter(
          ({ startTime }) => startTime > now,
        );

        return {
          ...account,
          member: {
            ...member,
            status: isWorking
              ? 'BERTUGAS'
              : upcomingAssignments.length > 0
                ? 'AKAN_BERTUGAS'
                : 'KOSONG',
            hasActiveAccount: account.isActive,
            upcomingAssignmentsCount: upcomingAssignments.length,
          },
        };
      });

      return {
        items,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    },

    async updateAccount(id, { isActive, newPassword }) {
      const target = await prisma.user.findUnique({ where: { id }, select: { role: true } });

      if (!target) {
        throw new HttpError(404, 'ACCOUNT_NOT_FOUND', 'Akun tidak ditemukan.');
      }

      if (target.role !== 'ANGGOTA') {
        throw new HttpError(403, 'FORBIDDEN', 'Akun administrator tidak dapat diubah melalui pengelolaan akun anggota.');
      }

      const data = {};

      if (isActive !== undefined) {
        data.isActive = isActive;
      }

      if (newPassword !== undefined) {
        data.passwordHash = await bcrypt.hash(newPassword, 12);
        data.mustChangePassword = true;
      }

      // Rotate all sessions on an explicit status change or password reset.
      Object.assign(data, createSessionState());

      try {
        return await prisma.user.update({
          where: { id, role: 'ANGGOTA' },
          data,
          select: ACCOUNT_SELECT,
        });
      } catch (error) {
        if (error.code === 'P2025') {
          throw new HttpError(
            404,
            'ACCOUNT_NOT_FOUND',
            'Akun tidak ditemukan.',
          );
        }

        throw error;
      }
    },
  };
}
