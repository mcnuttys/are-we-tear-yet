import { addBall, ballAt, blastBalls, checkBalls, drawBalls, drawTable, gatherBall, getBall, getBalls, listBalls, mergeSmall, putBall, removeBall, seededRandom, setBalls, skyHeight, tableEdge, tableY, takePoints, updateBalls, wakeBall } from "./ball.js"
import { dropInCan, helpThrow } from "./can.js"
import { drawConfetti, popConfetti, updateConfetti } from "./confetti.js"
import { drawFlap, drawFlapShape, flapPoints } from "./flap.js"
import { drawHits, startHit, updateHits } from "./hit.js"
import { images, layerCount, loadImages, setLayerCount, wrapName, wraps } from "./images.js"
import { initInput, takeInputs } from "./input.js"
import { host, isConnected, join, leave, myId, send, sendTo, takeMessages, welcome } from "./net.js"
import { applySegment, createPaper, findLoose, findRest, hasPaper, paperLeft } from "./paper.js"
import { saveSettings, settings } from "./settings.js"
import { loopVolume, play, setVolume } from "./sound.js"
import { clockText, count, resetStats, startClock, stats } from "./stat.js"
import { addRibbons, addTapes, drawFilm, drawTapes, grabTape, peelTape, visibleLength } from "./tape.js"
import { canTear, nearestPaper, startTear, stepTear, updateSpeed } from "./tear.js"
import { addTestTapes, carveTest } from "./test.js"
import { worldWidth, worldHeight, updateView, applyView, resetView, zoomAt, panBy, pixelRatio } from "./view.js"

await loadImages()

const canvas = document.querySelector("#game")
const ctx = canvas.getContext("2d")


const menu = document.querySelector("#menu")
const menuButton = document.querySelector("#menu-button")
const statusText = document.querySelector("#status")
const progress = document.querySelector("#progress")
const ending = document.querySelector("#ending")
const earnings = document.querySelector("#earnings")

function setMenu(state, text) {
	menu.className = state
	statusText.textContent = text
}

const roomText = document.querySelector("#room")
let roomCode = ""

function showRoom(code) {
	roomCode = code
	roomText.textContent = code ? "Room: " + code : ""
}

roomText.onclick = async () => {
	try {
		await navigator.clipboard.writeText(roomCode)
	} catch { return }

	roomText.textContent = "Copied!"
	setTimeout(() => showRoom(roomCode), 1000)
}

function enterRoom(code) {
	location.hash = code
	setMenu("room", "Room: " + code)

	showRoom(code)
	menu.hidden = true
}

function showError(type) {
	const text = type === "peer-unavailable" ? "No room with that code" : "couldnt connect " + type
	setMenu("", text)
}

menuButton.onclick = () => {
	menu.classList.remove("settings")
	menu.hidden = !menu.hidden
}

document.querySelector("#gear").onclick = () => menu.classList.toggle("settings")

const volumeInput = document.querySelector("#volume")
const shakeInput = document.querySelector("#shake")
const buzzInput = document.querySelector("#buzz")
volumeInput.value = settings.volume
shakeInput.checked = settings.shake
buzzInput.checked = settings.buzz

document.querySelector("#settings").oninput = () => {
	settings.volume = Number(volumeInput.value)
	settings.shake = shakeInput.checked
	settings.buzz = buzzInput.checked
	setVolume(settings.volume)
	saveSettings()
}

document.querySelector("#close").onclick = () => {
	if (menu.classList.contains("settings"))
		menu.classList.remove("settings")
	else
		menu.hidden = true
}

document.querySelector("#host").onclick = () => {
	setMenu("connecting", "Connecting...")
	host(enterRoom, showError)
}

document.querySelector("#join").onclick = () => {
	const code = document.querySelector("#code").value.trim().toUpperCase()
	setMenu("connecting", "Connecting...")

	join(code, () => {
		enterRoom(code)
		setLayer(0)
		following = true
		falling.length = 0
	}, showError)
}

document.querySelector("#leave").onclick = () => {
	leave()
	window.history.replaceState(null, "", location.pathname)
}

document.querySelector("#again").onclick = () => {
	startOver(0)
	send({ type: "layer", from: myId(), layer: 0, layerCount })
}

const layersInput = document.querySelector("#layers")
layersInput.value = layerCount
layersInput.onchange = () => {
	setLayerCount(Number(layersInput.value))
	startOver(0)
}

window.addEventListener("error", (e) => {
	statusText.textContent = e.message
	menu.hidden = false
})

function resize() {
	canvas.width = window.innerWidth * pixelRatio
	canvas.height = window.innerHeight * pixelRatio
	updateView(canvas.width, canvas.height)
}
resize()
initInput(canvas)

window.addEventListener("resize", resize)

let layer = 0
const startSize = { width: 800, height: 600 }
const endSize = { width: 240, height: 102 }

function makeLayer(n) {
	const k = Math.min(1, n / layerCount)
	const width = Math.round(startSize.width + (endSize.width - startSize.width) * k)
	const height = Math.round(startSize.height + (endSize.height - startSize.height) * k)
	const x = (worldWidth - width) / 2
	const y = tableY - height

	if (n >= layerCount) return createPaper(x, y, width, height, images.bill, width, 0, 0)

	const random = seededRandom(n)
	const paper = createPaper(
		x, y, width, height,
		wraps[n % wraps.length],
		300,
		random() * 300,
		random() * 300
	)
	addTapes(paper, n)
	addRibbons(paper, n)
	return paper
}

function setLayer(n) {
	for (const p of Object.values(pointers)) {
		if (!p.ball) letGo(p)
	}

	for (const id in remoteFlaps) delete remoteFlaps[id]

	topPaper = n === layer + 1 ? nextPaper : makeLayer(n)
	nextPaper = makeLayer(n + 1)
	layer = n
	history.length = 0
	testing = false

	progress.hidden = n >= layerCount
	ending.hidden = n < layerCount
}

function startOver(n) {
	resetStats()
	setScore(0)
	layer = n
	setLayer(n)
}

const timeText = document.querySelector("#stat-time")
const meter = 1540

function showStats() {
	for (const name in stats) {
		const inMeters = name === "torn" || name === "ribbon"
		document.querySelector("#stat-" + name).textContent = inMeters ? (stats[name] / meter).toFixed(2) + " m" : stats[name]
	}
}

function nextLayer() {
	setLayer(layer + 1)
}

function paintOwn(seg) {
	seg.layer = layer
	paint(seg)
	outbox.push(seg)
}

function completeLayer() {
	sendSegs()
	send({ type: "done", from: myId(), layer })
	finishLayer()
}

function finishLayer() {
	paint({ pieces: findRest(topPaper) })
	play("rip-long", 0.8)
	nextLayer()

	if (layer >= layerCount) {
		setTimeout(boom, 800)
		timeText.textContent = clockText()
		if (!following) send({ type: "time", from: myId(), time: timeText.textContent })
	}
}

function boom() {
	popConfetti(canvas.width, canvas.height)
	blastBalls(worldWidth / 2)
	shake = 30
}

let topPaper = makeLayer(layer)
let nextPaper = makeLayer(layer + 1)

const brushHalfWidth = 30
const tearReach = 400
const pointers = {}
const tears = []
const shortestStub = 12
const falling = []
const remoteFlaps = {}

const cursors = {}
let cursor = null
let sentCursor = null

let seats = []

const gravity = 900
const batchsize = 300

const doneAt = 0.2
let testing = false

let paintedOwn = false

const checkEvery = 150
let lastCheck = 0

const maxThrow = 2500
const minSmack = 2000
let dropCount = 0
const touchReach = 6

function stripSound(film, area, volume) {
	const sound = film === "tape" ? "tape" : film ? "ribbon" : "rip-short"
	play(sound, Math.min(1, 0.3 + area / 20000) * volume)
}

let shake = 0
function dropStrip(strip, film = false) {
	const points = flapPoints(strip, strip.end.x, strip.end.y)
	if (!points || strip.length === 0) return

	const area = strip.length * strip.halfWidth * 2 * (film ? 0.3 : 1)

	const id = myId() + ":" + dropCount++
	send({ type: "drop", from: myId(), points, area, layer, id, film })
	falling.push({ points, vy: 0, area, layer, id, film })

	shake = Math.min(8, area / 2000)
	if (settings.buzz) navigator.vibrate?.(15)
	stripSound(film, area, 1)
}

function dropTear(tear) {
	count("torn", tear.length)
	dropStrip(tear)
	tears.splice(tears.indexOf(tear), 1)
}

function sendTape(tape, gone = false) {
	startClock()
	send({ type: "tape", from: myId(), layer, tape, gone })
}

function dropTape(tape) {
	dropStrip(tape.peel, tape.kind)
	if (tape.kind !== "tape") count("ribbon", tape.peel.length)
	tape.peel = null
	tape.holder = null

	const gone = visibleLength(topPaper, tape) <= shortestStub
	if (gone) topPaper.tapes.splice(topPaper.tapes.indexOf(tape), 1)
	sendTape(tape, gone)
	paintedOwn = true
}

const history = []
function paint(seg, fall = true) {
	startClock()

	const crumbs = applySegment(topPaper, seg)
	history.push(seg)

	if (fall) {
		for (const c of crumbs) {
			const id = [layer, c.x, c.y, c.area].join(":")
			falling.push({ ...c, vy: 0, layer, id })
		}
	}
}

function handleMessages() {
	for (const msg of takeMessages()) {
		switch (msg.type) {
			case "segs":
				for (const seg of msg.segs) {
					if (seg.layer > layer) setLayer(seg.layer)
					if (seg.layer === layer) paint(seg, !msg.snapshot)
				}
				break
			case "flaps":
				remoteFlaps[msg.from] = msg.flaps
				break
			case "drop":
				falling.push({ points: msg.points, vy: 0, area: msg.area, layer: msg.layer, id: msg.id, film: msg.film })
				stripSound(msg.film, msg.area, 0.3)
				break
			case "joined": {
				sendTo(msg.id, { type: "layer", from: myId(), layer, layerCount })
				for (let i = 0; i < history.length; i += batchsize)
					sendTo(msg.id, { type: "segs", from: myId(), segs: history.slice(i, i + batchsize), snapshot: true })

				sendTo(msg.id, { type: "score", from: myId(), score })
				sendTo(msg.id, { type: "stats", from: myId(), stats })
				sendTo(msg.id, { type: "time", from: myId(), time: timeText.textContent })
				sendTo(msg.id, { type: "balls", from: myId(), balls: getBalls() })
				sendTo(msg.id, { type: "tapes", from: myId(), layer, tapes: topPaper.tapes })
				welcome(msg.id)

				if (seats.length === 0) seats = [myId()]
				seats.push(msg.id)
				send({ type: "seats", from: myId(), seats })
				break
			}
			case "left":
				seats = msg.wasHost ? [] : seats.filter(id => id !== msg.id)

				for (const id in remoteFlaps) if (msg.wasHost || id === msg.id) delete remoteFlaps[id]

				for (const id in cursors) if (msg.wasHost || id === msg.id) delete cursors[id]

				if (msg.wasHost) following = false
				if (msg.wasHost) {
					setMenu("", msg.self ? "" : "Lost connection...")
					showRoom("")
					menu.hidden = false
				}

				for (const b of getBalls())
					if (b.held === msg.id || (msg.wasHost && b.held !== myId())) b.held = null

				for (const tape of topPaper.tapes) {
					if (tape.holder === msg.id || (msg.wasHost && tape.holder !== myId())) {
						tape.peel = null
						tape.holder = null
					}
				}
				break
			case "balls":
				setBalls(msg.balls)
				break
			case "done":
				if (msg.layer === layer) finishLayer()
				break
			case "layer":
				setLayerCount(msg.layerCount)
				layersInput.value = layerCount
				startOver(msg.layer)
				break

			case "hold": {
				const b = getBall(msg.id)
				if (!b || b.held === myId()) break
				wakeBall(b)
				b.held = msg.from
				b.x = msg.x
				b.y = msg.y
				b.angle = msg.angle
				break
			}

			case "throw": {
				const b = getBall(msg.ball.id)
				if (b && b.held === myId()) break
				putBall(msg.ball)
				break
			}

			case "tapes":
				if (msg.layer === layer) topPaper.tapes = msg.tapes
				break

			case "tape": {
				startClock()

				if (msg.layer !== layer) break
				const i = topPaper.tapes.findIndex(t => t.id === msg.tape.id)
				if (i < 0 || topPaper.tapes[i].holder === myId()) break

				if (msg.gone) topPaper.tapes.splice(i, 1)
				else Object.assign(topPaper.tapes[i], msg.tape)
				break
			}

			case "cursor":
				cursors[msg.from] = { x: msg.x, y: msg.y }
				break

			case "seats":
				seats = msg.seats
				break

			case "hit":
				removeBall(msg.ball.id)
				if (msg.to === myId()) {
					startHit(msg.ball, msg.side)
					stats.smacked++
					count("smacks")
				}
				break

			case "count":
				stats[msg.name] += msg.amount
				break

			case "stats":
				Object.assign(stats, msg.stats)
				stats.hits = 0
				stats.smacked = 0
				break

			case "time":
				timeText.textContent = msg.time
				break


			case "score":
				setScore(msg.score)
				break

			case "sync": {
				const need = checkBalls(msg.balls, myId())
				if (need.length > 0) send({ type: "need", from: myId(), ids: need })
				break
			}

			case "need":
				if (following) break
				for (const id of msg.ids) {
					const b = getBall(id)
					if (b) sendTo(msg.from, { type: "throw", from: myId(), ball: b })
				}
				break

			case "merge": {
				const big = getBall(msg.ball.id)

				if (getBall(msg.gone)?.held !== myId()) removeBall(msg.gone)

				if (big && big.held === myId()) break
				putBall(msg.ball)
				break
			}

			default:
				console.warn("unknown message", msg.type)
		}
	}
}

function letGo(pointer) {
	if (pointer.tear) dropTear(pointer.tear)
	if (pointer.ball) throwBall(pointer)
	if (pointer.tape) dropTape(pointer.tape)

	pointer.tear = null
	pointer.tape = null
	pointer.entry = null
	pointer.spent = true
}

function pointerDown(input) {
	if (pointers[input.id]) letGo(pointers[input.id])

	const pointer = {
		x: input.x, y: input.y,
		entry: null,
		tear: null,
		spent: false,
		sx: input.sx,
		sy: input.sy,
		ball: null,
	}

	pointers[input.id] = pointer

	const all = Object.values(pointers)
	if (all.length >= 2) {
		for (const p of all)
			letGo(p)

		return
	}

	if (input.button == 2) {
		pointer.panning = true
		pointer.spent = true

		return
	}

	const ball = ballAt(input.x, input.y)
	if (ball) {
		wakeBall(ball)
		ball.held = myId()
		ball.vx = 0
		ball.vy = 0

		const gap = Math.hypot(ball.x - input.x, ball.y - input.y)
		pointer.rope = Math.max(ball.r * 0.4, Math.min(ball.r, gap))

		pointer.ball = ball
		pointer.lastX = input.x
		pointer.lastY = input.y
		pointer.vx = 0
		pointer.vy = 0
		return
	}

	pointer.tape = grabTape(topPaper.tapes, input.x, input.y)
	if (pointer.tape) {
		pointer.tape.holder = myId()
		return
	}

	if (!pointer.tear) pointer.entry = nearestPaper(topPaper, input.x, input.y, touchReach)
}

function pointerMove(input) {
	if (!pointers[input.id])
		return

	const pointer = pointers[input.id]

	if (Object.keys(pointers).length === 2) {
		pinch(pointer, input)
	} else if (pointer.panning) {
		panBy(input.sx - pointer.sx, input.sy - pointer.sy)
	}

	pointer.sx = input.sx
	pointer.sy = input.sy

	if (pointer.ball) {
		pointer.x = input.x
		pointer.y = input.y
		return
	}

	if (pointer.spent)
		return

	const prevX = pointer.x
	const prevY = pointer.y
	pointer.x = input.x
	pointer.y = input.y

	if (pointer.tape) {
		if (!peelTape(topPaper.tapes, pointer.tape, pointer.x, pointer.y)) letGo(pointer)
		return
	}

	if (pointer.tear) {
		const tear = pointer.tear
		tear.end.x = pointer.x
		tear.end.y = pointer.y
		const segments = stepTear(tear, tear.end.x, tear.end.y, topPaper)

		if (segments.length > 0) {
			shake = Math.max(shake, Math.min(3, tear.speed / 500))
			if (settings.buzz) navigator.vibrate?.(10)
		}

		for (const seg of segments) {
			paintOwn(seg)
			paintedOwn = true
		}

		if (tear.done)
			letGo(pointer)
		return
	}

	if (!pointer.entry) {
		const dist = Math.hypot(pointer.x - prevX, pointer.y - prevY)
		const steps = Math.max(1, Math.ceil(dist / 2))
		for (let k = 1; k <= steps; k++) {
			const t = k / steps
			const x = prevX + (pointer.x - prevX) * t
			const y = prevY + (pointer.y - prevY) * t

			if (canTear(topPaper, x, y)) {
				pointer.entry = { x, y }
				break
			}
		}
	}

	if (!pointer.entry) return

	pointer.tear = startTear(
		topPaper,
		pointer.entry.x,
		pointer.entry.y,
		pointer.x,
		pointer.y,
		brushHalfWidth,
		tearReach
	)

	if (pointer.tear) {
		tears.push(pointer.tear)
	} else if (Math.hypot(pointer.x - pointer.entry.x, pointer.y - pointer.entry.y) > 20) {
		pointer.entry = null
	}
}

function pinch(pointer, input) {
	const other = Object.values(pointers).find(p => p !== pointer)
	const oldDist = Math.hypot(pointer.sx - other.sx, pointer.sy - other.sy)
	const newDist = Math.hypot(input.sx - other.sx, input.sy - other.sy)

	panBy((input.sx - pointer.sx) / 2, (input.sy - pointer.sy) / 2)

	if (oldDist > 0)
		zoomAt((input.sx + other.sx) / 2, (input.sy + other.sy) / 2, newDist / oldDist)
}

function pointerUp(input) {
	const pointer = pointers[input.id]
	if (!pointer)
		return

	letGo(pointer)
	delete pointers[input.id]
}

function handleInput(input) {
	if (input.type !== "wheel") cursor = { x: input.x, y: input.y }

	switch (input.type) {
		case "down":
			pointerDown(input)
			break

		case "move":
			pointerMove(input)
			break

		case "up":
			pointerUp(input)
			break

		case "wheel":
			zoomAt(input.sx, input.sy, Math.exp(-input.delta * 0.001))
			break
	}
}

function updateFalling(dt) {
	for (let i = falling.length - 1; i >= 0; i--) {
		const f = falling[i]

		if (f.image) {
			f.vy += gravity * dt
			f.y += f.vy * dt

			//if (f.y > worldHeight) falling.splice(i, 1)
			if (f.y + f.h > tableY) {
				addBall(f.x + f.w / 2, f.y + f.h / 2, f.vy, f.area, f.layer, f.id, f.film)
				falling.splice(i, 1)
			}
			continue
		}

		f.vy += gravity * dt

		let bottom = -Infinity
		let cx = 0
		let cy = 0

		for (let j = 1; j < f.points.length; j += 2) {
			f.points[j] += f.vy * dt

			bottom = Math.max(bottom, f.points[j])
			cx += f.points[j - 1]
			cy += f.points[j]
		}

		const count = f.points.length / 2
		if (bottom > tableY) {
			addBall(cx / count, cy / count, f.vy, f.area, f.layer, f.id, f.film)
			falling.splice(i, 1)
		}
	}
}

const swingDrag = 3

function updateHeld(dt) {
	const t = Math.max(0.001, Math.min(dt, 1 / 30))
	const follow = 1 - Math.exp(-30 * t)

	for (const p of Object.values(pointers)) {
		if (!p.ball) continue
		const b = p.ball

		p.vx += ((p.x - p.lastX) / t - p.vx) * follow
		p.vy += ((p.y - p.lastY) / t - p.vy) * follow

		const oldX = b.x
		const oldY = b.y
		const before = Math.atan2(b.x - p.lastX, b.y - p.lastY)

		const slow = Math.exp(-swingDrag * t)
		b.vx *= slow
		b.vy = (b.vy + gravity * t) * slow
		b.x += b.vx * t
		b.y += b.vy * t

		const dx = b.x - p.x
		const dy = b.y - p.y
		const dist = Math.hypot(dx, dy) || 1
		b.x = p.x + (dx / dist) * p.rope
		b.y = p.y + (dy / dist) * p.rope
		b.vx = (b.x - oldX) / t
		b.vy = (b.y - oldY) / t

		b.angle -= Math.atan2(b.x - p.x, b.y - p.y) - before


		const gone = gatherBall(b)
		if (gone) send({ type: "merge", from: myId(), ball: b, gone })

		p.lastX = p.x
		p.lastY = p.y

		// send({ type: "hold", from: myId(), id: b.id, x: b.x, y: b.y, angle: b.angle })
	}
}

function throwBall(p) {
	const b = p.ball
	p.ball = null
	b.held = null

	b.thrower = myId()
	count("thrown")

	b.vx = p.vx
	b.vy = p.vy

	const speed = Math.hypot(b.vx, b.vy)
	if (speed > maxThrow) {
		b.vx *= maxThrow / speed
		b.vy *= maxThrow / speed
	}

	b.floor = Math.min(worldHeight, Math.max(b.floor, b.y + b.r))

	helpThrow(b)
	dropInCan(b)
	send({ type: "throw", from: myId(), ball: b })
}

function throwOff() {
	if (seats.length < 2) return

	for (const b of [...getBalls()]) {
		if (b.thrower !== myId() || b.held) continue

		const me = seats.indexOf(myId())
		const others = seats.filter(id => id !== myId())

		const off = (b.x <= b.r || b.x >= worldWidth - b.r) && Math.abs(b.vx) > minSmack

		let to, side
		if (off && b.vx < 0) {
			to = seats[(me - 1 + seats.length) % seats.length]
			side = "right"
		}
		else if (off) {
			to = seats[(me + 1) % seats.length]
			side = "left"
		}
		else if (b.y < -skyHeight) {
			to = others[Math.floor(Math.random() * others.length)]
			side = "top"
		} else continue

		removeBall(b.id)
		send({ type: "hit", from: myId(), to, side, ball: b })
		stats.hits++
	}
}

function sendSegs() {
	if (outbox.length > 0) {
		send({ type: "segs", from: myId(), segs: outbox })
		outbox = []
	}
}

function sendState() {
	const flaps = []
	for (const tear of tears) {
		const points = flapPoints(tear, tear.end.x, tear.end.y)
		if (points) flaps.push(points)
	}

	if (flaps.length > 0 || sentFlaps) {
		send({ type: "flaps", from: myId(), flaps })
	}
	sentFlaps = flaps.length > 0

	for (const p of Object.values(pointers)) {
		if (p.tape) sendTape(p.tape)
		if (p.ball) send({ type: "hold", from: myId(), id: p.ball.id, x: p.ball.x, y: p.ball.y, angle: p.ball.angle })
	}

	if (cursor !== sentCursor) {
		send({ type: "cursor", from: myId(), ...cursor })
		sentCursor = cursor
	}

	sendSegs()
}

const fillBar = document.querySelector("#fill")
const layerText = document.querySelector("#layer")
const percentText = document.querySelector("#percent")

function showProgress(left) {
	const done = Math.min(1, (1 - left) / (1 - doneAt))
	fillBar.style.width = done * 100 + "%"

	layerText.textContent = "Layer " + (layer + 1) + ": " + wrapName(layer)

	// const stuck = done === 1 && topPaper.tapes.length > 0
	percentText.textContent = Math.floor(done * 100) + "%"
}

const scoreText = document.querySelector("#score")
let score = 0
let following = false

function setScore(n) {
	score = n
	scoreText.textContent = score
}

function addPoints(points) {
	if (points === 0 || following) return
	setScore(score + points)
	send({ type: "score", from: myId(), score })
}

const fpsText = document.querySelector("#fps")
let fpsFrames = 0
let fpsStart = performance.now()
let fpsLast = fpsStart
let fpsWorst = 0

function showFps(now) {
	fpsFrames++
	fpsWorst = Math.max(fpsWorst, now - fpsLast)
	fpsLast = now

	if (now - fpsStart < 500) return
	const fps = Math.round(fpsFrames / (now - fpsStart) * 1000)
	fpsText.textContent = fps + " fps, slowest " + Math.round(fpsWorst) + " ms"
	fpsFrames = 0
	fpsStart = now
	fpsWorst = 0
}

let last = performance.now()
let outbox = []
let sentFlaps = false
let lastSend = 0
let lastSync = 0
function update(now) {
	requestAnimationFrame(update)
	const dt = Math.min((now - last) / 1000, 0.25)
	last = now

	handleMessages()
	for (const input of takeInputs())
		handleInput(input)

	const loud = { tearing: 0, tape: 0, ribbon: 0 }
	function hear(name, pull) {
		updateSpeed(pull, Math.max(dt, 0.001))
		loud[name] = Math.max(loud[name], Math.min(0.6, pull.speed / 2000))
	}

	for (const tear of tears) hear("tearing", tear)
	for (const p of Object.values(pointers)) {
		if (p.tape) hear(p.tape.kind === "tape" ? "tape" : "ribbon", p.tape.peel)
	}

	for (const name in loud) loopVolume(name, loud[name])

	if (now - lastCheck > checkEvery) {
		lastCheck = now

		if (paintedOwn) {
			const pieces = findLoose(topPaper)
			if (pieces.length > 0)
				paintOwn({ pieces })
			paintedOwn = false
		}

		const left = paperLeft(topPaper)
		showProgress(left)
		if (layer >= layerCount) showStats()
		if (layer >= layerCount) earnings.textContent = "$" + Math.min(1, left / 0.99).toFixed(2)
		if (layer < layerCount && left < doneAt && topPaper.tapes.length === 0 && !testing) completeLayer()
	}

	updateFalling(dt)
	if (updateHits(dt)) {
		shake = 30
		if (settings.buzz) navigator.vibrate?.(60)
	}
	shake *= Math.exp(-12 * dt)
	updateHeld(dt)
	updateBalls(dt)
	throwOff()
	updateConfetti(dt, canvas.height)

	addPoints(takePoints())
	if (!following) {
		const merged = mergeSmall()
		if (merged) send({ type: "merge", from: myId(), ...merged })
	}

	if (!following && now - lastSync > 3000) {
		lastSync = now
		send({ type: "sync", from: myId(), balls: listBalls() })
	}

	showFps(now)

	if (now - lastSend > 15) {
		lastSend = now
		sendState()
	}

	draw()
}

function drawCursor(id) {
	let hue = 0
	for (const letter of id) hue = (hue * 31 + letter.charCodeAt(0)) % 360

	ctx.save()
	ctx.beginPath()
	ctx.arc(cursors[id].x, cursors[id].y, 12, 0, Math.PI * 2)
	ctx.lineWidth = 6
	ctx.strokeStyle = "rgba(0,0,0,0.5)"
	ctx.stroke()
	ctx.lineWidth = 3
	ctx.strokeStyle = `hsl(${hue},90%,60%)`
	ctx.stroke()
	ctx.restore()
}

function draw() {
	ctx.clearRect(0, 0, canvas.width, canvas.height)

	applyView(ctx)
	if (settings.shake) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake)

	// Draw paper stuff

	ctx.drawImage(images.background, -300, tableEdge - 1000, 3100, 1075)
	drawTable(ctx)

	ctx.fillStyle = "rgba(0, 0, 0, 0.12)"
	for (let i = 1; i <= 8; i++) {
		ctx.beginPath()
		ctx.ellipse(worldWidth / 2, tableY, topPaper.width / 2 - 8 + i * 5, i * 3, 0, 0, Math.PI * 2)
		ctx.fill()
	}

	if (layer < layerCount)
		ctx.drawImage(nextPaper.canvas, nextPaper.x, nextPaper.y, nextPaper.width, nextPaper.height)

	//ctx.fillStyle = "rgba(0, 0, 0, 0.3)"
	//ctx.beginPath()
	//ctx.roundRect(nextPaper.x, nextPaper.y, nextPaper.width, nextPaper.height, 14)
	//ctx.fill()

	drawTapes(ctx, nextPaper)

	ctx.drawImage(topPaper.canvas, topPaper.x, topPaper.y, topPaper.width, topPaper.height)

	drawTapes(ctx, topPaper)
	drawBalls(ctx)

	for (const tape of topPaper.tapes) {
		if (!tape.peel) continue
		const points = flapPoints(tape.peel, tape.peel.end.x, tape.peel.end.y)
		if (points) drawFilm(ctx, points, tape.kind)
	}

	for (const tear of tears) {
		drawFlap(ctx, tear, tear.end.x, tear.end.y)
	}

	for (const f of falling) {
		if (f.image) {
			ctx.drawImage(f.image, f.x, f.y, f.w, f.h)
		} else if (f.film) {
			drawFilm(ctx, f.points, f.film)
		}
		else {
			drawFlapShape(ctx, f.points)
		}
	}


	for (const id in remoteFlaps)
		for (const points of remoteFlaps[id]) drawFlapShape(ctx, points)

	for (const id in cursors) drawCursor(id)

	// ENABLE TO DEBUG THE PAPER GRID
	if (showGrid) {
		for (let i = 0; i <= 100; i++) {
			const x = topPaper.x + (i / 100) * topPaper.width
			for (let j = 0; j <= 100; j++) {
				const y = topPaper.y + (j / 100) * topPaper.height

				ctx.save()
				if (hasPaper(topPaper, x, y))
					ctx.fillStyle = "#0000ff"
				else
					ctx.fillStyle = "#00ff00"

				ctx.beginPath()
				ctx.arc(x, y, 2, 0, Math.PI * 2)
				ctx.fill()
				ctx.closePath()

				ctx.restore()
			}
		}
	}

	resetView(ctx)

	// Draw other stuff
	drawConfetti(ctx)
	drawHits(ctx, canvas.width, canvas.height)
}

function startTest() {
	if (isConnected()) return

	setLayer(layer)
	carveTest(topPaper)
	topPaper.tapes = []
	addTestTapes(topPaper.tapes, topPaper)
	testing = true
}

let showGrid = false
window.addEventListener("keydown", (e) => {
	if (e.target !== document.body) return
	// if (e.key === "t") startTest()
	// if (e.key === "g") showGrid = !showGrid

	//if (e.key === "h") {
	//	const ball = getBalls()[0]
	//	if (ball) {
	//		removeBall(ball.id)
	//		startHit(ball, ["left", "right", "top"][Math.floor(Math.random() * 3)])
	//	}
	//}
})
if (location.search === "?test") startTest()

document.addEventListener("visibilitychange", () => {
	if (!document.hidden) return

	for (const id in pointers) {
		letGo(pointers[id])
		delete pointers[id]
	}
	sendState()
})

const invited = location.hash.slice(1)
if (invited) {
	document.querySelector("#code").value = invited
	document.querySelector("#join").click()
}
requestAnimationFrame(update)