package com.phonedock.autodock

import org.junit.Assert.assertEquals
import org.junit.Test

class PostureDetectorTest {
  private fun settledPostures(vararg samples: Pair<Long, Int>): List<Posture> {
    val detector = PostureDetector(holdMs = 700)
    val seen = mutableListOf<Posture>()
    for ((time, angle) in samples) {
      detector.poll(time)?.let(seen::add)
      detector.onAngle(angle, time)
    }
    detector.poll(samples.last().first + 700)?.let(seen::add)
    return seen
  }

  @Test
  fun `settles sideways in both directions`() {
    assertEquals(listOf(Posture.SIDEWAYS), settledPostures(0L to 90))
    assertEquals(listOf(Posture.SIDEWAYS), settledPostures(0L to 270))
  }

  @Test
  fun `ignores a turn shorter than the hold time`() {
    assertEquals(listOf(Posture.UPRIGHT), settledPostures(0L to 0, 1000L to 90, 1400L to 0))
  }

  @Test
  fun `small wobble does not restart the hold time`() {
    assertEquals(listOf(Posture.SIDEWAYS), settledPostures(0L to 85, 300L to 95, 600L to 80, 750L to 90))
  }

  @Test
  fun `lying flat keeps the current posture`() {
    assertEquals(listOf(Posture.SIDEWAYS), settledPostures(0L to 90, 1000L to -1, 5000L to -1))
  }

  @Test
  fun `flat then sideways again does not report twice`() {
    assertEquals(listOf(Posture.SIDEWAYS), settledPostures(0L to 90, 1000L to -1, 2000L to 90))
  }

  @Test
  fun `diagonal angles never settle`() {
    assertEquals(emptyList<Posture>(), settledPostures(0L to 45, 1000L to 135, 2000L to 180))
  }

  @Test
  fun `turning back upright is reported`() {
    assertEquals(
      listOf(Posture.UPRIGHT, Posture.SIDEWAYS, Posture.UPRIGHT),
      settledPostures(0L to 355, 1000L to 90, 2000L to 5)
    )
  }
}
