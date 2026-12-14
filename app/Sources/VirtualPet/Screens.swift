import AppKit
import CoreGraphics

extension NSScreen {
    /// ID layar yang tetap sama walau objek NSScreen dibuat ulang (resolusi/Dock berubah, monitor dicolok ulang).
    var displayID: CGDirectDisplayID {
        (deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber)?.uint32Value ?? 0
    }

    /// Layar tempat kursor berada (untuk memanggil pet ke layar yang sedang kamu pakai).
    static var underCursor: NSScreen? {
        let m = NSEvent.mouseLocation
        return screens.first { NSMouseInRect(m, $0.frame, false) } ?? main ?? screens.first
    }
}

/// Mendeteksi layar yang sedang dipakai aplikasi lain dalam mode layar penuh (fullscreen),
/// misalnya video, presentasi, atau game. Hanya membaca posisi jendela, bukan isinya.
enum FullscreenDetector {
    /// Tanda yang dipakai (dites 10 Desember 2026 di MacBook ber-notch):
    /// - ada jendela aplikasi lain yang selebar layar, menyentuh dasar layar, dan atasnya sampai
    ///   bawah menu bar / notch (di layar ber-notch ukurannya sama dengan jendela yang di-maximize), dan
    /// - jendela Dock tidak ada di layar itu (di Space fullscreen Dock tidak tampil; di desktop biasa
    ///   jendela Dock selalu ada walau Dock disembunyikan otomatis). Ini yang membedakan fullscreen
    ///   dari jendela yang di-maximize dengan Dock tersembunyi.
    static func screens() -> Set<CGDirectDisplayID> {
        guard let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]],
              let primary = NSScreen.screens.first
        else { return [] }
        let h0 = primary.frame.height
        let me = ProcessInfo.processInfo.processIdentifier
        let dockLevel = Int(CGWindowLevelForKey(.dockWindow))
        var docks: [CGRect] = []
        var wins: [CGRect] = []
        for d in list {
            guard let bd = d[kCGWindowBounds as String] as? NSDictionary,
                  let b = CGRect(dictionaryRepresentation: bd as CFDictionary) else { continue }
            let r = CGRect(x: b.minX, y: h0 - b.maxY, width: b.width, height: b.height)   // koordinat AppKit
            let layer = d[kCGWindowLayer as String] as? Int ?? -1
            let owner = d[kCGWindowOwnerName as String] as? String ?? ""
            if layer == dockLevel && owner == "Dock" {
                docks.append(r)
            } else if layer == 0,
                      (d[kCGWindowOwnerPID as String] as? Int32) != me,
                      ((d[kCGWindowAlpha as String] as? Double) ?? 1) > 0.05 {
                wins.append(r)
            }
        }
        var out = Set<CGDirectDisplayID>()
        for s in NSScreen.screens {
            let f = s.frame
            if docks.contains(where: { $0.intersects(f) }) { continue }
            let topNeeded = f.maxY - max(s.safeAreaInsets.top, 0) - 1
            let covered = wins.contains { r in
                abs(r.minX - f.minX) <= 1 && abs(r.maxX - f.maxX) <= 1 && r.minY <= f.minY + 1 && r.maxY >= topNeeded
            }
            if covered { out.insert(s.displayID) }
        }
        return out
    }
}
