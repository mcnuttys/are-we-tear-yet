import { pixelRatio, screenToWorld } from "./view.js";

const queue = []

export function initInput(canvas) {
	canvas.addEventListener("pointerdown", (e) => {
		canvas.setPointerCapture(e.pointerId)
		push("down", e)
	})

	canvas.addEventListener("pointermove", (e) => push(e.buttons === 0 ? "up" : "move", e))
	canvas.addEventListener("pointerup", (e) => push("up", e))
	canvas.addEventListener("pointercancel", (e) => push("up", e))

	canvas.addEventListener("wheel", (e) => {
		e.preventDefault()

		queue.push({
			type: "wheel",
			sx: e.clientX * pixelRatio,
			sy: e.clientY * pixelRatio,
			delta: e.deltaY,
		})
	}, { passive: false })

	canvas.addEventListener("contextmenu", (e) => e.preventDefault())
}

function push(type, e) {
	const sx = e.clientX * pixelRatio
	const sy = e.clientY * pixelRatio
	let pos = screenToWorld(sx, sy)
	queue.push({
		type: type,
		id: e.pointerId,
		button: e.button,
		x: pos.x,
		y: pos.y,
		sx: sx,
		sy: sy,
	})
}

export function takeInputs() {
	return queue.splice(0)
}