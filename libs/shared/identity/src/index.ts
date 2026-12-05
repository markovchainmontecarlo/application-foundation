import { betterAuth, type BetterAuthPlugin } from 'better-auth';
import { username } from 'better-auth/plugins';
import { Pool } from 'pg';
import nodemailer from 'nodemailer';
import { z } from 'zod';

export function readEnvironment(env: NodeJS.ProcessEnv = process.env) {
  return z
    .object({
      DATABASE_URL: z.url(),
      BETTER_AUTH_SECRET: z.string().min(32),
      BETTER_AUTH_URL: z.url(),
      WEB_ORIGIN: z.url(),
      TRUSTED_ORIGINS: z
        .string()
        .default('http://127.0.0.1:4400')
        .refine((value) =>
          value
            .split(',')
            .every((origin) => z.url().safeParse(origin.trim()).success),
        ),
      PORT: z.coerce.number().int().min(1).max(65535).default(4401),
      SMTP_URL: z.url(),
      MAIL_FROM: z.string().min(1),
      GOOGLE_CLIENT_ID: z.string().optional(),
      GOOGLE_CLIENT_SECRET: z.string().optional(),
    })
    .refine(
      (v) => Boolean(v.GOOGLE_CLIENT_ID) === Boolean(v.GOOGLE_CLIENT_SECRET),
      'Supply both Google credentials or neither',
    )
    .parse(env);
}
export function createIdentity(
  env: ReturnType<typeof readEnvironment>,
  pool: Pool,
  additionalPlugins: BetterAuthPlugin[] = [],
) {
  const mail = nodemailer.createTransport(env.SMTP_URL);
  return betterAuth({
    database: pool,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins: env.TRUSTED_ORIGINS.split(',').map((origin) =>
      origin.trim(),
    ),
    plugins: [username(), ...additionalPlugins],
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      sendResetPassword: async ({ user, url }) => {
        await mail.sendMail({
          from: env.MAIL_FROM,
          to: user.email,
          subject: 'Reset your password',
          text: url,
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) => {
        await mail.sendMail({
          from: env.MAIL_FROM,
          to: user.email,
          subject: 'Verify your email',
          text: url,
        });
      },
    },
    socialProviders:
      env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
        ? {
            google: {
              clientId: env.GOOGLE_CLIENT_ID,
              clientSecret: env.GOOGLE_CLIENT_SECRET,
            },
          }
        : {},
  });
}
export type Identity = ReturnType<typeof createIdentity>;
