// Minimal declarations for the parts of React that src/react uses.
// They let the repo type-check before React is in devDependencies.
// Delete this file after `pnpm add -D react @types/react` updates the lockfile.
// It is not part of the build output; users get their own @types/react.
declare module "react" {
  export function useState<S>(initial: S | (() => S)): [S, (value: S | ((previous: S) => S)) => void];
  export function useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void;
  export function useRef<T>(initial: T): { current: T };
  export function useSyncExternalStore<T>(
    subscribe: (onChange: () => void) => () => void,
    getSnapshot: () => T,
    getServerSnapshot?: () => T
  ): T;
}
