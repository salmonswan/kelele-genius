export function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Set it in .env.local locally, and in the server .env before deploying.`,
    );
  }
  return value;
}
