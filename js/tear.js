import { hasPaper } from "./paper.js"
import { isTaped } from "./tape.js"

const stepLength = 3
const startDistance = 6
const smoothing = 0.4
const wander = 0.22
const fuzz = 0.7
const capDepth = 4
const meetDistance = 2

const maxLean = 0.5
const gentleSpeed = 300
const fastSpeed = 1200
const gentleStrain = 0.4

const edgeWidth = 3

const fitReach = 22
const fitMargin = 3
const lookAhead = 10
const followLimit = 0.4

const edgeReach = 12

function gauss() {
	return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5
}

export function canTear(paper, x, y) {
	return hasPaper(paper, x, y) && !isTaped(paper.tapes, x, y)
}

export function startTear(paper, fromX, fromY, toX, toY, halfWidth, reach) {
	let dx = toX - fromX
	let dy = toY - fromY

	const len = Math.hypot(dx, dy)

	if (len < startDistance)
		return null

	dx /= len
	dy /= len

	const aim = aimStart(paper, fromX, fromY, dx, dy)
	if (aim) {
		fromX = aim.x
		fromY = aim.y
		dx = aim.dirX
		dy = aim.dirY
	}
	if (!canTear(paper, fromX + dx * 4, fromY + dy * 4)) return null

	if (!aim) {
		let back = 0
		while (back < edgeReach && canTear(paper, fromX - dx * back, fromY - dy * back)) back += 2

		if (back < edgeReach) {
			fromX -= dx * back
			fromY -= dy * back
		}
	}

	const sx = -dy * halfWidth
	const sy = dx * halfWidth

	return {
		left: { x: fromX + sx, y: fromY + sy, hx: dx, hy: dy },
		right: { x: fromX - sx, y: fromY - sy, hx: dx, hy: dy },
		reach: reach * (0.85 + Math.random() * 0.3),
		used: 0,
		speed: fastSpeed,
		last: { x: toX, y: toY },
		capped: false,
		length: 0,
		halfWidth: halfWidth,
		end: { x: toX, y: toY },
		empty: 0,

	}
}

function makeCap(tear) {
	const L = tear.left
	const R = tear.right
	const backX = -L.hx
	const backY = -L.hy

	const width = Math.hypot(R.x - L.x, R.y - L.y)
	const n = Math.max(3, Math.round(width / 4))

	const points = [L.x, L.y]
	for (let i = 1; i < n; i++) {
		const t = i / n
		const depth = 1 + Math.random() * capDepth

		points.push(
			L.x + (R.x - L.x) * t + backX * depth,
			L.y + (R.y - L.y) * t + backY * depth
		)
	}

	points.push(R.x, R.y)
	return {
		shape: points,
		edges: [points],
		width: edgeWidth * (0.7 + Math.random() * 0.6)
	}
}

export function midpoint(tear) {
	return {
		x: (tear.left.x + tear.right.x) / 2,
		y: (tear.left.y + tear.right.y) / 2
	}
}

function growTip(tip, other, pullX, pullY, converge) {
	let tx = pullX
	let ty = pullY

	let ox = other.x - tip.x
	let oy = other.y - tip.y

	const along = ox * pullX + oy * pullY
	ox -= pullX * along
	oy -= pullY * along

	const olen = Math.hypot(ox, oy)
	if (olen > 0) {
		tx += (ox / olen) * converge
		ty += (oy / olen) * converge
	}

	const keep = 1 - smoothing
	let hx = tip.hx * keep + tx * smoothing
	let hy = tip.hy * keep + ty * smoothing
	const hlen = Math.hypot(hx, hy)
	if (hlen > 0) {
		hx /= hlen
		hy /= hlen
	}

	const a = gauss() * wander
	const c = Math.cos(a)
	const s = Math.sin(a)
	const rx = hx * c - hy * s
	const ry = hx * s + hy * c

	tip.hx = rx
	tip.hy = ry

	const f = gauss() * fuzz
	tip.x += tip.hx * stepLength + -tip.hy * f
	tip.y += tip.hy * stepLength + tip.hx * f
}

export function updateSpeed(tear, dt) {
	const moved = Math.hypot(tear.end.x - tear.last.x, tear.end.y - tear.last.y)
	tear.last = { ...tear.end }
	tear.speed += (moved / dt - tear.speed) * Math.min(1, 12 * dt)
}

function strainOf(tear) {
	const t = (tear.speed - gentleSpeed) / (fastSpeed - gentleSpeed)
	return gentleStrain + (1 - gentleStrain) * Math.max(0, Math.min(1, t))
}

export function stepTear(tear, handX, handY, paper) {
	const segments = []
	if (tear.done) return segments

	if (!tear.capped) {
		fitTips(tear, look(tear, paper, 3), Infinity)
		tear.halfWidth = Math.hypot(tear.left.x - tear.right.x, tear.left.y - tear.right.y) / 2

		segments.push(makeCap(tear))
		tear.capped = true
	}

	const startMid = midpoint(tear)
	const startGap = Math.hypot(handX - startMid.x, handY - startMid.y)
	const excess = startGap - tear.length
	const steps = Math.min(20, Math.floor(excess / (2 * stepLength)))

	for (let i = 0; i < steps; i++) {
		const mid = midpoint(tear)
		const dx = handX - mid.x
		const dy = handY - mid.y
		const gap = Math.hypot(dx, dy)
		if (gap === 0) break

		const dirX = dx / gap
		const dirY = dy / gap

		const oldL = { ...tear.left }
		const oldR = { ...tear.right }


		const near = look(tear, paper, 3)
		const strip = stripDirection(tear, paper, near, dirX, dirY)
		const pullX = strip ? strip.x : dirX
		const pullY = strip ? strip.y : dirY
		const strain = strainOf(tear)
		const left = (tear.reach - tear.used) / strain

		if (left <= 0 && strip) {
			tear.done = true
			break
		}

		const half = Math.hypot(tear.left.x - tear.right.x, tear.left.y - tear.right.y) / 2
		const lean = strip ? 0 : Math.min(maxLean, half / Math.max(left, 1))

		growTip(tear.left, tear.right, pullX, pullY, lean)
		growTip(tear.right, tear.left, pullX, pullY, lean)
		fitTips(tear, near, 4)

		tear.length += stepLength
		tear.used += stepLength * strain

		segments.push({
			shape: [oldL.x, oldL.y, tear.left.x, tear.left.y, tear.right.x, tear.right.y, oldR.x, oldR.y],
			edges: [
				[oldL.x, oldL.y, tear.left.x, tear.left.y],
				[oldR.x, oldR.y, tear.right.x, tear.right.y]
			],
			width: edgeWidth * (0.7 + Math.random() * 0.6)
		})

		const hx = (tear.left.hx + tear.right.hx) / 2
		const hy = (tear.left.hy + tear.right.hy) / 2
		const side = hx * (tear.right.y - tear.left.y) - hy * (tear.right.x - tear.left.x)

		const dist = Math.hypot(tear.right.x - tear.left.x, tear.right.y - tear.left.y)
		if (dist < meetDistance || side >= 0) {
			tear.done = true
			break
		}

		if (paperAhead(tear, paper)) tear.empty = 0
		else tear.empty += 1

		if (tear.empty >= 1) {
			tear.done = true
			break
		}
	}

	return segments
}

function paperAhead(tear, paper) {
	const hx = (tear.left.hx + tear.right.hx) / 2
	const hy = (tear.left.hy + tear.right.hy) / 2
	const width = Math.hypot(tear.right.x - tear.left.x, tear.right.y - tear.left.y)
	const n = Math.max(1, Math.ceil(width / 2))

	for (let k = 0; k <= n; k++) {
		const t = k / n
		const x = tear.left.x + (tear.right.x - tear.left.x) * t + hx * 2
		const y = tear.left.y + (tear.right.y - tear.left.y) * t + hy * 2

		if (canTear(paper, x, y)) return true
	}

	return false
}

function findEdges(paper, x, y, sideX, sideY, half) {
	const solid = (d) => canTear(paper, x + sideX * d, y + sideY * d)

	let start = null
	for (let d = 0; d <= half && start === null; d += 2) {
		if (solid(d)) start = d
		else if (solid(-d)) start = -d
	}

	if (start === null) return null

	let left = start
	let right = start
	while (left < fitReach && solid(left + 2)) left += 2
	while (right > -fitReach && solid(right - 2)) right -= 2

	return { left, right, strip: left < fitReach && right > -fitReach }
}

function look(tear, paper, ahead) {
	const mid = midpoint(tear)
	let hx = tear.left.hx + tear.right.hx
	let hy = tear.left.hy + tear.right.hy

	const len = Math.hypot(hx, hy) || 1
	hx /= len
	hy /= len

	const half = Math.hypot(tear.left.x - tear.right.x, tear.left.y - tear.right.y) / 2
	const edges = findEdges(paper, mid.x + hx * ahead, mid.y + hy * ahead, -hy, hx, half)
	return { mid, hx, hy, sideX: -hy, sideY: hx, edges }
}

function slideTip(tip, view, target, maxSlide) {
	const now = (tip.x - view.mid.x) * view.sideX + (tip.y - view.mid.y) * view.sideY
	const slide = Math.max(-maxSlide, Math.min(maxSlide, target - now))
	tip.x += view.sideX * slide
	tip.y += view.sideY * slide
}

function fitTips(tear, view, maxSlide) {
	if (!view.edges || !view.edges.strip) return
	if (view.edges.left < fitReach)
		slideTip(tear.left, view, view.edges.left + fitMargin, maxSlide)

	if (view.edges.right > -fitReach)
		slideTip(tear.right, view, view.edges.right - fitMargin, maxSlide)
}

function stripDirection(tear, paper, near, handX, handY) {
	const far = look(tear, paper, lookAhead)
	if (!near.edges || !near.edges.strip || !far.edges || !far.edges.strip) return null

	const middle = (far.edges.left + far.edges.right) / 2
	const x = far.hx * lookAhead + far.sideX * middle
	const y = far.hy * lookAhead + far.sideY * middle
	const len = Math.hypot(x, y)

	const agree = (x * handX + y * handY) / len
	return agree > followLimit ? { x: x / len, y: y / len } : null
}

export function nearestPaper(paper, x, y, reach) {
	for (let r = 0; r <= reach; r += 2) {
		for (let i = 0; i < 16; i++) {
			const a = (i / 16) * Math.PI * 2
			const px = x + Math.cos(a) * r
			const py = y + Math.sin(a) * r
			if (canTear(paper, px, py)) return { x: px, y: py }
		}
	}

	return null
}

function middleOfPaper(paper, x, y, reach) {
	let sumX = 0, sumY = 0, count = 0
	for (let dy = -reach; dy <= reach; dy += 2) {
		for (let dx = -reach; dx <= reach; dx += 2) {
			if (!canTear(paper, x + dx, y + dy)) continue
			sumX += x + dx
			sumY += y + dy
			count++
		}
	}

	return count > 0 ? { x: sumX / count, y: sumY / count } : { x, y }
}

function aimStart(paper, fromX, fromY, pullX, pullY) {
	const { x, y } = middleOfPaper(paper, fromX, fromY, 10)

	let best = null
	for (let i = 0; i < 16; i++) {
		const a = (i / 16) * Math.PI
		const sideX = Math.cos(a)
		const sideY = Math.sin(a)

		const edges = findEdges(paper, x, y, sideX, sideY, 4)
		if (!edges || !edges.strip) continue

		const width = edges.left - edges.right
		if (!best || width < best.width) best = { ...edges, width, sideX, sideY }
	}

	if (!best) return null

	let dirX = -best.sideY
	let dirY = best.sideX
	let agree = dirX * pullX + dirY * pullY
	if (agree < 0) {
		dirX = -dirX
		dirY = -dirY
		agree = -agree
	}
	if (agree < followLimit) return null

	const middle = (best.left + best.right) / 2
	return { x: x + best.sideX * middle, y: y + best.sideY * middle, dirX, dirY }
}