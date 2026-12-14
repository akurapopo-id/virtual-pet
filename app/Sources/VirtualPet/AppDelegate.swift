import AppKit
import ServiceManagement

/// Item menu yang menjalankan closure.
final class ActionItem: NSMenuItem {
    private let handler: () -> Void

    init(_ title: String, key: String = "", checked: Bool = false, _ handler: @escaping () -> Void) {
        self.handler = handler
        super.init(title: title, action: #selector(fire), keyEquivalent: key)
        target = self
        state = checked ? .on : .off
    }

    required init(coder: NSCoder) { fatalError("init(coder:) tidak dipakai") }

    @objc private func fire() { handler() }
}

/// Pilihan yang disimpan antar sesi.
enum Prefs {
    private static let d = UserDefaults.standard
    /// Hewan yang ada di layar, tiap item "hewan/varian".
    static var pets: [String]? { get { d.stringArray(forKey: "pets") } set { d.set(newValue, forKey: "pets") } }
    static var size: PetSize {
        get { d.string(forKey: "size").flatMap(PetSize.init(rawValue:)) ?? .medium }
        set { d.set(newValue.rawValue, forKey: "size") }
    }
    static var tricks: TrickFrequency {
        get { d.string(forKey: "tricks").flatMap(TrickFrequency.init(rawValue:)) ?? .sometimes }
        set { d.set(newValue.rawValue, forKey: "tricks") }
    }
    /// Mode jangan ganggu aktif sampai kapan (nil = mati, distantFuture = sampai dimatikan sendiri).
    static var quietUntil: Date? {
        get { d.object(forKey: "quietUntil") as? Date }
        set { d.set(newValue, forKey: "quietUntil") }
    }
    /// Sembunyikan pet saat aplikasi lain fullscreen (default: ya).
    static var hideInFullscreen: Bool {
        get { d.object(forKey: "hideInFullscreen") as? Bool ?? true }
        set { d.set(newValue, forKey: "hideInFullscreen") }
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSMenuDelegate {

    private var lib: SpriteLibrary!
    private var pets: [PetController] = []
    private var statusItem: NSStatusItem!
    private var hidden = false
    private var size = Prefs.size
    private var tricks = Prefs.tricks
    private var debugMenu: NSMenu?
    private var quietUntil = Prefs.quietUntil
    private var hideInFullscreen = Prefs.hideInFullscreen
    private var fullscreen = Set<CGDirectDisplayID>()
    private var watchTimer: Timer?

    func applicationDidFinishLaunching(_ notification: Notification) {
        guard let lib = SpriteLibrary.load(), let first = lib.manifest.species.first else {
            let alert = NSAlert()
            alert.messageText = "Virtual Pet can't find its sprites"
            alert.informativeText = "The Sprites folder is missing from the app. Rebuild it with tools/build-app.sh."
            alert.runModal()
            NSApp.terminate(nil)
            return
        }
        self.lib = lib

        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        let menu = NSMenu()
        menu.delegate = self
        statusItem.menu = menu
        if ProcessInfo.processInfo.environment["VP_DOCK"] == "1" { installDebugMainMenu() }

        // Pulihkan hewan dari sesi sebelumnya (default: satu corgi). Satu hewan = satu karakter
        // (10 Desember 2026): varian lama yang tersimpan diganti karakter pertama, dan hewan yang
        // dobel cukup dimunculkan sekali.
        let saved = Prefs.pets ?? ["\(first.id)/\(first.variants[0].id)"]
        for key in saved {
            guard let id = key.split(separator: "/").first, let sp = lib.species(String(id)) else { continue }
            addPet(sp, save: false)
        }
        // Default satu corgi, kecuali kamu memang memulangkan semua hewan di sesi sebelumnya.
        if pets.isEmpty && Prefs.pets?.isEmpty != true { addPet(first, save: false) }
        saveAndTidy()
        updateIcon()
        if let m = debugMenu { menuNeedsUpdate(m) }

        // Cek fullscreen & habisnya mode jangan ganggu tiap detik, plus langsung saat pindah Space.
        let tm = Timer(timeInterval: 1, repeats: true) { [weak self] _ in self?.watch() }
        tm.tolerance = 0.3
        RunLoop.main.add(tm, forMode: .common)
        watchTimer = tm
        NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.activeSpaceDidChangeNotification, object: nil, queue: .main) { [weak self] _ in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { self?.watch() }
        }
        watch()
    }

    // MARK: - Jangan ganggu & fullscreen (Tahap 6)

    private var isQuiet: Bool { quietUntil.map { $0 > Date() } ?? false }

    private func setQuiet(until date: Date?) {
        quietUntil = date
        Prefs.quietUntil = date
        applyQuiet()
    }

    private func applyQuiet() {
        let q = isQuiet
        pets.forEach { $0.quiet = q }
        updateIcon()
    }

    private func watch() {
        if let u = quietUntil, u <= Date() { setQuiet(until: nil) }
        let now = hideInFullscreen ? FullscreenDetector.screens() : []
        guard now != fullscreen else { return }
        if ProcessInfo.processInfo.environment["VP_DEBUG"] == "1" {
            FileHandle.standardError.write("fullscreen di layar: \(now.sorted())\n".data(using: .utf8)!)
        }
        fullscreen = now
        updateFullscreenHiding()
    }

    /// Pet di layar yang sedang fullscreen disembunyikan; muncul lagi begitu fullscreen-nya selesai.
    /// Pet yang kamu munculkan sendiri lewat menu selama fullscreen dibiarkan.
    private func updateFullscreenHiding() {
        for pet in pets {
            let covered = fullscreen.contains(pet.displayID)
            if covered && !pet.isHidden && !pet.isHeld {
                pet.hiddenForFullscreen = true
                pet.setHidden(true)
            } else if !covered && pet.hiddenForFullscreen {
                pet.hiddenForFullscreen = false
                if pet.isHidden && !hidden { pet.setHidden(false) }
            }
        }
    }

    // MARK: - Buka saat login

    private var opensAtLogin: Bool { SMAppService.mainApp.status == .enabled }

    private func setOpensAtLogin(_ on: Bool) {
        do {
            if on { try SMAppService.mainApp.register() } else { try SMAppService.mainApp.unregister() }
        } catch {
            let alert = NSAlert()
            alert.messageText = on ? "Couldn't turn on Open at Login" : "Couldn't turn off Open at Login"
            alert.informativeText = error.localizedDescription + "\n\nYou can also change this in System Settings › General › Login Items."
            NSApp.activate(ignoringOtherApps: true)
            alert.runModal()
        }
        if on && SMAppService.mainApp.status == .requiresApproval {
            SMAppService.openSystemSettingsLoginItems()
        }
    }

    // MARK: - Kelola hewan

    /// Tiap jenis hewan cuma boleh ada satu di layar, dengan karakter pertamanya.
    private func onScreen(_ sp: SpeciesInfo) -> Bool { pets.contains { $0.species.id == sp.id } }

    private func addPet(_ sp: SpeciesInfo, save: Bool = true) {
        guard !onScreen(sp), let v = sp.variants.first else { return }
        let pet = PetController(library: lib, species: sp, variant: v, size: size, frequency: tricks)
        pet.onAppearanceChange = { [weak self] in self?.updateIcon() }
        pet.onContextMenu = { [weak self] pet, event, view in self?.showMenu(for: pet, event: event, in: view) }
        pet.quiet = isQuiet
        pets.append(pet)
        pet.start()
        if hidden { setHidden(false) }
        if save { saveAndTidy() }
    }

    /// Pulangkan hewan: langsung hilang dari daftar & menu, pamit dulu di layar, lalu sprite-nya dilepas.
    private func removePet(_ pet: PetController) {
        guard pets.contains(where: { $0 === pet }) else { return }
        pets.removeAll { $0 === pet }
        saveAndTidy(retainSprites: false)
        pet.sendHome { [weak self] in
            guard let self else { return }
            self.lib.retain(only: Set(self.pets.map { "\($0.species.id)/\($0.variant.id)" }))
        }
    }

    /// Klik kanan di hewan: menu khusus hewan itu.
    private func showMenu(for pet: PetController, event: NSEvent, in view: NSView) {
        guard let i = pets.firstIndex(where: { $0 === pet }) else { return }
        let menu = petMenu(pet)
        let header = NSMenuItem(title: petTitles()[i], action: nil, keyEquivalent: "")
        header.isEnabled = false
        menu.insertItem(header, at: 0)
        menu.insertItem(.separator(), at: 1)
        NSMenu.popUpContextMenu(menu, with: event, for: view)
    }

    private func change(_ pet: PetController, into sp: SpeciesInfo) {
        guard !onScreen(sp), let v = sp.variants.first else { return }
        pet.setPet(species: sp, variant: v)
        if pet.isHidden { pet.setHidden(false) }
        saveAndTidy()
    }

    private func setHidden(_ h: Bool) {
        hidden = h
        pets.forEach { $0.hiddenForFullscreen = false; $0.setHidden(h) }
        if !h { updateFullscreenHiding() }
    }

    private func saveAndTidy(retainSprites: Bool = true) {
        let keys = pets.map { "\($0.species.id)/\($0.variant.id)" }
        Prefs.pets = keys
        if retainSprites { lib.retain(only: Set(keys)) }
        updateIcon()
        if let m = debugMenu { menuNeedsUpdate(m) }
    }

    // MARK: - Ikon menu bar: frame diam hewan pertama

    private func updateIcon() {
        guard let button = statusItem?.button else { return }
        let strip: Strip?
        if let pet = pets.first {
            strip = pet.iconStrip()
        } else if let sp = lib.manifest.species.first {
            strip = lib.strip(species: sp, variant: sp.variants[0].id, anim: "idle")
        } else {
            strip = nil
        }
        guard let strip else { return }
        let bbox = strip.opaqueBounds(frame: 0)
        guard let cg = strip.frames[0].cropping(to: bbox) else { return }
        let h: CGFloat = 18
        let w = (h * bbox.width / bbox.height).rounded()
        let quiet = isQuiet
        button.image = NSImage(size: NSSize(width: w, height: h), flipped: false) { rect in
            NSGraphicsContext.current?.imageInterpolation = .none
            guard let ctx = NSGraphicsContext.current?.cgContext else { return false }
            ctx.interpolationQuality = .none
            if quiet { ctx.setAlpha(0.45) }   // ikon pudar = mode jangan ganggu
            ctx.draw(cg, in: rect)
            return true
        }
        let names = pets.isEmpty ? "Virtual Pet" : pets.map(\.variant.name).joined(separator: ", ")
        button.toolTip = quiet ? names + " (Do Not Disturb)" : names
    }

    // MARK: - Menu (dibangun ulang setiap dibuka)

    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        menu.autoenablesItems = false   // supaya isEnabled = false benar-benar dipakai

        let count = pets.count
        let header = NSMenuItem(title: count == 1 ? "1 pet on screen" : "\(count) pets on screen", action: nil, keyEquivalent: "")
        header.isEnabled = false
        menu.addItem(header)

        let add = submenu("Add a Pet", petPicker { [weak self] sp in self?.addPet(sp) })
        add.isEnabled = lib.manifest.species.contains { !onScreen($0) }
        menu.addItem(add)

        // Mengurangi hewan: pilih satu, atau semua sekaligus.
        let titles = petTitles()
        let home = NSMenu()
        for (i, pet) in pets.enumerated() {
            home.addItem(ActionItem(titles[i]) { [weak self, weak pet] in
                guard let self, let pet else { return }
                self.removePet(pet)
            })
        }
        if count > 1 {
            home.addItem(.separator())
            home.addItem(ActionItem("Send Everyone Home") { [weak self] in
                guard let self else { return }
                self.pets.forEach { self.removePet($0) }
            })
        }
        let homeItem = submenu("Send a Pet Home", home)
        homeItem.isEnabled = count > 0
        menu.addItem(homeItem)
        menu.addItem(.separator())

        // Satu submenu per hewan di layar (isinya sama dengan menu klik kanan di hewannya)
        for (i, pet) in pets.enumerated() { menu.addItem(submenu(titles[i], petMenu(pet))) }
        if !pets.isEmpty { menu.addItem(.separator()) }

        let freqMenu = NSMenu()
        for f in TrickFrequency.allCases {
            freqMenu.addItem(ActionItem(f.label, checked: f == tricks) { [weak self] in
                guard let self else { return }
                self.tricks = f
                Prefs.tricks = f
                self.pets.forEach { $0.frequency = f }
            })
        }
        menu.addItem(submenu("Random Tricks", freqMenu))

        let sizeMenu = NSMenu()
        for s in PetSize.allCases {
            sizeMenu.addItem(ActionItem(s.label, checked: s == size) { [weak self] in
                guard let self else { return }
                self.size = s
                Prefs.size = s
                self.pets.forEach { $0.setSize(s) }
            })
        }
        menu.addItem(submenu("Size", sizeMenu))

        menu.addItem(.separator())
        menu.addItem(submenu(quietTitle(), quietMenu()))
        menu.addItem(ActionItem("Hide During Full Screen", checked: hideInFullscreen) { [weak self] in
            guard let self else { return }
            self.hideInFullscreen.toggle()
            Prefs.hideInFullscreen = self.hideInFullscreen
            self.watch()
        })
        menu.addItem(ActionItem("Open at Login", checked: opensAtLogin) { [weak self] in
            guard let self else { return }
            self.setOpensAtLogin(!self.opensAtLogin)
        })

        menu.addItem(.separator())
        if !pets.isEmpty {
            menu.addItem(ActionItem("Feed Everyone") { [weak self] in
                self?.pets.forEach { $0.feed() }
            })
            menu.addItem(ActionItem("Call Everyone Back") { [weak self] in
                let s = NSScreen.underCursor
                self?.pets.forEach { $0.hiddenForFullscreen = false; $0.dropIn(on: s) }
            })
            menu.addItem(ActionItem(hidden ? "Show Pets" : "Hide Pets") { [weak self] in
                guard let self else { return }
                self.setHidden(!self.hidden)
            })
            menu.addItem(.separator())
        }
        menu.addItem(ActionItem("Quit Virtual Pet", key: "q") { NSApp.terminate(nil) })
    }

    private func quietTitle() -> String {
        guard isQuiet, let u = quietUntil else { return "Do Not Disturb" }
        if u == .distantFuture { return "Do Not Disturb: On" }
        let f = DateFormatter()
        f.timeStyle = .short
        f.dateStyle = Calendar.current.isDate(u, inSameDayAs: Date()) ? .none : .short
        return "Do Not Disturb: Until \(f.string(from: u))"
    }

    /// Jangan ganggu: pet minggir ke pojok & kebanyakan tidur, tanpa trik/ngejar/balon chat.
    private func quietMenu() -> NSMenu {
        let m = NSMenu()
        let on = isQuiet
        m.addItem(ActionItem("Off", checked: !on) { [weak self] in self?.setQuiet(until: nil) })
        for (label, mins) in [("For 30 Minutes", 30.0), ("For 1 Hour", 60), ("For 2 Hours", 120)] {
            m.addItem(ActionItem(label) { [weak self] in self?.setQuiet(until: Date().addingTimeInterval(mins * 60)) })
        }
        m.addItem(ActionItem("Until I Turn It Off", checked: on && quietUntil == .distantFuture) { [weak self] in
            self?.setQuiet(until: .distantFuture)
        })
        return m
    }

    /// Menu satu hewan: dipakai di menu bar (submenu per hewan) dan saat hewannya diklik kanan.
    private func petMenu(_ pet: PetController) -> NSMenu {
        let sub = NSMenu()
        sub.autoenablesItems = false
        let trick = NSMenu()
        trick.autoenablesItems = false
        for id in pet.species.weird {
            trick.addItem(ActionItem(pet.species.anims[id]?.name ?? id) { [weak pet] in pet?.doTrick(id) })
        }
        sub.addItem(submenu("Do a Trick", trick))
        let foodName = pet.species.food.flatMap { lib.item($0)?.name }
        let feed = ActionItem(foodName.map { "Feed (\($0))" } ?? "Feed") { [weak pet] in pet?.feed() }
        feed.isEnabled = foodName != nil
        sub.addItem(feed)
        sub.addItem(ActionItem("Play Ball") { [weak pet] in pet?.playBall() })
        sub.addItem(ActionItem("Play Chase") { [weak pet] in pet?.startChase(force: true) })
        sub.addItem(submenu("Change Into", petPicker(current: pet) { [weak self, weak pet] sp in
            guard let self, let pet else { return }
            self.change(pet, into: sp)
        }))
        sub.addItem(.separator())
        sub.addItem(ActionItem("Call Back") { [weak pet] in
            pet?.hiddenForFullscreen = false
            pet?.dropIn(on: NSScreen.underCursor)
        })
        sub.addItem(ActionItem("Send Home") { [weak self, weak pet] in
            guard let self, let pet else { return }
            self.removePet(pet)
        })
        return sub
    }

    /// Nama tiap hewan di menu ("Mochi the Corgi").
    private func petTitles() -> [String] {
        pets.map { "\($0.variant.name) the \($0.species.name)" }
    }

    /// Daftar hewan (satu karakter per jenis). Hewan yang sudah ada di layar tidak bisa dipilih lagi;
    /// di "Change Into" hewan yang sedang dipakai diberi centang.
    private func petPicker(current: PetController? = nil, _ pick: @escaping (SpeciesInfo) -> Void) -> NSMenu {
        let m = NSMenu()
        m.autoenablesItems = false
        for sp in lib.manifest.species {
            let name = sp.variants.first.map { "\($0.name) the \(sp.name)" } ?? sp.name
            let mine = current?.species.id == sp.id
            let item = ActionItem(name, checked: mine) { pick(sp) }
            item.isEnabled = !onScreen(sp)
            if onScreen(sp) && !mine { item.title += " (on screen)" }
            m.addItem(item)
        }
        return m
    }

    private func submenu(_ title: String, _ sub: NSMenu) -> NSMenuItem {
        let item = NSMenuItem(title: title, action: nil, keyEquivalent: "")
        item.submenu = sub
        return item
    }

    /// VP_DOCK=1: menu yang sama juga dipasang di menu bar aplikasi, supaya bisa dites otomatis.
    private func installDebugMainMenu() {
        let main = NSMenu()
        let appItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(ActionItem("Quit Virtual Pet", key: "q") { NSApp.terminate(nil) })
        appItem.submenu = appMenu
        main.addItem(appItem)
        let petsItem = NSMenuItem(title: "Pets", action: nil, keyEquivalent: "")
        let petsMenu = NSMenu(title: "Pets")
        petsMenu.delegate = self
        petsItem.submenu = petsMenu
        main.addItem(petsItem)
        debugMenu = petsMenu
        NSApp.mainMenu = main
    }
}
