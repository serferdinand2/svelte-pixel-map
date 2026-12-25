import { gestures } from './gestures.js';

/**
 * A zoomable map on a page that never runs Svelte zooms with CSS alone: its buttons work, the
 * wheel and a drag don't. `enhance` gives it those. Call it once the maps are in the page; it
 * returns what undoes it.
 *
 * A page that hydrates has no use for it: there the component does the same itself.
 */
export function enhance(root: ParentNode = document): () => void {
	return wire(root, gestures);
}

/**
 * `enhance` as the text of a script, for a server-rendered page with no bundle of its own to
 * import it from: put it in a `<script>` anywhere in the page. It waits for the page to be read.
 */
export const enhanceScript = [
	'(()=>{',
	// Some builds wrap named functions in a helper of this name; here it has nothing to do.
	'var __name=(f)=>f;',
	`var g=${gestures.toString()};`,
	`var w=${wire.toString()};`,
	'var run=()=>{w(document,g)};',
	'if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",run);else run();',
	'})();'
].join('\n');

/**
 * Finds the server-rendered zoomable maps under `root` and wires each. Like `gestures`, it is
 * handed to pages as source text, so it stands alone and takes `gestures` as an argument.
 */
function wire(root: ParentNode, attach: typeof gestures): () => void {
	const undo: (() => void)[] = [];

	root.querySelectorAll<HTMLElement>('.spm-static.spm-zoomable').forEach((el) => {
		const found = el.querySelector<HTMLElement>(':scope > .spm-frame');
		const radios = Array.prototype.slice.call(
			el.querySelectorAll(':scope > .spm-zi')
		) as HTMLInputElement[];
		if (!found || radios.length < 2 || el.hasAttribute('data-spm-enhanced')) return;
		const frame = found;
		el.setAttribute('data-spm-enhanced', '');

		/** The page may hold a map per level: CSS shows the checked level's. */
		const map = () => {
			for (let i = 0; i < frame.children.length; i++) {
				const child = frame.children[i] as HTMLElement;
				if (child.classList.contains('spm-map') && child.offsetWidth > 0) return child;
			}
			return null;
		};

		const level = () => {
			for (let i = 0; i < radios.length; i++) if (radios[i].checked) return i;
			return 0;
		};

		// Should the page hydrate after all, the component takes over and this stands down.
		const still = () => el.classList.contains('spm-static');

		/** The spot to keep still when a button or the keyboard changes level: the middle. */
		let hold = { fx: 0.5, fy: 0.5, ox: 0.5, oy: 0.5 };

		const see = () => {
			const shown = map();
			if (!shown || !shown.offsetWidth || !shown.offsetHeight) return;
			hold = {
				fx: (frame.scrollLeft + frame.clientWidth / 2) / shown.offsetWidth,
				fy: (frame.scrollTop + frame.clientHeight / 2) / shown.offsetHeight,
				ox: 0.5,
				oy: 0.5
			};
		};

		/** Scrolls the frame so that the held spot sits where it did. */
		const place = (spot: { fx: number; fy: number; ox: number; oy: number }) => {
			const shown = map();
			if (!shown) return;
			frame.scrollLeft = spot.fx * shown.offsetWidth - spot.ox * frame.clientWidth;
			frame.scrollTop = spot.fy * shown.offsetHeight - spot.oy * frame.clientHeight;
			see();
		};

		const changed = () => {
			if (still()) place(hold);
		};

		radios.forEach((radio) => radio.addEventListener('change', changed));
		frame.addEventListener('scroll', see, { passive: true });

		const off = attach(frame, {
			map,
			level: () => (still() ? level() : 0),
			count: () => radios.length,
			go: (to, spot) => {
				radios[to].checked = true;
				place(spot);
			},
			wheel: () => {
				const mode = still() ? frame.getAttribute('data-spm-wheel') : 'none';
				return mode === 'ctrl' || mode === 'none' ? mode : 'zoom';
			}
		});

		undo.push(() => {
			off();
			radios.forEach((radio) => radio.removeEventListener('change', changed));
			frame.removeEventListener('scroll', see);
			el.removeAttribute('data-spm-enhanced');
		});
	});

	return () => undo.forEach((step) => step());
}
