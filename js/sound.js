import { settings } from "./settings.js"

const audio = new AudioContext()
const master = audio.createGain()
master.gain.value = settings.volume
master.connect(audio.destination)
const sounds = {}

export function setVolume(volume) {
	master.gain.value = volume
}

async function load(name, count) {
	sounds[name] = []
	for (let i = 1; i <= count; i++) {
		const file = await fetch(`sounds/${name}-${i}.mp3`)
		sounds[name].push(await audio.decodeAudioData(await file.arrayBuffer()))
	}
}

load("rip-short", 4)
load("tape", 4)
load("ribbon", 4)
//load("rip-long", 3)
//load("scrunch", 4)
//load("bin", 2)

const loops = {}
async function loadLoop(name) {
	const file = await fetch(`sounds/${name}-loop.wav`)
	const source = audio.createBufferSource()
	source.buffer = await audio.decodeAudioData(await file.arrayBuffer())
	source.loop = true

	const gain = audio.createGain()
	gain.gain.value = 0
	source.connect(gain).connect(master)
	source.start()
	loops[name] = gain
}
loadLoop("tearing")
loadLoop("tape")
loadLoop("ribbon")

export function loopVolume(name, volume) {
	loops[name]?.gain.setTargetAtTime(volume, audio.currentTime, 0.04)
}

addEventListener("pointerup", () => audio.resume())

const lastPlayed = {}
export function play(name, volume = 1) {
	const list = sounds[name]
	if (!list?.length || audio.state !== "running") return

	if (audio.currentTime - (lastPlayed[name] ?? -1) < 0.08) return
	lastPlayed[name] = audio.currentTime

	const source = audio.createBufferSource()
	source.buffer = list[Math.floor(Math.random() * list.length)]
	source.playbackRate.value = 0.9 + Math.random() * 0.2

	const gain = audio.createGain()
	gain.gain.value = volume

	source.connect(gain).connect(master)
	source.start()
}
