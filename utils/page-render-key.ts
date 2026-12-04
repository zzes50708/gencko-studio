export function pageRenderKey(route: { name?: string | symbol | null; path: string }) {
  // Editorial pages can reuse their component. Transactions and printing keep an instance per ID.
  if (route.name === 'articles-id' || route.name === 'genes-id') return route.name
  return route.path
}
