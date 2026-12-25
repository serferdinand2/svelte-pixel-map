/**
 * How cells are drawn, shared by the path builder and both renderers.
 *
 * A country's cells are one path of horizontal lines, a line per run of cells, each running
 * through the middle of its cells. Stroked `1` wide with square caps and no dashes, that path
 * covers the run's cells exactly, with no gaps: the hover target. Stroked `1 - gap` wide with
 * `CELL_DASH`, each dash is too short to see and only its two caps are drawn, so every cell
 * becomes one square (square caps) or one dot (round caps) with `gap` around it.
 */

/**
 * How far a run's line runs past the middle of its last cell, so the last dash, which starts
 * exactly there, is always on the path.
 */
export const RUN_OVERSHOOT = 0.01;

/** `stroke-dasharray` for the cells: a dash at every cell's middle, one cell apart. */
export const CELL_DASH = `${RUN_OVERSHOOT} ${1 - RUN_OVERSHOOT}`;

/** The gap between cells when the caller gives none, as a share of a cell. */
export const DEFAULT_GAP = 0.14;

/** How many strengths a series is drawn in when the caller gives none. */
export const DEFAULT_STEPS = 5;

/** The weakest strength that is drawn when the caller gives none. */
export const DEFAULT_FLOOR = 0.2;

/** Space between a hatch stroke's ends and the edge of its cell's square, in cells. */
export const HATCH_INSET = 0.1;

/** The width of a hatch stroke, in cells. */
export const HATCH_WIDTH = 0.2;

/** The width of the line `borders` draws between two countries, in cells. */
export const BORDER_WIDTH = 0.2;

/**
 * The palette a series without a colour takes, in order: light and dark steps of the same
 * hues. The first three stay apart for colour-blind readers in any pairing, which a map needs
 * (any two can meet in one country); from the fourth on, give your own.
 */
export const PALETTE: readonly { light: string; dark: string }[] = [
	{ light: '#257de0', dark: '#338ced' },
	{ light: '#f47230', dark: '#e76624' },
	{ light: '#00b894', dark: '#00a888' },
	{ light: '#f2a600', dark: '#d28e05' },
	{ light: '#ee7fac', dark: '#e24d8b' },
	{ light: '#008a17', dark: '#0aac23' },
	{ light: '#6a4ce2', dark: '#9887ef' },
	{ light: '#ec4647', dark: '#eb6263' }
];
