package fr.ouqlani.whyamitired

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Phone restarted (even before unlock) or app updated: put the alarm and the reminders back. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        when (i.action) {
            Intent.ACTION_LOCKED_BOOT_COMPLETED, Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED -> {
                try { Night.restore(c) } catch (_: Exception) {}
                try { Reminders.restore(c) } catch (_: Exception) {}
            }
        }
    }
}
