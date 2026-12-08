package expo.modules.stashnotification

import android.content.Context
import android.content.pm.ApplicationInfo
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/**
 * Thread-safe SharedPreferences store shared between the background NotificationListenerService
 * and the foreground React Native Expo module so notifications posted while STASH is closed
 * are retained safely until SQLite ingestion acknowledges them.
 */
object StashNotificationStorage {
  private const val PREFS_NAME = "stash_notification_capture_prefs"
  private const val KEY_CONFIG_SAVED = "config_saved"
  private const val KEY_ENABLED = "auto_capture_enabled"
  private const val KEY_ALLOWED_PACKAGES = "allowed_packages_json"
  private const val KEY_STAGED_QUEUE = "staged_notifications_json"
  private const val KEY_RECENT_DIAGNOSTICS = "recent_diagnostics_json"
  private const val KEY_DIAGNOSTICS_ENABLED = "diagnostics_enabled"
  private const val MAX_STAGED_ITEMS = 100
  private const val MAX_DIAGNOSTIC_ITEMS = 5
  private const val MAX_TEXT_SNIPPET_LENGTH = 120

  const val DECISION_STAGED = "staged"
  const val DECISION_IGNORED_DISABLED = "ignored_disabled"
  const val DECISION_IGNORED_PACKAGE_NOT_ALLOWED = "ignored_package_not_allowed"
  const val DECISION_IGNORED_ONGOING_OR_GROUP = "ignored_ongoing_or_group"
  const val REDACTED_TEXT_SNIPPET = "[Redacted]"

  val DEFAULT_ALLOWED_PACKAGES = listOf(
    "com.google.android.apps.nbu.paisa.user", // Google Pay
    "com.phonepe.app", // PhonePe
    "net.one97.paytm", // Paytm
    "in.org.npci.upiapp", // BHIM
    "in.amazon.mShop.android.shopping", // Amazon Pay
    "com.google.android.apps.messaging", // Google Messages
    "com.android.mms", // AOSP / Xiaomi SMS
    "com.samsung.android.messaging" // Samsung Messages
  )

  private val lock = Any()

  @Volatile
  private var serviceConnected: Boolean = false

  fun setServiceConnected(connected: Boolean) {
    serviceConnected = connected
  }

  fun isServiceConnected(): Boolean = serviceConnected

  fun isDebugBuild(context: Context): Boolean {
    return (context.applicationContext.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
  }

  fun setDiagnosticsEnabled(context: Context, enabled: Boolean) {
    synchronized(lock) {
      val editor = prefs(context).edit().putBoolean(KEY_DIAGNOSTICS_ENABLED, enabled)
      if (!enabled && !isDebugBuild(context)) {
        editor.remove(KEY_RECENT_DIAGNOSTICS)
      }
      editor.commit()
    }
  }

  private fun shouldRetainDiagnostics(
    context: Context,
    sp: android.content.SharedPreferences
  ): Boolean {
    return isDebugBuild(context) || sp.getBoolean(KEY_DIAGNOSTICS_ENABLED, false)
  }

  fun buildTextSnippet(rawText: String?): String {
    val normalized = rawText?.replace(Regex("\\s+"), " ")?.trim().orEmpty()
    if (normalized.length <= MAX_TEXT_SNIPPET_LENGTH) return normalized
    return normalized.take(MAX_TEXT_SNIPPET_LENGTH - 3) + "..."
  }

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  fun isEnabled(context: Context): Boolean {
    synchronized(lock) {
      val sp = prefs(context)
      if (!sp.getBoolean(KEY_CONFIG_SAVED, false)) {
        return false
      }
      return sp.getBoolean(KEY_ENABLED, false)
    }
  }

  fun getAllowedPackages(context: Context): Set<String> {
    synchronized(lock) {
      val sp = prefs(context)
      if (!sp.getBoolean(KEY_CONFIG_SAVED, false)) {
        return DEFAULT_ALLOWED_PACKAGES.toSet()
      }
      val raw = sp.getString(KEY_ALLOWED_PACKAGES, null) ?: return DEFAULT_ALLOWED_PACKAGES.toSet()
      return parseStringArrayJson(raw).toSet()
    }
  }

  fun syncConfig(context: Context, enabled: Boolean, allowedPackages: List<String>) {
    synchronized(lock) {
      val arr = JSONArray()
      allowedPackages
        .map { it.trim() }
        .filter { it.isNotEmpty() }
        .distinct()
        .forEach { arr.put(it) }

      prefs(context).edit()
        .putBoolean(KEY_CONFIG_SAVED, true)
        .putBoolean(KEY_ENABLED, enabled)
        .putString(KEY_ALLOWED_PACKAGES, arr.toString())
        .commit()
    }
  }

  fun appendStagedNotification(
    context: Context,
    sourcePackage: String,
    title: String?,
    text: String,
    timestampMs: Long
  ): Map<String, Any?> {
    synchronized(lock) {
      val sp = prefs(context)
      val queue = parseQueueJson(sp.getString(KEY_STAGED_QUEUE, null))
      val eventId = "evt-${timestampMs}-${UUID.randomUUID().toString().take(8)}"

      val entry = JSONObject().apply {
        put("eventId", eventId)
        put("sourcePackage", sourcePackage)
        if (!title.isNullOrBlank()) {
          put("title", title)
        } else {
          put("title", JSONObject.NULL)
        }
        put("text", text)
        put("timestampMs", timestampMs)
      }
      queue.put(entry)

      val bounded = JSONArray()
      val startIdx = maxOf(0, queue.length() - MAX_STAGED_ITEMS)
      for (i in startIdx until queue.length()) {
        bounded.put(queue.getJSONObject(i))
      }

      sp.edit().putString(KEY_STAGED_QUEUE, bounded.toString()).commit()
      return jsonToMap(entry)
    }
  }

  fun peekStagedNotifications(context: Context): List<Map<String, Any?>> {
    synchronized(lock) {
      val queue = parseQueueJson(prefs(context).getString(KEY_STAGED_QUEUE, null))
      val result = ArrayList<Map<String, Any?>>(queue.length())
      for (i in 0 until queue.length()) {
        val obj = queue.optJSONObject(i) ?: continue
        result.add(jsonToMap(obj))
      }
      return result
    }
  }

  fun acknowledgeStagedNotifications(context: Context, eventIds: List<String>): Int {
    if (eventIds.isEmpty()) return 0
    synchronized(lock) {
      val ackSet = eventIds.toHashSet()
      val sp = prefs(context)
      val queue = parseQueueJson(sp.getString(KEY_STAGED_QUEUE, null))
      val remaining = JSONArray()
      var removedCount = 0

      for (i in 0 until queue.length()) {
        val obj = queue.optJSONObject(i) ?: continue
        val eventId = obj.optString("eventId", "")
        if (eventId in ackSet) {
          removedCount++
        } else {
          remaining.put(obj)
        }
      }

      if (removedCount > 0) {
        sp.edit().putString(KEY_STAGED_QUEUE, remaining.toString()).commit()
      }
      return removedCount
    }
  }

  fun recordDiagnosticNotification(
    context: Context,
    timestampMs: Long,
    sourcePackage: String,
    title: String?,
    textSnippet: String,
    decision: String
  ) {
    synchronized(lock) {
      val sp = prefs(context)
      if (!shouldRetainDiagnostics(context, sp)) {
        if (sp.contains(KEY_RECENT_DIAGNOSTICS)) {
          sp.edit().remove(KEY_RECENT_DIAGNOSTICS).commit()
        }
        return
      }

      val isBlockedPackage = decision == DECISION_IGNORED_PACKAGE_NOT_ALLOWED
      val sanitizedTitle = if (isBlockedPackage) null else title
      val sanitizedSnippet = if (isBlockedPackage) {
        REDACTED_TEXT_SNIPPET
      } else {
        buildTextSnippet(textSnippet)
      }

      val history = parseQueueJson(sp.getString(KEY_RECENT_DIAGNOSTICS, null))

      val entry = JSONObject().apply {
        put("timestampMs", timestampMs)
        put("sourcePackage", sourcePackage)
        if (!sanitizedTitle.isNullOrBlank()) {
          put("title", sanitizedTitle)
        } else {
          put("title", JSONObject.NULL)
        }
        put("textSnippet", sanitizedSnippet)
        put("decision", decision)
      }
      history.put(entry)

      val bounded = JSONArray()
      val startIdx = maxOf(0, history.length() - MAX_DIAGNOSTIC_ITEMS)
      for (i in startIdx until history.length()) {
        bounded.put(history.getJSONObject(i))
      }

      sp.edit().putString(KEY_RECENT_DIAGNOSTICS, bounded.toString()).commit()
    }
  }

  fun getCaptureDiagnostics(context: Context): Map<String, Any?> {
    synchronized(lock) {
      val sp = prefs(context)
      if (!shouldRetainDiagnostics(context, sp)) {
        if (sp.contains(KEY_RECENT_DIAGNOSTICS)) {
          sp.edit().remove(KEY_RECENT_DIAGNOSTICS).commit()
        }
        return mapOf(
          "serviceConnected" to serviceConnected,
          "recentNotifications" to emptyList<Map<String, Any?>>()
        )
      }

      val history = parseQueueJson(sp.getString(KEY_RECENT_DIAGNOSTICS, null))
      val recent = ArrayList<Map<String, Any?>>(history.length())
      for (i in history.length() - 1 downTo 0) {
        val obj = history.optJSONObject(i) ?: continue
        recent.add(diagnosticJsonToMap(obj))
      }
      return mapOf(
        "serviceConnected" to serviceConnected,
        "recentNotifications" to recent
      )
    }
  }

  private fun parseStringArrayJson(raw: String): List<String> {
    return try {
      val arr = JSONArray(raw)
      List(arr.length()) { i -> arr.optString(i, "").trim() }.filter { it.isNotEmpty() }
    } catch (_: Throwable) {
      emptyList()
    }
  }

  private fun parseQueueJson(raw: String?): JSONArray {
    if (raw.isNullOrBlank()) return JSONArray()
    return try {
      JSONArray(raw)
    } catch (_: Throwable) {
      JSONArray()
    }
  }

  private fun jsonToMap(obj: JSONObject): Map<String, Any?> {
    val rawTitle = if (obj.isNull("title")) null else obj.optString("title", "")
    return mapOf(
      "eventId" to obj.optString("eventId", ""),
      "sourcePackage" to obj.optString("sourcePackage", ""),
      "title" to rawTitle?.takeIf { it.isNotBlank() },
      "text" to obj.optString("text", ""),
      "timestampMs" to obj.optDouble("timestampMs", System.currentTimeMillis().toDouble())
    )
  }

  private fun diagnosticJsonToMap(obj: JSONObject): Map<String, Any?> {
    val decision = obj.optString("decision", "")
    val isBlockedPackage = decision == DECISION_IGNORED_PACKAGE_NOT_ALLOWED
    val rawTitle = if (isBlockedPackage || obj.isNull("title")) null else obj.optString("title", "")
    val textSnippet = if (isBlockedPackage) {
      REDACTED_TEXT_SNIPPET
    } else {
      obj.optString("textSnippet", "")
    }
    return mapOf(
      "timestampMs" to obj.optDouble("timestampMs", System.currentTimeMillis().toDouble()),
      "sourcePackage" to obj.optString("sourcePackage", ""),
      "title" to rawTitle?.takeIf { it.isNotBlank() },
      "textSnippet" to textSnippet,
      "decision" to decision
    )
  }
}
