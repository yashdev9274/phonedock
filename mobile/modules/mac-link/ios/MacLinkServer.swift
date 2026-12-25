import Foundation
import Network

/// Waits for the paired Mac to connect. See PROTOCOL.md. All state is used only on `queue`.
final class MacLinkServer: @unchecked Sendable {
  enum Event {
    case connected(macName: String)
    case message(String)
    case disconnected
    /// The user has not allowed the app to use the local network.
    case blocked
  }

  private struct LinkError: Error {}

  private final class Session: @unchecked Sendable {
    let connection: NWConnection
    var keys: SessionKeys
    var silence: DispatchWorkItem?

    init(connection: NWConnection, keys: SessionKeys) {
      self.connection = connection
      self.keys = keys
    }
  }

  static let version = 1
  static let defaultPort: UInt16 = 47811
  static let serviceType = "_phonedock._tcp"

  private static let maxHello = 1024
  private static let maxFrame = 1024 * 1024
  private static let handshakeSeconds = 5.0
  private static let silenceSeconds = 30.0
  private static let pingSeconds = 10.0
  private static let failurePauseSeconds = 0.5
  private static let portRetrySeconds = 0.2
  private static let portTries = 10
  private static let ping = #"{"type":"ping"}"#
  private static let pong = #"{"type":"pong"}"#

  private let phoneId: String
  private let phoneName: String
  private let macId: String
  private let key: Data
  private let onEvent: (Event) -> Void
  private let queue = DispatchQueue(label: "com.phonedock.mac-link")

  private var listener: NWListener?
  private var waiting: [NWConnection] = []
  private var welcoming: NWConnection?
  private var session: Session?
  private var pings: DispatchSourceTimer?
  private var closed = false

  init(phoneId: String, phoneName: String, macId: String, key: Data, onEvent: @escaping (Event) -> Void) {
    self.phoneId = phoneId
    self.phoneName = phoneName
    self.macId = macId
    self.key = key
    self.onEvent = onEvent
  }

  func start(port: UInt16 = defaultPort) {
    queue.async { [self] in
      listen(on: NWEndpoint.Port(rawValue: port) ?? .any, triesLeft: Self.portTries)
      let timer = DispatchSource.makeTimerSource(queue: queue)
      timer.schedule(deadline: .now() + Self.pingSeconds, repeating: Self.pingSeconds)
      timer.setEventHandler { [weak self] in self?.sendNow(Self.ping) }
      timer.resume()
      pings = timer
    }
  }

  func send(_ text: String) {
    queue.async { [self] in sendNow(text) }
  }

  func close() {
    queue.async { [self] in
      closed = true
      pings?.cancel()
      listener?.cancel()
      welcoming?.cancel()
      waiting.forEach { $0.cancel() }
      waiting = []
      session?.silence?.cancel()
      session?.connection.cancel()
      session = nil
    }
  }

  /// A server that was just closed may hold the port for a moment, so it is tried again before any other.
  private func listen(on port: NWEndpoint.Port, triesLeft: Int) {
    guard !closed else { return }
    let parameters = NWParameters.tcp
    parameters.allowLocalEndpointReuse = true
    guard let next = try? NWListener(using: parameters, on: port) else { return }
    next.service = NWListener.Service(name: phoneId, type: Self.serviceType)
    next.newConnectionHandler = { [weak self] connection in
      self?.waiting.append(connection)
      self?.welcomeNext()
    }
    next.stateUpdateHandler = { [weak self] state in
      guard let self else { return }
      switch state {
      case .waiting(.dns(let error)) where error == DNSServiceErrorType(kDNSServiceErr_PolicyDenied):
        onEvent(.blocked)
      case .failed where triesLeft > 0:
        queue.asyncAfter(deadline: .now() + Self.portRetrySeconds) { [weak self] in
          self?.listen(on: triesLeft > 1 ? port : .any, triesLeft: triesLeft - 1)
        }
      default:
        break
      }
    }
    listener = next
    next.start(queue: queue)
  }

  /// Greets one connection at a time, so repeated failures are slowed down.
  private func welcomeNext() {
    guard !closed, welcoming == nil, !waiting.isEmpty else { return }
    let connection = waiting.removeFirst()
    welcoming = connection
    connection.start(queue: queue)
    Task {
      let deadline = DispatchWorkItem { connection.cancel() }
      queue.asyncAfter(deadline: .now() + Self.handshakeSeconds, execute: deadline)
      let welcomed = try? await welcome(connection)
      deadline.cancel()
      queue.async { [self] in
        guard let welcomed, !closed else {
          connection.cancel()
          queue.asyncAfter(deadline: .now() + Self.failurePauseSeconds) { [weak self] in self?.greeted() }
          return
        }
        begin(welcomed.session, macName: welcomed.macName)
        greeted()
      }
    }
  }

  private func greeted() {
    welcoming = nil
    welcomeNext()
  }

  private func welcome(_ connection: NWConnection) async throws -> (session: Session, macName: String) {
    let macHello = try await Self.readFrame(connection, limit: Self.maxHello)
    let mac = try Self.fields(macHello)
    guard mac["id"] as? String == macId else { throw LinkError() }

    let nonce = Data((0..<32).map { _ in UInt8.random(in: .min ... .max) })
    let phoneHello = try JSONSerialization.data(withJSONObject: [
      "v": Self.version, "id": phoneId, "nonce": nonce.base64EncodedString(),
    ])
    Self.write(phoneHello, to: connection)
    guard mac["v"] as? Int == Self.version else { throw LinkError() }

    var keys = SessionKeys(pairingKey: key, macHello: macHello, phoneHello: phoneHello)
    let sealed = try await Self.readFrame(connection, limit: Self.maxFrame)
    let ready = try Self.fields(keys.macToPhone.open(sealed))
    guard ready["type"] as? String == "ready", let macName = ready["name"] as? String else { throw LinkError() }
    let answer = try JSONSerialization.data(withJSONObject: ["type": "ready", "name": phoneName])
    Self.write(try keys.phoneToMac.seal(answer), to: connection)
    return (Session(connection: connection, keys: keys), macName)
  }

  private func begin(_ next: Session, macName: String) {
    let previous = session
    session = next
    previous?.silence?.cancel()
    previous?.connection.cancel()
    onEvent(.connected(macName: macName))
    read(next)
  }

  private func read(_ current: Session) {
    let silence = DispatchWorkItem { current.connection.cancel() }
    current.silence?.cancel()
    current.silence = silence
    queue.asyncAfter(deadline: .now() + Self.silenceSeconds, execute: silence)

    Self.readFrame(current.connection, limit: Self.maxFrame) { [weak self] result in
      guard let self, session === current else { return }
      guard
        let sealed = try? result.get(),
        let bytes = try? current.keys.macToPhone.open(sealed),
        let text = String(data: bytes, encoding: .utf8)
      else {
        end(current)
        return
      }
      if text != Self.pong { onEvent(.message(text)) }
      read(current)
    }
  }

  private func end(_ current: Session) {
    current.silence?.cancel()
    current.connection.cancel()
    session = nil
    onEvent(.disconnected)
  }

  private func sendNow(_ text: String) {
    guard let session, let sealed = try? session.keys.phoneToMac.seal(Data(text.utf8)) else { return }
    Self.write(sealed, to: session.connection)
  }

  private static func fields(_ json: Data) throws -> [String: Any] {
    guard let fields = try JSONSerialization.jsonObject(with: json) as? [String: Any] else { throw LinkError() }
    return fields
  }

  private static func write(_ bytes: Data, to connection: NWConnection) {
    let length = withUnsafeBytes(of: UInt32(bytes.count).bigEndian) { Data($0) }
    connection.send(
      content: length + bytes,
      completion: .contentProcessed { error in
        if error != nil { connection.cancel() }
      }
    )
  }

  private static func readFrame(_ connection: NWConnection, limit: Int) async throws -> Data {
    try await withCheckedThrowingContinuation { continuation in
      readFrame(connection, limit: limit) { continuation.resume(with: $0) }
    }
  }

  private static func readFrame(
    _ connection: NWConnection, limit: Int, then done: @escaping (Result<Data, Error>) -> Void
  ) {
    readExactly(4, from: connection) { result in
      guard let header = try? result.get() else { return done(result) }
      let length = header.reduce(0) { $0 << 8 | Int($1) }
      guard length <= limit else { return done(.failure(LinkError())) }
      readExactly(length, from: connection, then: done)
    }
  }

  private static func readExactly(
    _ count: Int, from connection: NWConnection, then done: @escaping (Result<Data, Error>) -> Void
  ) {
    guard count > 0 else { return done(.success(Data())) }
    connection.receive(minimumIncompleteLength: count, maximumLength: count) { data, _, _, error in
      if let data, data.count == count {
        done(.success(data))
      } else {
        done(.failure(error ?? LinkError()))
      }
    }
  }
}
