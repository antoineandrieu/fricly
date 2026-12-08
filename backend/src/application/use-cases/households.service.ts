import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AccountAccessRole, HouseholdRole, Prisma, TransactionType } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AccessService } from './access.service';

type CreateInviteInput = {
  householdId: string;
  email: string;
  role: HouseholdRole;
};

@Injectable()
export class HouseholdsService {
  constructor(
    private prisma: PrismaService,
    private accessService: AccessService,
  ) {}

  async create(name: string, userId: string) {
    const household = await this.prisma.household.create({
      data: {
        name,
        members: { create: { userId, role: HouseholdRole.ADMIN } },
      },
      include: { members: { include: { user: { select: { id: true, email: true, name: true } } } } },
    });

    await this.createDefaultCategories(household.id);
    return household;
  }

  async getById(id: string, userId: string) {
    const membership = await this.prisma.householdMember.findFirst({
      where: { householdId: id, userId },
      include: { household: { include: { members: { include: { user: { select: { id: true, email: true, name: true } } } } } } },
    });

    if (!membership) throw new NotFoundException('Foyer introuvable.');
    return membership.household;
  }

  async list(userId: string) {
    const memberships = await this.prisma.householdMember.findMany({
      where: { userId },
      include: { household: true },
    });
    return memberships.map((membership) => membership.household);
  }

  async listMembers(householdId: string, requesterId: string) {
    await this.accessService.requireHouseholdMember(requesterId, householdId);
    return this.prisma.householdMember.findMany({
      where: { householdId },
      include: { user: { select: { id: true, email: true, name: true } } },
    });
  }

  async listInvites(householdId: string, requesterId: string) {
    await this.requireAdmin(householdId, requesterId);
    return this.prisma.householdInvite.findMany({
      where: { householdId, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async listGuardians(householdId: string, requesterId: string) {
    await this.accessService.requireHouseholdMember(requesterId, householdId);
    return this.prisma.childGuardian.findMany({
      where: { householdId },
      select: { childUserId: true, guardianUserId: true },
    });
  }

  async addMember(householdId: string, email: string, role: HouseholdRole, adminUserId: string) {
    await this.requireAdmin(householdId, adminUserId);
    const normalizedEmail = this.normalizeEmail(email);
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
      select: { id: true },
    });
    if (!user) throw new NotFoundException('Compte introuvable.');

    const existingMember = await this.prisma.householdMember.findFirst({ where: { householdId, userId: user.id } });
    if (existingMember) throw new BadRequestException('Cette personne fait déjà partie du foyer.');

    return this.prisma.householdMember.create({
      data: { userId: user.id, householdId, role: this.requireRole(role) },
      include: { user: { select: { id: true, email: true, name: true } } },
    });
  }

  async removeMember(householdId: string, memberUserId: string, adminUserId: string) {
    await this.requireAdmin(householdId, adminUserId);
    if (memberUserId === adminUserId) throw new BadRequestException('Vous ne pouvez pas vous retirer du foyer.');

    return this.prisma.$transaction(async (tx) => {
      const target = await tx.householdMember.findUnique({
        where: { userId_householdId: { userId: memberUserId, householdId } },
      });
      if (!target) throw new NotFoundException('Membre introuvable.');

      if (target.role === HouseholdRole.ADMIN) {
        const admins = await tx.householdMember.count({ where: { householdId, role: HouseholdRole.ADMIN } });
        if (admins <= 1) throw new ConflictException('Impossible de retirer le dernier administrateur du foyer.');
      }

      const owned = await tx.accountAccess.findMany({
        where: { userId: memberUserId, role: AccountAccessRole.OWNER, account: { householdId } },
        select: { accountId: true },
      });
      for (const { accountId } of owned) {
        const otherOwners = await tx.accountAccess.count({
          where: { accountId, role: AccountAccessRole.OWNER, userId: { not: memberUserId } },
        });
        if (otherOwners === 0) {
          throw new ConflictException("Cette personne est la dernière propriétaire d'un compte. Transférez la propriété d'abord.");
        }
      }

      await tx.accountAccess.deleteMany({ where: { userId: memberUserId, account: { householdId } } });
      await tx.childGuardian.deleteMany({
        where: { householdId, OR: [{ childUserId: memberUserId }, { guardianUserId: memberUserId }] },
      });
      const user = await tx.user.findUnique({ where: { id: memberUserId }, select: { email: true } });
      if (user) {
        await tx.householdInvite.updateMany({
          where: { householdId, email: this.normalizeEmail(user.email), acceptedAt: null, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      return tx.householdMember.delete({ where: { userId_householdId: { userId: memberUserId, householdId } } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async createInvite(input: CreateInviteInput, requesterId: string) {
    await this.requireAdmin(input.householdId, requesterId);
    const email = this.normalizeEmail(input.email);
    const role = this.requireRole(input.role);
    const user = await this.prisma.user.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true },
    });

    if (user) {
      const existingMember = await this.prisma.householdMember.findUnique({
        where: { userId_householdId: { userId: user.id, householdId: input.householdId } },
      });
      if (existingMember) throw new BadRequestException('Cette personne fait déjà partie du foyer.');
      return this.prisma.householdMember.create({
        data: { householdId: input.householdId, userId: user.id, role },
        include: { user: { select: { id: true, email: true, name: true } } },
      });
    }

    const token = randomBytes(32).toString('base64url');
    const invite = await this.prisma.householdInvite.create({
      data: {
        householdId: input.householdId,
        email,
        role,
        tokenHash: this.hashToken(token),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });
    return {
      id: invite.id,
      householdId: invite.householdId,
      email: invite.email,
      role: invite.role,
      expiresAt: invite.expiresAt,
      token,
    };
  }

  async acceptInvite(rawToken: string, userId: string) {
    const invite = await this.prisma.householdInvite.findUnique({ where: { tokenHash: this.hashToken(rawToken) } });
    if (!invite || invite.expiresAt <= new Date() || invite.acceptedAt || invite.revokedAt) {
      throw new BadRequestException('Cette invitation est expirée, déjà utilisée ou révoquée. Demandez-en une nouvelle à un administrateur.');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || this.normalizeEmail(user.email) !== invite.email) {
      throw new BadRequestException("Cette invitation a été envoyée à une autre adresse e-mail. Connectez-vous avec le compte invité.");
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.householdInvite.updateMany({
          where: { id: invite.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
          data: { acceptedAt: new Date() },
        });
        if (claimed.count !== 1) throw new BadRequestException('Cette invitation est expirée, déjà utilisée ou révoquée. Demandez-en une nouvelle à un administrateur.');

        return tx.householdMember.create({
          data: { householdId: invite.householdId, userId, role: invite.role },
          include: { user: { select: { id: true, email: true, name: true } } },
        });
      });
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') throw new ConflictException('Cette personne fait déjà partie du foyer.');
      throw error;
    }
  }

  async revokeInvite(inviteId: string, requesterId: string) {
    const invite = await this.prisma.householdInvite.findUnique({ where: { id: inviteId } });
    if (!invite) throw new NotFoundException('Invitation introuvable.');
    await this.requireAdmin(invite.householdId, requesterId);
    return this.prisma.householdInvite.update({ where: { id: inviteId }, data: { revokedAt: new Date() },
      select: { id: true, householdId: true, email: true, role: true, expiresAt: true, revokedAt: true },
    });
  }

  async setGuardian(childUserId: string, guardianUserId: string, householdId: string, requesterId: string) {
    await this.requireAdmin(householdId, requesterId);
    const [child, guardian] = await Promise.all([
      this.requireMember(householdId, childUserId),
      this.requireMember(householdId, guardianUserId),
    ]);
    if (child.role !== HouseholdRole.CHILD || guardian.role !== HouseholdRole.ADMIN) {
      throw new BadRequestException("Le responsable doit être administrateur et l'enfant doit être un membre enfant.");
    }
    return this.prisma.childGuardian.upsert({
      where: { householdId_childUserId_guardianUserId: { householdId, childUserId, guardianUserId } },
      create: { householdId, childUserId, guardianUserId },
      update: {},
    });
  }

  async removeGuardian(childUserId: string, guardianUserId: string, householdId: string, requesterId: string) {
    await this.requireAdmin(householdId, requesterId);
    return this.prisma.childGuardian.delete({
      where: { householdId_childUserId_guardianUserId: { householdId, childUserId, guardianUserId } },
    });
  }

  async getHouseholdByUserId(userId: string) {
    const membership = await this.prisma.householdMember.findFirst({ where: { userId }, include: { household: true } });
    return membership?.household;
  }

  private async requireMember(householdId: string, userId: string) {
    await this.accessService.requireHouseholdMember(userId, householdId);
    const membership = await this.prisma.householdMember.findUnique({ where: { userId_householdId: { userId, householdId } } });
    if (!membership) throw new NotFoundException('Foyer introuvable.');
    return membership;
  }

  private async requireAdmin(householdId: string, userId: string) {
    const membership = await this.requireMember(householdId, userId);
    if (membership.role !== HouseholdRole.ADMIN) throw new BadRequestException('Seuls les administrateurs gèrent les membres du foyer.');
  }

  private normalizeEmail(email: string) {
    const normalized = email.trim().toLowerCase();
    if (!normalized) throw new BadRequestException("L'e-mail est obligatoire.");
    return normalized;
  }

  private requireRole(role: HouseholdRole) {
    if (!Object.values(HouseholdRole).includes(role)) throw new BadRequestException('Le rôle est invalide.');
    return role;
  }

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private async createDefaultCategories(householdId: string) {
    const defaults = [
      { name: 'Groceries', icon: '🛒', color: '#22c55e', type: TransactionType.DEBIT },
      { name: 'Entertainment', icon: '🎬', color: '#a855f7', type: TransactionType.DEBIT },
      { name: 'Transport', icon: '🚗', color: '#f97316', type: TransactionType.DEBIT },
      { name: 'Food & Drink', icon: '🍽️', color: '#eab308', type: TransactionType.DEBIT },
      { name: 'Utilities', icon: '💡', color: '#3b82f6', type: TransactionType.DEBIT },
      { name: 'Shopping', icon: '🛍️', color: '#ec4899', type: TransactionType.DEBIT },
      { name: 'Health', icon: '🏥', color: '#ef4444', type: TransactionType.DEBIT },
      { name: 'Income', icon: '💰', color: '#10b981', type: TransactionType.CREDIT },
    ];
    for (const category of defaults) {
      await this.prisma.category.create({ data: { ...category, isDefault: true } });
    }
  }
}
