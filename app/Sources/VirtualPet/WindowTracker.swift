import AppKit
import CoreGraphics

/// Posisi jendela aplikasi lain, supaya pet bisa mendarat & jalan di atasnya.
/// Yang dibaca hanya koordinat jendela (CGWindowListCopyWindowInfo), bukan isi layar,
/// jadi tidak butuh izin Screen Recording.
final class WindowTracker {
    struct Win {
        let id: CGWindowID
        let rect: CGRect   // koordinat AppKit (y ke atas)
    }

    static let shared = WindowTracker()

    /// Urut dari paling depan ke paling belakang.
    private(set) var windows: [Win] = []
    private var stamp: Double = -1
    private let myPid = ProcessInfo.processInfo.processIdentifier

    /// Baca ulang daftar jendela, paling sering 30× per detik (dipakai bersama semua pet).
    func refresh(now: Double, maxAge: Double = 1.0 / 30) {
        guard now - stamp >= maxAge else { return }
        stamp = now
        guard let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]],
              let primary = NSScreen.screens.first
        else { windows = []; return }
        let h0 = primary.frame.height
        windows = list.compactMap { d -> Win? in
            guard (d[kCGWindowLayer as String] as? Int) == 0,
                  (d[kCGWindowOwnerPID as String] as? Int32) != myPid,
                  ((d[kCGWindowAlpha as String] as? Double) ?? 1) > 0.05,
                  let num = d[kCGWindowNumber as String] as? Int,
                  let bd = d[kCGWindowBounds as String] as? NSDictionary,
                  let b = CGRect(dictionaryRepresentation: bd as CFDictionary),
                  b.width >= 80, b.height >= 40
            else { return nil }
            return Win(id: CGWindowID(num), rect: CGRect(x: b.minX, y: h0 - b.maxY, width: b.width, height: b.height))
        }
    }

    func rect(of id: CGWindowID) -> CGRect? {
        windows.first { $0.id == id }?.rect
    }

    /// Apakah titik p tertutup jendela lain yang ada di depan jendela `id`.
    func isCovered(_ p: CGPoint, inFrontOf id: CGWindowID) -> Bool {
        for w in windows {
            if w.id == id { return false }
            if w.rect.contains(p) { return true }
        }
        return false
    }

    /// Pijakan tertinggi di bawah (x, y): sisi atas jendela yang tidak tertutup jendela lain.
    /// `margin` = seberapa jauh dari ujung jendela kaki pet masih dianggap menapak.
    /// `excluding` = jendela yang diabaikan (misal jendela yang baru saja ditinggal loncat turun).
    func surface(below y: CGFloat, x: CGFloat, margin: CGFloat, ceiling: CGFloat, excluding: CGWindowID? = nil) -> (y: CGFloat, id: CGWindowID)? {
        var best: (y: CGFloat, id: CGWindowID)?
        for w in windows where w.id != excluding {
            let top = w.rect.maxY
            guard top <= y + 0.5, top <= ceiling, top > (best?.y ?? -.infinity),
                  x >= w.rect.minX + margin, x <= w.rect.maxX - margin,
                  !isCovered(CGPoint(x: x, y: top + 2), inFrontOf: w.id)
            else { continue }
            best = (top, w.id)
        }
        return best
    }
}
