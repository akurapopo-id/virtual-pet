import AppKit
import QuartzCore

enum PetSize: String, CaseIterable {
    case small, medium, large
    /// Titik layar per piksel sprite (sama dengan preview: Kecil 1.5, Sedang 2, Besar 3).
    var scale: CGFloat {
        switch self {
        case .small: return 1.5
        case .medium: return 2
        case .large: return 3
        }
    }
    var label: String {
        switch self {
        case .small: return "Small"
        case .medium: return "Medium"
        case .large: return "Large"
        }
    }
}

enum TrickFrequency: String, CaseIterable {
    case often, sometimes, never
    var label: String {
        switch self {
        case .often: return "Often"
        case .sometimes: return "Sometimes"
        case .never: return "Never"
        }
    }
    /// Jeda acak (detik) sebelum hal aneh berikutnya.
    func gap() -> Double? {
        switch self {
        case .often: return .random(in: 12...25)
        case .sometimes: return .random(in: 45...110)
        case .never: return nil
        }
    }
}

/// Satu pet di layar: state machine tingkah, fisika lempar, gambar, dan input mouse.
/// Koordinat layar AppKit (titik, y ke atas). `cx` = tengah kotak 64×64, `gy` = garis tanah di bawah kaki.
final class PetController {
    private enum Mode { case idle, walk, sit, sleep, happy, trick, chase, climb, hang, jump, fetch, eat, ball, kick }

    private struct Grab {
        var start: NSPoint
        var last: NSPoint
        var lastT: Double
        var vx: CGFloat = 0
        var vy: CGFloat = 0
        var moved = false
    }

    static let happyLines = ["Hehe", "More please", "That feels nice", "Hi!"]
    private static let gravity: CGFloat = 1500
    /// Buat tes: VP_FORCE=jump|climb|hang|feed|ball membuat pet selalu memilih tingkah itu kalau bisa.
    private static let force = ProcessInfo.processInfo.environment["VP_FORCE"] ?? ""

    let id = UUID()
    private let lib: SpriteLibrary
    private let tracker = WindowTracker.shared
    private(set) var species: SpeciesInfo
    private(set) var variant: VariantInfo
    private(set) var size: PetSize
    var frequency: TrickFrequency { didSet { scheduleNextTrick(now: now) } }
    var onAppearanceChange: (() -> Void)?
    /// Dipasang AppDelegate: tampilkan menu hewan ini saat pet diklik kanan.
    var onContextMenu: ((PetController, NSEvent, NSView) -> Void)?

    private let panel: PetPanel
    private let view: PetView
    private let spriteLayer = CALayer()
    private let shadowLayer = CAShapeLayer()
    private let bubble = BubbleView()
    private lazy var poopImage = lib.poopImage()

    // Tingkah
    private var mode: Mode = .idle
    private var anim = "idle"
    private var t0: Double = 0
    private var until: Double = 0
    private var dir: CGFloat = 1
    private var nextTrick: Double = 0
    private var lastTrick: String?

    // Posisi & fisika
    private var cx: CGFloat = 0
    private var gy: CGFloat = 0
    private var vx: CGFloat = 0
    private var vy: CGFloat = 0
    private var air = false
    private var dragging = false
    private var screen: NSScreen
    /// Jendela yang sedang dipijak (nil = dasar layar di atas Dock).
    private var surface: CGWindowID?
    private var surfaceRect: CGRect?

    // Input
    private var grab: Grab?
    private var rub: CGFloat = 0
    private var lastMouse = NSEvent.mouseLocation
    private var hovering = false

    // Ngejar kursor
    private var chaseUntil: Double = 0
    private var chaseCooldown: Double = 0
    private var nextJump: Double = 0
    private var chaseJumps = 0
    private var caughtInAir = false
    private var cursorEnergy: CGFloat = 0

    // Manjat, gelantungan, lompat
    private var wallSide: CGFloat = 1          // +1 = tepi kanan layar, -1 = tepi kiri
    private var jumpPhase = 0                  // 0 = ancang-ancang, 1 = di udara, 2 = mendarat
    private var jumpV = CGVector.zero
    private var jumpAirT: Double = 0
    /// Jendela yang baru ditinggal loncat turun: diabaikan sampai mendarat, supaya tidak mendarat di situ lagi.
    private var passThrough: CGWindowID?
    /// Gelantungan pindah: tujuan cx (nil = diam), dan kapan boleh mulai pindah lagi.
    private var hangTarget: CGFloat?
    private var hangNextMove: Double = 0


    // Makanan & bola (Tahap 3)
    private struct Food {
        let win: ItemWindow
        let id: String
        var x: CGFloat
        var y: CGFloat            // alas makanan (titik layar)
        var vy: CGFloat = 0
        var air = true
        let floorY: CGFloat       // pijakan tempat makanan mendarat
        let born: Double
    }
    private final class Ball {
        let win: ItemWindow
        var x: CGFloat, y: CGFloat            // tengah bawah bola (titik layar)
        var vx: CGFloat = 0, vy: CGFloat = 0
        var air = true
        var floorY: CGFloat = 0
        var held = false
        var last = NSPoint.zero, lastT: Double = 0
        init(win: ItemWindow, x: CGFloat, y: CGFloat) { self.win = win; self.x = x; self.y = y }
    }
    private struct Fading { let win: ItemWindow; let born: Double; let life: Double }
    private var food: Food?
    private var ball: Ball?
    private var playUntil: Double = 0
    private var kicks = 0
    private var kickAt: Double?
    private var stuckSince: Double?
    private var fading: [Fading] = []

    // Lain-lain
    private var bubbleText: String?
    private var bubbleUntil: Double = 0
    private var poops: [PoopWindow] = []
    private var timer: Timer?
    private var tickHz: Double = 0
    private var lastTick = CACurrentMediaTime()
    private var spriteRect = CGRect.zero
    private var shownStrip: Strip?
    private var shownFrame = -1
    private var screenObserver: NSObjectProtocol?
    private(set) var isHidden = false
    /// Disembunyikan otomatis karena layarnya dipakai fullscreen (diatur AppDelegate).
    var hiddenForFullscreen = false

    /// Mode jangan ganggu (Tahap 6): tanpa trik acak, ngejar kursor, manjat, atau lompat sendiri,
    /// dan tanpa balon chat kecuali kamu sendiri yang mengajak. Pet minggir ke pojok bawah lalu duduk/tidur.
    var quiet = false { didSet { if quiet != oldValue { quietChanged() } } }
    private var quietSide: CGFloat = 0          // pojok tujuan: -1 kiri, +1 kanan, 0 = belum dipilih
    private var quietOffset: CGFloat = 0        // jarak dari pojok, acak supaya beberapa pet tidak bertumpuk
    private var engagedUntil: Double = 0        // sampai kapan balon chat tetap boleh muncul di mode jangan ganggu

    private var now: Double { CACurrentMediaTime() }
    private static let debug = ProcessInfo.processInfo.environment["VP_DEBUG"] == "1"
    private func log(_ msg: @autoclosure () -> String) {
        guard Self.debug else { return }
        let stamp = String(format: "%.2f", CACurrentMediaTime().truncatingRemainder(dividingBy: 10000))
        FileHandle.standardError.write(("[\(stamp)] \(variant.name): " + msg() + "\n").data(using: .utf8)!)
    }
    private var S: CGFloat { size.scale }

    init(library: SpriteLibrary, species: SpeciesInfo, variant: VariantInfo, size: PetSize, frequency: TrickFrequency) {
        lib = library
        self.species = species
        self.variant = variant
        self.size = size
        self.frequency = frequency
        screen = NSScreen.main ?? NSScreen.screens[0]

        panel = PetPanel(size: .zero)
        view = PetView(frame: .zero)
        view.controller = self
        panel.contentView = view

        shadowLayer.fillColor = NSColor(red: 40 / 255, green: 30 / 255, blue: 60 / 255, alpha: 1).cgColor
        spriteLayer.magnificationFilter = .nearest
        spriteLayer.minificationFilter = .nearest
        view.layer?.addSublayer(shadowLayer)
        view.layer?.addSublayer(spriteLayer)
        bubble.isHidden = true
        view.addSubview(bubble)
        applySize()

        screenObserver = NotificationCenter.default.addObserver(forName: NSApplication.didChangeScreenParametersNotification,
                                               object: nil, queue: .main) { [weak self] _ in self?.screensChanged() }
    }

    // MARK: - Ukuran jendela

    /// Jendela cukup lebar & tinggi untuk animasi terbesar (dihitung dari manifest), plus ruang balon chat di atas.
    private var half: CGFloat { ceil(CGFloat(lib.reach.side) * S) }
    private var below: CGFloat { ceil(CGFloat(max(8, lib.reach.down)) * S) }
    private var windowSize: NSSize { NSSize(width: half * 2, height: below + ceil(CGFloat(max(108, lib.reach.up)) * S) + 40) }

    private func applySize() {
        panel.setContentSize(windowSize)
        view.frame = NSRect(origin: .zero, size: windowSize)
        shownFrame = -1
    }

    // MARK: - Mulai, sembunyi, ganti

    func start() {
        dropIn(on: NSScreen.underCursor ?? screen)
        panel.orderFrontRegardless()
        scheduleNextTrick(now: now)
        lastTick = now
        setRate(60)
        // Buat tes: VP_FORCE=feed|ball langsung kasih makan / ajak main bola setelah mendarat.
        if Self.force == "feed" || Self.force == "ball" {
            DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { [weak self] in
                if Self.force == "feed" { self?.feed() } else { self?.playBall() }
            }
        }
    }

    /// Pet jatuh dari atas layar (saat buka aplikasi atau dipanggil lewat menu).
    func dropIn(on target: NSScreen? = nil) {
        if let target { screen = target }
        let vf = screen.visibleFrame
        cx = vf.minX + vf.width * CGFloat.random(in: 0.15...0.85)
        if ProcessInfo.processInfo.environment["VP_DROP_ON_WINDOW"] == "1" {
            // Buat tes: jatuhkan tepat di atas jendela paling depan.
            tracker.refresh(now: now, maxAge: 0)
            log("jendela terbaca: \(tracker.windows.count) → " + tracker.windows.prefix(6).map { "#\($0.id) \($0.rect)" }.joined(separator: ", "))
            if let w = tracker.windows.first(where: { $0.rect.width > 200 && $0.rect.maxY < vf.maxY - 80 * S }) {
                cx = w.rect.midX + CGFloat.random(in: -60...60)
                log("jatuhkan di atas jendela #\(w.id) atap y=\(w.rect.maxY)")
            }
        }
        chaseUntil = 0
        gy = vf.maxY - 70 * S
        vx = 0; vy = 0
        air = true
        dragging = false
        grab = nil
        surface = nil; surfaceRect = nil
        dir = Bool.random() ? 1 : -1
        setMode(.idle, "idle", 1)
        if isHidden { setHidden(false) }
        render(now)
    }

    func setHidden(_ hidden: Bool) {
        isHidden = hidden
        if hidden {
            clearFood()
            endPlay(fade: false)
            panel.orderOut(nil)
            timer?.invalidate(); timer = nil; tickHz = 0
        } else {
            panel.orderFrontRegardless()
            lastTick = now
            setRate(30)
        }
    }

    /// Menu klik kanan sedang terbuka: hewan berhenti di tempat supaya tidak kabur dari menunya.
    private var menuOpen = false

    func showContextMenu(_ event: NSEvent, in view: NSView) {
        guard grab == nil, !menuOpen else { return }
        log("menu klik kanan dibuka (mode=\(mode))")
        menuOpen = true
        if !busy && !offGround { setMode(.idle, "idle", 60) }
        onContextMenu?(self, event, view)   // blocking sampai menunya ditutup
        menuOpen = false
        if mode == .idle && !busy { setMode(.idle, "idle", .random(in: 1...2.5)) }
    }

    /// Dipulangkan: pamit dulu ("Bye!"), memudar, baru dihapus. done dipanggil setelah hilang.
    func sendHome(_ done: @escaping () -> Void) {
        engage()
        grab = nil
        if isHidden { remove(); return done() }
        if dragging { dragging = false; fall("dipulangkan") }
        if !air && !offGround { makeHappy(line: "Bye!") } else { say("Bye!", 1.2) }
        // Sengaja ditahan kuat (bukan weak): AppDelegate sudah melepas pet ini dari daftarnya,
        // jadi closure inilah yang menjaganya tetap hidup sampai jendelanya benar-benar ditutup.
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.9) {
            NSAnimationContext.runAnimationGroup({ ctx in
                ctx.duration = 0.35
                self.panel.animator().alphaValue = 0
            }, completionHandler: {
                self.remove()
                done()
            })
        }
    }

    /// Hapus pet dari layar (dipanggil saat pet "dipulangkan").
    func remove() {
        timer?.invalidate(); timer = nil; tickHz = 0
        panel.orderOut(nil)
        poops.forEach { $0.close() }
        poops = []
        clearFood()
        endPlay(fade: false)
        fading.forEach { $0.win.close() }
        fading = []
        if let o = screenObserver { NotificationCenter.default.removeObserver(o) }
        screenObserver = nil
    }

    func setPet(species sp: SpeciesInfo, variant v: VariantInfo) {
        engage()
        if offGround { fall("ganti hewan") }
        clearFood()
        species = sp
        variant = v
        shownStrip = nil; shownFrame = -1
        lastTrick = nil
        if air || dragging { setMode(.idle, "idle", 1) } else { makeHappy(line: "Hi!") }
        render(now)
        onAppearanceChange?()
    }

    func setSize(_ s: PetSize) {
        if offGround { fall("ganti ukuran") }
        clearFood()
        endPlay(fade: false)
        size = s
        applySize()
        if !air && !dragging && surface == nil { gy = groundY }
        clampToScreen()
        render(now)
    }

    func doTrick(_ id: String) {
        if isHidden { setHidden(false) }
        engage()
        startTrick(id, force: true)
    }

    /// Kamu sendiri yang mengajak (klik, menu): balon chat boleh muncul walau mode jangan ganggu.
    private func engage() { engagedUntil = now + 30 }

    private func quietChanged() {
        quietSide = 0
        guard quiet else { return scheduleNextTrick(now: now) }
        if mode == .chase { chaseUntil = 0; setMode(.idle, "idle", 0.5) }
        if offGround { fall("mode jangan ganggu") }
        if now >= engagedUntil { bubbleText = nil }
        // Kegiatan santai dipotong supaya pet segera minggir ke pojok.
        if [.idle, .walk, .sit, .happy].contains(mode) { until = min(until, now + 0.5) }
        log("mode jangan ganggu")
    }

    /// Mode jangan ganggu: turun dari jendela, jalan ke pojok bawah terdekat, lalu kebanyakan tidur atau duduk.
    private func quietChoose() {
        let vf = screen.visibleFrame
        if let r = surfaceRect, surface != nil {
            dir = cx - r.minX < r.maxX - cx ? -1 : 1
            return setMode(.walk, "walk", 30)   // sampai ujung jendela, lalu loncat turun (lihat update)
        }
        if quietSide == 0 {
            quietSide = cx < vf.midX ? -1 : 1
            quietOffset = .random(in: 0...110) * S
        }
        let (lo, hi) = floorBounds(vf)
        let target = quietSide < 0 ? min(lo + quietOffset, hi) : max(hi - quietOffset, lo)
        let dx = target - cx
        if abs(dx) > 6 * S {
            dir = dx < 0 ? -1 : 1
            return setMode(.walk, "walk", Double(abs(dx) / (18 * S)))
        }
        dir = -quietSide   // hadap ke tengah layar
        let r = Double.random(in: 0..<1)
        if r < 0.55 {
            setMode(.sleep, "sleep", .random(in: 10...25))
        } else if r < 0.85 {
            setMode(.sit, "sit", .random(in: 6...14))
        } else {
            setMode(.idle, "idle", .random(in: 3...6))
        }
    }

    /// Main kejar-kejaran dengan kursor (dari menu, atau sendiri kalau kursor lincah di dekatnya).
    func startChase(force: Bool = false) {
        if isHidden { setHidden(false) }
        if force { engage() }
        guard !dragging, !air, mode != .trick, !offGround, mode != .jump else { return }
        chaseUntil = now + (force ? 9 : .random(in: 5...8))
        chaseJumps = 0
        caughtInAir = false
        setMode(.chase, "run", chaseUntil - now)
        say(["Gonna get you!", "Ooh, what's that?", "Wait for me!"].randomElement(), 1.6)
        log("mulai ngejar kursor")
    }

    // MARK: - Makan & main bola (Tahap 3)

    /// Kasih makan: makanan favorit jatuh di depan pet, lalu dihampiri dan dimakan.
    func feed() {
        if isHidden { setHidden(false) }
        engage()
        guard let fid = species.food, let info = lib.item(fid), let img = lib.itemImage(fid) else { return }
        if offGround { fall("dikasih makan") }
        clearFood()
        let vf = screen.visibleFrame
        let floorY = air || dragging ? groundY : gy
        var (lo, hi) = air || dragging ? (vf.minX + 34 * S, vf.maxX - 34 * S) : floorBounds(vf)
        lo += 20 * S; hi -= 20 * S
        var side = dir
        let d = CGFloat.random(in: 70...150) * S
        if cx + side * d > hi || cx + side * d < lo { side = -side }
        let x = min(max(cx + side * d, lo), max(lo, hi))
        let win = ItemWindow(image: img, w: info.w, h: info.h, scale: S)
        food = Food(win: win, id: fid, x: x, y: min(vf.maxY - 20 * S, floorY + 150 * S), floorY: floorY, born: now)
        win.place(centerX: x, bottomY: food!.y)
        win.show()
        say(["Food!!", "Yum, my favorite!", "Is that for me?"].randomElement(), 1.8)
        if !busy && !air && !dragging && mode != .chase { dir = x >= cx ? 1 : -1; setMode(.idle, "idle", 30) }
        setRate(60)
        log("dikasih makan \(fid) di x=\(x)")
    }

    /// Main bola: bola dilempar ke dekat pet, pet mengejar dan menyundulnya beberapa kali.
    func playBall() {
        if isHidden { setHidden(false) }
        engage()
        guard let info = lib.item("bola"), let img = lib.itemImage("bola") else { return }
        if offGround { fall("diajak main bola") }
        endPlay(fade: false)
        chaseUntil = 0
        let vf = screen.visibleFrame
        let win = ItemWindow(image: img, w: info.w, h: info.h, scale: S, pivot: CGPoint(x: 12, y: 11))
        let b = Ball(win: win, x: min(max(cx - dir * 60 * S, vf.minX + 20 * S), vf.maxX - 20 * S), y: min(vf.maxY - 20 * S, gy + 130 * S))
        b.vx = dir * CGFloat.random(in: 90...150) * S
        b.vy = 60 * S
        b.floorY = groundY
        win.onMouse(down: { [weak self] p in self?.ballDown(p) },
                    drag: { [weak self] p in self?.ballDrag(p) },
                    up: { [weak self] p in self?.ballUp(p) })
        ball = b
        placeBall(b)
        win.show()
        playUntil = now + 35
        kicks = 0
        kickAt = nil
        stuckSince = nil
        say(["Ball!!", "Throw it!", "Play with me!"].randomElement(), 1.8)
        if !busy && !air && !dragging { setMode(.ball, "idle", .infinity) }
        setRate(60)
        log("main bola")
    }

    private func clearFood() {
        food?.win.close()
        food = nil
        if mode == .fetch { setMode(.idle, "idle", 1) }
    }

    /// Selesai main bola: bolanya memudar (atau langsung hilang).
    private func endPlay(fade: Bool, line: String? = nil) {
        if let b = ball {
            if fade { fading.append(Fading(win: b.win, born: now, life: 1.6)); b.win.onMouse(down: { _ in }, drag: { _ in }, up: { _ in }) } else { b.win.close() }
        }
        ball = nil
        playUntil = 0
        kickAt = nil
        if mode == .ball || mode == .kick {
            setMode(.sit, "sit", .random(in: 2...4))
            say(line, 1.8)
        }
    }

    private var playing: Bool { ball != nil && now < playUntil }

    /// Sedang dipegang / diseret mouse (jangan disembunyikan otomatis).
    var isHeld: Bool { grab != nil || dragging }
    /// Layar tempat pet sekarang.
    var displayID: CGDirectDisplayID { screen.displayID }

    /// Gambar frame pertama animasi diam, untuk ikon menu bar.
    func iconStrip() -> Strip? { lib.strip(species: species, variant: variant.id, anim: "idle") }

    // MARK: - Tingkah

    private var busy: Bool { dragging || air || [.trick, .climb, .hang, .jump, .eat, .kick].contains(mode) }
    /// Sedang menempel di tepi layar atau bergelantungan (tidak berpijak).
    private var offGround: Bool { mode == .climb || mode == .hang }
    private var groundY: CGFloat { screen.visibleFrame.minY }

    private func setMode(_ m: Mode, _ a: String, _ duration: Double) {
        mode = m
        anim = a
        t0 = now
        until = now + duration
    }

    private func say(_ text: String?, _ secs: Double = 2.2) {
        guard let text, !text.isEmpty else { return }
        if quiet && now >= engagedUntil && food == nil && ball == nil && grab == nil { return }
        bubbleText = text
        bubbleUntil = now + secs
    }

    private func choose() {
        if quiet { return quietChoose() }
        if !air && !dragging {
            switch Self.force {
            case "jump": if tryJump() { return }
            case "hang": return startHang()
            case "climb" where surface == nil:
                let vf = screen.visibleFrame
                dir = cx - vf.minX < vf.maxX - cx ? -1 : 1
                return setMode(.walk, "walk", 60)
            default: if Double.random(in: 0..<1) < 0.14 && tryJump() { return }
            }
        }
        let r = Double.random(in: 0..<1)
        if r < 0.45 {
            dir = Bool.random() ? -1 : 1
            setMode(.walk, "walk", .random(in: 2...5))
        } else if r < 0.7 {
            setMode(.idle, "idle", .random(in: 2...4))
        } else if r < 0.9 {
            setMode(.sit, "sit", .random(in: 3...6))
        } else {
            setMode(.sleep, "sleep", .random(in: 5...8))
        }
    }

    private func makeHappy(line: String? = nil) {
        setMode(.happy, "happy", 1.4)
        say(line ?? Self.happyLines.randomElement(), 1.6)
    }

    private func startTrick(_ id: String, force: Bool = false) {
        if dragging || air || offGround || mode == .jump || (mode == .trick && !force) { return }
        guard let info = species.anims[id] else { return }
        faceOpenSide(for: info)
        setMode(.trick, id, info.duration)
        lastTrick = id
        bubbleText = nil
        say(info.say, 2.2)
    }

    /// Animasi aneh yang lebar (misal nebeng buaya) dibalik arahnya kalau sisi depannya mentok tepi layar.
    private func faceOpenSide(for info: AnimInfo) {
        let vf = screen.visibleFrame
        func fits(_ d: CGFloat) -> Bool {
            let left = d < 0 ? info.w - info.ox - lib.boxSize : info.ox
            let l = cx - CGFloat(left + lib.boxSize / 2) * S
            let r = l + CGFloat(info.w) * S
            return l >= vf.minX && r <= vf.maxX
        }
        if !fits(dir) && fits(-dir) { dir = -dir }
    }

    private func scheduleNextTrick(now t: Double) {
        nextTrick = frequency.gap().map { t + $0 } ?? .infinity
    }

    private func maybeTrick(_ t: Double) {
        guard t >= nextTrick else { return }
        scheduleNextTrick(now: t)
        guard !quiet, !busy, grab == nil, !menuOpen, food == nil, !playing, ![.fetch, .ball].contains(mode) else { return }
        let options = species.weird.filter { $0 != lastTrick }
        if let id = options.randomElement() ?? species.weird.randomElement() { startTrick(id) }
    }

    // MARK: - Fisika

    private func update(_ dt: CGFloat, _ t: Double) {
        if dragging { return }
        let vf = screen.visibleFrame
        if air {
            tracker.refresh(now: t)
            let floor = support(below: gy)   // pijakan di bawah kaki sebelum bergerak
            vy -= Self.gravity * dt
            cx += vx * dt
            gy += vy * dt
            let lo = vf.minX + 30 * S, hi = vf.maxX - 30 * S
            if cx < lo || cx > hi {
                // Dilempar melewati tepi layar: pindah ke layar sebelah kalau ada, kalau tidak mantul.
                if let next = neighbor(cx < lo ? -1 : 1) {
                    let nf = next.visibleFrame
                    screen = next
                    cx = min(max(cx, nf.minX + 30 * S), nf.maxX - 30 * S)
                    log("terlempar ke layar \(next.displayID)")
                    return   // pijakan dihitung ulang di frame berikutnya, dari layar baru
                } else {
                    cx = min(max(cx, lo), hi); vx *= -0.55
                }
            }
            let ceiling = screen.visibleFrame.maxY - 60 * S
            if gy > ceiling { gy = ceiling; vy = -abs(vy) * 0.3 }
            if mode == .chase && !caughtInAir && hits(NSEvent.mouseLocation) { caughtInAir = true }
            if vy <= 0 && gy <= floor.y { land(on: floor) }
            return
        }
        if let id = surface {
            // Berdiri di atas jendela: ikut bergeser kalau jendelanya dipindah,
            // jatuh kalau jendelanya hilang, tertutup jendela lain, atau ditarik dari bawah kaki.
            tracker.refresh(now: t)
            guard let r = tracker.rect(of: id), r.maxY <= vf.maxY + 1 else { return fall("jendela hilang") }
            if let old = surfaceRect, old != r { log("jendela bergeser \(old) → \(r)"); cx += r.minX - old.minX }
            gy = r.maxY
            surfaceRect = r
            if cx < r.minX + 6 * S || cx > r.maxX - 6 * S { return fall("lepas dari tepi jendela cx=\(cx) jendela=\(r)") }
            if tracker.isCovered(CGPoint(x: cx, y: r.maxY + 2), inFrontOf: id) { return fall("tertutup jendela lain") }
        }
        if menuOpen && !busy { return }   // diam selama menu klik kanan terbuka
        // Ada makanan menunggu atau sedang main bola: tinggalkan kegiatan santai.
        if grab == nil && [.idle, .walk, .sit, .sleep, .happy].contains(mode) && !(mode == .happy && t < until) {
            if let f = food, !f.air, abs(f.floorY - gy) < 3 * S { startFetch() } else if playing { setMode(.ball, "idle", .infinity) }
        }
        switch mode {
        case .fetch: return fetchStep(dt, t, vf)
        case .ball: return ballChaseStep(dt, t, vf)
        case .kick:
            if let k = kickAt, t >= k { kickBall(); kickAt = nil }
            if t >= until { setMode(.ball, "idle", .infinity) }
            return
        case .chase: return chaseStep(dt, t, vf)
        case .climb: return climbStep(dt, t, vf)
        case .hang: return hangStep(dt, t, vf)
        case .jump:
            if jumpPhase == 0 && t >= until { takeoff(t) } else if jumpPhase != 0 && t >= until { setMode(.idle, "idle", .random(in: 1...2)) }
            return
        default: break
        }
        if mode == .walk {
            cx += dir * 18 * S * dt
            let (lo, hi) = floorBounds(vf)
            if cx < lo || cx > hi {
                let out: CGFloat = cx < lo ? -1 : 1
                if surface != nil && (quiet || Double.random(in: 0..<1) < 0.35) {
                    hop(out)   // kadang nekat loncat dari ujung jendela (mode jangan ganggu: selalu, biar turun)
                    return
                }
                if surface == nil && !quiet, let next = neighbor(out), Double.random(in: 0..<1) < 0.5 {
                    return walkOver(to: next, side: out)   // multi-monitor: jalan pindah ke layar sebelah
                }
                if surface == nil && !quiet && species.anims["climb"] != nil && Double.random(in: 0..<1) < (Self.force == "climb" ? 1 : 0.3) {
                    return startClimb(side: out)   // kadang manjat tepi layar
                }
                cx = min(max(cx, lo), hi)
                dir = -out
            }
        }
        if t >= until {
            if mode == .eat { return finishEating() }
            if mode == .trick && anim == "koran", let img = poopImage {
                poops.append(PoopWindow(image: img, centerX: cx - dir * 38.5 * S, groundY: gy, scale: S, born: t))
            }
            choose()
        }
    }

    /// Batas jalan kiri-kanan di pijakan sekarang (layar, atau atap jendela yang dipijak).
    private func floorBounds(_ vf: CGRect) -> (CGFloat, CGFloat) {
        var lo = vf.minX + 34 * S, hi = vf.maxX - 34 * S
        if let r = surfaceRect, surface != nil {
            lo = max(lo, r.minX + 16 * S)
            hi = min(hi, r.maxX - 16 * S)
        }
        return (lo, hi)
    }

    // MARK: - Ngejar kursor

    private func chaseStep(_ dt: CGFloat, _ t: Double, _ vf: CGRect) {
        if t >= chaseUntil { return endChase(caught: false) }
        let m = NSEvent.mouseLocation
        let (lo, hi) = floorBounds(vf)
        let dx = min(max(m.x, lo), hi) - cx
        if abs(dx) > 6 * S {
            dir = dx < 0 ? -1 : 1
            cx += dir * min(abs(dx), 95 * S * dt)
            if anim != "run" { anim = "run"; t0 = t }
            return
        }
        if anim != "idle" { anim = "idle"; t0 = t }
        // Kursor lewat ujung pijakan: tunggu di tepi sambil menatapnya.
        guard abs(m.x - cx) < 14 * S else { return }
        let above = m.y - gy
        if above > -10 * S && above < 52 * S {
            endChase(caught: true)
        } else if above >= 52 * S && above < 170 * S && t >= nextJump {
            // Kursor di atas kepala: lompat mencoba menangkapnya (paling banyak 3 kali).
            if chaseJumps >= 3 { return endChase(caught: false, line: "Too high...") }
            chaseJumps += 1
            nextJump = t + 0.9
            air = true
            vx = 0
            vy = min(1000, sqrt(2 * Self.gravity * max(0, above - 30 * S)))
            jumpAirT = t
            surface = nil; surfaceRect = nil
            log("lompat nangkep kursor")
        }
    }

    private func endChase(caught: Bool, line: String? = nil) {
        chaseUntil = 0
        chaseCooldown = now + .random(in: 40...90)
        log(caught ? "kursor ketangkep" : "berhenti ngejar")
        if caught {
            makeHappy(line: line ?? ["Got it!", "Gotcha!", "Mine!"].randomElement())
        } else {
            setMode(.sit, "sit", .random(in: 2...4))
            say(line ?? ["Too fast...", "Phew!"].randomElement(), 1.6)
        }
    }

    // MARK: - Makan & main bola: langkah per frame

    /// Jarak tengah makanan / bola dari tengah pet di animasi feast / play (piksel sprite).
    private static let foodReach: CGFloat = 23
    private static let ballReach: CGFloat = 30

    private func startFetch() {
        guard let f = food else { return }
        dir = f.x >= cx ? 1 : -1
        setMode(.fetch, "run", 20)
        log("menghampiri makanan")
    }

    private func fetchStep(_ dt: CGFloat, _ t: Double, _ vf: CGRect) {
        guard let f = food, abs(f.floorY - gy) < 3 * S else { return setMode(.idle, "idle", 1) }
        let side: CGFloat = f.x >= cx ? 1 : -1
        let (lo, hi) = floorBounds(vf)
        let target = min(max(f.x - side * Self.foodReach * S, lo - 30 * S), hi + 30 * S)
        let dx = target - cx
        if abs(dx) > 2 * S && t < until {
            dir = dx < 0 ? -1 : 1
            cx += dir * min(abs(dx), 95 * S * dt)
            return
        }
        // Sampai: makanan pindah ke dalam animasi makan (posisinya pas di depan moncong).
        cx = f.x - side * Self.foodReach * S
        dir = side
        f.win.close()
        food = Food(win: f.win, id: f.id, x: f.x, y: f.y, floorY: f.floorY, born: -1)   // born -1 = sedang dimakan
        setMode(.eat, "feast", species.anims["feast"]?.duration ?? 4)
        log("makan \(f.id)")
    }

    private func finishEating() {
        if let f = food, let id = Optional(f.id + "-sisa"), let info = lib.item(id), let img = lib.itemImage(id) {
            let w = ItemWindow(image: img, w: info.w, h: info.h, scale: S)
            w.place(centerX: f.x, bottomY: f.floorY)
            w.show()
            fading.append(Fading(win: w, born: now, life: 10))
        }
        food = nil
        setMode(.sit, "sit", .random(in: 2...3.5))
        say(["Yummy!", "So good!", "More please"].randomElement(), 1.8)
    }

    /// Makanan jatuh & menunggu; hilang sendiri kalau 40 detik tidak dimakan.
    private func foodStep(_ dt: CGFloat, _ t: Double) {
        guard var f = food, f.born >= 0 else { return }
        if f.air {
            f.vy -= Self.gravity * dt
            f.y += f.vy * dt
            if f.y <= f.floorY {
                f.y = f.floorY
                if f.vy < -260 { f.vy = -f.vy * 0.28 } else { f.vy = 0; f.air = false }
            }
            f.win.place(centerX: f.x, bottomY: f.y)
        }
        food = f
        if t - f.born > 40 {
            fading.append(Fading(win: f.win, born: t, life: 1.2))
            food = nil
            if mode == .fetch { setMode(.idle, "idle", 1) }
        }
    }

    private func placeBall(_ b: Ball) { b.win.place(centerX: b.x, bottomY: b.y) }

    /// Fisika bola: gravitasi, memantul di lantai/atap jendela & tepi layar, menggelinding pelan-pelan berhenti.
    private func ballPhysics(_ dt: CGFloat, _ t: Double) {
        guard let b = ball, !b.held else { return }
        let vf = screen.visibleFrame
        tracker.refresh(now: t)
        var floorY = groundY
        if let w = tracker.surface(below: b.y + 1, x: b.x, margin: 3 * S, ceiling: vf.maxY, excluding: nil), w.y > groundY { floorY = w.y }
        b.floorY = floorY
        if b.y > floorY + 0.5 { b.air = true }
        if b.air {
            b.vy -= Self.gravity * dt
            b.y += b.vy * dt
            if b.y <= floorY {
                b.y = floorY
                if b.vy < -140 { b.vy = -b.vy * 0.5; b.vx *= 0.85 } else { b.vy = 0; b.air = false }
            }
        } else {
            let fr = 130 * S * dt
            b.vx = abs(b.vx) <= fr ? 0 : b.vx - (b.vx > 0 ? fr : -fr)
        }
        b.x += b.vx * dt
        let lo = vf.minX + 6 * S, hi = vf.maxX - 6 * S
        if b.x < lo || b.x > hi { b.x = min(max(b.x, lo), hi); b.vx = -b.vx * 0.7 }
        if b.y > vf.maxY - 10 * S { b.y = vf.maxY - 10 * S; b.vy = -abs(b.vy) * 0.4 }
        b.win.angle -= b.vx * dt / (4 * S)
        placeBall(b)
    }

    /// Pet mengejar bola di pijakannya, lalu menyundul kalau bolanya sudah pelan.
    private func ballChaseStep(_ dt: CGFloat, _ t: Double, _ vf: CGRect) {
        guard let b = ball else { return setMode(.idle, "idle", 1) }
        if t >= playUntil || kicks >= 6 {
            return endPlay(fade: true, line: ["That was fun!", "Again later!", "Phew, tired!"].randomElement())
        }
        let sameFloor = abs(b.floorY - gy) < 3 * S && !b.air && !b.held
        let side: CGFloat = b.x >= cx ? 1 : -1
        let (lo, hi) = floorBounds(vf)
        if !sameFloor || b.x < lo - 40 * S || b.x > hi + 40 * S {
            // Bola di udara, dipegang, atau di pijakan lain: tunggu sambil menatapnya.
            dir = side
            if anim != "idle" { anim = "idle"; t0 = t }
            if !b.air && !b.held {
                if stuckSince == nil { stuckSince = t }
                if t - stuckSince! > 5 { return endPlay(fade: true, line: "I can't reach it...") }
            } else { stuckSince = nil }
            return
        }
        stuckSince = nil
        let target = min(max(b.x - side * Self.ballReach * S, lo - 30 * S), hi + 30 * S)
        let dx = target - cx
        if abs(dx) > 3 * S {
            dir = dx < 0 ? -1 : 1
            cx += dir * min(abs(dx), (abs(b.vx) > 40 * S ? 110 : 85) * S * dt)
            if anim != "run" { anim = "run"; t0 = t }
            return
        }
        if anim != "idle" { anim = "idle"; t0 = t }
        guard abs(b.vx) < 40 * S else { return }
        // Pas di depan bola: kuda-kuda, lalu sundul di frame 5.
        cx = b.x - side * Self.ballReach * S
        dir = side
        let info = species.anims["play"]
        setMode(.kick, "play", info?.duration ?? 1)
        kickAt = t0 + 5 / (info?.fps ?? 10)
    }

    private func kickBall() {
        guard let b = ball, !b.held else { return }
        kicks += 1
        b.vx = dir * CGFloat.random(in: 150...250) * S
        b.vy = CGFloat.random(in: 40...170) * S
        b.air = true
        b.y += 1
        if kicks == 1 || Double.random(in: 0..<1) < 0.3 { say(["Boing!", "Wheee!", "Got it!", "Hehe!"].randomElement(), 1.2) }
        log("sundul bola ke-\(kicks)")
    }

    // Bola bisa dipegang & dilempar pakai mouse.
    private func ballDown(_ p: NSPoint) {
        guard let b = ball else { return }
        b.held = true
        b.last = p; b.lastT = now
        b.vx = 0; b.vy = 0
        playUntil = max(playUntil, now + 15)
    }

    private func ballDrag(_ p: NSPoint) {
        guard let b = ball, b.held else { return }
        let t = now, dt = max(1.0 / 240, t - b.lastT)
        b.vx = b.vx * 0.5 + (p.x - b.last.x) / CGFloat(dt) * 0.5
        b.vy = b.vy * 0.5 + (p.y - b.last.y) / CGFloat(dt) * 0.5
        b.last = p; b.lastT = t
        b.x = p.x
        b.y = p.y - 4.5 * S
        placeBall(b)
        setRate(60)
    }

    private func ballUp(_ p: NSPoint) {
        guard let b = ball, b.held else { return }
        b.held = false
        let stale = now - b.lastT > 0.08
        b.vx = stale ? 0 : min(max(b.vx, -1400), 1400)
        b.vy = stale ? 0 : min(max(b.vy, -1400), 1400)
        b.air = true
        if mode == .ball { say(["Ooh!", "I'll get it!"].randomElement(), 1.2) }
    }

    private func fadeStep(_ t: Double) {
        fading = fading.filter { f in
            let age = t - f.born
            if age >= f.life { f.win.close(); return false }
            f.win.alpha = CGFloat(min(1, (f.life - age) / min(2, f.life)))
            return true
        }
    }

    // MARK: - Manjat & gelantungan

    /// Jarak tepi kiri/kanan piksel terluar strip dari cx (titik layar), sesuai arah hadap.
    private func spanX(_ s: Strip, _ d: CGFloat) -> (lo: CGFloat, hi: CGFloat) {
        let e = s.extent, ox = CGFloat(s.info.ox), half = CGFloat(lib.boxSize / 2)
        if d >= 0 { return ((CGFloat(e.minX) - ox - half) * S, (CGFloat(e.maxX) - ox - half + 1) * S) }
        return ((ox + half - 1 - CGFloat(e.maxX)) * S, (ox + half - CGFloat(e.minX)) * S)
    }

    /// Jarak tepi bawah/atas piksel terluar strip dari gy (titik layar).
    private func spanY(_ s: Strip) -> (lo: CGFloat, hi: CGFloat) {
        let e = s.extent, base = CGFloat(s.info.oy + lib.groundRow)
        return ((base - 1 - CGFloat(e.maxY)) * S, (base - CGFloat(e.minY)) * S)
    }

    private func strip(_ anim: String) -> Strip? { lib.strip(species: species, variant: variant.id, anim: anim) }

    /// Mulai manjat tepi layar (side +1 = kanan, -1 = kiri) dari ketinggian sekarang.
    private func startClimb(side: CGFloat) {
        guard let s = strip("climb") else { return }
        let vf = screen.visibleFrame
        wallSide = side
        dir = side
        let sx = spanX(s, dir), sy = spanY(s)
        cx = side > 0 ? vf.maxX - sx.hi : vf.minX - sx.lo
        gy = max(gy, groundY - sy.lo)
        air = false; vx = 0; vy = 0
        surface = nil; surfaceRect = nil
        chaseUntil = 0
        // Kadang capek di tengah jalan lalu lepas.
        setMode(.climb, "climb", Double.random(in: 0..<1) < 0.25 ? .random(in: 2...6) : .infinity)
        log("mulai manjat tepi \(side > 0 ? "kanan" : "kiri")")
        if gy + sy.hi >= vf.maxY { startHang(side: side) }
    }

    private func climbStep(_ dt: CGFloat, _ t: Double, _ vf: CGRect) {
        guard let s = strip("climb") else { return fall("strip manjat tidak ada") }
        let sx = spanX(s, dir), sy = spanY(s)
        cx = wallSide > 0 ? vf.maxX - sx.hi : vf.minX - sx.lo
        gy += 30 * S * dt
        if gy + sy.hi >= vf.maxY { return startHang(side: wallSide) }
        if t >= until {
            say(["Oops!", "Whoa!"].randomElement(), 1.2)
            fall("capek manjat")
            vx = -wallSide * 40 * S   // lepas, sedikit menjauh dari dinding
        }
    }

    /// Gelantungan di bawah menu bar. side: datang dari manjat tepi kanan/kiri (pojok), nil = di posisi sekarang.
    private func startHang(side: CGFloat? = nil) {
        guard let s = strip("hang") else { return }
        let vf = screen.visibleFrame
        if let side { dir = -side }
        let sx = spanX(s, dir)
        if let side { cx = side > 0 ? vf.maxX - 6 * S - sx.hi : vf.minX + 6 * S - sx.lo }
        cx = min(max(cx, vf.minX + 4 * S - sx.lo), vf.maxX - 4 * S - sx.hi)
        air = false; vx = 0; vy = 0
        surface = nil; surfaceRect = nil
        chaseUntil = 0
        bubbleText = nil
        // Lebih lama dari dulu (3-7 detik) karena sekarang bisa pindah-pindah dulu.
        let canMove = strip("hangMove") != nil
        setMode(.hang, "hang", canMove ? .random(in: 5...11) : .random(in: 3...7))
        hangTarget = nil
        // Baru sampai dari pojok: biasanya langsung pindah menjauh dari pojok.
        hangNextMove = now + (side != nil ? .random(in: 0.5...1.2) : .random(in: 1...2.5))
        hangStep(0, now, vf)
        log("gelantungan di bawah menu bar x=\(cx)")
    }

    /// Batas cx supaya sprite gelantungan tetap di dalam layar.
    private func hangBounds(_ vf: CGRect) -> (lo: CGFloat, hi: CGFloat) {
        guard let s = strip(anim) ?? strip("hang") else { return (cx, cx) }
        let sx = spanX(s, dir)
        return (vf.minX + 4 * S - sx.lo, vf.maxX - 4 * S - sx.hi)
    }

    private func hangStep(_ dt: CGFloat, _ t: Double, _ vf: CGRect) {
        if let target = hangTarget {
            // Pindah: tangan gantian maju, 24 titik sprite per detik.
            let step = 24 * S * dt
            dir = target >= cx ? 1 : -1
            let (lo, hi) = hangBounds(vf)
            if abs(target - cx) <= step || cx + dir * step < lo || cx + dir * step > hi {
                cx = min(max(abs(target - cx) <= step ? target : cx, lo), hi)
                hangTarget = nil
                anim = "hang"
                hangNextMove = t + .random(in: 0.8...2.5)
            } else {
                cx += dir * step
            }
        } else if t >= hangNextMove {
            hangNextMove = t + .random(in: 1...2.5)
            let chance = Self.force == "hang" ? 1 : 0.6
            if strip("hangMove") != nil && t < until - 1.5 && Double.random(in: 0..<1) < chance {
                let (lo, hi) = hangBounds(vf)
                // Tujuan acak minimal 60 titik sprite dari posisi sekarang (dekat pojok = otomatis menjauh).
                let options = [cx - .random(in: 60...220) * S, cx + .random(in: 60...220) * S].filter { $0 >= lo && $0 <= hi }
                if let x = options.randomElement() {
                    hangTarget = x
                    anim = "hangMove"
                    t0 = t
                    log("gelantungan pindah ke x=\(Int(x))")
                }
            }
        }
        guard let s = strip(anim) ?? strip("hang") else { return fall("strip gelantungan tidak ada") }
        gy = vf.maxY - spanY(s).hi   // baris pegangan tepat di tepi bawah menu bar
        if t >= until {
            hangTarget = nil
            say(["Wheee!", "Bye!", "Uh oh..."].randomElement(), 1.4)
            fall("lepas pegangan")
        }
    }

    // MARK: - Lompat ke / dari jendela

    /// Cari tempat mendarat lalu ancang-ancang lompat: naik ke atap jendela, atau turun dari jendela.
    @discardableResult
    private func tryJump(preferDown: Bool? = nil) -> Bool {
        guard species.anims["jump"] != nil, !air, !dragging, grab == nil else { return false }
        tracker.refresh(now: now, maxAge: 0)
        let vf = screen.visibleFrame
        let down = surface != nil ? jumpDownTarget(vf) : nil
        let up = jumpUpTarget(vf)
        let wantDown = preferDown ?? Bool.random()
        guard let target = wantDown ? (down ?? up) : (up ?? down) else {
            log("tidak ada tempat lompat (pijakan y=\(Int(gy)), \(tracker.windows.count) jendela)")
            return false
        }
        launch(to: target)
        return true
    }

    /// Atap jendela yang terjangkau: lebih tinggi dari pijakan sekarang, tidak terlalu jauh, dan tidak tertutup.
    private func jumpUpTarget(_ vf: CGRect) -> CGPoint? {
        var options: [CGPoint] = []
        for w in tracker.windows where w.id != surface {
            let top = w.rect.maxY
            let rise = top - gy
            // Bisa sampai 90% tinggi layar; atap tujuan harus menyisakan ruang badan di bawah menu bar.
            guard rise >= 24 * S, rise <= 0.9 * vf.height, top <= vf.maxY - 76 * S, w.rect.width >= 90 * S else { continue }
            let lo = max(w.rect.minX, vf.minX) + 30 * S, hi = min(w.rect.maxX, vf.maxX) - 30 * S
            guard hi > lo else { continue }
            // Mendarat agak masuk dari ujung terdekat, biar lompatannya melengkung.
            var x: CGFloat
            if cx < lo { x = lo + .random(in: 0...60) * S } else if cx > hi { x = hi - .random(in: 0...60) * S } else { x = cx + .random(in: -80...80) * S }
            x = min(max(x, lo), hi)
            guard abs(x - cx) <= 320 * S,
                  tracker.surface(below: top + 1, x: x, margin: 8 * S, ceiling: vf.maxY)?.id == w.id else { continue }
            options.append(CGPoint(x: x, y: top))
        }
        return options.randomElement()
    }

    /// Turun dari jendela: loncat lewat ujung terdekat, atau (kalau ujungnya jauh) loncat ke depan jendela.
    private func jumpDownTarget(_ vf: CGRect) -> CGPoint? {
        guard let r = surfaceRect else { return nil }
        let near: CGFloat = cx - r.minX < r.maxX - cx ? -1 : 1
        var picks: [CGFloat] = []
        for d in [near, -near] {
            let edge = d < 0 ? r.minX : r.maxX
            if abs(edge - cx) < 160 * S { picks.append(edge + d * .random(in: 34...90) * S) }
        }
        picks.append(cx + near * .random(in: 40...100) * S)
        for x in picks where x >= vf.minX + 36 * S && x <= vf.maxX - 36 * S {
            let below = tracker.surface(below: gy - 1, x: x, margin: 8 * S, ceiling: vf.maxY).map { $0.y } ?? groundY
            let y = max(below, groundY)
            if gy - y >= 20 * S { return CGPoint(x: x, y: y) }
        }
        return nil
    }

    /// Hitung lintasan parabola ke titik p, lalu ancang-ancang (frame 0-1) sebelum lepas landas.
    private func launch(to p: CGPoint) {
        let g = Self.gravity
        let upward = p.y > gy
        // Puncak lompatan sedikit di atas tujuan, tapi tidak menabrak menu bar (batas atas fisika = maxY - 60).
        let apex = upward ? min(p.y + 36 * S, screen.visibleFrame.maxY - 62 * S) : gy + 14 * S
        let vy0 = sqrt(2 * g * (apex - gy))
        let time = vy0 / g + sqrt(2 * (apex - p.y) / g)
        let vx0 = (p.x - cx) / time
        if abs(vx0) > 1 { dir = vx0 < 0 ? -1 : 1 }
        jumpV = CGVector(dx: vx0, dy: vy0)
        jumpPhase = 0
        passThrough = upward ? nil : surface
        chaseUntil = 0
        setMode(.jump, "jump", 0.42)
        if Bool.random() {
            say(upward ? ["Hup!", "Up we go!", "Boing!"].randomElement() : ["Wheee!", "Geronimo!", "Coming down!"].randomElement(), 1.4)
        }
        log("ancang-ancang lompat \(upward ? "naik" : "turun") ke (\(Int(p.x)), \(Int(p.y))) dari (\(Int(cx)), \(Int(gy)))")
    }

    private func takeoff(_ t: Double) {
        air = true
        vx = jumpV.dx
        vy = jumpV.dy
        surface = nil; surfaceRect = nil
        jumpPhase = 1
        jumpAirT = t
    }

    /// Frame lompat saat di udara: tolakan sebentar, lalu naik / puncak / turun menurut kecepatan.
    private func jumpAirFrame(_ t: Double) -> Int {
        if t - jumpAirT < 0.09 { return 2 }
        if vy > 160 * S { return 3 }
        return vy > -160 * S ? 4 : 5
    }

    /// Pijakan tertinggi di bawah ketinggian y: atap jendela lain, atau dasar layar.
    private func support(below y: CGFloat) -> (y: CGFloat, id: CGWindowID?) {
        if let w = tracker.surface(below: y, x: cx, margin: 8 * S, ceiling: screen.visibleFrame.maxY, excluding: air ? passThrough : nil),
           w.y > groundY {
            return (w.y, w.id)
        }
        return (groundY, nil)
    }

    private func land(on floor: (y: CGFloat, id: CGWindowID?)) {
        gy = floor.y
        passThrough = nil
        air = false
        vx = 0; vy = 0
        surface = floor.id
        surfaceRect = floor.id.flatMap { tracker.rect(of: $0) }
        if mode == .chase && caughtInAir {
            endChase(caught: true)
        } else if mode == .chase && now < chaseUntil {
            setMode(.chase, "idle", chaseUntil - now)   // lanjut ngejar setelah lompat
        } else if mode == .jump && jumpPhase == 1 {
            jumpPhase = 2
            setMode(.jump, "jump", 0.34)   // gepeng sebentar, lalu bangun
        } else {
            setMode(.idle, "idle", .random(in: 1...2))
        }
        log("mendarat di \(floor.id.map { "jendela \($0)" } ?? "dasar layar") y=\(floor.y)")
    }

    private func fall(_ reason: String) {
        log("jatuh: \(reason)")
        passThrough = nil
        air = true
        vx = 0; vy = 0
        surface = nil; surfaceRect = nil
        if [.trick, .climb, .hang, .jump, .eat, .kick, .fetch].contains(mode) { setMode(.idle, "idle", 1) }
    }

    private func hop(_ d: CGFloat) {
        log("loncat dari ujung jendela")
        dir = d
        air = true
        vx = d * 45 * S
        vy = 70 * S
        passThrough = surface
        surface = nil; surfaceRect = nil
        setMode(.jump, "jump", 1)
        jumpPhase = 1
        jumpAirT = now
        if Bool.random() { say("Wheee!", 1.2) }
    }

    private func screensChanged() {
        if offGround { fall("layar berubah") }
        // Objek NSScreen bisa dibuat ulang, jadi dicocokkan lewat ID layar.
        if let same = NSScreen.screens.first(where: { $0.displayID == screen.displayID }) {
            screen = same
        } else {
            // Monitornya dicabut: pet jatuh lagi dari atas di layar yang masih ada.
            log("layar \(screen.displayID) hilang")
            return dropIn(on: NSScreen.main ?? NSScreen.screens.first)
        }
        clampToScreen()
        if !air && !dragging && surface == nil { gy = groundY }
        render(now)
    }

    private func clampToScreen() {
        let vf = screen.visibleFrame
        cx = min(max(cx, vf.minX + 34 * S), vf.maxX - 34 * S)
    }

    private func screen(at p: NSPoint) -> NSScreen? {
        NSScreen.screens.first { $0.frame.contains(p) }
    }

    /// Layar yang menempel di sisi kanan (+1) / kiri (-1) layar sekarang, setinggi pet.
    private func neighbor(_ side: CGFloat) -> NSScreen? {
        let f = screen.frame
        return NSScreen.screens.first { s in
            guard s.displayID != screen.displayID else { return false }
            let g = s.frame
            let touching = side > 0 ? abs(g.minX - f.maxX) <= 2 : abs(f.minX - g.maxX) <= 2
            return touching && g.minY <= gy + 20 * S && g.maxY >= gy + 60 * S
        }
    }

    /// Jalan melewati tepi layar ke monitor sebelah. Kalau lantainya lebih rendah, pet jatuh ke sana.
    private func walkOver(to next: NSScreen, side: CGFloat) {
        let nf = next.visibleFrame
        screen = next
        cx = side > 0 ? nf.minX + 34 * S : nf.maxX - 34 * S
        dir = side
        surface = nil; surfaceRect = nil
        if nf.minY < gy - 1 {
            air = true
            vx = side * 40 * S; vy = 0
        } else {
            gy = nf.minY
        }
        setMode(.walk, "walk", .random(in: 2...4))
        log("pindah ke layar \(next.displayID)")
    }

    // MARK: - Loop

    private func setRate(_ hz: Double) {
        guard hz != tickHz else { return }
        timer?.invalidate()
        let tm = Timer(timeInterval: 1 / hz, repeats: true) { [weak self] _ in self?.tick() }
        tm.tolerance = 0.2 / hz
        RunLoop.main.add(tm, forMode: .common)
        timer = tm
        tickHz = hz
    }

    private func tick() {
        let t = now
        let dt = CGFloat(min(0.05, t - lastTick))
        lastTick = t
        guard !isHidden else { return }
        update(dt, t)
        maybeTrick(t)
        pollMouse(dt, t)
        render(t)
        poops = poops.filter { $0.update(now: t) }
        foodStep(dt, t)
        ballPhysics(dt, t)
        fadeStep(t)
        // Hemat baterai: 60 fps hanya saat bergerak.
        let calm = mode == .sleep && bubbleText == nil && surface == nil
        let moving = air || dragging || [.walk, .chase, .climb, .fetch, .ball, .kick].contains(mode) || (mode == .hang && hangTarget != nil)
            || ball != nil || food?.air == true || !fading.isEmpty
        setRate(moving ? 60 : calm ? 15 : 30)
    }

    // MARK: - Gambar

    private func currentFrame(_ t: Double) -> (String, Int) {
        if !dragging && species.anims["jump"] != nil {
            if air && ((mode == .jump && jumpPhase == 1) || mode == .chase) { return ("jump", jumpAirFrame(t)) }
            if !air && mode == .jump {
                let k = t - t0
                return ("jump", jumpPhase == 0 ? (k < 0.2 ? 0 : 1) : (k < 0.16 ? 6 : 7))
            }
        }
        let id = dragging ? "drag" : air ? "fall" : anim
        guard let info = species.anims[id] else { return ("idle", 0) }
        if dragging || air { return (id, Int(t * info.fps) % info.frames) }
        let f = Int((t - t0) * info.fps)
        return (id, [.trick, .eat, .kick].contains(mode) ? min(f, info.frames - 1) : f % info.frames)
    }

    private func render(_ t: Double) {
        let (id, f) = currentFrame(t)
        guard let strip = lib.strip(species: species, variant: variant.id, anim: id) else { return }
        let info = strip.info
        let flip = dir < 0
        let box = CGFloat(lib.boxSize), ground = CGFloat(lib.groundRow)

        let origin = NSPoint(x: cx.rounded() - half, y: gy.rounded() - below)
        if panel.frame.origin != origin { panel.setFrameOrigin(origin) }
        let ax = half, ay = below   // titik jangkar (tengah kotak, garis tanah) di dalam jendela

        let left = CGFloat(flip ? info.w - info.ox - lib.boxSize : info.ox)
        let rect = CGRect(x: ax - (left + box / 2) * S,
                          y: ay - (CGFloat(info.h) - CGFloat(info.oy) - ground) * S,
                          width: CGFloat(info.w) * S, height: CGFloat(info.h) * S)

        CATransaction.begin()
        CATransaction.setDisableActions(true)
        if strip !== shownStrip || f != shownFrame || rect != spriteRect {
            spriteLayer.contents = strip.frames[f]
            spriteLayer.bounds = CGRect(origin: .zero, size: rect.size)
            spriteLayer.position = CGPoint(x: rect.midX, y: rect.midY)
            shownStrip = strip; shownFrame = f; spriteRect = rect
        }
        spriteLayer.setAffineTransform(flip ? CGAffineTransform(scaleX: -1, y: 1) : .identity)

        // Bayangan di pijakan: mengecil saat pet terangkat, tidak terlihat kalau terlalu tinggi.
        var base = gy
        if air || dragging {
            tracker.refresh(now: t)
            base = support(below: gy).y
        }
        let height = max(0, gy - base)
        let k = min(1, max(0.35, 1 - height / (200 * S)))
        let sy = ay - height - 1
        shadowLayer.isHidden = sy < 0 || offGround
        shadowLayer.path = CGPath(ellipseIn: CGRect(x: ax - 20 * S * k, y: sy - 3.2 * S * k,
                                                    width: 40 * S * k, height: 6.4 * S * k), transform: nil)
        shadowLayer.opacity = Float(0.16 * k)
        CATransaction.commit()

        renderBubble(t, anchorX: ax, headTop: ay + 58 * S)
    }

    private func renderBubble(_ t: Double, anchorX: CGFloat, headTop: CGFloat) {
        guard let text = bubbleText, t < bubbleUntil else {
            bubbleText = nil
            if !bubble.isHidden { bubble.isHidden = true }
            return
        }
        let size = bubble.fittingSize(for: text)
        // Jaga balon tetap di dalam jendela dan di dalam layar.
        let vf = screen.visibleFrame
        let winX = panel.frame.minX
        var x = anchorX - size.width / 2
        x = min(max(x, vf.minX - winX + 6), vf.maxX - winX - size.width - 6)
        x = min(max(x, 0), windowSize.width - size.width)
        let frame = NSRect(x: x.rounded(), y: (headTop + 6).rounded(), width: size.width, height: size.height)
        if bubble.frame != frame { bubble.frame = frame }
        bubble.text = text
        bubble.tailX = anchorX - frame.minX
        if bubble.isHidden { bubble.isHidden = false }
    }

    // MARK: - Mouse

    /// Cek apakah titik layar mengenai piksel pet (bukan area transparan).
    private func hits(_ p: NSPoint) -> Bool {
        guard let strip = shownStrip, shownFrame >= 0, !isHidden, !spriteLayer.isHidden else { return false }
        let o = panel.frame.origin
        let lx = p.x - o.x, ly = p.y - o.y
        guard spriteRect.contains(CGPoint(x: lx, y: ly)) else { return false }
        var px = Int(floor((lx - spriteRect.minX) / S))
        let row = Int(floor((spriteRect.maxY - ly) / S))
        if dir < 0 { px = strip.info.w - 1 - px }
        return strip.isOpaque(frame: shownFrame, x: px, y: row)
    }

    private func pollMouse(_ dt: CGFloat, _ t: Double) {
        let m = NSEvent.mouseLocation
        let was = hovering
        hovering = hits(m)
        if hovering != was { log("hover \(hovering) mouse=\(m) win=\(panel.frame.origin) rect=\(spriteRect)") }
        // Area transparan tembus klik: jendela hanya menerima mouse saat kursor di atas badan pet.
        if grab == nil && panel.ignoresMouseEvents == hovering { panel.ignoresMouseEvents = !hovering }
        if hovering && grab == nil && !busy && mode != .happy {
            rub += hypot(m.x - lastMouse.x, m.y - lastMouse.y)
            if rub > 260 { rub = 0; engage(); makeHappy() }
        } else if !hovering {
            rub = max(0, rub - 120 * dt)
        }
        // Kursor lincah mondar-mandir di dekat pet → kadang dikejar.
        if !hovering && abs(m.x - cx) < 380 && m.y > gy - 30 && m.y < gy + 180 * S {
            cursorEnergy += hypot(m.x - lastMouse.x, m.y - lastMouse.y)
        }
        cursorEnergy = max(0, cursorEnergy - 350 * dt)
        if cursorEnergy > 1400 {
            cursorEnergy = 0
            if t >= chaseCooldown && frequency != .never && !quiet && grab == nil && !busy && [.idle, .walk, .sit].contains(mode) {
                if Double.random(in: 0..<1) < 0.6 { startChase() } else { chaseCooldown = t + 15 }
            }
        }
        lastMouse = m
    }

    func mouseDown(at m: NSPoint) {
        log("mouseDown at \(m) hits=\(hits(m)) busy=\(busy) mode=\(mode)")
        guard hits(m), !(busy && !air) || offGround else { return }
        engage()
        grab = Grab(start: m, last: m, lastT: now)
    }

    func mouseDragged(to m: NSPoint) {
        guard var g = grab else { return }
        let t = now
        if !g.moved && hypot(m.x - g.start.x, m.y - g.start.y) > 5 {
            g.moved = true
            chaseUntil = 0
            if offGround || mode == .jump { setMode(.idle, "idle", 1) }
            passThrough = nil
            dragging = true
            air = false
            surface = nil; surfaceRect = nil
            say("Whoa whoa whoa!", 1.2)
            setRate(60)
        }
        if g.moved {
            let dt = max(1.0 / 240, t - g.lastT)
            g.vx = g.vx * 0.5 + (m.x - g.last.x) / CGFloat(dt) * 0.5
            g.vy = g.vy * 0.5 + (m.y - g.last.y) / CGFloat(dt) * 0.5
            g.last = m
            g.lastT = t
            cx = m.x - dir * 8 * S
            gy = m.y - 50 * S
            if let s = screen(at: m) { screen = s }
        }
        grab = g
        render(t)
    }

    func mouseUp(at m: NSPoint) {
        guard let g = grab else { return }
        grab = nil
        if !g.moved {
            if offGround { say(Self.happyLines.randomElement(), 1.4) } else { makeHappy() }
            return
        }
        dragging = false
        let stale = now - g.lastT > 0.08   // berhenti dulu sebelum dilepas = jatuh lurus
        tracker.refresh(now: now, maxAge: 0)
        // Dilepas pelan di dekat tepi layar: nempel & manjat; di dekat menu bar: gelantungan.
        let vf = screen.visibleFrame
        if (stale || hypot(g.vx, g.vy) < 500) && gy > groundY + 10 * S {
            if m.y >= vf.maxY - 24 { startHang(); render(now); return }
            if m.x <= vf.minX + 24 * S { startClimb(side: -1); render(now); return }
            if m.x >= vf.maxX - 24 * S { startClimb(side: 1); render(now); return }
        }
        // Dilepas dengan kaki sedikit di bawah atap jendela (menutupi title bar)? Anggap ditaruh di atasnya.
        if stale || g.vy < 300, let w = tracker.surface(below: gy + 14 * S, x: cx, margin: 8 * S, ceiling: screen.visibleFrame.maxY),
           w.y > gy, w.y > groundY {
            land(on: (w.y, w.id))
        } else if gy > groundY + 2 {
            air = true
            vx = stale ? 0 : min(max(g.vx, -1400), 1400)
            vy = stale ? 0 : min(max(g.vy, -1400), 1600)
        } else {
            gy = groundY
            setMode(.idle, "idle", 1)
        }
        render(now)
    }
}
