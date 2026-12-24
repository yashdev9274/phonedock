package com.phonedock.maclink

import org.json.JSONObject
import java.io.DataInputStream
import java.io.IOException
import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.nio.ByteBuffer
import java.security.GeneralSecurityException
import java.security.SecureRandom
import java.util.Base64
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

/** Waits for the paired Mac to connect. See PROTOCOL.md. */
class MacLinkServer(
  private val phoneId: String,
  private val phoneName: String,
  private val macId: String,
  private val key: ByteArray,
  private val listener: Listener,
  preferredPort: Int = DEFAULT_PORT
) {
  interface Listener {
    fun onConnected(macName: String)
    fun onMessage(text: String)
    fun onDisconnected()
  }

  private class Session(val socket: Socket, val toMac: Direction) {
    val output: OutputStream = socket.getOutputStream()

    @Synchronized
    fun send(text: String) = writeFrame(output, toMac.seal(text.toByteArray()))
  }

  private val sender = Executors.newSingleThreadScheduledExecutor()
  private val socket = open(preferredPort)
  private val lock = Any()
  private var session: Session? = null
  private var acceptor: Thread? = null

  @Volatile
  private var welcoming: Socket? = null

  @Volatile
  private var closed = false

  val port: Int get() = socket.localPort

  fun start() {
    acceptor = thread(name = "mac-link") {
      while (!closed) {
        val connection = try {
          socket.accept()
        } catch (_: IOException) {
          break
        }
        welcoming = connection
        val welcomed = !closed && welcome(connection)
        welcoming = null
        if (!welcomed) {
          connection.closeQuietly()
          pauseAfterFailure()
        }
      }
    }
    sender.scheduleWithFixedDelay({ sendNow(PING) }, PING_SECONDS, PING_SECONDS, TimeUnit.SECONDS)
  }

  fun send(text: String) {
    if (!closed) sender.execute { sendNow(text) }
  }

  /** Returns once the port is free, so the next server can use it straight away. */
  fun close() {
    closed = true
    socket.closeQuietly()
    welcoming?.closeQuietly()
    sender.shutdownNow()
    synchronized(lock) { session }?.socket?.closeQuietly()
    acceptor?.run {
      interrupt()
      join(CLOSE_MILLIS)
    }
  }

  private fun sendNow(text: String) {
    val current = synchronized(lock) { session } ?: return
    try {
      current.send(text)
    } catch (_: IOException) {
      current.socket.closeQuietly()
    }
  }

  private fun welcome(connection: Socket): Boolean = try {
    connection.tcpNoDelay = true
    connection.soTimeout = HANDSHAKE_MILLIS
    val input = DataInputStream(connection.getInputStream().buffered())

    val macHello = readFrame(input, MAX_HELLO)
    val mac = JSONObject(String(macHello))
    val nonce = ByteArray(32).also(SecureRandom()::nextBytes)
    val phoneHello = JSONObject()
      .put("v", VERSION)
      .put("id", phoneId)
      .put("nonce", Base64.getEncoder().encodeToString(nonce))
      .toString()
      .toByteArray()

    if (mac.getString("id") != macId) {
      false
    } else {
      writeFrame(connection.getOutputStream(), phoneHello)
      mac.getInt("v") == VERSION && begin(connection, input, SessionKeys(key, macHello, phoneHello))
    }
  } catch (_: Exception) {
    false
  }

  private fun begin(connection: Socket, input: DataInputStream, keys: SessionKeys): Boolean {
    val ready = JSONObject(String(keys.macToPhone.open(readFrame(input, MAX_FRAME))))
    if (ready.getString("type") != "ready") return false

    val next = Session(connection, keys.phoneToMac)
    next.send(JSONObject().put("type", "ready").put("name", phoneName).toString())
    connection.soTimeout = SILENCE_MILLIS
    val previous = synchronized(lock) { session.also { session = next } }
    previous?.socket?.closeQuietly()
    if (closed) return false
    listener.onConnected(ready.getString("name"))
    thread(name = "mac-link-reader") { read(next, input, keys.macToPhone) }
    return true
  }

  private fun read(current: Session, input: DataInputStream, fromMac: Direction) {
    try {
      while (true) {
        val text = String(fromMac.open(readFrame(input, MAX_FRAME)))
        if (text != PONG) listener.onMessage(text)
      }
    } catch (_: IOException) {
    } catch (_: GeneralSecurityException) {
    }
    current.socket.closeQuietly()
    val wasCurrent = synchronized(lock) { (session === current).also { if (it) session = null } }
    if (wasCurrent) listener.onDisconnected()
  }

  private fun pauseAfterFailure() {
    try {
      Thread.sleep(FAILURE_PAUSE_MILLIS)
    } catch (_: InterruptedException) {
      Thread.currentThread().interrupt()
    }
  }

  companion object {
    const val VERSION = 1
    const val DEFAULT_PORT = 47811
    const val MAX_HELLO = 1024
    const val MAX_FRAME = 1024 * 1024

    private const val HANDSHAKE_MILLIS = 5_000
    private const val SILENCE_MILLIS = 30_000
    private const val PING_SECONDS = 10L
    private const val CLOSE_MILLIS = 1_000L
    private const val FAILURE_PAUSE_MILLIS = 500L
    private const val PING = """{"type":"ping"}"""
    private const val PONG = """{"type":"pong"}"""

    private fun open(port: Int): ServerSocket = try {
      ServerSocket().apply {
        reuseAddress = true
        bind(InetSocketAddress(port))
      }
    } catch (_: IOException) {
      ServerSocket(0)
    }

    fun writeFrame(output: OutputStream, bytes: ByteArray) {
      output.write(ByteBuffer.allocate(4 + bytes.size).putInt(bytes.size).put(bytes).array())
      output.flush()
    }

    fun readFrame(input: DataInputStream, limit: Int): ByteArray {
      val length = input.readInt()
      if (length < 0 || length > limit) throw IOException("frame too long")
      return ByteArray(length).also(input::readFully)
    }
  }
}

private fun java.io.Closeable.closeQuietly() {
  try {
    close()
  } catch (_: IOException) {
  }
}
