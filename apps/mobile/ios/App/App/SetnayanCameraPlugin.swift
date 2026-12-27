import Foundation
import ImageCaptureCore
import ImageIO
import UIKit
import UniformTypeIdentifiers
import Capacitor

/**
 * 📷 THE PLUGGED-IN CAMERA (owner 28 Dec 2026, "start the plugged-in camera"; specs
 * 0012_papic/Camera_Bridge_USB_Any_Brand_Plan_2026-12-10.md, step I1).
 *
 * A camera on a USB-C cable hands each new photo to the page. Apple's ImageCaptureCore speaks PTP, the one language
 * nearly every SLR and mirrorless body shares, so there is no code per brand here. The photographer shoots with the
 * camera; the card keeps the original, and nothing is ever written to or deleted from it.
 *
 * The web calls (apps/web/lib/camera-cable.ts):
 *   start()               → { state, name }   look for a camera. Safe to call again: it re-sends what the page has not
 *                                             taken yet (a reload loses nothing).
 *   stop()                → {}
 *   read({ id, offset })  → { data, size }    one base64 slice (≤ `sliceBytes`) of a photo that is ready
 *   drop({ id })          → {}                the page has it; the copy in the app's cache is deleted
 *   report()              → { text }          what happened and when, for the real-camera test
 * and hears:
 *   camera { state, name }    none · opening · ready · wrong_mode · denied · lost
 *   photo  { id, stage, size?, takenAtMs }    coming (the camera has saved it) · ready · failed
 *
 * WHICH PHOTOS ARE NEW. Everything on the card when a camera is first plugged in is OLD and never leaves it. After a
 * pulled cable, what is on the card and was not there before is new — but only when the card is recognisably the same
 * one (it still holds a photo we know). Any other card starts over as old: a guest must never receive last week's job.
 *
 * RAW: a RAW with a JPEG beside it is skipped. A RAW alone sends its picture as iOS reads it.
 * SIZE: turned upright and brought to `maxEdge` here, so the page never opens a 45-megapixel picture.
 */
@objc(SetnayanCameraPlugin)
public class SetnayanCameraPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SetnayanCameraPlugin"
    public let jsName = "SetnayanCamera"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "drop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "report", returnType: CAPPluginReturnPromise)
    ]

    /// The longest side of a photo handed to the page. The largest print is 1800 px (lib/booth-frames/frames.ts), and a
    /// lying-down photo cut for a standing frame keeps 2/3 of its height: 3600 still fills it.
    static let maxEdge = 3600
    static let sliceBytes = 512 * 1024
    /// How long a RAW waits for the JPEG the camera writes beside it.
    static let rawWaits: TimeInterval = 4

    /// A file on the card on its way over. `camera` is whose card, so it can be given back after the cable goes.
    private struct Item { let id: String; let file: ICCameraFile; let camera: String; let tries: Int }
    private struct Photo { let id: String; let url: URL; let size: Int; let takenAtMs: Double }

    // Everything below is touched on the main queue only (ImageCaptureCore calls its delegates there).
    private var browser: ICDeviceBrowser?
    private var camera: ICCameraDevice?
    private var state = "none"
    private var ready = false
    /// What each camera's card held, by camera.
    private var known: [String: Set<String>] = [:]
    private var waiting: [Item] = []
    private var fetching = false
    /// The one the camera is sending right now.
    private var reading: Item?
    private var held: [String: Photo] = [:]
    private var heldOrder: [String] = []
    private var lines: [String] = []
    private let work = DispatchQueue(label: "com.setnayan.camera.photos", qos: .userInitiated)
    private lazy var folder: URL = {
        let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appendingPathComponent("SetnayanCamera", isDirectory: true)
        // A copy left by an earlier run belongs to no page any more; the card still has the photo.
        try? FileManager.default.removeItem(at: dir)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }()

    // MARK: The page's calls

    @objc func start(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.browser == nil {
                let b = ICDeviceBrowser()
                b.delegate = self
                self.browser = b
                self.note("looking for a camera")
                b.start()
            }
            call.resolve(["state": self.state, "name": self.camera?.name ?? ""])
            for id in self.heldOrder { if let p = self.held[id] { self.tell(p) } }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.note("stopped")
            if let c = self.camera, c.hasOpenSession { c.requestCloseSession() }
            self.browser?.stop()
            self.browser?.delegate = nil
            self.browser = nil
            self.letGo()
            self.say("none")
            call.resolve()
        }
    }

    @objc func read(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let offset = call.getInt("offset"), offset >= 0 else { return call.reject("bad_request") }
        DispatchQueue.main.async {
            guard let photo = self.held[id] else { return call.reject("gone") }
            self.work.async {
                do {
                    let file = try FileHandle(forReadingFrom: photo.url)
                    defer { try? file.close() }
                    try file.seek(toOffset: UInt64(offset))
                    let bytes = try file.read(upToCount: Self.sliceBytes) ?? Data()
                    call.resolve(["data": bytes.base64EncodedString(), "size": photo.size])
                } catch {
                    call.reject("unreadable")
                }
            }
        }
    }

    @objc func drop(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else { return call.reject("bad_request") }
        DispatchQueue.main.async {
            if let photo = self.held.removeValue(forKey: id) { try? FileManager.default.removeItem(at: photo.url) }
            self.heldOrder.removeAll { $0 == id }
            call.resolve()
        }
    }

    @objc func report(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(["text": self.lines.joined(separator: "\n")]) }
    }

    // MARK: Telling the page

    private func say(_ next: String) {
        state = next
        note("camera: \(next)")
        // A sleeping phone drops the cable's power and the photos with it.
        UIApplication.shared.isIdleTimerDisabled = next == "ready"
        notifyListeners("camera", data: ["state": next, "name": camera?.name ?? ""])
    }

    private func tell(_ p: Photo) {
        notifyListeners("photo", data: ["id": p.id, "stage": "ready", "size": p.size, "takenAtMs": p.takenAtMs])
    }

    private static let clock: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "HH:mm:ss.SSS"
        return f
    }()

    private func note(_ text: String) {
        lines.append("\(Self.clock.string(from: Date())) \(text)")
        if lines.count > 400 { lines.removeFirst(lines.count - 400) }
    }

    // MARK: Which photos are new

    private func cameraKey(_ c: ICDevice) -> String { "\(c.usbVendorID):\(c.usbProductID):\(c.name ?? "")" }

    private func fileKey(_ f: ICCameraItem) -> String {
        "\(f.name ?? "")|\(Int(f.creationDate?.timeIntervalSince1970 ?? 0))"
    }

    private func isPicture(_ f: ICCameraItem) -> Bool {
        if f.isRaw { return true }
        guard let uti = f.uti, let type = UTType(uti) else { return false }
        return type.conforms(to: .image)
    }

    private func stem(_ f: ICCameraItem) -> String { ((f.name ?? "") as NSString).deletingPathExtension.lowercased() }

    private func hasJpeg(for raw: ICCameraItem) -> Bool {
        guard let all = camera?.mediaFiles else { return false }
        return all.contains { !$0.isRaw && self.isPicture($0) && self.stem($0) == self.stem(raw) }
    }

    /// The card has been read through. First time: all of it is old. Same card again: what we do not know is new.
    private func cardRead(_ c: ICCameraDevice) {
        let files = c.mediaFiles ?? []
        let keys = Set(files.map(fileKey))
        let before = known[cameraKey(c)]
        let same = before.map { !$0.isDisjoint(with: keys) } ?? false
        note("card read: \(files.count) files, \(same ? "same card as before" : "first look at this card")")
        ready = true
        if same {
            take(files)
        } else {
            known[cameraKey(c)] = keys
        }
        say("ready")
    }

    private func take(_ items: [ICCameraItem]) {
        guard ready, let c = camera else { return }
        for item in items {
            guard let file = item as? ICCameraFile, isPicture(file) else { continue }
            guard known[cameraKey(c), default: []].insert(fileKey(file)).inserted else { continue }
            note("new: \(file.name ?? "?") \(file.fileSize) bytes\(file.isRaw ? " RAW" : "")")
            if file.isRaw {
                DispatchQueue.main.asyncAfter(deadline: .now() + Self.rawWaits) { [weak self] in
                    guard let self else { return }
                    guard self.camera === c else {
                        // The cable went during the wait: the same card brings it again.
                        self.known[self.cameraKey(c)]?.remove(self.fileKey(file))
                        return
                    }
                    if self.hasJpeg(for: file) { self.note("skipped RAW: \(file.name ?? "?")") } else { self.line(file) }
                }
            } else {
                line(file)
            }
        }
    }

    private func line(_ file: ICCameraFile) {
        let id = UUID().uuidString
        waiting.append(Item(id: id, file: file, camera: camera.map(cameraKey) ?? "", tries: 0))
        // Said now, before the bytes come over: the page fixes the shot's number at this moment.
        notifyListeners("photo", data: ["id": id, "stage": "coming", "takenAtMs": Date().timeIntervalSince1970 * 1000])
        fetchNext()
    }

    // MARK: Bringing a photo over, one at a time

    private func fetchNext() {
        guard !fetching, !waiting.isEmpty else { return }
        fetching = true
        let next = waiting.removeFirst()
        reading = next
        let startedAt = Date()
        next.file.requestReadData(atOffset: 0, length: next.file.fileSize) { [weak self] data, error in
            DispatchQueue.main.async {
                // The cable went and this one was already given back to the card.
                guard let self, self.reading?.id == next.id else { return }
                self.reading = nil
                guard let data, !data.isEmpty, error == nil else {
                    return self.missed(next, "read: \(error?.localizedDescription ?? "nothing came")")
                }
                self.keep(next, data, startedAt)
            }
        }
    }

    private func keep(_ next: Item, _ data: Data, _ startedAt: Date) {
        work.async { [weak self] in
            guard let self else { return }
            let url = self.folder.appendingPathComponent("\(next.id).jpg")
            let size = Self.upright(data, to: url)
            DispatchQueue.main.async {
                guard let size else { return self.missed(next, "this file is not a picture iOS can open", again: false) }
                let ms = Int(Date().timeIntervalSince(startedAt) * 1000)
                self.note("ready: \(next.file.name ?? "?") in \(ms) ms, \(size) bytes")
                let photo = Photo(id: next.id, url: url, size: size, takenAtMs: startedAt.timeIntervalSince1970 * 1000)
                self.held[next.id] = photo
                self.heldOrder.append(next.id)
                self.tell(photo)
                self.fetching = false
                self.fetchNext()
            }
        }
    }

    private func missed(_ item: Item, _ why: String, again: Bool = true) {
        note("missed: \(item.file.name ?? "?") — \(why)")
        fetching = false
        if again && item.tries < 2 && ready {
            // The camera may still be writing it.
            waiting.insert(Item(id: item.id, file: item.file, camera: item.camera, tries: item.tries + 1), at: 0)
            DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in self?.fetchNext() }
            return
        }
        fail(item)
        fetchNext()
    }

    private func fail(_ item: Item) {
        // Forgotten on purpose, so the same card brings it again after the cable is back.
        known[item.camera]?.remove(fileKey(item.file))
        notifyListeners("photo", data: ["id": item.id, "stage": "failed", "takenAtMs": 0])
    }

    /// Upright, at most `maxEdge`, JPEG. Returns the size written, or nil when it is not a picture.
    static func upright(_ data: Data, to url: URL) -> Int? {
        guard let source = CGImageSourceCreateWithData(data as CFData, [kCGImageSourceShouldCache: false] as CFDictionary) else { return nil }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceShouldCacheImmediately: true,
            kCGImageSourceThumbnailMaxPixelSize: maxEdge
        ]
        guard let picture = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary),
              let out = CGImageDestinationCreateWithURL(url as CFURL, UTType.jpeg.identifier as CFString, 1, nil)
        else { return nil }
        // Only the picture: no camera serial number, no owner name, no place.
        CGImageDestinationAddImage(out, picture, [kCGImageDestinationLossyCompressionQuality: 0.92] as CFDictionary)
        guard CGImageDestinationFinalize(out) else { return nil }
        return (try? url.resourceValues(forKeys: [.fileSizeKey]))?.fileSize
    }

    private func letGo() {
        ready = false
        if let item = reading {
            reading = nil
            fetching = false
            fail(item)
        }
        let left = waiting
        waiting = []
        left.forEach(fail)
        camera?.delegate = nil
        camera = nil
    }

    private func open(_ c: ICCameraDevice) {
        camera = c
        c.delegate = self
        // A card reader, or a camera set to behave like one: it never says when a new photo is saved.
        if c.transportType == ICDeviceTransport.transportTypeMassStorage.rawValue || c.transportType == ICDeviceTransport.transportTypeExFAT.rawValue {
            return say("wrong_mode")
        }
        say("opening")
        browser?.requestContentsAuthorization { [weak self] status in
            DispatchQueue.main.async {
                guard let self, self.camera === c else { return }
                guard status == .authorized else { return self.say("denied") }
                c.requestOpenSession()
            }
        }
    }
}

extension SetnayanCameraPlugin: ICDeviceBrowserDelegate {
    public func deviceBrowser(_ browser: ICDeviceBrowser, didAdd device: ICDevice, moreComing: Bool) {
        note("found: \(device.name ?? "?") over \(device.transportType ?? "?")")
        guard camera == nil, let c = device as? ICCameraDevice else { return }
        open(c)
    }

    public func deviceBrowser(_ browser: ICDeviceBrowser, didRemove device: ICDevice, moreGoing: Bool) {
        note("removed: \(device.name ?? "?")")
        guard device === camera else { return }
        notifyListeners("camera", data: ["state": "lost", "name": device.name ?? ""])
        letGo()
        state = "lost"
        UIApplication.shared.isIdleTimerDisabled = false
        // Another camera may already be on the cable.
        if let other = browser.devices?.compactMap({ $0 as? ICCameraDevice }).first(where: { $0 !== device }) { open(other) }
    }
}

extension SetnayanCameraPlugin: ICCameraDeviceDelegate {
    public func device(_ device: ICDevice, didOpenSessionWithError error: Error?) {
        if let error {
            note("session refused: \(error.localizedDescription)")
            if device === camera { say("wrong_mode") }
        } else {
            note("session open")
        }
    }

    public func device(_ device: ICDevice, didCloseSessionWithError error: Error?) {
        note("session closed\(error.map { ": \($0.localizedDescription)" } ?? "")")
    }

    public func didRemove(_ device: ICDevice) {}

    public func device(_ device: ICDevice, didEncounterError error: Error?) {
        note("camera error: \(error?.localizedDescription ?? "?")")
    }

    public func deviceDidBecomeReady(withCompleteContentCatalog device: ICCameraDevice) {
        guard device === camera else { return }
        cardRead(device)
    }

    public func cameraDevice(_ camera: ICCameraDevice, didAdd items: [ICCameraItem]) {
        guard camera === self.camera else { return }
        take(items)
    }

    public func cameraDevice(_ camera: ICCameraDevice, didReceivePTPEvent eventData: Data) {
        // For the real-camera test: a body that sends events but no photo needs its own handling.
        note("event \(eventData.prefix(16).map { String(format: "%02x", $0) }.joined())")
    }

    public func cameraDevice(_ camera: ICCameraDevice, didRemove items: [ICCameraItem]) {}
    public func cameraDevice(_ camera: ICCameraDevice, didRenameItems items: [ICCameraItem]) {}
    public func cameraDevice(_ camera: ICCameraDevice, didReceiveThumbnail thumbnail: CGImage?, for item: ICCameraItem, error: Error?) {}
    public func cameraDevice(_ camera: ICCameraDevice, didReceiveMetadata metadata: [AnyHashable: Any]?, for item: ICCameraItem, error: Error?) {}
    public func cameraDeviceDidChangeCapability(_ camera: ICCameraDevice) {}
    public func cameraDeviceDidRemoveAccessRestriction(_ device: ICDevice) {}
    public func cameraDeviceDidEnableAccessRestriction(_ device: ICDevice) {}
}
