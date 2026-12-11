// Drizzle Kit config — Postgres only (Step 2). Generates migrations into
// drizzle-pg/ from server/src/schema.ts. DATABASE_URL is only needed for
// push/migrate commands, not for `generate`.
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./server/src/schema.ts",
  out: "./drizzle-pg",
});
