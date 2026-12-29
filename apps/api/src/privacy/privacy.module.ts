import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { PrivacyController } from './privacy.controller';
import { PrivacyService } from './privacy.service';

@Module({ imports: [IdentityModule], controllers: [PrivacyController], providers: [PrivacyService] })
export class PrivacyModule {}
