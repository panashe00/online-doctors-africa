/** Stage 0 seed hook. Intentionally empty until the first domain slice. */
async function main(): Promise<void> {}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
