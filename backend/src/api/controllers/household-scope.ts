import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AccessService } from '../../application/use-cases/access.service';

/** Validates the X-Household-Id header and returns the ACL predicate for the caller. */
export async function resolveAccountWhere(
  accessService: AccessService,
  userId: string,
  householdId: string | undefined,
): Promise<Prisma.AccountWhereInput> {
  const id = requireHouseholdHeader(householdId);
  await accessService.requireHouseholdMember(userId, id);
  return accessService.accessibleAccountWhere(userId, id);
}

export function requireHouseholdHeader(householdId: string | undefined): string {
  if (!householdId?.trim()) throw new NotFoundException('Household not found');
  return householdId;
}
