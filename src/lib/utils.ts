/** Opens the page with the workspace's name ready to be edited. */
export const NAME_WORKSPACE_HASH = '#name';

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function clamp(number: number, min: number, max: number): number {
  return Math.max(min, Math.min(number, max));
}
