import { defineConfig } from "drizzle-kit";

/**
 * drizzle-kit reads every module's tables and writes SQL migrations to
 * ./migrations. Run `bun run db:generate` after changing a *.tables.ts file;
 * the server applies new migrations on start.
 */
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/modules/*/*.tables.ts",
  out: "./migrations",
});
