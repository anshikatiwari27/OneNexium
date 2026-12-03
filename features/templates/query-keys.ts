export type TemplateCatalogFilters = {
  category: string
  search: string
}

export const templateQueryKeys = {
  root: ["templates"] as const,
  catalogInfinite: (f: TemplateCatalogFilters) =>
    [...templateQueryKeys.root, "catalog", f] as const,
}
