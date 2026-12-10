import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { CookieOptions, Request, Response } from 'express';
import { CurrentUser, MAX_DOCUMENT_BYTES, Public } from '../common';
import type { RequestUser } from '../common';
import {
  AGENT_DOCUMENT_FIELDS,
  BUYER_ID_FIELD,
} from '../verification/verification.service';
import type { UploadedFileMap } from '../verification/verification.service';
import { AuthService } from './auth.service';
import {
  AuthResponseDto,
  AuthUserDto,
  LogoutResponseDto,
  RegisterResponseDto,
} from './dto/auth-response.dto';
import { ForgotPasswordDto, LoginDto, RefreshDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

const REFRESH_COOKIE_NAME = 'refresh_token';
const REFRESH_COOKIE_PATH = '/api/auth';
const REFRESH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Refresh-token transport (REFRESH_TOKEN_TRANSPORT):
 * - cookie (default): httpOnly cookie on /api/auth. Vercel and Render are
 *   different sites, so production needs COOKIE_SAME_SITE=none (Secure).
 * - body: the token is returned in the JSON body and sent back in the body
 *   of POST /auth/refresh and /auth/logout, for browsers that block
 *   third-party cookies. The front-end keeps it in sessionStorage.
 * Refresh and logout accept the token from either place.
 */
@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @UseInterceptors(
    FileFieldsInterceptor([...AGENT_DOCUMENT_FIELDS, BUYER_ID_FIELD], {
      limits: {
        fileSize: MAX_DOCUMENT_BYTES,
        files: AGENT_DOCUMENT_FIELDS.length + 1,
      },
    }),
  )
  @ApiConsumes('application/json', 'multipart/form-data')
  @ApiOperation({
    summary:
      'Create a client (active) or agent (pending admin approval) account. Does not sign in.',
  })
  @ApiResponse({ status: 201, type: RegisterResponseDto })
  register(
    @Body() dto: RegisterDto,
    @UploadedFiles() files?: UploadedFileMap,
  ): Promise<RegisterResponseDto> {
    return this.authService.register(dto, files);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({
    default: {
      limit: 5,
      ttl: 60_000,
      getTracker: (req: Record<string, unknown>) => {
        const ip =
          typeof req.ip === 'string' && req.ip.length > 0 ? req.ip : 'unknown';
        const body = req.body as Record<string, unknown> | undefined;
        const email =
          typeof body?.email === 'string'
            ? body.email.trim().toLowerCase()
            : '';
        return `${ip}:${email}`;
      },
    },
  })
  @ApiOperation({
    summary:
      'Log in. Pending agents get a limited session (status "pending"). Optional "role" checks the sign-in tab.',
  })
  @ApiResponse({ status: 200, type: AuthResponseDto })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    const result = await this.authService.login(dto);
    return this.respondWithSession(res, result);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate the refresh token and issue an access token' })
  @ApiResponse({ status: 200, type: AuthResponseDto })
  async refresh(
    @Req() req: Request,
    @Body() dto: RefreshDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    const result = await this.authService.refresh(
      this.extractRefreshToken(req, dto),
    );
    return this.respondWithSession(res, result);
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke the refresh token and clear the cookie' })
  @ApiResponse({ status: 200, type: LogoutResponseDto })
  async logout(
    @Req() req: Request,
    @Body() dto: RefreshDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<LogoutResponseDto> {
    await this.authService.logout(this.extractRefreshToken(req, dto));
    res.clearCookie(REFRESH_COOKIE_NAME, this.getBaseCookieOptions());
    return { loggedOut: true };
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @ApiOperation({
    summary:
      'Ask an admin for a password reset (no email service; same answer for unknown emails)',
  })
  forgotPassword(
    @Body() dto: ForgotPasswordDto,
  ): Promise<{ requested: true; message: string }> {
    return this.authService.forgotPassword(dto.email);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get the currently authenticated user profile' })
  @ApiResponse({ status: 200, type: AuthUserDto })
  me(@CurrentUser() user: RequestUser): Promise<AuthUserDto> {
    return this.authService.me(user.id);
  }

  private respondWithSession(
    res: Response,
    result: AuthResponseDto & { refreshToken: string },
  ): AuthResponseDto {
    const response: AuthResponseDto = {
      accessToken: result.accessToken,
      expiresIn: result.expiresIn,
      user: result.user,
    };
    if (this.usesBodyTransport()) {
      response.refreshToken = result.refreshToken;
    } else {
      res.cookie(REFRESH_COOKIE_NAME, result.refreshToken, {
        ...this.getBaseCookieOptions(),
        maxAge: REFRESH_COOKIE_MAX_AGE_MS,
      });
    }
    return response;
  }

  private extractRefreshToken(req: Request, dto?: RefreshDto): string | undefined {
    const cookies = req.cookies as Record<string, unknown> | undefined;
    const cookieToken = cookies?.[REFRESH_COOKIE_NAME];
    if (typeof cookieToken === 'string' && cookieToken.length > 0) {
      return cookieToken;
    }
    const bodyToken = dto?.refreshToken;
    return typeof bodyToken === 'string' && bodyToken.length > 0
      ? bodyToken
      : undefined;
  }

  private usesBodyTransport(): boolean {
    return (
      this.configService.get<string>('REFRESH_TOKEN_TRANSPORT', 'cookie') ===
      'body'
    );
  }

  private getBaseCookieOptions(): CookieOptions {
    const nodeEnv = this.configService.get<string>('NODE_ENV', 'development');
    const sameSite = this.configService.get<'lax' | 'strict' | 'none'>(
      'COOKIE_SAME_SITE',
      'lax',
    );

    return {
      httpOnly: true,
      secure: nodeEnv === 'production' || sameSite === 'none',
      sameSite,
      path: REFRESH_COOKIE_PATH,
    };
  }
}
