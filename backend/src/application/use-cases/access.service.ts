import { Injectable } from '@nestjs/common';
import { AccountAccessRole } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@Injectable()
export class AccessService {
  constructor(private prisma: PrismaService) {}

  async grantOwnerAccess(accountId: string, userIds: string[]) {
    return Promise.all(userIds.map((userId) => this.prisma.accountAccess.upsert({
      where: { accountId_userId: { accountId, userId } },
      create: { accountId, userId, role: AccountAccessRole.OWNER },
      update: { role: AccountAccessRole.OWNER },
    })));
  }
}