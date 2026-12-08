package expo.modules.stashnotification

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.UUID

class StashNotificationModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  @Volatile
  private var pendingSharePayload: Map<String, Any?>? = null

  @Volatile
  private var lastConsumedIntentHash: Int? = null

  override fun definition() = ModuleDefinition {
    Name("StashNotificationListener")

    Events("onNotificationCaptured", "onShareIntentReceived")

    OnCreate {
      StashNotificationListenerService.setLiveListener(this@StashNotificationModule) { payload ->
        try {
          sendEvent("onNotificationCaptured", payload)
        } catch (_: Throwable) {
          // Safe fallback: staged event stays in SharedPreferences until acknowledged
        }
      }
    }

    OnNewIntent { intent ->
      val intentHash = System.identityHashCode(intent)
      if (intentHash == lastConsumedIntentHash) return@OnNewIntent
      val payload = extractSharePayload(intent, getReferrerPackage(appContext.currentActivity))
        ?: return@OnNewIntent
      lastConsumedIntentHash = intentHash
      pendingSharePayload = payload
      try {
        sendEvent("onShareIntentReceived", payload)
      } catch (_: Throwable) {
        // Payload stays cached in pendingSharePayload for consumePendingShareIntent()
      }
    }

    OnDestroy {
      StashNotificationListenerService.clearLiveListener(this@StashNotificationModule)
    }

    AsyncFunction("isPermissionGranted") {
      val flat = Settings.Secure.getString(
        context.contentResolver,
        "enabled_notification_listeners"
      ) ?: return@AsyncFunction false

      flat.split(":").any { entry ->
        val component = ComponentName.unflattenFromString(entry.trim())
        component != null && component.packageName == context.packageName
      }
    }

    AsyncFunction("openNotificationListenerSettings") {
      try {
        val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        true
      } catch (_: Throwable) {
        false
      }
    }

    AsyncFunction("syncCaptureConfig") { enabled: Boolean, allowedPackages: List<String> ->
      StashNotificationStorage.syncConfig(context, enabled, allowedPackages)
    }

    AsyncFunction("setDiagnosticsEnabled") { enabled: Boolean ->
      StashNotificationStorage.setDiagnosticsEnabled(context, enabled)
    }

    AsyncFunction("peekStagedNotifications") {
      StashNotificationStorage.peekStagedNotifications(context)
    }

    AsyncFunction("acknowledgeStagedNotifications") { eventIds: List<String> ->
      StashNotificationStorage.acknowledgeStagedNotifications(context, eventIds)
    }

    AsyncFunction("getCaptureDiagnostics") {
      StashNotificationStorage.getCaptureDiagnostics(context)
    }

    AsyncFunction("consumePendingShareIntent") {
      val buffered = pendingSharePayload
      if (buffered != null) {
        pendingSharePayload = null
        return@AsyncFunction buffered
      }
      val activity = appContext.currentActivity ?: return@AsyncFunction null
      val intent = activity.intent ?: return@AsyncFunction null
      val intentHash = System.identityHashCode(intent)
      if (intentHash == lastConsumedIntentHash) {
        return@AsyncFunction null
      }
      val payload = extractSharePayload(intent, getReferrerPackage(activity)) ?: return@AsyncFunction null
      lastConsumedIntentHash = intentHash
      payload
    }

    AsyncFunction("clearPendingShareIntent") { intentId: String ->
      val buffered = pendingSharePayload
      if (buffered != null && buffered["intentId"] == intentId) {
        pendingSharePayload = null
      }
    }
  }

  private fun getReferrerPackage(activity: Activity?): String? {
    if (activity == null) return null
    val referrer = activity.referrer ?: return null
    if (referrer.scheme != "android-app") return null
    val host = referrer.host?.trim()?.takeIf { it.isNotEmpty() } ?: return null
    return if (host == activity.packageName) null else host
  }

  private fun extractSharePayload(intent: Intent?, referrerPkg: String?): Map<String, Any?>? {
    if (intent == null || intent.action != Intent.ACTION_SEND) return null

    val text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()?.trim()?.takeIf { it.isNotEmpty() }
    val subject = intent.getCharSequenceExtra(Intent.EXTRA_SUBJECT)?.toString()?.trim()?.takeIf { it.isNotEmpty() }
      ?: intent.getCharSequenceExtra(Intent.EXTRA_TITLE)?.toString()?.trim()?.takeIf { it.isNotEmpty() }

    val streamUri: Uri? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
    } else {
      @Suppress("DEPRECATION")
      intent.getParcelableExtra(Intent.EXTRA_STREAM)
    }

    val mimeType = intent.type?.trim()?.takeIf { it.isNotEmpty() }
    if (text == null && subject == null && streamUri == null) {
      return null
    }

    val intentId = "share-${System.currentTimeMillis()}-${UUID.randomUUID().toString().take(8)}"
    return mapOf(
      "intentId" to intentId,
      "text" to text,
      "subject" to subject,
      "mimeType" to mimeType,
      "imageUri" to streamUri?.toString(),
      "sourceLabel" to referrerPkg
    )
  }
}
