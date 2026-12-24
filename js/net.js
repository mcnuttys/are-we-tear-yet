import { Peer } from "https://esm.sh/peerjs@1.5.4"

const prefix = "present-"
let peer = null
let isHost = false
let busy = false

const conns = []

function randomCode() {
	const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ"
	let code = ""
	for (let i = 0; i < 4; i++) code += letters[Math.floor(Math.random() * letters.length)]
	return code
}

export function host(onReady, onError) {
	if (busy) return
	busy = true
	if (peer) peer.destroy()

	isHost = true
	const code = randomCode()
	peer = new Peer(prefix + code)
	peer.on("open", () => onReady(code))

	peer.on("connection", (conn) => {
		conn.on("open", () => {
			setupConn(conn)
			console.log("player joined", conn.peer)
		})
	})
	peer.on("error", (err) => {
		console.error(err.type, err)
		if (peer.open) return
		busy = false
		onError(err.type)
	})
}

export function join(code, onReady, onError) {
	if (busy) return
	busy = true
	if (peer) peer.destroy()

	isHost = false
	peer = new Peer()

	peer.on("open", () => {
		const conn = peer.connect(prefix + code)
		conn.on("open", () => {
			setupConn(conn)
			onReady()
		})
	})

	peer.on("error", (err) => {
		console.error(err.type, err)
		if (conns.length > 0) return
		busy = false
		onError(err.type)
	})
}

export function isConnected() { return peer !== null }
export function amHost() { return isHost }

const inbox = []
export function takeMessages() { return inbox.splice(0) }

function dropConn(conn) {
	if (!conns.includes(conn)) return

	conns.splice(conns.indexOf(conn), 1)
	console.log("connection closed", conn.peer)

	inbox.push({ type: "left", id: conn.peer, wasHost: !isHost })
	if (isHost)
		send({ type: "left", id: conn.peer })
	else
		busy = false
}

setInterval(() => {
	for (const conn of [...conns]) {
		conn.send({ type: "ping" })
		conn.silent++

		if (conn.silent > (isHost ? 30 : 8)) {
			dropConn(conn)
			conn.close()
		}
	}
}, 1000)

function setupConn(conn) {
	conn.ready = !isHost
	conn.waiting = []
	conn.silent = 0

	conns.push(conn)

	conn.on("data", (msg) => {
		conn.silent = 0
		if (msg.type === "ping") return

		inbox.push(msg)

		if (isHost) {
			for (const c of conns) {
				if (c === conn) continue
				if (c.ready) c.send(msg)
				else c.waiting.push(msg)
			}
		}
	})

	conn.on("close", () => dropConn(conn))

	if (isHost) inbox.push({ type: "joined", id: conn.peer })
}

export function send(msg) {
	for (const c of conns) if (c.ready) c.send(msg)
}

export function sendTo(id, msg) {
	for (const c of conns) if (c.peer === id) c.send(msg)
}

export function myId() { return peer ? peer.id : "local" }

export function welcome(id) {
	for (const c of conns) {
		if (c.peer !== id) continue
		for (const msg of c.waiting) c.send(msg)
		c.waiting = []
		c.ready = true
	}
}

export function leave() {
	conns.length = 0
	peer.destroy()
	busy = false
	inbox.push({ type: "left", wasHost: true, self: true })
}
