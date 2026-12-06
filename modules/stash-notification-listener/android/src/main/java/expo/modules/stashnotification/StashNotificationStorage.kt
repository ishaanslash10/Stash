package expo.modules.stashnotification

import android.content.Context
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
  private const val MAX_STAGED_ITEMS = 100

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

  private fun prefs(context: Context) =
    context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  fun isEnabled(context: Context): Boolean {
    synchronized(lock) {
      val sp = prefs(context)
      if (!sp.getBoolean(KEY_CONFIG_SAVED, false)) {
        return true
      }
      return sp.getBoolean(KEY_ENABLED, true)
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
}
