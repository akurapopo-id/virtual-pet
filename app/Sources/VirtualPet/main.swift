import AppKit

// Virtual Pet: pet pixel art yang tinggal di layar Mac.
// `VirtualPet --selftest` hanya mengecek sprite lalu keluar.

if CommandLine.arguments.contains("--selftest") {
    exit(SelfTest.run())
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
// Tanpa ikon di Dock, cukup di menu bar. VP_DOCK=1 memunculkan ikon Dock (buat debug/tes otomatis).
app.setActivationPolicy(ProcessInfo.processInfo.environment["VP_DOCK"] == "1" ? .regular : .accessory)
app.run()
