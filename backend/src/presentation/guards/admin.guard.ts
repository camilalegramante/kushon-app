import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UseGuards,
} from '@nestjs/common';
import { Role } from '../../domain/value-objects/enums';
import { JwtAuthGuard } from './jwt-auth.guard';

/** Needs req.user, so it must run after JwtAuthGuard: use @AdminOnly(). */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { user } = context
      .switchToHttp()
      .getRequest<{ user: { roles: string[] } }>();
    if (!user.roles.includes(Role.ADMIN)) {
      throw new ForbiddenException('Acesso restrito a administradores');
    }
    return true;
  }
}

/** 401 without a valid token, 403 when the user is not an admin. */
export const AdminOnly = () =>
  applyDecorators(UseGuards(JwtAuthGuard, AdminGuard));
