// The few Node functions the scripts need. Declared here instead of adding @types/node,
// which would also leak into src/.
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string;
  export function mkdirSync(path: string, options: { recursive: boolean }): void;
  export function writeFileSync(path: string, data: string): void;
}
declare module 'node:crypto' {
  interface Hash {
    update(data: string): Hash;
    digest(encoding: 'hex'): string;
  }
  export function createHash(algorithm: 'sha1'): Hash;
}
