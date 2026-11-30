import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { HouseholdRole, TransactionType } from '@prisma/client';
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

    if (!membership) throw new NotFoundException('Household not found or access denied');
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
    if (!user) throw new NotFoundException('User not found');

    const existingMember = await this.prisma.householdMember.findFirst({ where: { householdId, userId: user.id } });
    if (existingMember) throw new BadRequestException('User is already a member');

    return this.prisma.householdMember.create({
      data: { userId: user.id, householdId, role: this.requireRole(role) },
      include: { user: { select: { id: true, email: true, name: true } } },
    });
  }

  async removeMember(householdId: string, memberUserId: string, adminUserId: string) {
    await this.requireAdmin(householdId, adminUserId);
    return this.prisma.householdMember.delete({
      where: { userId_householdId: { userId: memberUserId, householdId } },
    });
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
      if (existingMember) throw new BadRequestException('User is already a member');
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
      throw new BadRequestException('Invitation is invalid');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || this.normalizeEmail(user.email) !== invite.email) {
      throw new BadRequestException('Invitation email does not match');
    }

    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.householdInvite.updateMany({
        where: { id: invite.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
        data: { acceptedAt: new Date() },
      });
      if (claimed.count !== 1) throw new BadRequestException('Invitation is invalid');

      return tx.householdMember.create({
        data: { householdId: invite.householdId, userId, role: invite.role },
        include: { user: { select: { id: true, email: true, name: true } } },
      });
    });
  }

  async revokeInvite(inviteId: string, requesterId: string) {
    const invite = await this.prisma.householdInvite.findUnique({ where: { id: inviteId } });
    if (!invite) throw new NotFoundException('Invitation not found');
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
      throw new BadRequestException('Guardian must be an admin and child must be a child member');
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
    if (!membership) throw new NotFoundException('Household not found');
    return membership;
  }

  private async requireAdmin(householdId: string, userId: string) {
    const membership = await this.requireMember(householdId, userId);
    if (membership.role !== HouseholdRole.ADMIN) throw new BadRequestException('Only admins can manage household membership');
  }

  private normalizeEmail(email: string) {
    const normalized = email.trim().toLowerCase();
    if (!normalized) throw new BadRequestException('Email is required');
    return normalized;
  }

  private requireRole(role: HouseholdRole) {
    if (!Object.values(HouseholdRole).includes(role)) throw new BadRequestException('Invalid household role');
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
