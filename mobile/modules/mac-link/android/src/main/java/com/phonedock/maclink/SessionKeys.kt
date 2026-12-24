package com.phonedock.maclink

import java.nio.ByteBuffer
import java.security.GeneralSecurityException
import java.security.MessageDigest
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.IvParameterSpec
import javax.crypto.spec.SecretKeySpec

/** One direction of an encrypted connection. The counter makes every frame valid once, in order. */
class Direction(key: ByteArray) {
  private val key = SecretKeySpec(key, "ChaCha20")
  private var counter = 0L

  fun seal(plaintext: ByteArray): ByteArray = run(Cipher.ENCRYPT_MODE, plaintext)

  fun open(sealed: ByteArray): ByteArray = run(Cipher.DECRYPT_MODE, sealed)

  private fun run(mode: Int, bytes: ByteArray): ByteArray {
    val nonce = ByteBuffer.allocate(12).putInt(0).putLong(counter++).array()
    val cipher = newCipher()
    cipher.init(mode, key, IvParameterSpec(nonce))
    return cipher.doFinal(bytes)
  }

  private fun newCipher(): Cipher = try {
    Cipher.getInstance("ChaCha20/Poly1305/NoPadding")
  } catch (_: GeneralSecurityException) {
    Cipher.getInstance("ChaCha20-Poly1305")
  }
}

class SessionKeys(pairingKey: ByteArray, macHello: ByteArray, phoneHello: ByteArray) {
  val macToPhone: Direction
  val phoneToMac: Direction

  init {
    val secret = hmac(sha256(sha256(macHello) + sha256(phoneHello)), pairingKey)
    macToPhone = Direction(expand(secret, "phonedock/1 mac-to-phone"))
    phoneToMac = Direction(expand(secret, "phonedock/1 phone-to-mac"))
  }

  private fun expand(secret: ByteArray, info: String) = hmac(secret, info.toByteArray() + 1)

  private fun sha256(bytes: ByteArray) = MessageDigest.getInstance("SHA-256").digest(bytes)

  private fun hmac(key: ByteArray, bytes: ByteArray): ByteArray =
    Mac.getInstance("HmacSHA256").apply { init(SecretKeySpec(key, "HmacSHA256")) }.doFinal(bytes)
}
