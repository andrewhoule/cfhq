import { createAuthClient } from "@neon/auth";

export const auth = createAuthClient(new URL("/api/auth", window.location.origin).href);
