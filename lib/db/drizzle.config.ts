import { defineConfig } from "drizzle-kit";
import path from "path";
import { getDrizzleDatabaseCredentials } from "./src/connection-config";

export default defineConfig({
  schema: path.join(__dirname, "./src/schema/index.ts"),
  dialect: "postgresql",
  dbCredentials: getDrizzleDatabaseCredentials(),
});
