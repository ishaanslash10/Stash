package expo.modules.stashnotification

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class StashNotificationModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("StashNotificationListener")

    Events("onNotificationCaptured")

    OnCreate {
      StashNotificationListenerService.setLiveListener(this@StashNotificationModule) { payload ->
        try {
          sendEvent("onNotificationCaptured", payload)
        } catch (_: Throwable) {
          // Safe fallback: staged event stays in SharedPreferences until acknowledged
        }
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

    AsyncFunction("peekStagedNotifications") {
      StashNotificationStorage.peekStagedNotifications(context)
    }

    AsyncFunction("acknowledgeStagedNotifications") { eventIds: List<String> ->
      StashNotificationStorage.acknowledgeStagedNotifications(context, eventIds)
    }

    AsyncFunction("getCaptureDiagnostics") {
      StashNotificationStorage.getCaptureDiagnostics(context)
    }
  }
}
