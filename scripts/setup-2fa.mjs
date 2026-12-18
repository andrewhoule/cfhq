import { setupCode } from "../netlify/functions/_shared/admin-factor.js";

const ids = (process.env.NEON_ADMIN_USER_IDS || "").split(",").map(id => id.trim()).filter(Boolean);
if (!ids.length) throw new Error("Configure NEON_ADMIN_USER_IDS first.");
console.log("Private CF HQ setup codes for first enrollment only. Valid for 15–30 minutes.");
for (const id of ids) console.log(id, setupCode(id));
