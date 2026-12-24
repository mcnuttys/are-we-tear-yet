import { images } from "./images.js"
import { myId } from "./net.js"
import { play } from "./sound.js"
import { count } from "./stat.js"

const canX = 601
const canBottom = 692
const size = 0.54

const rimY = canBottom - 870 * size
const halfRim = 370 * size
const canFloor = canBottom - 50 * size

function drawPicture(ctx, img) {
	ctx.drawImage(img, canX - 438 * size, canBottom - 975 * size, img.width * size, img.height * size)
}

export function drawCanBack(ctx) {
	ctx.fillStyle = "rgba(0,0,0,0.12)"
	for (let i = 1; i <= 8; i++) {
		ctx.beginPath()
		ctx.ellipse(
			canX + 7 * size,
			canBottom - 48 * size,
			297 * size + i * 3,
			48 * size + i * 1.5,
			0,
			0,
			Math.PI * 2
		)
		ctx.fill()
	}

	drawPicture(ctx, images.trashBack)
}

export function drawCanFront(ctx) {
	drawPicture(ctx, images.trashFront)
}

function overCan(x) {
	return Math.abs(x - canX) < halfRim
}

export function fellIn(b, oldY) {
	return oldY + b.r <= rimY && b.y + b.r > rimY && overCan(b.x)
}

export function putInCan(b) {
	b.inCan = true
	if (b.thrower === myId()) count("trashed")
	b.age = b.life - 10
	b.floor = canFloor
	play("bin", 0.7)
}

export function hitWalls(b, dt) {
	const up = (canBottom - b.y) / (870 * size)
	const left = canX - (264 + 110 * up) * size + b.r * 1.1
	const right = canX + (295 + 76 * up) * size - b.r * 1.1

	let x = Math.max(left, Math.min(right, b.x))
	if (left > right) x = (left + right) / 2
	if (x === b.x) return

	if (b.vx * (b.x - x) > 0) b.vx *= -0.5
	b.x += (x - b.x) * Math.min(1, 15 * dt)
}

export function dropInCan(b) {
	if (b.vy < -300) return
	if (overCan(b.x) && b.y + b.r > rimY && b.y < canBottom) putInCan(b)
}

const gravity = 900
const aimHelp = 150
const liftHelp = 100

export function helpThrow(b) {
	const rise = b.y + b.r - rimY + 10
	if (b.vy < 0 && rise > 0) {
		const top = b.vy * b.vy / (2 * gravity)

		if (top < rise && top > rise - liftHelp) b.vy = -Math.sqrt(2 * gravity * rise)
	}

	const inside = b.vy * b.vy - 2 * gravity * (b.y + b.r - rimY)
	if (inside < 0) return

	const t = (-b.vy + Math.sqrt(inside)) / gravity
	if (t < 0.05) return

	const land = b.x + b.vx * t
	if (Math.abs(land - canX) > halfRim + aimHelp) return

	const room = Math.max(0, halfRim - b.r)
	const target = Math.max(canX - room, Math.min(canX + room, land))
	b.vx = (target - b.x) / t
}