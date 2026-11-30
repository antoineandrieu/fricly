import { ValidationPipe } from '@nestjs/common';
import { HouseholdRole } from '@prisma/client';
import { AddMemberDto, CreateHouseholdDto, CreateInviteDto, HouseholdsController, SetGuardianDto } from './households.controller';

describe('HouseholdsController payload validation', () => {
  const request = { user: { userId: 'admin-1' } };
  const guardianUserId = 'a2f243ef-ff12-46c8-94a5-0b1b0d9b6e9f';

  function createController() {
    const householdsService: any = {
      addMember: jest.fn().mockResolvedValue({ id: 'member-1' }),
      createInvite: jest.fn().mockResolvedValue({ id: 'invite-1' }),
      setGuardian: jest.fn().mockResolvedValue({ id: 'guardian-link-1' }),
    };
    return { householdsService, controller: new HouseholdsController(householdsService) };
  }

  async function validatedDto<T>(metatype: new () => T, payload: object) {
    const pipe = new ValidationPipe({ whitelist: true, transform: true });
    return pipe.transform(payload, { type: 'body', metatype, data: '' }) as Promise<T>;
  }

  it('passes direct member payload fields through the global whitelist pipe', async () => {
    const { controller, householdsService } = createController();
    const dto = await validatedDto(AddMemberDto, { email: 'member@example.com', role: HouseholdRole.MEMBER, ignored: true });

    await controller.addMember('household-1', dto, request);

    expect(householdsService.addMember).toHaveBeenCalledWith('household-1', 'member@example.com', HouseholdRole.MEMBER, 'admin-1');
  });

  it('passes invitation payload fields through the global whitelist pipe', async () => {
    const { controller, householdsService } = createController();
    const dto = await validatedDto(CreateInviteDto, { email: 'child@example.com', role: HouseholdRole.CHILD, ignored: true });

    await controller.createInvite('household-1', dto, request);

    expect(householdsService.createInvite).toHaveBeenCalledWith({ householdId: 'household-1', email: 'child@example.com', role: HouseholdRole.CHILD }, 'admin-1');
  });

  it('passes guardian payload fields through the global whitelist pipe', async () => {
    const { controller, householdsService } = createController();
    const dto = await validatedDto(SetGuardianDto, { guardianUserId, ignored: true });

    await controller.setGuardian('household-1', 'child-1', dto, request);

    expect(householdsService.setGuardian).toHaveBeenCalledWith('child-1', guardianUserId, 'household-1', 'admin-1');
  });

  it('keeps household name through the whitelist pipe', async () => {
    const { controller, householdsService } = createController();
    householdsService.create = jest.fn().mockResolvedValue({ id: 'h1' });
    const dto = await validatedDto(CreateHouseholdDto, { name: 'Home', ignored: true });

    await controller.create(dto, request);

    expect(householdsService.create).toHaveBeenCalledWith('Home', 'admin-1');
  });

  it('rejects empty household name', async () => {
    await expect(validatedDto(CreateHouseholdDto, {})).rejects.toBeDefined();
  });

  it('trims and lowercases emails in payloads', async () => {
    const dto = await validatedDto(AddMemberDto, { email: '  Member@Example.COM ', role: HouseholdRole.MEMBER });
    expect(dto.email).toBe('member@example.com');
  });

  it.each([
    [AddMemberDto, { email: 'not-an-email', role: HouseholdRole.MEMBER }],
    [AddMemberDto, { email: 'a@example.com', role: HouseholdRole.ADMIN }],
    [AddMemberDto, { email: 'a@example.com', role: 'ROOT' }],
    [CreateInviteDto, { email: 'a@example.com' }],
    [CreateInviteDto, { email: 'a@example.com', role: HouseholdRole.ADMIN }],
    [SetGuardianDto, { guardianUserId: 'not-a-uuid' }],
    [SetGuardianDto, {}],
  ])('rejects invalid payload %#', async (metatype: any, payload: object) => {
    await expect(validatedDto(metatype, payload)).rejects.toBeDefined();
  });
});
