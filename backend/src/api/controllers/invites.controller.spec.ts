import { InvitesController } from './invites.controller';

describe('InvitesController', () => {
  it('accepts an invite without a household selection header', async () => {
    const householdsService: any = { acceptInvite: jest.fn().mockResolvedValue({ id: 'member-1' }) };
    const controller = new InvitesController(householdsService);

    await expect(controller.accept('opaque-token', { user: { userId: 'user-1' } })).resolves.toEqual({ id: 'member-1' });
    expect(householdsService.acceptInvite).toHaveBeenCalledWith('opaque-token', 'user-1');
  });
});
