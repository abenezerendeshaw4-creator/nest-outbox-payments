import { BadRequestException } from '@nestjs/common';
import { ProviderRegistry } from './provider.registry';
import { SandboxProvider } from './sandbox.provider';

describe('ProviderRegistry', () => {
  const registry = new ProviderRegistry([new SandboxProvider()]);

  it('returns a registered provider by name', () => {
    expect(registry.get('sandbox')).toBeInstanceOf(SandboxProvider);
  });

  it('rejects unknown providers with a 400', () => {
    expect(() => registry.get('paypal')).toThrow(BadRequestException);
  });
});

describe('SandboxProvider', () => {
  it('derives a reference from the payment id', () => {
    const ref = new SandboxProvider().createReference('0b1c-22');
    expect(ref).toBe('sbx_0b1c22');
  });
});
