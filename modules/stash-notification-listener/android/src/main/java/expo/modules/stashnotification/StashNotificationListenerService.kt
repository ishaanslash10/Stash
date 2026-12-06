package expo.modules.stashnotification

import android.app.Notification
import android.os.Handler
import android.os.Looper
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * Background Android NotificationListenerService capturing incoming UPI and bank alerts.
 * Stashes every matching payload in SharedPreferences before notifying an active React runtime
 * so zero alerts are lost when the app process is terminated.
 */
class StashNotificationListenerService : NotificationListenerService() {
  private val mainHandler = Handler(Looper.getMainLooper())

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null) return

    val pkg = sbn.packageName?.trim().orEmpty()
    if (pkg.isEmpty() || pkg == applicationContext.packageName) return

    val notification = sbn.notification ?: return
    if ((notification.flags and Notification.FLAG_ONGOING_EVENT) != 0) return
    if ((notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return

    val ctx = applicationContext
    if (!StashNotificationStorage.isEnabled(ctx)) return
    val allowedPackages = StashNotificationStorage.getAllowedPackages(ctx)
    if (!allowedPackages.contains(pkg)) return

    val extras = notification.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE_BIG)?.toString()?.trim()?.takeIf { it.isNotEmpty() }
      ?: extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim()?.takeIf { it.isNotEmpty() }

    val combinedText = extractFullNotificationText(extras)
    if (combinedText.isEmpty()) return

    val timestampMs = if (sbn.postTime > 0L) sbn.postTime else System.currentTimeMillis()
    val stagedEvent = StashNotificationStorage.appendStagedNotification(
      context = ctx,
      sourcePackage = pkg,
      title = title,
      text = combinedText,
      timestampMs = timestampMs
    )

    mainHandler.post {
      try {
        activeListener?.invoke(stagedEvent)
      } catch (_: Throwable) {
        // Event stays safely staged in SharedPreferences for next foreground drain
      }
    }
  }

  private fun extractFullNotificationText(extras: android.os.Bundle): String {
    val parts = LinkedHashSet<String>()

    val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim()
    val baseText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim()

    if (!bigText.isNullOrEmpty()) {
      parts.add(bigText)
    }
    if (!baseText.isNullOrEmpty() && (bigText == null || !bigText.contains(baseText))) {
      parts.add(baseText)
    }

    val textLines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
    if (textLines != null) {
      for (line in textLines) {
        val cleaned = line?.toString()?.trim()
        if (!cleaned.isNullOrEmpty()) {
          parts.add(cleaned)
        }
      }
    }

    return parts.joinToString("\n")
  }

  companion object {
    @Volatile
    private var activeListener: ((Map<String, Any?>) -> Unit)? = null

    @Volatile
    private var activeOwner: Any? = null

    fun setLiveListener(owner: Any, listener: (Map<String, Any?>) -> Unit) {
      activeOwner = owner
      activeListener = listener
    }

    fun clearLiveListener(owner: Any) {
      if (activeOwner === owner) {
        activeListener = null
        activeOwner = null
      }
    }
  }
}
