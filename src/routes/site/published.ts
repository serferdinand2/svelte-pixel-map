/**
 * The site imports the library as `#lib`, from its source. Code shown to visitors names the
 * package as they would install it.
 */
export function published(source: string): string {
	return source
		.replace(/'#lib\/grids\/([\w-]+)\.js'/g, "'svelte-pixel-map/grids/$1'")
		.replace(/'#lib'/g, "'svelte-pixel-map'");
}
