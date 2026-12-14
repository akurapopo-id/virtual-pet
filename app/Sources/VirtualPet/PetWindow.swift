import AppKit

/// Jendela tanpa bingkai, transparan, di atas jendela biasa, ikut ke semua Space.
/// Tidak pernah jadi jendela aktif, jadi klik pet tidak mencuri fokus dari aplikasi lain.
final class PetPanel: NSPanel {
    init(size: NSSize) {
        super.init(contentRect: NSRect(origin: .zero, size: size),
                   styleMask: [.borderless, .nonactivatingPanel],
                   backing: .buffered, defer: false)
        isOpaque = false
        backgroundColor = .clear
        hasShadow = false
        level = .floating
        collectionBehavior = [.canJoinAllSpaces, .stationary, .ignoresCycle]
        isMovable = false
        hidesOnDeactivate = false
        isReleasedWhenClosed = false
        becomesKeyOnlyIfNeeded = true
        ignoresMouseEvents = true
        animationBehavior = .none
    }

    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
    // Biarkan jendela keluar dari tepi layar (misal pet dilempar ke atas).
    override func constrainFrameRect(_ frameRect: NSRect, to screen: NSScreen?) -> NSRect { frameRect }
}

/// Isi jendela pet. Event mouse diteruskan ke controller.
final class PetView: NSView {
    weak var controller: PetController?

    override init(frame: NSRect) {
        super.init(frame: frame)
        wantsLayer = true
        layer?.masksToBounds = false
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) tidak dipakai") }

    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    override func mouseDown(with event: NSEvent) {
        // Ctrl-klik = klik kanan (menu hewan ini).
        if event.modifierFlags.contains(.control) { controller?.showContextMenu(event, in: self); return }
        controller?.mouseDown(at: screenPoint(event))
    }
    override func rightMouseDown(with event: NSEvent) { controller?.showContextMenu(event, in: self) }
    override func mouseDragged(with event: NSEvent) { controller?.mouseDragged(to: screenPoint(event)) }
    override func mouseUp(with event: NSEvent) { controller?.mouseUp(at: screenPoint(event)) }

    /// Posisi event di koordinat layar (bukan NSEvent.mouseLocation, supaya klik sintetis juga benar).
    private func screenPoint(_ event: NSEvent) -> NSPoint {
        window?.convertPoint(toScreen: event.locationInWindow) ?? NSEvent.mouseLocation
    }
}

/// Balon chat putih dengan ekor kecil di bawah.
final class BubbleView: NSView {
    static let font = NSFont.systemFont(ofSize: 12.5, weight: .semibold)
    static let tail: CGFloat = 6
    static let bodyHeight: CGFloat = 24

    var text = "" { didSet { if text != oldValue { needsDisplay = true } } }
    var tailX: CGFloat = 0 { didSet { if tailX != oldValue { needsDisplay = true } } }

    private var attrs: [NSAttributedString.Key: Any] {
        [.font: Self.font, .foregroundColor: NSColor(red: 0x2B / 255, green: 0x25 / 255, blue: 0x22 / 255, alpha: 1)]
    }

    func fittingSize(for text: String) -> NSSize {
        let w = (text as NSString).size(withAttributes: attrs).width
        return NSSize(width: ceil(w) + 18, height: Self.bodyHeight + Self.tail)
    }

    override func draw(_ dirtyRect: NSRect) {
        let body = NSRect(x: 0.5, y: Self.tail + 0.5, width: bounds.width - 1, height: Self.bodyHeight - 1)
        let path = NSBezierPath(roundedRect: body, xRadius: 10, yRadius: 10)
        NSColor(white: 1, alpha: 0.96).setFill()
        path.fill()
        NSColor(red: 60 / 255, green: 40 / 255, blue: 30 / 255, alpha: 0.18).setStroke()
        path.lineWidth = 1
        path.stroke()

        let tx = min(max(tailX, 12), bounds.width - 12)
        let tail = NSBezierPath()
        tail.move(to: NSPoint(x: tx - 5, y: Self.tail + 1))
        tail.line(to: NSPoint(x: tx, y: 0))
        tail.line(to: NSPoint(x: tx + 5, y: Self.tail + 1))
        tail.close()
        NSColor(white: 1, alpha: 0.96).setFill()
        tail.fill()

        let size = (text as NSString).size(withAttributes: attrs)
        (text as NSString).draw(at: NSPoint(x: 9, y: Self.tail + (Self.bodyHeight - size.height) / 2), withAttributes: attrs)
    }
}

/// Poop yang tertinggal setelah animasi "Newspaper break". Tidak bisa diklik, hilang pelan-pelan.
final class PoopWindow {
    let born: Double
    private let panel: PetPanel

    init(image: CGImage, centerX: CGFloat, groundY: CGFloat, scale: CGFloat, born: Double) {
        self.born = born
        let side = 16 * scale
        panel = PetPanel(size: NSSize(width: side, height: side))
        panel.ignoresMouseEvents = true
        let view = NSView(frame: NSRect(x: 0, y: 0, width: side, height: side))
        view.wantsLayer = true
        view.layer?.contents = image
        view.layer?.magnificationFilter = .nearest
        view.layer?.minificationFilter = .nearest
        panel.contentView = view
        panel.setFrameOrigin(NSPoint(x: (centerX - side / 2).rounded(), y: groundY.rounded()))
        panel.orderFrontRegardless()
    }

    /// true selama masih perlu ditampilkan.
    func update(now: Double) -> Bool {
        let age = now - born
        if age > 12 { panel.orderOut(nil); return false }
        panel.alphaValue = CGFloat(min(1, max(0, (12 - age) / 2)))
        return true
    }

    func close() { panel.orderOut(nil) }
}

/// Benda lepas di layar (Tahap 3): makanan yang jatuh, sisa makanan, dan bola.
/// Posisi diatur dari luar lewat `place`; alas gambar (baris paling bawah) = bottomY.
final class ItemWindow {
    let panel: PetPanel
    private let view: ItemView
    let size: NSSize

    /// pivot = titik putar di dalam gambar (piksel sprite, dari kiri-atas), misal tengah bola.
    init(image: CGImage, w: Int, h: Int, scale: CGFloat, pivot: CGPoint? = nil) {
        size = NSSize(width: CGFloat(w) * scale, height: CGFloat(h) * scale)
        panel = PetPanel(size: size)
        view = ItemView(frame: NSRect(origin: .zero, size: size))
        let layer = view.spriteLayer
        layer.contents = image
        layer.magnificationFilter = .nearest
        layer.minificationFilter = .nearest
        let p = pivot ?? CGPoint(x: CGFloat(w) / 2, y: CGFloat(h) / 2)
        layer.anchorPoint = CGPoint(x: p.x / CGFloat(w), y: 1 - p.y / CGFloat(h))
        layer.bounds = CGRect(origin: .zero, size: size)
        layer.position = CGPoint(x: p.x * scale, y: size.height - p.y * scale)
        panel.contentView = view
        panel.ignoresMouseEvents = true
    }

    func place(centerX: CGFloat, bottomY: CGFloat) {
        let o = NSPoint(x: (centerX - size.width / 2).rounded(), y: bottomY.rounded())
        if panel.frame.origin != o { panel.setFrameOrigin(o) }
    }

    func show() { panel.orderFrontRegardless() }
    func hide() { panel.orderOut(nil) }
    func close() { panel.orderOut(nil) }

    var alpha: CGFloat {
        get { panel.alphaValue }
        set { panel.alphaValue = newValue }
    }

    /// Putaran gambar (radian, berlawanan jarum jam), misal bola yang menggelinding.
    var angle: CGFloat = 0 {
        didSet {
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            view.spriteLayer.setAffineTransform(CGAffineTransform(rotationAngle: angle))
            CATransaction.commit()
        }
    }

    /// Bisa dipegang mouse (bola): event diteruskan dalam koordinat layar.
    func onMouse(down: @escaping (NSPoint) -> Void, drag: @escaping (NSPoint) -> Void, up: @escaping (NSPoint) -> Void) {
        panel.ignoresMouseEvents = false
        view.down = down; view.drag = drag; view.up = up
    }
}

private final class ItemView: NSView {
    let spriteLayer = CALayer()
    var down: ((NSPoint) -> Void)?
    var drag: ((NSPoint) -> Void)?
    var up: ((NSPoint) -> Void)?

    override init(frame: NSRect) {
        super.init(frame: frame)
        wantsLayer = true
        layer?.masksToBounds = false
        layer?.addSublayer(spriteLayer)
    }
    required init?(coder: NSCoder) { fatalError("init(coder:) tidak dipakai") }

    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    private func point(_ e: NSEvent) -> NSPoint { window?.convertPoint(toScreen: e.locationInWindow) ?? NSEvent.mouseLocation }
    override func mouseDown(with event: NSEvent) { down?(point(event)) }
    override func mouseDragged(with event: NSEvent) { drag?(point(event)) }
    override func mouseUp(with event: NSEvent) { up?(point(event)) }
}
