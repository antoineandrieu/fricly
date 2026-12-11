import { ForbiddenException } from '@nestjs/common';
import { AuthController } from './auth.controller';

describe('AuthController public signup flag', () => {
  const original = process.env.PUBLIC_SIGNUP_ENABLED;
  const authService: any = {
    register: jest.fn().mockResolvedValue({ token: 't' }),
    login: jest.fn().mockResolvedValue({ token: 'l' }),
  };
  const dto = { email: 'a@b.fr', password: 'pw', name: 'A' };

  beforeEach(() => jest.clearAllMocks());
  afterEach(() => {
    if (original === undefined) delete process.env.PUBLIC_SIGNUP_ENABLED;
    else process.env.PUBLIC_SIGNUP_ENABLED = original;
  });

  it('rejects registration by default', () => {
    delete process.env.PUBLIC_SIGNUP_ENABLED;
    expect(() => new AuthController(authService).register(dto)).toThrow(ForbiddenException);
    expect(authService.register).not.toHaveBeenCalled();
  });

  it.each(['false', '', '1', 'TRUE '])('stays closed for %p', (value) => {
    process.env.PUBLIC_SIGNUP_ENABLED = value;
    expect(() => new AuthController(authService).register(dto)).toThrow(ForbiddenException);
  });

  it('registers when PUBLIC_SIGNUP_ENABLED=true', async () => {
    process.env.PUBLIC_SIGNUP_ENABLED = 'true';
    await expect(new AuthController(authService).register(dto)).resolves.toEqual({ token: 't' });
    expect(authService.register).toHaveBeenCalledWith('a@b.fr', 'pw', 'A');
  });

  it('keeps login working while signup is closed', async () => {
    delete process.env.PUBLIC_SIGNUP_ENABLED;
    await expect(new AuthController(authService).login({ email: 'a@b.fr', password: 'pw' })).resolves.toEqual({ token: 'l' });
  });
});
