/** Letters that cannot be mistaken for each other when read aloud. 32 of them, so each carries five bits. */
const ALPHABET = "abcdefghjkmnpqrstvwxyz0123456789";
const LENGTH = 26;

/** 130 random bits. Long enough that nobody can guess one, and plain enough for any address. */
export function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(LENGTH));
  return Array.from(bytes, (b) => ALPHABET[b & 31]).join("");
}
/** The end of a link that a client passes on. It opens nothing, so it can be short. */
export const newTip = () => newCode().slice(0, 10);
export const isCode = (text: unknown): text is string => typeof text === "string" && text.length === LENGTH && [...text].every((c) => ALPHABET.includes(c));

/** What is kept of a code. The code cannot be read back out of it. */
export async function hashCode(code: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}
export const newId = (): string => crypto.randomUUID();
