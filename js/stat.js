import { myId, send } from "./net.js"

export const stats = {}
let startTime = null

export function resetStats() {
	stats.torn = 0
	stats.ribbon = 0
	stats.thrown = 0
	stats.trashed = 0
	stats.smacked = 0
	stats.hits = 0
	stats.smacks = 0
	startTime = null
}
resetStats()

export function startClock() {
	startTime ??= performance.now()
}

export function clockText() {
	if (startTime === null) return "-"

	const seconds = (performance.now() - startTime) / 1000
	const minutes = Math.floor(seconds / 60)
	return minutes + ":" + (seconds % 60).toFixed(2).padStart(5, "0")
}

export function count(name, amount = 1) {
	stats[name] += amount
	send({ type: "count", from: myId(), name, amount })
}