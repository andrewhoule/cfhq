import { readFileSync } from 'node:fs';

export default {
  localFavicon: process.env.ELEVENTY_ENV !== "production"
    ? readFileSync(new URL('../assets/favicon.svg', import.meta.url), 'base64')
    : null,
  localEmail: process.env.NETLIFY_DEV === "true",
  neonSignup: process.env.ELEVENTY_ENV !== "production"
    && process.env.NEON_BRANCH === "development"
    && Boolean(process.env.NEON_AUTH_BASE_URL),
  developmentSync: process.env.ELEVENTY_ENV !== "production"
    && process.env.NETLIFY_DEV === "true"
    && process.env.NEON_BRANCH === "development"
    && Boolean(process.env.PRODUCTION_SYNC_DATABASE_URL),
  environment: process.env.ELEVENTY_ENV || "development",
};
