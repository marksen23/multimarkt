/** Längere Geheimnisse zuerst, damit eine ganze URL vor dem Passwort darin verschwindet. */
export function redactSecrets(message: string, secrets: Array<string | undefined | null>): string {
  let text = message;
  const unique = [
    ...new Set(secrets.filter((secret): secret is string => Boolean(secret && secret.length >= 3))),
  ].sort((a, b) => b.length - a.length);
  for (const secret of unique) text = text.split(secret).join('***');
  return text.slice(0, 2000);
}
