import { DemoModule } from './demo.module';

export const DEMO_COOKIE = 'fricly_demo';
export const DEMO_TTL_MS = 24 * 60 * 60 * 1000;

/** Default closed: only the literal string "true" mounts the demo runtime. */
export function isDemoRuntime(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.DEMO_RUNTIME === 'true';
}

export function demoModules(env: NodeJS.ProcessEnv = process.env) {
  return isDemoRuntime(env) ? [DemoModule] : [];
}
