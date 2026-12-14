import AppKit
import ImageIO

// Data animasi diekspor dari engine JS oleh tools/export-sprites.js.

struct AnimInfo: Decodable {
    let frames: Int
    let fps: Double
    let w: Int
    let h: Int
    let ox: Int
    let oy: Int
    let name: String
    let say: String?

    var duration: Double { Double(frames) / fps }
}

struct VariantInfo: Decodable {
    let id: String
    let name: String
}

struct SpeciesInfo: Decodable {
    let id: String
    let name: String
    let variants: [VariantInfo]
    let basic: [String]
    let weird: [String]
    let anims: [String: AnimInfo]
    /// Makanan favorit (id item, misal "tulang"); sisanya "<id>-sisa".
    let food: String?

    func variant(_ id: String) -> VariantInfo? { variants.first { $0.id == id } }
}

/// Benda lepas (Tahap 3): makanan favorit, sisanya, dan bola. Gambar satu frame di Sprites/items.
struct ItemInfo: Decodable {
    let id: String
    let name: String
    let w: Int
    let h: Int
}

struct Manifest: Decodable {
    let size: Int
    let ground: Int
    let species: [SpeciesInfo]
    let items: [ItemInfo]?
}

/// Satu animasi: frame-frame CGImage + peta transparansi untuk cek klik per piksel.
final class Strip {
    let info: AnimInfo
    let frames: [CGImage]
    private let alpha: [UInt8]
    private let stride: Int

    init(info: AnimInfo, frames: [CGImage], alpha: [UInt8], stride: Int) {
        self.info = info
        self.frames = frames
        self.alpha = alpha
        self.stride = stride
    }

    /// x, y dalam piksel sprite, y dihitung dari atas.
    func isOpaque(frame: Int, x: Int, y: Int) -> Bool {
        guard x >= 0, y >= 0, x < info.w, y < info.h, frame >= 0, frame < info.frames else { return false }
        return alpha[y * stride + frame * info.w + x] > 0
    }

    func hasPixels(frame: Int) -> Bool {
        for y in 0..<info.h {
            for x in 0..<info.w where isOpaque(frame: frame, x: x, y: y) { return true }
        }
        return false
    }

    /// Gabungan kotak piksel tidak transparan di semua frame (piksel sprite, y dari atas).
    /// Dipakai untuk menempelkan pet ke tepi layar (manjat) dan ke bawah menu bar (gelantungan).
    lazy var extent: (minX: Int, minY: Int, maxX: Int, maxY: Int) = {
        var e = (minX: info.w, minY: info.h, maxX: 0, maxY: 0)
        for f in 0..<info.frames {
            let b = opaqueBounds(frame: f)
            e.minX = min(e.minX, Int(b.minX)); e.minY = min(e.minY, Int(b.minY))
            e.maxX = max(e.maxX, Int(b.maxX) - 1); e.maxY = max(e.maxY, Int(b.maxY) - 1)
        }
        return e
    }()

    /// Kotak piksel yang tidak transparan pada satu frame (untuk ikon menu bar).
    func opaqueBounds(frame: Int) -> CGRect {
        var minX = info.w, minY = info.h, maxX = -1, maxY = -1
        for y in 0..<info.h {
            for x in 0..<info.w where isOpaque(frame: frame, x: x, y: y) {
                minX = min(minX, x); maxX = max(maxX, x)
                minY = min(minY, y); maxY = max(maxY, y)
            }
        }
        guard maxX >= 0 else { return CGRect(x: 0, y: 0, width: info.w, height: info.h) }
        return CGRect(x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1)
    }
}

final class SpriteLibrary {
    let root: URL
    let manifest: Manifest
    private var cache: [String: Strip] = [:]
    private static let colorSpace = CGColorSpace(name: CGColorSpace.sRGB)!

    private init(root: URL, manifest: Manifest) {
        self.root = root
        self.manifest = manifest
    }

    static func load() -> SpriteLibrary? {
        guard let root = findRoot(),
              let data = try? Data(contentsOf: root.appendingPathComponent("manifest.json")),
              let manifest = try? JSONDecoder().decode(Manifest.self, from: data)
        else { return nil }
        return SpriteLibrary(root: root, manifest: manifest)
    }

    /// Cari folder Sprites: di dalam .app, lewat VP_SPRITES, atau naik dari lokasi executable (swift run).
    private static func findRoot() -> URL? {
        var candidates: [URL] = []
        if let env = ProcessInfo.processInfo.environment["VP_SPRITES"] {
            candidates.append(URL(fileURLWithPath: env))
        }
        if let res = Bundle.main.resourceURL {
            candidates.append(res.appendingPathComponent("Sprites"))
        }
        var dir = URL(fileURLWithPath: CommandLine.arguments[0]).resolvingSymlinksInPath().deletingLastPathComponent()
        for _ in 0..<6 {
            candidates.append(dir.appendingPathComponent("Resources/Sprites"))
            dir.deleteLastPathComponent()
        }
        return candidates.first {
            FileManager.default.fileExists(atPath: $0.appendingPathComponent("manifest.json").path)
        }
    }

    var groundRow: Int { manifest.ground }
    var boxSize: Int { manifest.size }

    /// Jangkauan terjauh semua animasi dari titik jangkar (tengah kotak, garis tanah), dalam piksel sprite.
    /// Dipakai untuk ukuran jendela pet: sisi kiri/kanan (animasi bisa dicerminkan), atas, dan bawah.
    lazy var reach: (side: Int, up: Int, down: Int) = {
        var side = boxSize / 2, up = groundRow, down = boxSize - groundRow
        for sp in manifest.species {
            for a in sp.anims.values {
                side = max(side, a.ox + boxSize / 2, a.w - a.ox - boxSize / 2)
                up = max(up, a.oy + groundRow)
                down = max(down, a.h - a.oy - groundRow)
            }
        }
        return (side, up, down)
    }()

    func species(_ id: String) -> SpeciesInfo? { manifest.species.first { $0.id == id } }

    func strip(species: SpeciesInfo, variant: String, anim: String) -> Strip? {
        let key = "\(species.id)/\(variant)/\(anim)"
        if let s = cache[key] { return s }
        guard let info = species.anims[anim] else { return nil }
        let url = root.appendingPathComponent(species.id).appendingPathComponent(variant).appendingPathComponent(anim + ".png")
        guard let s = Self.loadStrip(url: url, info: info) else { return nil }
        cache[key] = s
        return s
    }

    /// Lepas sprite hewan yang sudah tidak ada di layar. `pets` berisi "hewan/varian".
    func retain(only pets: Set<String>) {
        cache = cache.filter { key, _ in pets.contains { key.hasPrefix($0 + "/") } }
    }

    func clearCache() { cache.removeAll() }

    func poopImage() -> CGImage? {
        let info = AnimInfo(frames: 1, fps: 1, w: 16, h: 16, ox: 0, oy: 0, name: "poop", say: nil)
        return Self.loadStrip(url: root.appendingPathComponent("poop.png"), info: info)?.frames.first
    }

    private var itemCache: [String: CGImage] = [:]

    func item(_ id: String) -> ItemInfo? { manifest.items?.first { $0.id == id } }

    func itemImage(_ id: String) -> CGImage? {
        if let img = itemCache[id] { return img }
        guard let it = item(id) else { return nil }
        let info = AnimInfo(frames: 1, fps: 1, w: it.w, h: it.h, ox: 0, oy: 0, name: it.name, say: nil)
        guard let img = Self.loadStrip(url: root.appendingPathComponent("items").appendingPathComponent(id + ".png"), info: info)?.frames.first else { return nil }
        itemCache[id] = img
        return img
    }

    private static func loadStrip(url: URL, info: AnimInfo) -> Strip? {
        guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
              let img = CGImageSourceCreateImageAtIndex(src, 0, nil)
        else { return nil }
        let w = img.width, h = img.height
        guard w == info.w * info.frames, h == info.h,
              let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                                  space: colorSpace, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
        else { return nil }
        ctx.interpolationQuality = .none
        ctx.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))
        guard let raw = ctx.data, let full = ctx.makeImage() else { return nil }
        let px = raw.bindMemory(to: UInt8.self, capacity: w * h * 4)
        var alpha = [UInt8](repeating: 0, count: w * h)
        for i in 0..<(w * h) { alpha[i] = px[i * 4 + 3] }
        var frames: [CGImage] = []
        for f in 0..<info.frames {
            guard let fr = full.cropping(to: CGRect(x: f * info.w, y: 0, width: info.w, height: info.h)) else { return nil }
            frames.append(fr)
        }
        return Strip(info: info, frames: frames, alpha: alpha, stride: w)
    }
}

/// `VirtualPet --selftest`: muat semua sprite semua hewan, cek ukuran & isinya.
enum SelfTest {
    static func run() -> Int32 {
        guard let lib = SpriteLibrary.load() else {
            print("GAGAL: manifest.json tidak ketemu")
            return 1
        }
        var strips = 0, frames = 0, problems: [String] = []
        for sp in lib.manifest.species {
            for v in sp.variants {
                for id in sp.basic + sp.weird {
                    guard let s = lib.strip(species: sp, variant: v.id, anim: id) else {
                        problems.append("\(sp.id)/\(v.id)/\(id): tidak bisa dimuat")
                        continue
                    }
                    strips += 1
                    frames += s.frames.count
                    let empty = (0..<s.info.frames).filter { !s.hasPixels(frame: $0) }
                    if !empty.isEmpty { problems.append("\(sp.id)/\(v.id)/\(id): frame kosong \(empty)") }
                    if s.info.say == nil && sp.weird.contains(id) { problems.append("\(sp.id)/\(id): tidak ada kalimat balon") }
                }
                lib.clearCache()
            }
            lib.clearCache()
        }
        if lib.poopImage() == nil { problems.append("poop.png tidak bisa dimuat") }
        var items = 0
        for it in lib.manifest.items ?? [] {
            if lib.itemImage(it.id) == nil { problems.append("items/\(it.id).png tidak bisa dimuat") } else { items += 1 }
        }
        for sp in lib.manifest.species {
            guard let f = sp.food else { problems.append("\(sp.id): tidak ada makanan favorit"); continue }
            if lib.item(f) == nil || lib.item(f + "-sisa") == nil { problems.append("\(sp.id): item makanan \(f) tidak ada") }
            for id in ["feast", "play"] where sp.anims[id] == nil { problems.append("\(sp.id): animasi \(id) tidak ada") }
        }
        if lib.item("bola") == nil { problems.append("item bola tidak ada") }
        print("Item: \(items) (makanan, sisa, bola)")
        print("Sprite: \(lib.manifest.species.count) hewan, \(strips) animasi, \(frames) frame dari \(lib.root.path)")
        for p in problems { print("MASALAH: " + p) }
        return problems.isEmpty ? 0 : 1
    }
}
