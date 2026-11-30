/** An authoritative empty client read supersedes SSR; failure is not an empty catalog. */
export function selectCatalogSnapshot<T>(
  server: T[] | null | undefined,
  serverFailed: boolean,
  client: T[],
  clientLoaded: boolean,
  clientFailed: boolean
): T[] | null {
  if (clientLoaded && !clientFailed) return client
  return serverFailed ? null : (server ?? null)
}
