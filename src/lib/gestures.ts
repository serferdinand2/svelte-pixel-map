/**
 * What the wheel does over a zoomable map: zooms, zooms only with Ctrl or ⌘ held, or nothing.
 */
export type WheelMode = 'zoom' | 'ctrl' | 'none';

/**
 * The spot of the map to keep still through a change of level: `fx`, `fy` as shares of the map,
 * and `ox`, `oy` where in the frame it sits, as shares of the frame.
 */
export interface Hold {
	fx: number;
	fy: number;
	ox: number;
	oy: number;
}

/** What `gestures` asks of the map it serves. */
export interface GestureHooks {
	/** The map as it is drawn now: the one `.spm-map` that shows in the frame. */
	map: () => HTMLElement | null;
	/** The level in use, counted from 0. */
	level: () => number;
	/** How many levels there are. */
	count: () => number;
	/** Changes level, keeping `hold` still. */
	go: (level: number, hold: Hold) => void;
	/** What the wheel does. Zooms when left out. */
	wheel?: () => WheelMode;
	/** Called when a drag starts, with true, and when it ends, with false. */
	drag?: (dragging: boolean) => void;
}

/**
 * Makes a zoomable map's frame answer to the wheel and to a mouse: the wheel changes level at
 * the pointer, and a press and a move drag the zoomed map. Returns what undoes it.
 *
 * The component uses it, and `enhance` hands it to pages that never run Svelte as source text.
 * So it stands alone: no imports, nothing from outside its own body, no syntax that a build
 * would rewrite with a helper.
 */
export function gestures(frame: HTMLElement, hooks: GestureHooks): () => void {
	/** How far the wheel turns for one level, in pixels: a notch of a mouse wheel is about 100. */
	const STEP = 60;
	/** A pinch on a trackpad arrives as a wheel with Ctrl, in smaller amounts. */
	const PINCH_STEP = 40;
	/** After a change of level the wheel rests, in ms: a swipe's momentum mustn't run through them all. */
	const REST = 240;
	/** This long without a wheel event, in ms, and the next one starts a new gesture. */
	const GAP = 180;
	/** A press becomes a drag after this many pixels. */
	const SLOP = 4;

	const view = frame.ownerDocument.defaultView;

	// ------------------------------------------------------------ wheel

	let last = -Infinity;
	/** Whether the gesture under way began over this frame. */
	let mine = false;
	/** Whether it has changed the level. */
	let zoomed = false;
	let turned = 0;
	let stepped = -Infinity;

	/** Sees every wheel event of the page first, to know where each gesture began. */
	const track = (event: WheelEvent) => {
		if (event.timeStamp - last > GAP) {
			mine = event.target instanceof Node && frame.contains(event.target);
			zoomed = false;
			turned = 0;
		}
		last = event.timeStamp;
	};

	const wheel = (event: WheelEvent) => {
		const mode = hooks.wheel ? hooks.wheel() : 'zoom';
		const held = event.ctrlKey || event.metaKey;
		if (mode === 'none' || (mode === 'ctrl' && !held)) return;
		// A gesture that began elsewhere is the page scrolling past: the map leaves it alone.
		if (!held && !mine) return;
		const map = hooks.map();
		if (!map) return;
		// Firefox counts a mouse wheel in lines, and a page at a time is possible too.
		const unit = event.deltaMode === 1 ? 32 : event.deltaMode === 2 ? 400 : 1;
		const dy = event.deltaY * unit;
		// Sideways, the frame scrolls.
		if (!dy || (!held && Math.abs(event.deltaX * unit) > Math.abs(dy))) return;

		const level = hooks.level();
		const next = level + (dy < 0 ? 1 : -1);
		// All the way out, a wheel that hasn't zoomed goes on to scroll the page.
		if (next < 0 && !zoomed && !held) return;
		event.preventDefault();
		if (next < 0 || next >= hooks.count()) {
			turned = 0;
			return;
		}
		if (event.timeStamp - stepped < REST) return;
		if (turned * dy < 0) turned = 0;
		turned += dy;
		if (Math.abs(turned) < (held ? PINCH_STEP : STEP)) return;

		const box = map.getBoundingClientRect();
		const port = frame.getBoundingClientRect();
		if (!box.width || !box.height || !port.width || !port.height) return;
		turned = 0;
		stepped = event.timeStamp;
		zoomed = true;
		hooks.go(next, {
			fx: (event.clientX - box.left) / box.width,
			fy: (event.clientY - box.top) / box.height,
			ox: (event.clientX - port.left) / port.width,
			oy: (event.clientY - port.top) / port.height
		});
	};

	// ------------------------------------------------------------ drag

	/** A mouse drags the zoomed map; a finger scrolls it already. */
	let grip: { x: number; y: number; left: number; top: number } | null = null;
	let dragging = false;

	const press = (event: PointerEvent) => {
		if (event.pointerType !== 'mouse' || event.button !== 0 || hooks.level() === 0) return;
		grip = { x: event.clientX, y: event.clientY, left: frame.scrollLeft, top: frame.scrollTop };
	};

	const release = (event: PointerEvent) => {
		grip = null;
		if (!dragging) return;
		dragging = false;
		if (frame.hasPointerCapture(event.pointerId)) frame.releasePointerCapture(event.pointerId);
		frame.classList.remove('spm-dragging');
		if (hooks.drag) hooks.drag(false);
	};

	const move = (event: PointerEvent) => {
		if (!grip) return;
		// The button came up somewhere the frame didn't hear of.
		if (event.buttons % 2 === 0) {
			release(event);
			return;
		}
		const dx = event.clientX - grip.x;
		const dy = event.clientY - grip.y;
		if (!dragging) {
			if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
			dragging = true;
			// Capture keeps the drag going outside the frame. A pointer the browser doesn't know,
			// as a script's own event has, can't be captured: the drag goes on without.
			try {
				frame.setPointerCapture(event.pointerId);
			} catch {
				/* no capture */
			}
			frame.classList.add('spm-dragging');
			if (hooks.drag) hooks.drag(true);
		}
		frame.scrollLeft = grip.left - dx;
		frame.scrollTop = grip.top - dy;
	};

	// Not passive: the handler stops the page's scroll and the browser's own zoom.
	frame.addEventListener('wheel', wheel, { passive: false });
	frame.addEventListener('pointerdown', press);
	frame.addEventListener('pointermove', move);
	frame.addEventListener('pointerup', release);
	frame.addEventListener('pointercancel', release);
	if (view) view.addEventListener('wheel', track, { capture: true, passive: true });

	return () => {
		frame.removeEventListener('wheel', wheel);
		frame.removeEventListener('pointerdown', press);
		frame.removeEventListener('pointermove', move);
		frame.removeEventListener('pointerup', release);
		frame.removeEventListener('pointercancel', release);
		if (view) view.removeEventListener('wheel', track, { capture: true });
		frame.classList.remove('spm-dragging');
	};
}
