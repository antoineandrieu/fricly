import { NotFoundException } from '@nestjs/common';
import { AccountsController } from './accounts.controller';

describe('AccountsController', () => {
  const accountWhere = { householdId: 'household-a', OR: [] };

  function createController() {
    const accountsService: any = {
      list: jest.fn().mockResolvedValue([]),
      getById: jest.fn().mockResolvedValue({ id: 'account-1' }),
    };
    const accessService: any = {
      requireHouseholdMember: jest.fn().mockResolvedValue(undefined),
      accessibleAccountWhere: jest.fn().mockReturnValue(accountWhere),
    };
    return { accountsService, accessService, controller: new AccountsController(accountsService, accessService) as any };
  }

  it('returns not found when X-Household-Id is missing', async () => {
    const { controller, accountsService, accessService } = createController();

    await expect(controller.list({ user: { userId: 'alice' } }, undefined)).rejects.toBeInstanceOf(NotFoundException);
    expect(accessService.requireHouseholdMember).not.toHaveBeenCalled();
    expect(accountsService.list).not.toHaveBeenCalled();
  });

  it('returns not found when X-Household-Id is blank', async () => {
    const { controller, accountsService, accessService } = createController();

    await expect(controller.list({ user: { userId: 'alice' } }, '   ')).rejects.toBeInstanceOf(NotFoundException);
    expect(accessService.requireHouseholdMember).not.toHaveBeenCalled();
    expect(accountsService.list).not.toHaveBeenCalled();
  });

  it('returns not found when a user forges an unjoined household header', async () => {
    const { controller, accountsService, accessService } = createController();
    accessService.requireHouseholdMember.mockRejectedValue(new NotFoundException());

    await expect(controller.list({ user: { userId: 'alice' } }, 'household-bob')).rejects.toBeInstanceOf(NotFoundException);
    expect(accessService.requireHouseholdMember).toHaveBeenCalledWith('alice', 'household-bob');
    expect(accountsService.list).not.toHaveBeenCalled();
  });

  it('uses the selected household and account ACL predicate for a valid list request', async () => {
    const { controller, accountsService, accessService } = createController();

    await controller.list({ user: { userId: 'alice' } }, 'household-a');

    expect(accessService.requireHouseholdMember).toHaveBeenCalledWith('alice', 'household-a');
    expect(accessService.accessibleAccountWhere).toHaveBeenCalledWith('alice', 'household-a');
    expect(accountsService.list).toHaveBeenCalledWith(accountWhere, { userId: 'alice', householdId: 'household-a' });
  });

  it('uses the selected household and account ACL predicate for a valid detail request', async () => {
    const { controller, accountsService, accessService } = createController();

    await controller.get('account-1', { user: { userId: 'alice' } }, 'household-a');

    expect(accessService.requireHouseholdMember).toHaveBeenCalledWith('alice', 'household-a');
    expect(accessService.accessibleAccountWhere).toHaveBeenCalledWith('alice', 'household-a');
    expect(accountsService.getById).toHaveBeenCalledWith('account-1', accountWhere, { userId: 'alice', householdId: 'household-a' });
  });
});
