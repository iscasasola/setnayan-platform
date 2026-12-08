import Foundation
import UIKit
import Capacitor

/**
 * 📤 PAPIC SENDS IN THE BACKGROUND (app 1.1, build 12 — PLAN § 2.3 / § 9.1c, owner 8 Dec 2026).
 *
 * Before 1.1 a Papic shot still on its way up stopped the moment the person left the app: every byte left the phone
 * from the page (apps/web/lib/papic-upload/transport.ts), and iOS suspends the page in the background. Now the page
 * hands each shot PHASE (its PUTs plus a "landed" ping) to this plugin, and iOS's own uploader finishes it:
 *
 *   Level 1 · `beginBackgroundTask` when the app goes to the background while the page says it is busy, so the
 *             page's current hand-off (the stage call, the bytes crossing the bridge) can finish — up to iOS's
 *             ~30 s. ⚠ Whether WebKit keeps the page's JavaScript running in that time is what the Simulator check
 *             in the PR body measured; this level never sends a byte itself.
 *   Level 2 · a background `URLSession` (`URLSessionConfiguration.background`). The page writes a phase's bytes into
 *             this app's own files IN CHUNKS (`append`, ≤ `maxChunkBytes` each — a 12.5 MB clip is never one base64
 *             string), then `start` hands the files to iOS, which PUTs them to the presigned R2 URLs the page's
 *             `stage` call was given, even with the app suspended or relaunched. When every PUT of the phase is in,
 *             the `landed` POST (`{ client_capture_id, phase, token }`, no cookie) runs on the same session, and the
 *             server records the shot (apps/web/app/api/papic/landed/route.ts).
 *   Results · every finished phase is kept in a small ledger file until the page reads it on its next open
 *             (`results`, then `forget`) — the page then marks those pieces sent instead of sending them again.
 *   Wi-Fi   · the `full` phase (the original) keeps the web's rule (`fullAllowed`): it runs on a second session with
 *             `allowsCellularAccess = false`.
 *
 * The web calls (apps/web/lib/papic-upload/native-send.ts):
 *
 *   begin({ key, clientCaptureId, phase, landUrl, landToken, wifiOnly, uploads: [{ tier, url, contentType, size }] })
 *       → {}           opens a phase job (a stale job with the same key is replaced).
 *   append({ key, tier, offset, data })      → { written }   one base64 chunk, written at `offset`.
 *   start({ key })                           → { state: "sending" }   every file must be its full size.
 *   wait({ key })     → { state: "none" } · { state: "sent", landed } · { state: "failed", status?, tier? }
 *                       held (not answered) while the phase is still sending.
 *   results()         → { jobs: [{ key, clientCaptureId, phase, state, landed?, status?, tier? }] } finished phases.
 *   forget({ keys })  → {}   the page has applied those results.
 *   holdOpen({ busy }) → {}  Level 1: the page has sends in progress (true) or none (false).
 *
 * 🔒 Only a build that carries this file announces `SetnayanBackgroundSend/1` (capacitor.config.ts); the web hands
 * nothing over without that token. The landing token is a one-time secret: it is written only into the phase's own
 * `landed.json` (deleted when the ping ends) and the ledger, and never logged.
 *
 * Limits, said plainly: iOS decides when background uploads run; a person who swipes the app away cancels them (those
 * shots send on the next open); a shot the page has not prepared yet (the face pass runs in the page) waits for the app.
 *
 * Registered as an in-app plugin by SetnayanBridgeViewController.capacitorDidLoad; AppDelegate hands iOS's background
 * session events to `PapicBackgroundSender.shared`.
 */
@objc(SetnayanBackgroundSendPlugin)
public class SetnayanBackgroundSendPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SetnayanBackgroundSendPlugin"
    public let jsName = "SetnayanBackgroundSend"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "begin", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "append", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "wait", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "results", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "forget", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "holdOpen", returnType: CAPPluginReturnPromise)
    ]

    private let sender = PapicBackgroundSender.shared

    /// Level 1 — the page said it has sends in progress.
    private var pageBusy = false
    private var backgroundTask: UIBackgroundTaskIdentifier = .invalid

    override public func load() {
        sender.reconnect()
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(didEnterBackground), name: UIApplication.didEnterBackgroundNotification, object: nil)
        center.addObserver(self, selector: #selector(willEnterForeground), name: UIApplication.willEnterForegroundNotification, object: nil)
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
    }

    // MARK: Level 1

    @objc private func didEnterBackground() {
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            if self.pageBusy || self.sender.hasJobsBeingWritten() { self.holdBackgroundTime() }
        }
    }

    @objc private func willEnterForeground() {
        DispatchQueue.main.async { [weak self] in self?.releaseBackgroundTime() }
    }

    private func holdBackgroundTime() {
        guard backgroundTask == .invalid else { return }
        backgroundTask = UIApplication.shared.beginBackgroundTask(withName: "papic-send") { [weak self] in
            self?.releaseBackgroundTime()
        }
    }

    private func releaseBackgroundTime() {
        guard backgroundTask != .invalid else { return }
        UIApplication.shared.endBackgroundTask(backgroundTask)
        backgroundTask = .invalid
    }

    @objc func holdOpen(_ call: CAPPluginCall) {
        let busy = call.getBool("busy") ?? false
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.pageBusy = busy
            if !busy && UIApplication.shared.applicationState == .background { self.releaseBackgroundTime() }
            call.resolve()
        }
    }

    // MARK: Level 2

    @objc func begin(_ call: CAPPluginCall) {
        guard let key = call.getString("key"), PapicBackgroundSender.isSafeKey(key),
              let clientCaptureId = call.getString("clientCaptureId"),
              let phase = call.getString("phase"), PapicBackgroundSender.phases.contains(phase),
              let landUrl = call.getString("landUrl"), URL(string: landUrl)?.scheme == "https" || PapicBackgroundSender.allowsPlainHttp(landUrl),
              let landToken = call.getString("landToken"), !landToken.isEmpty,
              let rawUploads = call.getArray("uploads") as? [JSObject], !rawUploads.isEmpty, rawUploads.count <= 3
        else { return call.reject("bad_request") }
        var uploads: [PapicBackgroundSender.Upload] = []
        for raw in rawUploads {
            guard let tier = raw["tier"] as? String, PapicBackgroundSender.isSafeKey(tier),
                  let url = raw["url"] as? String, URL(string: url) != nil,
                  let contentType = raw["contentType"] as? String, !contentType.isEmpty,
                  let size = (raw["size"] as? NSNumber)?.int64Value, size > 0,
                  !uploads.contains(where: { $0.tier == tier })
            else { return call.reject("bad_request") }
            uploads.append(.init(tier: tier, url: url, contentType: contentType, size: size))
        }
        sender.begin(
            key: key, clientCaptureId: clientCaptureId, phase: phase, landUrl: landUrl, landToken: landToken,
            wifiOnly: call.getBool("wifiOnly") ?? (phase == "full"), uploads: uploads
        ) { error in
            if let error { call.reject(error) } else { call.resolve() }
        }
    }

    @objc func append(_ call: CAPPluginCall) {
        guard let key = call.getString("key"), let tier = call.getString("tier"),
              let offset = call.getDouble("offset").map({ Int64($0) }),
              let data64 = call.getString("data")
        else { return call.reject("bad_request") }
        // 🧱 A chunk, never a clip: the web slices at CHUNK_BYTES; anything larger than this is refused.
        guard data64.utf8.count <= PapicBackgroundSender.maxChunkBase64Length,
              let data = Data(base64Encoded: data64), !data.isEmpty
        else { return call.reject("chunk_too_large") }
        sender.append(key: key, tier: tier, offset: offset, data: data) { result in
            switch result {
            case .success(let written): call.resolve(["written": NSNumber(value: written)])
            case .failure(let error): call.reject(error.message)
            }
        }
    }

    @objc func start(_ call: CAPPluginCall) {
        guard let key = call.getString("key") else { return call.reject("bad_request") }
        sender.start(key: key) { error in
            if let error { call.reject(error) } else { call.resolve(["state": "sending"]) }
        }
    }

    @objc func wait(_ call: CAPPluginCall) {
        guard let key = call.getString("key") else { return call.reject("bad_request") }
        sender.wait(key: key) { answer in call.resolve(answer) }
    }

    @objc func results(_ call: CAPPluginCall) {
        sender.results { jobs in call.resolve(["jobs": jobs]) }
    }

    @objc func forget(_ call: CAPPluginCall) {
        let keys = (call.getArray("keys") as? [String]) ?? []
        sender.forget(keys: keys) { call.resolve() }
    }
}

/// Lets `Result` carry a plain reason the page reads.
struct PapicSendError: Error { let message: String }

/**
 * The process-wide half: owns the two background sessions, the job ledger and the files. It lives without the page
 * and without the plugin — iOS may relaunch the app in the background (no scene, no web view) to deliver a session's
 * events, and `AppDelegate.application(_:handleEventsForBackgroundURLSession:completionHandler:)` reaches it here.
 * Every ledger change runs on one serial queue, which is also the sessions' delegate queue.
 */
final class PapicBackgroundSender: NSObject, URLSessionDataDelegate {
    static let shared = PapicBackgroundSender()

    static let sessionId = "com.setnayan.app.papic-send"
    /// The `full` phase (originals): never over cellular, the web's `fullAllowed` rule.
    static let wifiSessionId = "com.setnayan.app.papic-send.wifi"
    static let phases: Set<String> = ["record", "display", "full"]
    /// One chunk's bytes. The web sends 512 KiB (native-send.ts `CHUNK_BYTES`); this is the ceiling it may never pass.
    static let maxChunkBytes = 1 << 20
    static let maxChunkBase64Length = ((maxChunkBytes + 2) / 3) * 4
    /// A finished phase the page never came back for is forgotten after a week (the web's own SHOT_TTL_MS).
    static let keepFinishedFor: TimeInterval = 7 * 24 * 60 * 60
    /// A phase whose bytes never finished crossing the bridge (the page died mid-copy) is cleared after a day.
    static let keepUnstartedFor: TimeInterval = 24 * 60 * 60

    struct Upload: Codable {
        let tier: String
        let url: String
        let contentType: String
        let size: Int64
        var done = false
        var ok = false
        var status: Int?
    }

    struct Job: Codable {
        let key: String
        let clientCaptureId: String
        let phase: String
        let landUrl: String
        var landToken: String
        let wifiOnly: Bool
        var uploads: [Upload]
        /// writing → sending → landing → sent | failed
        var state: String
        var landed: String?
        /// The ping went to the background session (true) or was a plain request in flight (false).
        var pingQueued: Bool?
        var failStatus: Int?
        var failTier: String?
        let createdAt: TimeInterval
        var finishedAt: TimeInterval?
    }

    private let queue = DispatchQueue(label: "com.setnayan.app.papic-send.ledger")
    private lazy var delegateQueue: OperationQueue = {
        let q = OperationQueue()
        q.maxConcurrentOperationCount = 1
        q.underlyingQueue = queue
        return q
    }()
    private var jobs: [String: Job] = [:]
    private var loaded = false
    private var waiters: [String: [(JSObject) -> Void]] = [:]
    private var landedBodies: [String: Data] = [:]
    private var sessions: [String: URLSession] = [:]
    private var eventHandlers: [String: () -> Void] = [:]

    static func isSafeKey(_ s: String) -> Bool {
        !s.isEmpty && s.count <= 128 && s.unicodeScalars.allSatisfy {
            CharacterSet.alphanumerics.contains($0) || $0 == "-" || $0 == "_" || $0 == ":" || $0 == "."
        }
    }

    /// Plain http only for a local dev server (`CAP_SERVER_URL=http://localhost:3000`), never on the internet.
    static func allowsPlainHttp(_ s: String) -> Bool {
        guard let url = URL(string: s), url.scheme == "http", let host = url.host else { return false }
        return host == "localhost" || host == "127.0.0.1"
    }

    // MARK: Files

    private lazy var root: URL = {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        let dir = base.appendingPathComponent("SetnayanBackgroundSend", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        var mutable = dir
        try? mutable.setResourceValues(values)
        return dir
    }()

    private var ledgerURL: URL { root.appendingPathComponent("ledger.json") }

    private func jobDir(_ key: String) -> URL {
        root.appendingPathComponent("jobs", isDirectory: true)
            .appendingPathComponent(key.replacingOccurrences(of: ":", with: "_"), isDirectory: true)
    }

    private func pieceURL(_ key: String, _ tier: String) -> URL {
        jobDir(key).appendingPathComponent("\(tier).bin")
    }

    private func loadIfNeeded() {
        guard !loaded else { return }
        loaded = true
        if let data = try? Data(contentsOf: ledgerURL),
           let list = try? JSONDecoder().decode([Job].self, from: data) {
            for job in list { jobs[job.key] = job }
        }
        prune()
        // A plain ping that was in flight when the app ended is sent again (the token is kept until the phase ends).
        for (key, job) in jobs where job.state == "landing" && job.pingQueued == false {
            land(key)
        }
    }

    private func save() {
        guard let data = try? JSONEncoder().encode(Array(jobs.values)) else { return }
        try? data.write(to: ledgerURL, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    private func prune() {
        let now = Date().timeIntervalSince1970
        for (key, job) in jobs {
            let finished = job.state == "sent" || job.state == "failed"
            if finished, let at = job.finishedAt, now - at > Self.keepFinishedFor {
                drop(key)
            } else if job.state == "writing", now - job.createdAt > Self.keepUnstartedFor {
                drop(key)
            }
        }
        save()
    }

    private func drop(_ key: String) {
        jobs[key] = nil
        try? FileManager.default.removeItem(at: jobDir(key))
    }

    // MARK: Sessions

    /// Re-creates both background sessions so iOS can deliver events for uploads started in an earlier launch.
    func reconnect() {
        queue.async { [self] in
            loadIfNeeded()
            _ = session(Self.sessionId)
            _ = session(Self.wifiSessionId)
        }
    }

    /// AppDelegate: iOS woke the app for a session's events; `completion` runs once they are all delivered.
    func handleEvents(identifier: String, completion: @escaping () -> Void) {
        queue.async { [self] in
            guard identifier == Self.sessionId || identifier == Self.wifiSessionId else {
                DispatchQueue.main.async(execute: completion)
                return
            }
            loadIfNeeded()
            eventHandlers[identifier] = completion
            _ = session(identifier)
        }
    }

    private func session(_ identifier: String) -> URLSession {
        if let s = sessions[identifier] { return s }
        let config = URLSessionConfiguration.background(withIdentifier: identifier)
        config.sessionSendsLaunchEvents = true
        config.isDiscretionary = false
        config.allowsCellularAccess = identifier != Self.wifiSessionId
        config.httpCookieAcceptPolicy = .never
        config.httpShouldSetCookies = false
        let s = URLSession(configuration: config, delegate: self, delegateQueue: delegateQueue)
        sessions[identifier] = s
        return s
    }

    // MARK: Jobs (called from the plugin)

    func hasJobsBeingWritten() -> Bool {
        queue.sync { jobs.values.contains { $0.state == "writing" } }
    }

    func begin(key: String, clientCaptureId: String, phase: String, landUrl: String, landToken: String,
               wifiOnly: Bool, uploads: [Upload], done: @escaping (String?) -> Void) {
        queue.async { [self] in
            loadIfNeeded()
            if let existing = jobs[key], existing.state == "sending" || existing.state == "landing" {
                return done("already_sending")
            }
            drop(key)
            do {
                try FileManager.default.createDirectory(at: jobDir(key), withIntermediateDirectories: true)
                for u in uploads {
                    guard FileManager.default.createFile(atPath: pieceURL(key, u.tier).path, contents: nil) else {
                        throw PapicSendError(message: "no_space")
                    }
                }
            } catch {
                drop(key)
                save()
                return done("no_space")
            }
            jobs[key] = Job(
                key: key, clientCaptureId: clientCaptureId, phase: phase, landUrl: landUrl, landToken: landToken,
                wifiOnly: wifiOnly, uploads: uploads, state: "writing", landed: nil, pingQueued: nil, failStatus: nil, failTier: nil,
                createdAt: Date().timeIntervalSince1970, finishedAt: nil
            )
            save()
            done(nil)
        }
    }

    func append(key: String, tier: String, offset: Int64, data: Data, done: @escaping (Result<Int64, PapicSendError>) -> Void) {
        queue.async { [self] in
            guard let job = jobs[key], job.state == "writing",
                  let upload = job.uploads.first(where: { $0.tier == tier })
            else { return done(.failure(.init(message: "unknown_job"))) }
            let url = pieceURL(key, tier)
            do {
                let handle = try FileHandle(forWritingTo: url)
                defer { try? handle.close() }
                let end = try handle.seekToEnd()
                // Chunks arrive in order; a replayed chunk (same offset) or a gap is refused, never guessed at.
                guard Int64(end) == offset else { return done(.failure(.init(message: "offset"))) }
                guard offset + Int64(data.count) <= upload.size else { return done(.failure(.init(message: "too_long"))) }
                try handle.write(contentsOf: data)
                done(.success(offset + Int64(data.count)))
            } catch {
                done(.failure(.init(message: "no_space")))
            }
        }
    }

    func start(key: String, done: @escaping (String?) -> Void) {
        queue.async { [self] in
            guard var job = jobs[key], job.state == "writing" else { return done("unknown_job") }
            for u in job.uploads {
                let size = (try? FileManager.default.attributesOfItem(atPath: pieceURL(key, u.tier).path)[.size] as? NSNumber)?.int64Value
                guard size == u.size else { return done("incomplete") }
            }
            let s = session(job.wifiOnly ? Self.wifiSessionId : Self.sessionId)
            for u in job.uploads {
                guard let url = URL(string: u.url) else { return done("bad_request") }
                var req = URLRequest(url: url)
                req.httpMethod = "PUT"
                // Content-Type and Content-Length are signed into the URL; the length comes from the file itself.
                req.setValue(u.contentType, forHTTPHeaderField: "Content-Type")
                let task = s.uploadTask(with: req, fromFile: pieceURL(key, u.tier))
                task.taskDescription = "\(key)|\(u.tier)"
                task.resume()
            }
            job.state = "sending"
            jobs[key] = job
            save()
            done(nil)
        }
    }

    func wait(key: String, answer: @escaping (JSObject) -> Void) {
        queue.async { [self] in
            loadIfNeeded()
            guard let job = jobs[key], job.state != "writing" else { return answer(["state": "none"]) }
            if job.state == "sent" || job.state == "failed" { return answer(Self.outcome(job)) }
            waiters[key, default: []].append(answer)
        }
    }

    func results(answer: @escaping ([JSObject]) -> Void) {
        queue.async { [self] in
            loadIfNeeded()
            answer(jobs.values.filter { $0.state == "sent" || $0.state == "failed" }.map(Self.outcome))
        }
    }

    func forget(keys: [String], done: @escaping () -> Void) {
        queue.async { [self] in
            for key in keys {
                if let job = jobs[key], job.state == "sent" || job.state == "failed" { drop(key) }
            }
            save()
            done()
        }
    }

    private static func outcome(_ job: Job) -> JSObject {
        var o: JSObject = [
            "key": job.key,
            "clientCaptureId": job.clientCaptureId,
            "phase": job.phase,
            "state": job.state
        ]
        if let landed = job.landed { o["landed"] = landed }
        if let status = job.failStatus { o["status"] = status }
        if let tier = job.failTier { o["tier"] = tier }
        return o
    }

    private func finish(_ key: String) {
        guard var job = jobs[key] else { return }
        job.finishedAt = Date().timeIntervalSince1970
        // The bytes and the one-time token are not needed once the phase has ended.
        job.landToken = ""
        jobs[key] = job
        try? FileManager.default.removeItem(at: jobDir(key))
        save()
        let answer = Self.outcome(job)
        for w in waiters.removeValue(forKey: key) ?? [] { w(answer) }
    }

    /// The ping's own session: a plain request, no cookies, a short timeout.
    private lazy var pingSession: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 20
        config.httpCookieAcceptPolicy = .never
        config.httpShouldSetCookies = false
        return URLSession(configuration: config)
    }()

    /// Every PUT of the phase is in storage: tell the server (`{ client_capture_id, phase, token }`, no cookie).
    ///
    /// ⏱ The ping goes AT ONCE, as a plain request kept alive by a short `beginBackgroundTask`. Handed to the
    /// background session instead, it would be "discretionary" to iOS whenever the app is in the background — the
    /// Simulator ran such a ping 60–70 s after its PUT (PR body). Only when the plain request gets no answer does the
    /// ping go to the background session, which iOS delivers in its own time; the server's sweep records the phase
    /// meanwhile, and the page's own record on the next open is the last fallback.
    private func land(_ key: String) {
        guard var job = jobs[key], let url = URL(string: job.landUrl),
              let data = try? JSONSerialization.data(withJSONObject: [
                  "client_capture_id": job.clientCaptureId, "phase": job.phase, "token": job.landToken
              ])
        else { return landed(key, word: "unreachable") }
        job.state = "landing"
        job.pingQueued = false
        jobs[key] = job
        save()

        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = data
        // `beginBackgroundTask` / `endBackgroundTask` are safe off the main thread; `hold` is only touched on `queue`.
        var hold: UIBackgroundTaskIdentifier = .invalid
        let release = {
            guard hold != .invalid else { return }
            UIApplication.shared.endBackgroundTask(hold)
            hold = .invalid
        }
        hold = UIApplication.shared.beginBackgroundTask(withName: "papic-landed") { [queue] in queue.async(execute: release) }
        pingSession.dataTask(with: req) { [self] body, response, error in
            queue.async { [self] in
                defer { release() }
                let status = (response as? HTTPURLResponse)?.statusCode
                if error == nil, let status, status < 500 {
                    landed(key, word: Self.landedWord(status: status, body: body))
                } else {
                    landLater(key, data: data)
                }
            }
        }.resume()
    }

    /// The ping could not be sent now: the background session delivers it whenever iOS allows.
    private func landLater(_ key: String, data: Data) {
        guard var job = jobs[key], let url = URL(string: job.landUrl) else { return }
        let file = jobDir(key).appendingPathComponent("landed.json")
        guard (try? data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])) != nil
        else { return landed(key, word: "unreachable") }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let task = session(job.wifiOnly ? Self.wifiSessionId : Self.sessionId).uploadTask(with: req, fromFile: file)
        task.taskDescription = "\(key)|landed"
        task.resume()
        job.pingQueued = true
        jobs[key] = job
        save()
    }

    private func landed(_ key: String, word: String) {
        guard var job = jobs[key] else { return }
        job.state = "sent"
        job.landed = word
        jobs[key] = job
        finish(key)
    }

    // MARK: URLSession delegate (runs on `queue`)

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        guard dataTask.taskDescription?.hasSuffix("|landed") == true else { return }
        let id = "\(session.configuration.identifier ?? ""):\(dataTask.taskIdentifier)"
        if (landedBodies[id]?.count ?? 0) < 4096 { landedBodies[id, default: Data()].append(data) }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        loadIfNeeded()
        guard let desc = task.taskDescription, let bar = desc.lastIndex(of: "|") else { return }
        let key = String(desc[..<bar])
        let what = String(desc[desc.index(after: bar)...])
        guard var job = jobs[key] else { return }
        let status = (task.response as? HTTPURLResponse)?.statusCode

        if what == "landed" {
            let id = "\(session.configuration.identifier ?? ""):\(task.taskIdentifier)"
            let body = landedBodies.removeValue(forKey: id)
            return landed(key, word: Self.landedWord(status: error == nil ? status : nil, body: body))
        }

        guard let i = job.uploads.firstIndex(where: { $0.tier == what }) else { return }
        job.uploads[i].done = true
        job.uploads[i].status = status
        job.uploads[i].ok = error == nil && status.map { (200..<300).contains($0) } == true
        jobs[key] = job
        guard job.uploads.allSatisfy({ $0.done }) else { return save() }
        if job.uploads.allSatisfy({ $0.ok }) {
            land(key)
        } else {
            let failed = job.uploads.first { !$0.ok }
            job.state = "failed"
            job.failStatus = failed?.status
            job.failTier = failed?.tier
            jobs[key] = job
            finish(key)
        }
    }

    func urlSessionDidFinishEvents(forBackgroundURLSession session: URLSession) {
        guard let id = session.configuration.identifier, let handler = eventHandlers.removeValue(forKey: id) else { return }
        DispatchQueue.main.async(execute: handler)
    }

    /// The server's answer to the ping, in the route's own words (apps/web/app/api/papic/landed/route.ts).
    private static func landedWord(status: Int?, body: Data?) -> String {
        guard let status else { return "unreachable" }
        let json = body.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
        if let s = json?["status"] as? String, ["recorded", "waiting", "handed_back"].contains(s) { return s }
        if let e = json?["error"] as? String {
            if e == "token_used" { return "spent" }
            if e == "unknown_token" { return "unknown" }
        }
        return status >= 500 ? "unavailable" : "unreachable"
    }
}
