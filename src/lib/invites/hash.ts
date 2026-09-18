import { createHash, randomInt as cryptoRandomInt } from "node:crypto";
import { INVITE_ALPHABET, INVITE_CODE_LENGTH } from "./code";

// Server only. Kept apart from code.ts so the browser bundle never pulls in
// node:crypto.
export function generateInviteCode(
  randomInt: (max: number) => number = cryptoRandomInt,
): string {
  let code = "";
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
    code += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  }
  return code;
}

// Only this hash is stored. Reading the database does not reveal a code that
// still works.
export function hashInviteCode(normalised: string): string {
  return createHash("sha256").update(normalised).digest("hex");
}
