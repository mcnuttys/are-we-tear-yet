import { seededRandom } from "./ball.js"
import { tracePoints } from "./draw.js"
import { images, ribbonBacks } from "./images.js"
import { cornerRadius } from "./paper.js"

const peelStep = 3
const peelLimit = 0.3
const slipDistance = 60
const grabEnd = 95

const filmColor = "rgba(225, 235, 240,0.5)"
const filmEdge = "rgba(255,255,255,0.5)"
const shadowColor = "rgba(0,0,0,0.45)"

const mostTapes = 10
const overhang = 35

const edgeGap = 100

const ribbonSlack = 0.1

export function addTapes(paper, layer) {
	const random = seededRandom(layer + 1)
	const size = paper.width / 800

	const most = Math.min(mostTapes, Math.floor(layer / 2))

	const tapey = layer > 0 && random() < 0.15
	const count = tapey ? 30 : Math.round(random() * most * size)

	for (let i = 0; i < count; i++) {
		const midX = paper.x + edgeGap * size + random() * (paper.width - edgeGap * size * 2)
		const midY = paper.y + edgeGap * size + random() * (paper.height - edgeGap * size * 2)

		const half = (45 + random() * 40) * size
		const angle = random() * Math.PI

		const x = Math.cos(angle) * half
		const y = Math.sin(angle) * half

		const tape = makeTape(midX - x, midY - y, midX + x, midY + y, 30 + random() * 20)
		tape.id = i
		paper.tapes.push(tape)
	}
}

const ribbonWidth = 70
const ribbonPatterns = [
	[[0.5, 0, 0.5, 1], [0, 0.5, 1, 0.5]],       // cross
	[[0, 0.45, 0.35, 0], [0.65, 1, 1, 0.55]],   // two corners
	[[0.25, 0, 0.25, 1], [0, 0.7, 1, 0.7]],     // cross off to the side
	[[0.3, 0, 0.3, 1], [0.7, 0, 0.7, 1]],       // two stripes
	[[0, 0, 1, 1], [1, 0, 0, 1]],               // big X
]

export function addRibbons(paper, layer) {
	const size = paper.width / 800

	const kinds = Object.keys(ribbonBacks)
	const kind = kinds[layer % kinds.length]
	const pattern = ribbonPatterns[layer % ribbonPatterns.length]

	for (const [x1, y1, x2, y2] of pattern) {
		const strip = makeTape(
			paper.x + x1 * paper.width, paper.y + y1 * paper.height,
			paper.x + x2 * paper.width, paper.y + y2 * paper.height,
			ribbonWidth * size
		)

		strip.x -= strip.dirX * overhang
		strip.y -= strip.dirY * overhang
		strip.length += overhang * 2

		strip.kind = kind
		strip.id = paper.tapes.length
		paper.tapes.push(strip)
	}
}

export function makeTape(x1, y1, x2, y2, width) {
	const length = Math.hypot(x2 - x1, y2 - y1)
	return {
		kind: "tape",
		x: x1, y: y1,
		dirX: (x2 - x1) / length,
		dirY: (y2 - y1) / length,
		length,
		halfWidth: width / 2,
		peel: null,
		holder: null,
	}
}

function flipTape(tape) {
	tape.x += tape.dirX * tape.length
	tape.y += tape.dirY * tape.length

	tape.dirX = -tape.dirX
	tape.dirY = -tape.dirY
}

function movePeel(tape) {
	const sideX = -tape.dirY * tape.halfWidth
	const sideY = tape.dirX * tape.halfWidth
	tape.peel.left = { x: tape.x + sideX, y: tape.y + sideY }
	tape.peel.right = { x: tape.x - sideX, y: tape.y - sideY }
}

export function grabTape(tapes, x, y) {
	for (let i = tapes.length - 1; i >= 0; i--) {
		const tape = tapes[i]
		if (tape.peel) continue

		const dx = x - tape.x
		const dy = y - tape.y
		const along = dx * tape.dirX + dy * tape.dirY
		const across = Math.abs(dx * -tape.dirY + dy * tape.dirX)

		if (across > tape.halfWidth + 6) continue
		if (along < -10 || along > tape.length + 10) continue

		const nearStart = along < grabEnd
		const nearEnd = along > tape.length - grabEnd
		if (!nearStart && !nearEnd) {
			if (across < tape.halfWidth) return null
			continue
		}

		if (nearEnd && tape.length - along < along) flipTape(tape)

		tape.peel = { left: null, right: null, length: 0, halfWidth: tape.halfWidth, end: { x, y }, last: { x, y }, speed: 0 }
		movePeel(tape)
		return tape
	}

	return null
}

function onTape(tape, x, y) {
	const dx = x - tape.x
	const dy = y - tape.y
	const along = dx * tape.dirX + dy * tape.dirY
	const across = Math.abs(dx * -tape.dirY + dy * tape.dirX)
	return along > 0 && along < tape.length && across < tape.halfWidth
}

export function isTaped(tapes, x, y) {
	return tapes.some(tape => onTape(tape, x, y))
}

function isPinned(tapes, tape) {
	const x = tape.x + tape.dirX * peelStep
	const y = tape.y + tape.dirY * peelStep

	for (let i = tapes.indexOf(tape) + 1; i < tapes.length; i++) {
		for (let side = -1; side <= 1; side += 0.5) {
			const d = side * tape.halfWidth
			if (onTape(tapes[i], x - tape.dirY * d, y + tape.dirX * d)) return true
		}
	}

	return false
}

export function peelTape(tapes, tape, handX, handY) {
	const peel = tape.peel
	peel.end.x = handX
	peel.end.y = handY
	const slack = tape.kind === "tape" ? 1 : ribbonSlack

	while (tape.length > 0) {
		const dx = handX - tape.x
		const dy = handY - tape.y

		const gap = Math.hypot(dx, dy)
		if (gap < peel.length * slack + peelStep) return true

		const agree = (dx * tape.dirX + dy * tape.dirY) / gap
		if (agree < peelLimit || isPinned(tapes, tape)) return gap < peel.length + slipDistance

		const step = Math.min(peelStep, tape.length)
		tape.x += tape.dirX * step
		tape.y += tape.dirY * step

		tape.length -= step
		peel.length += step
		movePeel(tape)
	}

	return false
}

export function drawTapes(ctx, paper) {
	ctx.save()
	ctx.beginPath()
	ctx.roundRect(paper.x, paper.y, paper.width, paper.height, cornerRadius)
	ctx.clip()
	for (const tape of paper.tapes) drawTape(ctx, tape)
	ctx.restore()
}

export function drawTape(ctx, tape) {
	ctx.save()
	ctx.translate(tape.x + 1, tape.y + 2)
	ctx.rotate(Math.atan2(tape.dirY, tape.dirX))
	ctx.fillStyle = shadowColor
	ctx.fillRect(0, -tape.halfWidth, tape.length, tape.halfWidth * 2)
	ctx.restore()

	ctx.save()
	ctx.translate(tape.x, tape.y)
	ctx.rotate(Math.atan2(tape.dirY, tape.dirX))

	const w = tape.halfWidth
	if (tape.kind !== "tape") {
		ctx.drawImage(images[tape.kind], 0, -w, tape.length, w * 2)
		ctx.restore()
		return
	}

	ctx.fillStyle = filmColor
	ctx.fillRect(0, -w, tape.length, w * 2)

	ctx.strokeStyle = filmEdge
	ctx.lineWidth = 1
	ctx.strokeRect(0, -w, tape.length, w * 2)

	ctx.restore()
}

export function drawFilm(ctx, points, kind) {
	ctx.beginPath()
	tracePoints(ctx, points)
	ctx.closePath()

	ctx.fillStyle = ribbonBacks[kind] ?? filmColor
	ctx.fill()
	ctx.strokeStyle = filmEdge
	ctx.lineWidth = 1
	ctx.stroke()
}

export function visibleLength(paper, tape) {
	let seen = 0
	for (let d = 0; d < tape.length; d += 2) {
		const x = tape.x + tape.dirX * d - paper.x
		const y = tape.y + tape.dirY * d - paper.y
		if (x > 0 && y > 0 && x < paper.width && y < paper.height) seen += 2
	}
	return seen
}