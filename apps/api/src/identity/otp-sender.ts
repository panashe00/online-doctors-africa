import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export const OTP_SENDER = Symbol('OTP_SENDER');

export interface OtpSender {
  send(identifier: string, code: string): Promise<void>;
}

@Injectable()
export class ConsoleOtpSender implements OtpSender {
  constructor(@Inject(ConfigService) private readonly config: ConfigService) {}

  async send(_identifier: string, code: string): Promise<void> {
    if (this.config.getOrThrow<string>('NODE_ENV') === 'production') {
      throw new ServiceUnavailableException('OTP delivery is unavailable');
    }
    console.info(`Development OTP ${code}`);
  }
}
