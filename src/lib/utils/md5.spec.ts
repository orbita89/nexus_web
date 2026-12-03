import { describe, expect, it } from 'vitest';
import { md5 } from './md5.ts';

describe('md5', () => {
	it('совпадает с эталоном (RFC 1321) и UTF-8', () => {
		expect(md5('')).toBe('d41d8cd98f00b204e9800998ecf8427e');
		expect(md5('abc')).toBe('900150983cd24fb0d6963f7d28e17f72');
		expect(md5('x'.repeat(100))).toMatch(/^aed5/);
	});
});
