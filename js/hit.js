import { drawBall, putBall, skyHeight, wakeBall } from "./ball.js"
import { myId, send } from "./net.js"
import { worldHeight, worldWidth } from "./view.js"

const flyTime = 0.4
const lingerTime = 0.25
const dropTime = 0.5
const hits = []

export function startHit(ball, side) {
	hits.push({ ball, side, t: 0, along: Math.random() })
}

export function updateHits(dt) {
	let smacked = false

	for (let i = hits.length - 1; i >= 0; i--) {
		const before = hits[i].t
		hits[i].t += dt

		if (before < flyTime && hits[i].t >= flyTime) smacked = true
		if (hits[i].t > flyTime + lingerTime + dropTime) {
			const { ball, side } = hits[i]
			hits.splice(i, 1)

			ball.x = worldWidth / 2
			ball.y = -skyHeight
			ball.vx = (Math.random() - 0.5) * 800

			if (side !== "top") {
				const speed = 800 + Math.random() * 600
				ball.x = side === "left" ? -ball.r : worldWidth + ball.r
				ball.y = 200
				ball.vx = side === "left" ? speed : -speed
			}

			ball.vy = 0
			ball.inCan = false
			ball.thrower = null

			wakeBall(ball)
			putBall(ball)
			send({ type: "throw", from: myId(), ball })
		}
	}

	return smacked
}

export function drawHits(ctx, w, h) {
	for (const { ball, side, t, along } of hits) {
		const k = Math.min(1, t / flyTime)
		const r = ball.r + (h / 2 - ball.r) * k * k

		ctx.save()

		let x = w * along
		let y = -ball.r
		if (side !== "top") {
			x = side === "left" ? -ball.r : w + ball.r
			y = h * along
		}

		const drop = Math.max(0, t - flyTime - lingerTime)
		ctx.globalAlpha = Math.max(0, 1 - drop / dropTime)
		ctx.translate(x + (w / 2 - x) * k, y + (h / 2 - y) * k + h * 5 * drop * drop)
		ctx.scale(r / ball.r, r / ball.r)
		drawBall(ctx, { ...ball, x: 0, y: 0 })
		ctx.restore()
	}
}