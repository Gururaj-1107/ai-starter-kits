declare module 'virtual:demo-screens' {
  const screens: Record<string, () => Promise<{ default: import('react').ComponentType }>>;
  export default screens;
}
declare module '*/ops/roles.mjs' {
  export const roles: Record<string, string[]>;
}
declare module 'virtual:starter-sources' {
  const packs: Record<string, () => Promise<{ default: Record<string, string> }>>;
  export default packs;
}
