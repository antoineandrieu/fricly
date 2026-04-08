import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@Injectable()
export class HouseholdsService {
  constructor(private prisma: PrismaService) {}

  async create(name: string, userId: string) {
    const household = await this.prisma.household.create({
      data: {
        name,
        members: {
          create: {
            userId,
            role: 'ADMIN',
          },
        },
      },
      include: {
        members: {
          include: { user: true },
        },
      },
    });

    await this.createDefaultCategories(household.id);
    return household;
  }

  async getById(id: string, userId: string) {
    const membership = await this.prisma.householdMember.findFirst({
      where: { householdId: id, userId },
      include: { household: { include: { members: { include: { user: true } } } } },
    });

    if (!membership) {
      throw new NotFoundException('Household not found or access denied');
    }

    return membership.household;
  }

  async list(userId: string) {
    const memberships = await this.prisma.householdMember.findMany({
      where: { userId },
      include: { household: true },
    });

    return memberships.map(m => m.household);
  }

  async addMember(householdId: string, email: string, role: string, adminUserId: string) {
    const adminMembership = await this.prisma.householdMember.findFirst({
      where: { householdId, userId: adminUserId, role: 'ADMIN' },
    });

    if (!adminMembership) {
      throw new BadRequestException('Only admins can add members');
    }

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const existingMember = await this.prisma.householdMember.findFirst({
      where: { householdId, userId: user.id },
    });

    if (existingMember) {
      throw new BadRequestException('User is already a member');
    }

    return this.prisma.householdMember.create({
      data: {
        userId: user.id,
        householdId,
        role: role as any,
      },
      include: { user: true },
    });
  }

  async removeMember(householdId: string, memberUserId: string, adminUserId: string) {
    const adminMembership = await this.prisma.householdMember.findFirst({
      where: { householdId, userId: adminUserId, role: 'ADMIN' },
    });

    if (!adminMembership) {
      throw new BadRequestException('Only admins can remove members');
    }

    return this.prisma.householdMember.delete({
      where: {
        userId_householdId: {
          userId: memberUserId,
          householdId,
        },
      },
    });
  }

  async getHouseholdByUserId(userId: string) {
    const membership = await this.prisma.householdMember.findFirst({
      where: { userId },
      include: { household: true },
    });
    return membership?.household;
  }

  private async createDefaultCategories(householdId: string) {
    const defaults = [
      { name: 'Groceries', icon: '🛒', color: '#22c55e', type: 'DEBIT' },
      { name: 'Entertainment', icon: '🎬', color: '#a855f7', type: 'DEBIT' },
      { name: 'Transport', icon: '🚗', color: '#f97316', type: 'DEBIT' },
      { name: 'Food & Drink', icon: '🍽️', color: '#eab308', type: 'DEBIT' },
      { name: 'Utilities', icon: '💡', color: '#3b82f6', type: 'DEBIT' },
      { name: 'Shopping', icon: '🛍️', color: '#ec4899', type: 'DEBIT' },
      { name: 'Health', icon: '🏥', color: '#ef4444', type: 'DEBIT' },
      { name: 'Income', icon: '💰', color: '#10b981', type: 'CREDIT' },
    ];

    for (const cat of defaults) {
      await this.prisma.category.create({
        data: { name: cat.name, icon: cat.icon, color: cat.color, type: cat.type as any, isDefault: true },
      });
    }
  }
}