import 'reflect-metadata';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AccessService } from '../../application/use-cases/access.service';
import { InsightsService } from '../../application/use-cases/insights.service';
import { buildWorld, H } from '../../test-utils/family-fixture';
import { InsightsController } from './insights.controller';

const request = (userId: string) => ({ user: { userId } });

function setup() {
  const world = buildWorld();
  const access = new AccessService(world.prisma);
  const service = { getDashboard: jest.fn().mockResolvedValue({ period: '2026-02' }) } as unknown as InsightsService;
  return { ...world, service, controller: new InsightsController(service, access) };
}

describe('InsightsController dashboard endpoint', () => {
  it('resolves household access before calling the month-aware aggregate', async () => {
    const { controller, service } = setup();

    await expect(controller.dashboard(request('alice'), H, '2026-02')).resolves.toEqual({ period: '2026-02' });
    expect(service.getDashboard).toHaveBeenCalledWith(expect.any(Object), new Date('2026-02-01T00:00:00.000Z'));
  });

  it.each(['2026-2', '2026-13', '2026-00', 'nope'])('rejects malformed month %p with 400', async (month) => {
    const { controller, service } = setup();

    await expect(controller.dashboard(request('alice'), H, month)).rejects.toBeInstanceOf(BadRequestException);
    expect(service.getDashboard).not.toHaveBeenCalled();
  });

  it.each([undefined, ' ', 'household-2'])('hides missing or foreign households with 404 before aggregation (%p)', async (household) => {
    const { controller, service } = setup();

    await expect(controller.dashboard(request('alice'), household, '2026-02')).rejects.toBeInstanceOf(NotFoundException);
    expect(service.getDashboard).not.toHaveBeenCalled();
  });
});
