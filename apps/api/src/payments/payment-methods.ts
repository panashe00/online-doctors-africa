import { BadRequestException, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { PaymentsRepository } from './payments.repository';
import { ProviderRegistry } from './provider-registry';
import type { PaymentFieldDto, PaymentMethodDto } from './payment.dto';

const fieldSchema = z.object({
  key: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*$/),
  labelKey: z.string(),
  type: z.enum(['select', 'text']),
  options: z.array(z.object({ value: z.string(), labelKey: z.string() })).optional(),
});
@Injectable()
export class PaymentMethods {
  constructor(
    private readonly repo: PaymentsRepository,
    private readonly providers: ProviderRegistry
  ) {}
  async list(): Promise<PaymentMethodDto[]> {
    const configs = await this.repo.methods();
    return configs
      .filter((c) => this.providers.has(c.provider))
      .map((c) => {
        const provider = this.providers.get(c.provider);
        const fields = z.array(fieldSchema).parse(c.fields) as PaymentFieldDto[];
        if (
          !provider.capabilities.supportedMethods.includes(c.id) ||
          !['single', 'confirm'].includes(c.flow)
        )
          throw new Error('Invalid payment method configuration');
        return {
          id: c.id,
          labelKey: c.labelKey,
          flow: c.flow as 'single' | 'confirm',
          fields,
          supportsAuthCapture: provider.capabilities.supportsAuthCapture,
          supportsPayout: provider.capabilities.supportsPayout,
        };
      });
  }
  async validate(id: string, values: Record<string, string>) {
    const config = (await this.repo.methods()).find((c) => c.id === id);
    const method = (await this.list()).find((m) => m.id === id);
    if (!config || !method) throw new BadRequestException('Unsupported payment method');
    if (Object.keys(values).some((key) => !method.fields.some((f) => f.key === key)))
      throw new BadRequestException('Unknown payment field');
    for (const field of method.fields) {
      const value = values[field.key];
      if (
        typeof value !== 'string' ||
        !value.length ||
        value.length > 256 ||
        (field.type === 'select' && !field.options?.some((o) => o.value === value))
      )
        throw new BadRequestException('Invalid payment field');
    }
    return { provider: this.providers.get(config.provider), method };
  }
}
