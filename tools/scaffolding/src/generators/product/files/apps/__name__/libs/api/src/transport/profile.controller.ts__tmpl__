import { Controller, Get, Inject, Req } from '@nestjs/common';
import { ApiOkResponse, ApiProperty } from '@nestjs/swagger';
import type { Request } from 'express';
import type { ProductIdentity as Identity } from '@application-foundation/shared-identity/consumer';
import { sessionUser } from './request-access';
import { AUTH } from './tokens';

export class ProfileDto {
  @ApiProperty({ type: String }) name!: string;
}

@Controller('profile')
export class ProfileController {
  constructor(@Inject(AUTH) private readonly auth: Identity) {}
  @Get()
  @ApiOkResponse({ type: ProfileDto })
  async profile(@Req() req: Request): Promise<ProfileDto> {
    const user = await sessionUser(this.auth, req);
    return { name: user.name };
  }
}
