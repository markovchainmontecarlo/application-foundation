// Rejected: literal dynamic import of a Node built-in.
export async function run() {
  const { exec } = await import('node:child_process');
  return exec;
}
