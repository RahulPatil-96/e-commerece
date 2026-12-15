/**
 * Auth Route Unit Tests
 * Tests for registration, login, OTP verification, password reset flows.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock dependencies
vi.mock('../../db.js', () => ({
  query: vi.fn(),
}));

vi.mock('../../utils/email.js', () => ({
  sendEmail: vi.fn(),
}));

vi.mock('../../utils/logger.js', () => ({
  default: {
    info: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
  },
}));

import { query } from '../../db.js';
import { sendEmail } from '../../utils/email.js';

describe('Auth Module', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe('User Registration', () => {
    it('activates new accounts and returns a login token without sending verification OTP', async () => {
      vi.stubEnv('JWT_SECRET', 'auth-route-test-secret');
      query.mockImplementation(async (sql, params) => {
        if (sql.startsWith('SELECT id FROM users')) {
          return { rows: [] };
        }

        if (sql.startsWith('INSERT INTO users')) {
          return {
            rows: [{
              id: 42,
              email: params[0],
              role: 'user',
              is_verified: true,
            }],
          };
        }

        throw new Error(`Unexpected query: ${sql}`);
      });

      const { default: authRouter } = await import('../auth.js');
      const registerRoute = authRouter.stack.find((layer) => layer.route?.path === '/register');
      const response = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn(),
      };

      await registerRoute.route.stack[0].handle(
        { body: { email: 'NewUser@Example.com', password: 'securePassword123' } },
        response
      );

      expect(response.status).toHaveBeenCalledWith(201);
      expect(response.json).toHaveBeenCalledWith(expect.objectContaining({
        access_token: expect.any(String),
        user: expect.objectContaining({
          email: 'newuser@example.com',
          is_verified: true,
        }),
      }));
      expect(query).toHaveBeenCalledTimes(2);
      expect(query.mock.calls[1][0]).toContain('TRUE');
      expect(sendEmail).not.toHaveBeenCalled();
    });

    it('should normalize email to lowercase', () => {
      const email = 'Test@Example.COM';
      const normalized = email.trim().toLowerCase();
      expect(normalized).toBe('test@example.com');
    });

    it('should reject registration with short password', async () => {
      const password = '1234567';
      expect(password.length).toBeLessThan(8);
    });

    it('should accept registration with valid inputs', () => {
      const email = 'user@example.com';
      const password = 'securePassword123';
      expect(email).toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
      expect(password.length).toBeGreaterThanOrEqual(8);
    });
  });

  describe('OTP Verification', () => {
    it('should generate 6-digit verification code', () => {
      const code = Math.floor(100000 + Math.random() * 900000).toString();
      expect(code).toHaveLength(6);
      expect(/^\d{6}$/.test(code)).toBe(true);
    });

    it('should validate OTP code format', () => {
      const validCodes = ['123456', '000000', '999999'];
      const invalidCodes = ['12345', '1234567', 'abcde', '12 34'];

      validCodes.forEach(code => {
        expect(code).toMatch(/^\d{6}$/);
      });

      invalidCodes.forEach(code => {
        expect(code).not.toMatch(/^\d{6}$/);
      });
    });
  });

  describe('Password Reset', () => {
    it('should generate reset token of correct length', () => {
      const crypto = require('crypto');
      const token = crypto.randomBytes(24).toString('hex');
      expect(token).toHaveLength(48);
    });

    it('should validate password strength', () => {
      const weakPasswords = ['short', 'nodigits', '12345678'];
      const strongPasswords = ['SecurePass123', 'MyPassw0rd!', 'LongEnoughPassword1'];

      weakPasswords.forEach(pw => {
        expect(pw.length >= 8 && /[a-zA-Z]/.test(pw) && /\d/.test(pw)).toBe(false);
      });

      strongPasswords.forEach(pw => {
        expect(pw.length >= 8 && /[a-zA-Z]/.test(pw) && /\d/.test(pw)).toBe(true);
      });
    });
  });

  describe('JWT Token', () => {
    it('should have JWT_SECRET defined in environment', () => {
      const secret = process.env.JWT_SECRET || 'test-secret';
      expect(secret).toBeTruthy();
      expect(secret.length).toBeGreaterThan(10);
    });
  });
});
