export const worldWidth = 2500
export const worldHeight = 750
const startWidth = 1000

let screenW = 0
let screenH = 0

const maxZoom = 8
let fitScale = 1
let scale = 1
let minScale = 1
let offsetX = 0
let offsetY = 0
const looseness = 0.4

export const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)

export function screenToWorld(x, y) {
	x = (x - offsetX) / scale
	y = (y - offsetY) / scale

	return { x, y }
}

export function updateView(screenWidth, screenHeight) {
	minScale = Math.min(screenWidth / worldWidth, screenHeight / worldHeight)
	fitScale = Math.min(screenWidth / startWidth, screenHeight / worldHeight)
	scale = fitScale

	offsetX = (screenWidth - worldWidth * fitScale) / 2
	offsetY = (screenHeight - worldHeight * fitScale) / 2

	screenW = screenWidth
	screenH = screenHeight
}

export function zoomAt(sx, sy, factor) {
	const newScale = Math.max(minScale, Math.min(fitScale * maxZoom, scale * factor))
	const k = newScale / scale

	offsetX = sx - (sx - offsetX) * k
	offsetY = sy - (sy - offsetY) * k
	scale = newScale

	clampView()
}

export function panBy(dx, dy) {
	offsetX += dx
	offsetY += dy

	clampView()
}

export function applyView(ctx) {
	ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY)
}

export function resetView(ctx) {
	ctx.setTransform(1, 0, 0, 1, 0, 0)
}

function clampAxis(offset, worldSize, screenSize) {
	const size = worldSize * scale
	const center = (screenSize - size) / 2
	const zoomed = 1 - minScale / scale

	const slack = (size / 2 + screenSize * looseness) * zoomed
	return Math.max(center - slack, Math.min(center + slack, offset))
}


function clampView() {
	offsetX = clampAxis(offsetX, worldWidth, screenW)
	offsetY = clampAxis(offsetY, worldHeight, screenH)
}