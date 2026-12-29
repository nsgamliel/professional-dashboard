/** A random value nobody can guess, for use in cookies and links. */
export function randomSecret() {
  return base64url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function sha256(text: string) {
  return base64url(await digest(text));
}

/** Compares without revealing, through timing, how much of a guess was right. */
export async function sameSecret(given: string, expected: string) {
  // Hashing first makes both sides the same length, which timingSafeEqual needs.
  const [a, b] = await Promise.all([digest(given), digest(expected)]);
  return crypto.subtle.timingSafeEqual(a, b);
}

const digest = (text: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));

const base64url = (bytes: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
