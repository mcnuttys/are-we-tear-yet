export const images = {}

export let layerCount = 15
export function setLayerCount(n) { layerCount = n }

const wrapFiles = [
	["wrap-tartan.jpg", "Flannel"],
	["wrap-back.jpg", "Chevron"],
	["wrap-stars.png", "Starry Night"],
	["wrap-gingham.jpg", "Picnic"],
	["wrap-pizza.jpg", "Pizza Party"],
	["wrap-candy-cane.jpg", "Candy Cane"],
	["wrap-foil.jpg", "Gold Foil"],
	["wrap-plaid.jpg", "Lumberjack"],
	["wrap-stripes.png", "Christmas Stripes"],
	["wrap-jelly-beans.jpg", "Jelly Beans"],
	["wrap-front.jpg", "Snowfall"],
	["wrap-marbled.jpg", "Old Book"],
	["wrap-stripes-navy.jpg", "Pinstripe"],
	["wrap-tiles-blue.jpg", "Fine China"],
]
export const wraps = []
export function wrapName(layer) {
	return wrapFiles[layer % wrapFiles.length][1]
}

const files = {
	table: "images/table.jpg",
	crumpled: "images/crumpled.jpg",
	background: "images/background.jpg",
	trashBack: "images/trash-back.png",
	trashFront: "images/trash-front.png",
	ribbonRed: "images/ribbon-pull-red.png",
	ribbonGreen: "images/ribbon-pull-green.png",
	ribbonBlue: "images/ribbon-pull-blue.png",
	bill: "images/bill.jpg",
}

export const ribbonBacks = {
	ribbonRed: "#c23a2c",
	ribbonGreen: "#237043",
	ribbonBlue: "#2a5c9c"
}

async function load(src) {
	const img = new Image()
	img.src = src
	await img.decode()
	return img
}

function toCanvas(img) {
	const canvas = document.createElement("canvas")
	canvas.width = img.width
	canvas.height = img.height
	canvas.getContext("2d").drawImage(img, 0, 0)
	return canvas
}

export async function loadImages() {
	await Promise.all(Object.entries(files).map(async ([name, src]) => {
		images[name] = toCanvas(await load(src))
	}))

	wraps.push(...await Promise.all(wrapFiles.map(([file]) => load("images/" + file))))
}

export function makePattern(ctx, img, tileSize, shiftX = 0, shiftY = 0) {
	const pattern = ctx.createPattern(img, "repeat")
	pattern.setTransform(new DOMMatrix().translate(shiftX, shiftY).scale(tileSize / img.width))
	return pattern
}