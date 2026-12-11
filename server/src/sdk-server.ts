// Standalone replacement for the `@hatch/space-sdk` server import used by
// server/src/actions.ts. Only the surface actions.ts actually uses:
//   defineAction, z, Ctx, ActionsModule
// defineAction returns the spec object itself (with the SDK brand string),
// so the standalone dispatcher can validate request/response with zod and
// call handler(ctx, args) directly. No SDK runtime is involved.
import { z } from "zod";
import type { BunSQLDatabase } from "drizzle-orm/bun-sql";
import type { BlobClient } from "../../src/blobs";

export { z };

export interface Ctx {
  // Step 2: Postgres (BunSQLDatabase). Actions only use
  // select/insert/update/delete — no SQLite-only get/all/batch/run.
  db: <TSchema extends Record<string, unknown> = Record<string, never>>() => Pick<
    BunSQLDatabase<TSchema>,
    "select" | "insert" | "update" | "delete"
  > & {
    // SQLite batch() shim (synced actions use it for contact deletion
    // and ATM receipt fees): runs the statements in order on Postgres.
    batch: (statements: unknown[]) => Promise<unknown[]>;
  };
  // AI photo check (ATM card unblock selfie). Not available on the
  // standalone Render server — complete() throws and the action
  // reports in Slovak that selfie verification failed; it never
  // silently approves.
  inference: {
    complete: (
      prompt: string,
      opts: unknown,
    ) => Promise<{ faceVisible: boolean; cardVisible: boolean }>;
  };
  blobs: BlobClient;
  viewer?: unknown;
  slug: string;
  invocationId: string;
  spaceDir: string;
  invalidateQueries: (input?: unknown) => void;
  emit: (data: unknown) => void;
  executePrivileged: <T>(contract: unknown, args: unknown) => Promise<T>;
}

export const ACTION_BRAND = "@hatch/space-sdk/action/v1" as const;

export interface ActionDefinition<Req extends z.ZodType = z.ZodType, Res extends z.ZodType = z.ZodType> {
  __brand: typeof ACTION_BRAND;
  request: Req;
  response: Res;
  description?: string;
  handler: (ctx: Ctx, args: z.infer<Req>) => Promise<z.infer<Res>>;
}

export function defineAction<Req extends z.ZodType, Res extends z.ZodType>(spec: {
  request: Req;
  response: Res;
  description?: string;
  handler: (ctx: Ctx, args: z.infer<Req>) => Promise<z.infer<Res>>;
}): ActionDefinition<Req, Res> {
  return spec as unknown as ActionDefinition<Req, Res>;
}

export type ActionsModule = Record<string, ActionDefinition<z.ZodType, z.ZodType>>;
