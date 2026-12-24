package com.phonedock.autodock

internal object DockSession {
  var openedByService = false
  var hide: (() -> Unit)? = null
}
