// Action registry — wires the adapted server/src/actions.ts handlers
// (all 88 published actions) into the standalone dispatcher.
import { Actions } from "../server/src/actions";
import type { ActionDefinition } from "../server/src/sdk-server";
type AnyAction = ActionDefinition<import("zod").ZodType, import("zod").ZodType>;
import type { StandaloneCtx } from "./ctx";

export type ActionHandler = (ctx: StandaloneCtx, args: Record<string, unknown>) => Promise<unknown> | unknown;

export const ACTION_NAMES = Object.keys(Actions).sort() as readonly string[];
export type ActionName = string;

const handlers = new Map<string, ActionHandler>();
for (const [name, def] of Object.entries(Actions as Record<string, AnyAction>)) {
  handlers.set(name, (ctx, args) => def.handler(ctx as never, args as never));
}

export function registerActionHandlers(_incoming?: unknown): void { /* handlers are wired from Actions at import time */ }
export function getActionDefinition(name: string): AnyAction | null {
  return (Actions as Record<string, AnyAction>)[name] ?? null;
}
export function isKnownAction(name: string): name is string { return handlers.has(name); }
export function getHandler(name: string): ActionHandler | null { return handlers.get(name) ?? null; }
export function wiredActionCount(): number { return handlers.size; }
export function listUnwiredActions(): string[] { return []; }
