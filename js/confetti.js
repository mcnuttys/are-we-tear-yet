const colors = ["#c8102e", "#1e7a3c", "#ffd24a", "#f3e6d0", "#2a5c9c"]
const pieces = []

export function popConfetti(w, h) {
	for (let i = 0; i < 260; i++) {
		const left = i % 2 === 0
		const speed = h * (0.7 + Math.random() * 1.1)
		const angle = 0.75 + Math.random() * 0.7

		pieces.push({
			x: left ? 0 : w,
			y: h,
			vx: Math.cos(angle) * speed * (left ? 1 : -1),
			vy: -Math.sin(angle) * speed,
			angle: Math.random() * 6,
			spin: (Math.random() - 0.5) * 12,
			size: h * (0.008 + Math.random() * 0.01),
			color: colors[i % colors.length],
			trail: i % 13 === 0 ? [] : null,
		})
	}
}

export function updateConfetti(dt, h) {
	for (let i = pieces.length - 1; i >= 0; i--) {
		const p = pieces[i]
		p.vx *= Math.exp(-0.9 * dt)
		p.vy = p.vy * Math.exp(-0.9 * dt) + h * 0.7 * dt
		p.x += p.vx * dt
		p.y += p.vy * dt
		p.angle += p.spin * dt

		if (p.trail) {
			p.trail.push(p.x + Math.sin(p.angle * 3) * p.size, p.y)
			if (p.trail.length > 90) p.trail.splice(0, 2)
		}

		if (p.y > h * 1.5) pieces.splice(i, 1)
	}
}

export function drawConfetti(ctx) {
	for (const p of pieces) {
		if (p.trail) {
			ctx.strokeStyle = p.color
			ctx.lineWidth = p.size * 0.6
			ctx.beginPath()
			for (let i = 0; i < p.trail.length; i += 2)
				ctx.lineTo(p.trail[i], p.trail[i + 1])
			ctx.stroke()
			continue
		}

		ctx.save()
		ctx.translate(p.x, p.y)
		ctx.rotate(p.angle)
		ctx.scale(1, Math.cos(p.angle * 2))
		ctx.fillStyle = p.color
		ctx.fillRect(-p.size, -p.size / 2, p.size * 2, p.size)
		ctx.restore()
	}
}