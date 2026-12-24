import { tracePoints } from "./draw.js"
import { images, makePattern } from "./images.js"
import { midpoint } from "./tear.js"

export function flapPoints(tear, handX, handY) {
	const mid = midpoint(tear)
	let ax = -(handY - mid.y)
	let ay = handX - mid.x
	const alen = Math.hypot(ax, ay)
	if (alen < 0.01) return
	ax /= alen
	ay /= alen

	if (ax * (tear.left.x - tear.right.x) + ay * (tear.left.y - tear.right.y) < 0) {
		ax = -ax
		ay = -ay
	}

	const w = tear.halfWidth
	return [
		tear.left.x, tear.left.y,
		handX + ax * w, handY + ay * w,
		handX - ax * w, handY - ay * w,
		tear.right.x, tear.right.y,
	]
}

export function drawFlap(ctx, tear, handX, handY) {
	const points = flapPoints(tear, handX, handY)
	if (points) drawFlapShape(ctx, points)
}

let backPattern = null
export function drawFlapShape(ctx, points) {

	backPattern ??= makePattern(ctx, images.crumpled, 150)
	ctx.save()
	ctx.translate(4, 6)
	ctx.fillStyle = "rgba(0, 0, 0, 0.25)"
	ctx.beginPath()
	tracePoints(ctx, points)
	ctx.closePath()
	ctx.fill()
	ctx.restore()


	ctx.beginPath()
	tracePoints(ctx, points)
	ctx.closePath()

	ctx.save()
	ctx.translate(points[2], points[3])
	ctx.rotate(Math.atan2(points[5] - points[3], points[4] - points[2]))
	ctx.fillStyle = backPattern//"#f3efe6"
	ctx.fill()
	ctx.restore()

	ctx.lineWidth = 1
	ctx.strokeStyle = "#b8b2a6"
	ctx.stroke()
}