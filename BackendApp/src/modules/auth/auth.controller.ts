import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../config/env';
import { AppError } from '../../utils/AppError';
import { authService } from './auth.service';

const REFRESH_COOKIE = 'refreshToken';

function refreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'strict',
    path: '/api/v1/auth',
    maxAge: env.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
  };
}

function clientIp(req: Request): string | undefined {
  return req.ip ?? undefined;
}

export const authController = {
  async login(req: Request, res: Response): Promise<void> {
    const { email, password } = req.body as { email: string; password: string };
    const result = await authService.login(email, password, clientIp(req));
    res.cookie(REFRESH_COOKIE, result.refreshToken, refreshCookieOptions());
    res.json({ data: { accessToken: result.accessToken, user: result.user } });
  },

  async refresh(req: Request, res: Response): Promise<void> {
    const token = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (!token) {
      throw AppError.unauthorized('No refresh token');
    }
    const result = await authService.refresh(token, clientIp(req));
    res.cookie(REFRESH_COOKIE, result.refreshToken, refreshCookieOptions());
    res.json({ data: { accessToken: result.accessToken, user: result.user } });
  },

  async logout(req: Request, res: Response): Promise<void> {
    const token = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    await authService.logout(token);
    res.clearCookie(REFRESH_COOKIE, { path: '/api/v1/auth' });
    res.status(204).send();
  },

  async forgotPassword(req: Request, res: Response): Promise<void> {
    const { email } = req.body as { email: string };
    const resetToken = await authService.forgotPassword(email);
    // In production this token is emailed as a link; never returned in the body.
    if (resetToken && !env.isProduction) {
      res.status(202).json({
        data: {
          message: 'Reset link generated',
          devResetUrl: `${env.WEB_APP_URL}/reset-password?token=${resetToken}`,
        },
      });
      return;
    }
    res.status(202).json({
      data: { message: 'If the account exists, a reset link has been sent' },
    });
  },

  async resetPassword(req: Request, res: Response): Promise<void> {
    const { token, password } = req.body as { token: string; password: string };
    await authService.resetPassword(token, password);
    res.json({ data: { message: 'Password has been reset' } });
  },

  async changePassword(req: Request, res: Response): Promise<void> {
    if (!req.user) throw AppError.unauthorized();
    const { currentPassword, newPassword } = req.body as {
      currentPassword: string;
      newPassword: string;
    };
    await authService.changePassword(req.user.id, currentPassword, newPassword);
    res.json({ data: { message: 'Password changed' } });
  },

  async me(req: Request, res: Response): Promise<void> {
    if (!req.user) throw AppError.unauthorized();
    const user = await authService.me(req.user.id);
    res.json({ data: { user } });
  },
};
