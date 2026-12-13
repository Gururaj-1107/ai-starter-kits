declare module 'virtual:demo-screens' {
  const screens: Record<string, () => Promise<{ default: import('react').ComponentType }>>;
  export default screens;
}
declare module '*/ops/roles.mjs' {
  export const roles: Record<string, string[]>;
}
