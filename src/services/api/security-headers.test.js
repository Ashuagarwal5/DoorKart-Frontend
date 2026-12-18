import { describe, expect, it } from 'vitest';

import nextConfig, { securityHeaders } from '../../../next.config';

const byKey = (headers) => Object.fromEntries(headers.map((header) => [header.key, header.value]));
const directives = (csp) => Object.fromEntries(csp.split('; ').map((part) => { const [name, ...values] = part.split(' '); return [name, values]; }));

describe('admin panel security headers', () => {
  it('applies to every path, including the proxied API and uploads', async () => {
    const rules = await nextConfig.headers();
    expect(rules).toHaveLength(1);
    expect(rules[0].source).toBe('/:path*');
    expect(byKey(rules[0].headers)).toHaveProperty('Content-Security-Policy');
  });

  it('allows only what the panel uses, in production', () => {
    const headers = byKey(securityHeaders('production'));
    const csp = directives(headers['Content-Security-Policy']);
    expect(csp['default-src']).toEqual(["'self'"]);
    expect(csp['script-src']).toEqual(["'self'", "'unsafe-inline'"]);
    // Product pictures and videos: uploads through this panel, or picture links from other HTTPS sites.
    expect(csp['img-src']).toEqual(["'self'", 'data:', 'blob:', 'https:']);
    expect(csp['media-src']).toEqual(["'self'", 'data:', 'blob:', 'https:']);
    expect(csp['connect-src']).toEqual(["'self'"]);
    expect(csp['object-src']).toEqual(["'none'"]);
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
    expect(csp['form-action']).toEqual(["'self'"]);
    expect(csp['base-uri']).toEqual(["'self'"]);
    expect(csp).toHaveProperty('upgrade-insecure-requests');
    expect(headers['X-Frame-Options']).toBe('DENY');
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['Permissions-Policy']).toContain('camera=()');
    expect(headers['Strict-Transport-Security']).toBe('max-age=31536000');
  });

  it('relaxes only what development tools need, and sends no HTTPS-only rules on a local http address', () => {
    const headers = byKey(securityHeaders('development'));
    const csp = directives(headers['Content-Security-Policy']);
    expect(csp['script-src']).toContain("'unsafe-eval'");
    expect(csp['connect-src']).toEqual(["'self'", 'ws:', 'wss:']);
    expect(csp).not.toHaveProperty('upgrade-insecure-requests');
    expect(headers).not.toHaveProperty('Strict-Transport-Security');
  });
});
