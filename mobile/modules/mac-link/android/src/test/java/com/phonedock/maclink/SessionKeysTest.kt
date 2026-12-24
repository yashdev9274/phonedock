package com.phonedock.maclink

import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import java.io.File
import java.security.GeneralSecurityException
import java.util.Base64

class SessionKeysTest {
  private fun vectors(): JSONObject {
    val folders = generateSequence(File("").absoluteFile) { it.parentFile }
    return JSONObject(folders.map { File(it, "protocol/vectors.json") }.first { it.exists() }.readText())
  }

  private fun keys(fill: Byte = 7) = SessionKeys(ByteArray(32) { fill }, "mac".toByteArray(), "phone".toByteArray())

  @Test
  fun `matches the shared examples`() {
    val vectors = vectors()
    val decode = Base64.getDecoder()
    val keys = SessionKeys(
      decode.decode(vectors.getString("key")),
      vectors.getString("macHello").toByteArray(),
      vectors.getString("phoneHello").toByteArray()
    )
    val frames = vectors.getJSONArray("frames")
    assertEquals(4, frames.length())
    for (index in 0 until frames.length()) {
      val frame = frames.getJSONObject(index)
      val direction = if (frame.getString("direction") == "mac-to-phone") keys.macToPhone else keys.phoneToMac
      val sealed = direction.seal(frame.getString("plaintext").toByteArray())
      assertArrayEquals(decode.decode(frame.getString("sealed")), sealed)
    }
  }

  @Test
  fun `refuses repeated frames and other keys`() {
    val sealed = keys().macToPhone.seal("one".toByteArray())
    val receiver = keys().macToPhone
    assertEquals("one", String(receiver.open(sealed)))
    assertThrows(GeneralSecurityException::class.java) { receiver.open(sealed) }
    assertThrows(GeneralSecurityException::class.java) { keys(fill = 8).macToPhone.open(sealed) }
    assertThrows(GeneralSecurityException::class.java) { keys().phoneToMac.open(sealed) }
  }
}
