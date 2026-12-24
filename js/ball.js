import { drawCanBack, drawCanFront, fellIn, hitWalls, putInCan } from "./can.js"
import { tracePoints } from "./draw.js"
import { images, layerCount, makePattern, ribbonBacks, wraps } from "./images.js"
import { play } from "./sound.js"
import { pixelRatio, worldHeight, worldWidth } from "./view.js"

export const tableY = 675
export const tableEdge = 590
const tableFront = 760
const lip = 45

const gravity = 900
const ballScale = 0.5
const minRadius = 2
const maxBalls = 150
const smallBall = 20
const mergeReach = 80
const maxMerged = 60
const maxSnowball = 250
const balls = []

export const skyHeight = 450 + 1600

const fadeTime = 1
let earned = 0

function ballPoints(b) {
	return Math.ceil(b.r * b.r / 250)
}

export function takePoints() {
	const points = earned
	earned = 0
	return points
}

function fadeBalls(dt) {
	for (let i = balls.length - 1; i >= 0; i--) {
		const b = balls[i]
		if (!b.resting && !b.inCan) continue

		b.age += dt
		if (b.age > b.life + fadeTime) {
			earned += ballPoints(b)
			balls.splice(i, 1)
		}
	}
}

export function seededRandom(seed) {
	return () => {
		seed = (seed + 0x6D2B79F5) | 0
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

export function addBall(x, y, vy, area, layer, id, film = false) {
	if (getBall(id)) return

	const r = Math.sqrt(area) * ballScale
	if (r < minRadius) return

	if (!film && r > 15) play("scrunch", Math.min(0.5, r / 100))

	const random = seededRandom(Math.floor(x * 1000 + area * 7))

	const shape = lump(random, 0, 0, r * 1.1, 10, 0.3)
	const patches = []
	for (let i = 0; i < 4; i++) {
		const a = random() * Math.PI * 2
		const d = random() * r * 0.8
		patches.push(lump(random, Math.cos(a) * d, Math.sin(a) * d, r * (0.3 + random() * 0.3), 12, 4))
	}

	balls.push({
		x, y, r, shape, patches, layer, id, vy, film,
		vx: (random() - 0.5) * 200,
		angle: 0,
		floor: tableY + 20 + random() * (worldHeight - tableY - 20),
		held: null,
		age: 0,
		life: 60 + random() * 30,
	})

	if (balls.length > maxBalls) earned += ballPoints(balls.shift())
}

export function updateBalls(dt) {
	fadeBalls(dt)

	for (const b of balls) {
		if (b.resting || b.held) continue

		const oldY = b.y

		b.vy += gravity * dt
		b.x += b.vx * dt
		b.y += b.vy * dt
		b.angle += (b.vx / b.r) * dt

		if (b.inCan) hitWalls(b, dt)
		else if (fellIn(b, oldY)) putInCan(b)

		// BOUNCE
		//if (b.x < b.r || b.x > worldWidth - b.r) {
		//	b.x = Math.max(b.r, Math.min(worldWidth - b.r, b.x))
		//	b.vx *= -0.5
		//}

		// WORLD WRAP
		if (b.x < -b.r) b.x = b.vx < 0 ? worldWidth + b.r : -b.r
		if (b.x > worldWidth + b.r) b.x = b.vx > 0 ? -b.r : worldWidth + b.r

		if (b.y > b.floor - b.r) {
			b.y = b.floor - b.r

			if (b.vy > 60)
				b.vy *= -0.35
			else
				b.vy = 0

			b.vx *= Math.exp(-4 * dt)

			if (b.vy === 0 && Math.abs(b.vx) < 1) {
				b.resting = true
			}
		}
	}
}

let tablePattern = null
export function drawTable(ctx) {
	//const behind = ctx.createLinearGradient(0, tableEdge - 40, 0, tableEdge)
	//behind.addColorStop(0, "rgba(0, 0, 0, 0)")
	//behind.addColorStop(1, "rgba(0, 0, 0, 0.3)")
	//ctx.fillStyle = behind
	//ctx.fillRect(-5000, tableEdge - 40, 11000, 40)

	tablePattern ??= makePattern(ctx, images.table, 400)
	const squash = 0.4

	ctx.fillStyle = tablePattern
	ctx.save()
	ctx.translate(0, tableEdge)
	ctx.scale(1, squash)
	ctx.fillRect(-5000, 0, 11000, (tableFront - tableEdge) / squash)
	ctx.restore()
	ctx.fillRect(-5000, tableFront, 11000, lip)

	ctx.fillStyle = "rgba(0,0,0,0.4)"
	ctx.fillRect(-5000, tableFront, 11000, lip)

	const bottom = tableFront + lip
	ctx.save()
	ctx.translate(0, bottom)
	ctx.rotate(Math.PI / 2)
	ctx.fillStyle = tablePattern
	ctx.fillRect(0, -6000, 5000, 11000)
	ctx.restore()

	const dark = ctx.createLinearGradient(0, bottom, 0, bottom + 500)
	dark.addColorStop(0, "rgba(0,0,0,0.85)")
	dark.addColorStop(1, "rgba(0,0,0,0.5)")
	ctx.fillStyle = dark
	ctx.fillRect(-5000, bottom, 11000, 5000)

	//const far = ctx.createLinearGradient(0, tableEdge, 0, tableEdge + 100)
	//far.addColorStop(0, "rgba(0, 0, 0, 0.6)")
	//far.addColorStop(1, "rgba(0, 0, 0, 0)")
	//ctx.fillStyle = far
	//ctx.fillRect(-5000, tableEdge, 11000, 100)

	//ctx.fillStyle = "rgba(255, 220, 170, 0.15)"
	//ctx.fillRect(-5000, tableEdge, 11000, 2)
}

function lump(random, cx, cy, r, count, roughness) {
	const points = []
	for (let i = 0; i < count; i++) {
		const a = (i / count) * Math.PI * 2
		const d = r * (1 - random() * roughness)
		points.push(cx + Math.cos(a) * d, cy + Math.sin(a) * d)
	}

	return points
}

const ribbonPrints = {}
function ribbonPrint(ctx, kind) {
	ribbonPrints[kind] ??= makePattern(ctx, images[kind], 80)
	return ribbonPrints[kind]
}

export function drawBall(ctx, b) {
	ctx.save()

	ctx.translate(b.x, b.y)
	ctx.rotate(b.angle)

	ctx.fillStyle = b.film ? ribbonBacks[b.film] ?? "rgba(215, 225, 232, 0.75)" : ballPattern

	ctx.strokeStyle = "#b8b2a6"
	ctx.lineWidth = 1
	ctx.beginPath()
	tracePoints(ctx, b.shape)
	ctx.closePath()
	ctx.fill()
	ctx.stroke()
	ctx.clip()

	ctx.fillStyle = ribbonBacks[b.film] ? ribbonPrint(ctx, b.film)
		: b.film ? "rgba(255, 255, 255, 0.35)"
			: printFor(ctx, b.layer)

	for (const patch of b.patches) {
		ctx.beginPath()
		tracePoints(ctx, patch)
		ctx.closePath()
		ctx.fill()
	}

	ctx.rotate(-b.angle)
	const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, b.r * 1.1)
	shade.addColorStop(0, "rgba(0, 0, 0, 0)")
	shade.addColorStop(1, "rgba(0, 0, 0, 0.4)")

	ctx.fillStyle = shade
	ctx.fillRect(-b.r * 1.2, -b.r * 1.2, b.r * 2.4, b.r * 2.4)

	ctx.restore()
}

const sprites = new WeakMap()
function bakeBall(b) {
	const r = b.r * 1.2
	const canvas = document.createElement("canvas")
	canvas.width = canvas.height = Math.ceil(r * 4)

	const ctx = canvas.getContext("2d")
	ctx.scale(2, 2)
	ctx.translate(r - b.x, r - b.y)
	drawBall(ctx, b)
	return canvas
}

const printPatterns = []
let billPrint = null
function printFor(ctx, layer) {
	if (layer >= layerCount) {
		billPrint ??= makePattern(ctx, images.bill, 120)
		return billPrint
	}

	const i = layer % wraps.length
	printPatterns[i] ??= makePattern(ctx, wraps[i], 150)
	return printPatterns[i]
}

function drawSprite(ctx, b) {
	if (!sprites.has(b)) sprites.set(b, { canvas: bakeBall(b), angle: b.angle })

	const sprite = sprites.get(b)
	const r = b.r * 1.2
	ctx.save()
	if (!b.held) ctx.globalAlpha = Math.max(0, Math.min(1, 1 + b.y / skyHeight))

	const size = 1 - Math.max(0, b.age - b.life) / fadeTime
	ctx.translate(b.x, b.y + b.r * (1 - size))
	ctx.scale(size, size)
	ctx.rotate(b.angle - sprite.angle)

	ctx.drawImage(sprite.canvas, -r, -r, r * 2, r * 2)
	ctx.restore()
}

const pileTop = -100
const pileRes = 1.5
let pile = null
let pileBalls = []

function drawPile(resting) {
	if (!pile) {
		pile = document.createElement("canvas")
		pile.width = worldWidth * pileRes
		pile.height = (worldHeight - pileTop) * pileRes
	}

	const ctx = pile.getContext("2d")
	ctx.setTransform(1, 0, 0, 1, 0, 0)
	ctx.clearRect(0, 0, pile.width, pile.height)
	ctx.scale(pileRes, pileRes)
	ctx.translate(0, -pileTop)

	for (const b of resting) drawSprite(ctx, b)
	pileBalls = resting
}

let ballPattern = null
export function drawBalls(ctx) {
	const sorted = balls.filter(b => !b.inCan).sort((a, b) => (a.held ? 1 : 0) - (b.held ? 1 : 0) || a.floor - b.floor)

	ballPattern ??= makePattern(ctx, images.crumpled, 120)

	drawCanBack(ctx)
	for (const b of balls) if (b.inCan) drawSprite(ctx, b)
	drawCanFront(ctx)

	const resting = sorted.filter(b => b.resting && b.age < b.life).sort((a, b) => b.age - a.age)

	if (resting.length !== pileBalls.length || resting.some((b, i) => b !== pileBalls[i]))
		drawPile(resting)
	for (const b of sorted)
		if (b.resting && b.age >= b.life) drawSprite(ctx, b)
	if (pile) ctx.drawImage(pile, 0, pileTop, worldWidth, worldHeight - pileTop)

	for (const b of sorted)
		if (!b.resting) drawSprite(ctx, b)

}

export function getBalls() { return balls }
export function setBalls(list) { balls.splice(0, balls.length, ...list) }

export function ballAt(x, y) {
	let best = null
	for (const b of balls) {
		if (b.held || b.inCan)
			continue

		if (Math.hypot(b.x - x, b.y - y) > Math.max(b.r, 12))
			continue

		if (!best || b.floor > best.floor)
			best = b
	}

	return best
}

export function wakeBall(b) {
	b.age = 0
	b.resting = false
	sprites.delete(b)
}

export function getBall(id) {
	return balls.find(b => b.id === id)
}

export function putBall(data) {
	const b = getBall(data.id)
	if (!b) {
		balls.push(data)
		return
	}

	Object.assign(b, data)
	wakeBall(b)
	b.age = data.age
}

export function removeBall(id) {
	const i = balls.findIndex(b => b.id === id)
	if (i >= 0) balls.splice(i, 1)
}

function canMerge(b) {
	return b.resting && !b.held && !b.inCan && b.age > 1 && b.age < b.life
}

function absorbe(big, small) {
	const r = Math.hypot(big.r, small.r)
	const grow = r / big.r

	big.shape = big.shape.map(n => n * grow)
	big.patches = big.patches.map(patch => patch.map(n => n * grow))
	big.r = r
	big.y = big.floor - r
	sprites.delete(big)

	removeBall(small.id)
}

export function mergeSmall() {
	for (const small of balls) {
		if (small.r >= smallBall || !canMerge(small)) continue

		let best = null
		let bestGap = mergeReach
		for (const b of balls) {
			if (b === small || b.r < small.r || !canMerge(b)) continue
			if (Math.hypot(b.r, small.r) > maxMerged) continue

			const gap = Math.hypot(b.x - small.x, b.y - small.y) - b.r - small.r

			if (gap < bestGap) {
				best = b
				bestGap = gap
			}
		}

		if (best) {
			absorbe(best, small)
			return { ball: best, gone: small.id }
		}
	}

	return null
}

function settled(b) {
	return b.resting && !b.held && !b.inCan && b.age > 2
}

export function listBalls() {
	return balls.map(b => ({ id: b.id, x: b.x, r: b.r, floor: b.floor, age: b.age, settled: settled(b) }))
}

export function checkBalls(list, me) {
	const need = []
	const onHost = new Set()

	for (const h of list) {
		onHost.add(h.id)
		if (!h.settled) continue

		const b = getBall(h.id)
		if (!b) {
			need.push(h.id)
			continue
		}

		if (b.held === me) continue
		if (!b.held && !settled(b)) continue

		if (Math.abs(b.r - h.r) > 0.5) need.push(h.id)
		else if (b.held || Math.hypot(b.x - h.x, b.floor - h.floor) > 3) {
			b.held = null
			b.x = h.x
			b.floor = h.floor
			b.y = b.floor - b.r
			b.vx = 0
			b.vy = 0
			b.age = h.age
			b.resting = false
		}
	}

	for (let i = balls.length - 1; i >= 0; i--)
		if (settled(balls[i]) && !onHost.has(balls[i].id))
			balls.splice(i, 1)

	return need
}

export function blastBalls(x) {
	for (const b of balls) {
		if (b.held || b.inCan) continue

		const push = 1 - Math.abs(b.x - x) / 800
		if (push <= 0) continue

		wakeBall(b)
		b.vx = (b.x < x ? -1 : 1) * (300 + 500 * push)
		b.vy = -(300 + 300 * push)
		b.thrower = null
	}
}

export function gatherBall(big) {
	for (const b of balls) {
		if (b === big || !b.resting || b.held || b.inCan) continue
		if (Math.hypot(big.r, b.r) > maxSnowball) continue
		if (Math.hypot(b.x - big.x, b.y - big.y) > Math.max(big.r, b.r)) continue

		const y = big.y
		absorbe(big, b)
		big.y = y

		return b.id
	}

	return null
}