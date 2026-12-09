/** Prefix public files with the GitHub Pages project path at build time. */
export function siteAsset(path: string) {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
  return path.startsWith("/") && !path.startsWith("//") ? `${basePath}${path}` : path;
}
