export const adminQueryKeys = {
  marketplace: {
    root: ["admin", "marketplace"] as const,
    sellers: () => [...adminQueryKeys.marketplace.root, "sellers"] as const,
  },
};
