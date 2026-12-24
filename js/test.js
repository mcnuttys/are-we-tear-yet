import { tracePoints } from "./draw.js"
import { makeTape } from "./tape.js"

const strips = [
	[8, 20, 30, 530, 30],
	[14, 20, 75, 530, 75],
	[24, 20, 125, 530, 125],
	[40, 20, 185, 530, 185],
	[12, 20, 320, 530, 225],
	[14, 530, 500, 200, 500, 200, 585],
]

const testTapes = [
	[660, 40, 660, 560, 40],
	[540, 180, 785, 180, 40],
	[540, 480, 785, 380, 40],
	[755, 60, 755, 320, 30],
]


export function carveTest(paper) {
	const keep = document.createElement("canvas")
	keep.width = paper.canvas.width
	keep.height = paper.canvas.height

	const ctx = keep.getContext("2d", { willReadFrequently: true })
	ctx.scale(keep.width / paper.width, keep.height / paper.height)
	ctx.fillRect(520, 0, paper.width - 520, paper.height)

	for (const [width, ...points] of strips) {
		ctx.lineWidth = width
		ctx.beginPath()
		tracePoints(ctx, points)
		ctx.stroke()
	}

	ctx.lineWidth = 14
	ctx.beginPath()
	for (let x = 20; x <= 530; x += 5) ctx.lineTo(x, 400 + Math.sin(x / 45) * 35)
	ctx.stroke()

	for (const c of [paper.ctx, paper.maskCtx]) {
		c.save()
		c.globalCompositeOperation = "destination-in"
		c.drawImage(keep, 0, 0, paper.width, paper.height)
		c.restore()
	}
	paper.maskDirty = true
}

export function addTestTapes(tapes, paper) {
	for (const [x1, y1, x2, y2, width] of testTapes)
		tapes.push(makeTape(paper.x + x1, paper.y + y1, paper.x + x2, paper.y + y2, width))
}
