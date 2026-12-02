import { describe, expect, it } from 'vitest';
import edgeSource from '../../supabase/functions/bazar-merchant/index.ts?raw';
import { clientIp, trustedIpHeader, UNKNOWN_IP } from '../../supabase/functions/bazar-merchant/signup';

const h = (values: Record<string, string>) => ({ get: (name: string) => values[name.toLowerCase()] ?? null });
const forged = { 'x-forwarded-for': '203.0.113.66', 'x-real-ip': '203.0.113.77', 'cf-connecting-ip': '203.0.113.88' };

describe('trusted client address for the sign-up limit (M-02 / C5)', () => {
  it('Supabase Cloud default: only cf-connecting-ip (set and overwritten by Cloudflare) is read', () => {
    expect(trustedIpHeader(undefined)).toBe('cf-connecting-ip');
    expect(clientIp(h({ 'cf-connecting-ip': '198.51.100.7', 'x-real-ip': '203.0.113.1', 'x-forwarded-for': '203.0.113.2' }))).toBe('198.51.100.7');
    // Without the platform header, forged x-real-ip / x-forwarded-for never become the key.
    expect(clientIp(h({ 'x-real-ip': '203.0.113.1', 'x-forwarded-for': '203.0.113.2' }))).toBe(UNKNOWN_IP);
  });

  it('local stack (x-real-ip set by the gateway): forged cf-connecting-ip and x-forwarded-for are ignored', () => {
    const header = trustedIpHeader('X-Real-IP');
    expect(header).toBe('x-real-ip');
    const keys = [1, 2, 3].map((i) => clientIp(h({ ...forged, 'cf-connecting-ip': `203.0.113.${i}`, 'x-forwarded-for': `192.0.2.${i}`, 'x-real-ip': '172.18.0.1' }), header));
    expect(new Set(keys)).toEqual(new Set(['172.18.0.1']));
  });

  it('x-forwarded-for mode uses the right-most hop (appended by the proxy), never the caller-written left-most one', () => {
    const header = trustedIpHeader('x-forwarded-for');
    expect(clientIp(h({ 'x-forwarded-for': '6.6.6.6, 198.51.100.9' }), header)).toBe('198.51.100.9');
    expect(clientIp(h({ 'x-forwarded-for': '7.7.7.7, 198.51.100.9' }), header)).toBe('198.51.100.9');
  });

  it('unknown configuration falls back to cf-connecting-ip, never to a caller-controlled header', () => {
    expect(trustedIpHeader('x-client-ip')).toBe('cf-connecting-ip');
    expect(trustedIpHeader('')).toBe('cf-connecting-ip');
  });

  it('malformed or injected values go to the shared limited bucket; IPv6 is normalized', () => {
    for (const bad of ['', 'unknown', '1.2.3', '999.1.1.1', '1.2.3.4; drop', '<script>', 'a'.repeat(60) + ':1']) {
      expect(clientIp(h({ 'cf-connecting-ip': bad }))).toBe(UNKNOWN_IP);
    }
    expect(clientIp(h({ 'cf-connecting-ip': ' 2001:DB8::1 ' }))).toBe('2001:db8::1');
  });

  it('the Edge Function passes the configured header to clientIp', () => {
    expect(edgeSource).toContain("trustedIpHeader(Deno.env.get('BAZAR_CLIENT_IP_HEADER'))");
    expect(edgeSource).toContain('clientIp(req.headers, CLIENT_IP_HEADER)');
  });
});
