export const settings = {
	volume: 0.5,
	shake: true,
	buzz: true,
}

try {
	Object.assign(settings, JSON.parse(localStorage.getItem("settings")))
} catch { }

export function saveSettings() {
	try {
		localStorage.setItem("settings", JSON.stringify(settings))
	} catch { }
}