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

  override fun onListenerConnected() {
    super.onListenerConnected()
    StashNotificationStorage.setServiceConnected(true)
  }

  override fun onListenerDisconnected() {
    super.onListenerDisconnected()
    StashNotificationStorage.setServiceConnected(false)
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    StashNotificationStorage.setServiceConnected(true)
    if (sbn == null) return

    val pkg = sbn.packageName?.trim().orEmpty()
    if (pkg.isEmpty() || pkg == applicationContext.packageName) return

    val notification = sbn.notification ?: return
    val ctx = applicationContext
    val timestampMs = if (sbn.postTime > 0L) sbn.postTime else System.currentTimeMillis()
    val extras = notification.extras
    val title = extractTitle(extras)
    val combinedText = if (extras != null) extractFullNotificationText(extras) else ""
    val tickerText = notification.tickerText?.toString()?.trim().orEmpty()
    val textSnippet = StashNotificationStorage.buildTextSnippet(
      combinedText.ifEmpty { title ?: tickerText }
    )

    val isOngoingOrGroup =
      (notification.flags and Notification.FLAG_ONGOING_EVENT) != 0 ||
      (notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0
    if (isOngoingOrGroup) {
      StashNotificationStorage.recordDiagnosticNotification(
        context = ctx,
        timestampMs = timestampMs,
        sourcePackage = pkg,
        title = title,
        textSnippet = textSnippet,
        decision = StashNotificationStorage.DECISION_IGNORED_ONGOING_OR_GROUP
      )
      return
    }

    if (!StashNotificationStorage.isEnabled(ctx)) {
      StashNotificationStorage.recordDiagnosticNotification(
        context = ctx,
        timestampMs = timestampMs,
        sourcePackage = pkg,
        title = title,
        textSnippet = textSnippet,
        decision = StashNotificationStorage.DECISION_IGNORED_DISABLED
      )
      return
    }

    val allowedPackages = StashNotificationStorage.getAllowedPackages(ctx)
    if (!allowedPackages.contains(pkg)) {
      StashNotificationStorage.recordDiagnosticNotification(
        context = ctx,
        timestampMs = timestampMs,
        sourcePackage = pkg,
        title = title,
        textSnippet = textSnippet,
        decision = StashNotificationStorage.DECISION_IGNORED_PACKAGE_NOT_ALLOWED
      )
      return
    }

    if (extras == null || combinedText.isEmpty()) return

    val stagedEvent = StashNotificationStorage.appendStagedNotification(
      context = ctx,
      sourcePackage = pkg,
      title = title,
      text = combinedText,
      timestampMs = timestampMs
    )
    StashNotificationStorage.recordDiagnosticNotification(
      context = ctx,
      timestampMs = timestampMs,
      sourcePackage = pkg,
      title = title,
      textSnippet = textSnippet,
      decision = StashNotificationStorage.DECISION_STAGED
    )

    mainHandler.post {
      try {
        activeListener?.invoke(stagedEvent)
      } catch (_: Throwable) {
        // Event stays safely staged in SharedPreferences for next foreground drain
      }
    }
  }

  private fun extractTitle(extras: android.os.Bundle?): String? {
    if (extras == null) return null
    return extras.getCharSequence(Notification.EXTRA_TITLE_BIG)?.toString()?.trim()?.takeIf { it.isNotEmpty() }
      ?: extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim()?.takeIf { it.isNotEmpty() }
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
