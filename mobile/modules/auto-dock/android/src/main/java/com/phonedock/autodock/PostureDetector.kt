package com.phonedock.autodock

enum class Posture { UPRIGHT, SIDEWAYS }

class PostureDetector(val holdMs: Long = 700) {
  private var settled: Posture? = null
  private var candidate: Posture? = null
  private var candidateSince = 0L

  fun onAngle(angle: Int, now: Long): Boolean {
    val posture = classify(angle)
    if (posture == candidate) return false
    candidate = posture
    candidateSince = now
    return posture != null && posture != settled
  }

  fun poll(now: Long): Posture? {
    val next = candidate ?: return null
    if (next == settled || now - candidateSince < holdMs) return null
    settled = next
    return next
  }

  fun forgetCandidate() {
    candidate = null
  }

  private fun classify(angle: Int): Posture? = when (angle) {
    in 0..30, in 330..359 -> Posture.UPRIGHT
    in 60..120, in 240..300 -> Posture.SIDEWAYS
    else -> null
  }
}
