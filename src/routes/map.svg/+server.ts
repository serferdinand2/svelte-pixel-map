import { renderSvg, world } from '#lib';

// Written to map.svg once, when the site is built.
export const prerender = true;

const users = { US: 1840, DE: 920, GB: 760, FR: 610, RS: 540, IN: 480, BR: 455, CA: 390 };

export function GET() {
	const svg = renderSvg({
		grid: world,
		series: [{ label: 'Active users', data: users, color: '#7c3aed' }],
		scale: 'sqrt',
		background: '#ffffff',
		width: 720,
		title: 'Active users by country'
	});
	return new Response(svg, { headers: { 'content-type': 'image/svg+xml' } });
}
