package fr.ouqlani.whyamitired

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import org.json.JSONArray
import org.json.JSONObject

/**
 * Reminders (check-in, evening before an exam, wind-down) as real Android notifications,
 * so they arrive even when the app is closed.
 * The web app decides WHAT and WHEN (same rules as on the website) and sends the list for the next 2 days;
 * every time the app opens or a check-in is saved, the list is sent again (a done check-in is removed).
 */
object Reminders {
    private const val PREFS = "reminders"
    private const val MAX = 8
    const val CHANNEL = "reminders"

    private fun prefs(c: Context) =
        c.createDeviceProtectedStorageContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun intent(c: Context, slot: Int, r: JSONObject?) = PendingIntent.getBroadcast(
        c, 100 + slot,
        Intent(c, ReminderReceiver::class.java).apply {
            if (r != null) {
                putExtra("id", r.optString("id")); putExtra("title", r.optString("title"))
                putExtra("body", r.optString("body")); putExtra("route", r.optString("route", "#/home"))
            }
        },
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    /** list = [{ id, atMs, title, body, route }] */
    fun schedule(c: Context, list: JSONArray) {
        prefs(c).edit().putString("list", list.toString()).apply()
        apply(c, list)
    }

    fun restore(c: Context) = apply(c, JSONArray(prefs(c).getString("list", "[]")))

    private fun apply(c: Context, list: JSONArray) {
        val am = c.getSystemService(AlarmManager::class.java)
        for (slot in 0 until MAX) am.cancel(intent(c, slot, null))
        val now = System.currentTimeMillis()
        var slot = 0
        for (k in 0 until list.length()) {
            val r = list.getJSONObject(k)
            val at = r.optLong("atMs")
            if (at <= now || slot >= MAX) continue
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, intent(c, slot++, r))
        }
    }

    /** Shown right now (used by the study timer while the app is open in the background). */
    fun show(c: Context, id: String, title: String, body: String, route: String) {
        val nm = c.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CHANNEL, c.getString(R.string.channel_reminders), NotificationManager.IMPORTANCE_DEFAULT))
        val open = PendingIntent.getActivity(c, id.hashCode(),
            Intent(c, MainActivity::class.java).putExtra("route", route)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val n = NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle(title).setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(open).setAutoCancel(true).build()
        try { nm.notify(id.hashCode(), n) } catch (_: SecurityException) { /* notifications not allowed */ }
    }
}

class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        Reminders.show(c, i.getStringExtra("id") ?: "reminder", i.getStringExtra("title") ?: "",
            i.getStringExtra("body") ?: "", i.getStringExtra("route") ?: "#/home")
    }
}
