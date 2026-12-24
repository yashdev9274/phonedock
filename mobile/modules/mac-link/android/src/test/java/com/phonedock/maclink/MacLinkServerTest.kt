package com.phonedock.maclink

import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.DataInputStream
import java.io.IOException
import java.net.Socket
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit

class MacLinkServerTest {
  private val key = ByteArray(32) { 3 }
  private val events = LinkedBlockingQueue<String>()
  private val listener = object : MacLinkServer.Listener {
    override fun onConnected(macName: String) { events.add("connected $macName") }
    override fun onMessage(text: String) { events.add(text) }
    override fun onDisconnected() { events.add("disconnected") }
  }
  private var server = newServer(port = 0)

  private fun newServer(port: Int) = MacLinkServer("phone", "Pixel", "mac", key, listener, port).apply { start() }

  @After
  fun close() = server.close()

  private fun nextEvent(): String? = events.poll(3, TimeUnit.SECONDS)

  private inner class FakeMac(id: String = "mac", key: ByteArray = this.key, version: Int = 1) {
    val socket = Socket("127.0.0.1", server.port).apply { soTimeout = 3000 }
    val input = DataInputStream(socket.getInputStream())
    var keys: SessionKeys? = null

    init {
      val hello = JSONObject().put("v", version).put("id", id).put("nonce", "AAAA").toString().toByteArray()
      MacLinkServer.writeFrame(socket.getOutputStream(), hello)
      keys = read()?.let { SessionKeys(key, hello, it) }
    }

    fun read(): ByteArray? = try {
      MacLinkServer.readFrame(input, MacLinkServer.MAX_FRAME)
    } catch (_: IOException) {
      null
    }

    fun send(text: String) = sendSealed(keys!!.macToPhone.seal(text.toByteArray()))

    fun sendSealed(sealed: ByteArray) = MacLinkServer.writeFrame(socket.getOutputStream(), sealed)

    fun receive(): String? = read()?.let { String(keys!!.phoneToMac.open(it)) }
  }

  private fun connected(): FakeMac {
    val mac = FakeMac()
    mac.send("""{"type":"ready","name":"Test Mac"}""")
    assertEquals("Pixel", JSONObject(mac.receive()!!).getString("name"))
    assertEquals("connected Test Mac", nextEvent())
    return mac
  }

  @Test
  fun `passes messages both ways`() {
    val mac = connected()
    server.send("""{"type":"listApps","requestId":1}""")
    assertEquals("""{"type":"listApps","requestId":1}""", mac.receive())
    mac.send("""{"type":"apps"}""")
    assertEquals("""{"type":"apps"}""", nextEvent())
    mac.socket.close()
    assertEquals("disconnected", nextEvent())
  }

  @Test
  fun `refuses another Mac, a wrong key and another version`() {
    assertNull(FakeMac(id = "other").keys)

    val wrongKey = FakeMac(key = ByteArray(32) { 4 })
    wrongKey.send("""{"type":"ready","name":"Stranger"}""")
    assertNull(wrongKey.read())

    val newer = FakeMac(version = 2)
    assertNull(newer.read())

    assertNull(events.poll(200, TimeUnit.MILLISECONDS))
    connected()
  }

  @Test
  fun `a repeated message closes the connection`() {
    val mac = connected()
    val sealed = mac.keys!!.macToPhone.seal("""{"type":"apps"}""".toByteArray())
    mac.sendSealed(sealed)
    assertEquals("""{"type":"apps"}""", nextEvent())
    mac.sendSealed(sealed)
    assertEquals("disconnected", nextEvent())
    assertNull(mac.read())
  }

  @Test
  fun `a new connection replaces the old one without a disconnect`() {
    val old = connected()
    val new = connected()
    assertNull(old.read())
    server.send("hello")
    assertEquals("hello", new.receive())
    assertNull(events.poll(200, TimeUnit.MILLISECONDS))
  }

  @Test
  fun `keeps the same port when it restarts`() {
    val port = server.port
    repeat(20) {
      if (it % 2 == 0) {
        connected()
      }
      server.close()
      server = newServer(port)
      assertEquals(port, server.port)
      events.clear()
    }
    connected()
  }
}
