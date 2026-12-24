import { tracePoints } from "./draw.js"
import { makePattern } from "./images.js"

const res = 2
const maskScale = 0.5
export const cornerRadius = 14

const threshold = 128
const crumbThreshold = 16
const scrapSize = 50
const maxLoose = 40000

export function createPaper(x, y, width, height, image, tileSize, shiftX, shiftY) {
	const canvas = document.createElement("canvas")
	canvas.width = width * res
	canvas.height = height * res

	const ctx = canvas.getContext("2d")
	ctx.scale(res, res)

	ctx.fillStyle = makePattern(ctx, image, tileSize, shiftX, shiftY)// "#c71f24"
	ctx.beginPath()
	ctx.roundRect(0, 0, width, height, cornerRadius)
	ctx.fill()

	ctx.save()
	ctx.globalCompositeOperation = "source-atop"
	ctx.strokeStyle = "rgba(0, 0, 0, 0.03)"
	for (let i = 1; i <= 12; i++) {
		ctx.lineWidth = i * 5
		ctx.stroke()
	}
	ctx.restore()

	const mask = document.createElement("canvas")
	mask.width = Math.ceil(width * maskScale)
	mask.height = Math.ceil(height * maskScale)

	const maskCtx = mask.getContext("2d", { willReadFrequently: true })
	maskCtx.scale(maskScale, maskScale)
	maskCtx.fillStyle = "#fff"
	maskCtx.beginPath()
	maskCtx.roundRect(0, 0, width, height, cornerRadius)
	maskCtx.fill()

	return {
		x,
		y,
		canvas,
		ctx,
		mask,
		maskCtx,
		width,
		height,
		maskDirty: true,
		maskData: null,
		tapes: [],
	}
}

function cutPiece(paper, cells) {
	const size = 1 / maskScale
	const pad = size / 2

	let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
	let count = 0
	for (let i = 0; i < cells.length; i += 3) {
		minX = Math.min(cells[i], minX)
		minY = Math.min(cells[i + 1], minY)
		maxX = Math.max(cells[i] + cells[i + 2] - 1, maxX)
		maxY = Math.max(cells[i + 1], maxY)
		count += cells[i + 2]
	}

	const x = minX * size - pad
	const y = minY * size - pad
	const w = (maxX - minX + 1) * size + pad * 2
	const h = (maxY - minY + 1) * size + pad * 2

	const canvas = document.createElement("canvas")
	canvas.width = Math.ceil(w * res)
	canvas.height = Math.ceil(h * res)

	const ctx = canvas.getContext("2d")
	ctx.scale(res, res)
	ctx.translate(-x, -y)

	for (let i = 0; i < cells.length; i += 3) {
		const cx = cells[i] * size - pad
		const cy = cells[i + 1] * size - pad
		ctx.fillRect(cx, cy, cells[i + 2] * size + pad * 2, size + pad * 2)
	}

	ctx.globalCompositeOperation = "source-in"
	ctx.drawImage(paper.canvas, 0, 0, paper.width, paper.height)

	const area = count * size * size
	return { image: canvas, x: paper.x + x, y: paper.y + y, w, h, area }
}

export function applySegment(paper, seg) {
	if (seg.pieces) {
		const crumbs = []
		for (const piece of seg.pieces) {
			crumbs.push(cutPiece(paper, piece))
			eraseCells(paper, piece)
		}

		paper.maskDirty = true
		return crumbs
	}

	const ctx = paper.ctx
	const maskCtx = paper.maskCtx

	ctx.save()
	ctx.translate(-paper.x, -paper.y)

	ctx.globalCompositeOperation = "source-atop"
	ctx.strokeStyle = "#fbf8f0"
	ctx.lineCap = "round"
	ctx.lineJoin = "round"
	ctx.lineWidth = seg.width

	ctx.beginPath()
	for (const edge of seg.edges) tracePoints(ctx, edge)
	ctx.stroke()

	ctx.restore()

	eraseShape(ctx, paper, seg.shape, 1)
	eraseShape(maskCtx, paper, seg.shape, 1 / maskScale)
	paper.maskDirty = true

	return []
}

function eraseShape(ctx, paper, shape, seamWidth) {
	ctx.save()
	ctx.translate(-paper.x, -paper.y)
	ctx.globalCompositeOperation = "destination-out"
	ctx.beginPath()
	tracePoints(ctx, shape)
	ctx.closePath()
	ctx.fill()
	ctx.lineWidth = seamWidth
	ctx.stroke()
	ctx.restore()
}

function eraseCells(paper, cells) {
	const size = 1 / maskScale
	const pad = size / 2
	for (let i = 0; i < cells.length; i += 3) {
		const x = cells[i] * size - pad
		const y = cells[i + 1] * size - pad
		const w = cells[i + 2] * size + pad * 2
		paper.ctx.clearRect(x, y, w, size + pad * 2)
		paper.maskCtx.clearRect(x, y, w, size + pad * 2)
	}
}


function readMask(paper) {
	if (paper.maskDirty) {
		paper.maskData = paper.maskCtx.getImageData(0, 0, paper.mask.width, paper.mask.height).data
		paper.maskDirty = false
	}

	return paper.maskData
}

export function hasPaper(paper, x, y) {
	readMask(paper)

	const px = Math.floor((x - paper.x) * maskScale)
	const py = Math.floor((y - paper.y) * maskScale)

	if (px < 0 || px > paper.mask.width - 1)
		return false

	if (py < 0 || py > paper.mask.height - 1)
		return false

	return paper.maskData[(py * paper.mask.width + px) * 4 + 3] > threshold
}

export function findLoose(paper) {
	const data = readMask(paper)

	const w = paper.mask.width
	const h = paper.mask.height
	const solid = (i) => data[i * 4 + 3] > crumbThreshold
	const anchored = new Uint8Array(w * h)
	const stack = []

	const seed = (x, y) => {
		const i = y * w + x
		if (solid(i) && !anchored[i]) {
			anchored[i] = 1
			stack.push(i)
		}
	}

	const fill = () => {
		const visited = []
		while (stack.length > 0) {
			const i = stack.pop()
			const x = i % w
			const y = Math.floor(i / w)
			visited.push(i)

			for (let dy = -1; dy <= 1; dy++) {
				for (let dx = -1; dx <= 1; dx++) {
					const nx = x + dx
					const ny = y + dy

					if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
					seed(nx, ny)
				}
			}
		}

		return visited
	}

	for (const tape of paper.tapes) {
		for (let d = 0; d < tape.length; d += 2) {
			const x = Math.floor((tape.x + tape.dirX * d - paper.x) * maskScale)
			const y = Math.floor((tape.y + tape.dirY * d - paper.y) * maskScale)

			if (x >= 0 && y >= 0 && x < w && y < h) seed(x, y)
		}
	}

	for (let x = 0; x < w; x++) {
		seed(x, 0)
		seed(x, h - 1)
	}

	for (let y = 0; y < h; y++) {
		seed(0, y)
		seed(w - 1, y)
	}

	fill()

	const pieces = []
	for (let i = 0; i < w * h; i++) {
		if (solid(i) && !anchored[i]) {
			seed(i % w, Math.floor(i / w))

			const cells = fill()
			if (cells.length <= maxLoose) pieces.push(toRuns(cells, w))
		}
	}
	return pieces
}

export function paperLeft(paper) {
	const data = readMask(paper)
	const total = paper.mask.width * paper.mask.height
	let solid = 0
	for (let i = 0; i < total; i++) {
		solid += data[i * 4 + 3] > threshold ? 1 : 0     // was solidThreshold
	}
	return solid / total
}

export function findRest(paper) {
	const data = readMask(paper)
	const w = paper.mask.width
	const h = paper.mask.height
	const scraps = {}

	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			if (data[(y * w + x) * 4 + 3] <= crumbThreshold) continue

			const key = Math.floor(x / scrapSize) + "," + Math.floor(y / scrapSize)
			scraps[key] ??= []
			scraps[key].push(y * w + x)
		}
	}

	return Object.values(scraps).map(cells => toRuns(cells, w))
}

function toRuns(cells, w) {
	cells.sort((a, b) => a - b)
	const runs = []

	for (const i of cells) {
		const x = i % w
		const y = Math.floor(i / w)
		const n = runs.length

		if (n > 0 && runs[n - 2] === y && runs[n - 3] + runs[n - 1] === x) runs[n - 1]++
		else runs.push(x, y, 1)
	}

	return runs
}