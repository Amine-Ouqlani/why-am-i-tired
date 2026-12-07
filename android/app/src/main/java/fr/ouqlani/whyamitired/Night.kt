package fr.ouqlani.whyamitired

import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import com.google.android.gms.location.ActivityRecognition
import com.google.android.gms.location.SleepSegmentRequest
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar

/**
 * One night of the smart alarm: when it started, the wake-up window, and what was measured.
 * Everything is stored on the phone only (SharedPreferences), like the web app's data.
 *
 * Safety rule: as soon as the night starts, a SYSTEM alarm clock is set for the END of the window.
 * That alarm rings even if the phone is locked or the app is killed.
 * The "smart" part (motion sensor + Google Sleep API) can only make it ring EARLIER, inside the window.
 */
object Night {
    private const val PREFS = "night"
    const val SNOOZE_MS = 5 * 60_000L
    const val BUCKET_MS = 5 * 60_000L          // movement is summed per 5 minutes for the morning chart

    const val REASON_MOVEMENT = "movement"
    const val REASON_SLEEPAPI = "sleepapi"
    const val REASON_END = "end"
    const val REASON_SNOOZE = "snooze"

    // "Device protected" storage can be read right after a restart, even before the phone is unlocked:
    // the alarm must survive a night-time restart (automatic update…).
    private fun prefs(c: Context) =
        c.createDeviceProtectedStorageContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun isActive(c: Context) = prefs(c).getBoolean("active", false)
    fun startMs(c: Context) = prefs(c).getLong("startMs", 0)
    fun fromMs(c: Context) = prefs(c).getLong("fromMs", 0)
    fun toMs(c: Context) = prefs(c).getLong("toMs", 0)
    fun isRinging(c: Context) = prefs(c).getBoolean("ringing", false)

    /** "07:00" -> the next 07:00 after [after] (today or tomorrow). */
    fun nextTime(hhmm: String, after: Long): Long {
        val (h, m) = hhmm.split(":").map { it.toInt() }
        val cal = Calendar.getInstance().apply {
            timeInMillis = after
            set(Calendar.HOUR_OF_DAY, h); set(Calendar.MINUTE, m)
            set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
        }
        if (cal.timeInMillis <= after) cal.add(Calendar.DAY_OF_MONTH, 1)
        return cal.timeInMillis
    }

    /** Start the night. Returns the window, or an error message for the web page. */
    fun start(c: Context, from: String, to: String): JSONObject {
        val now = System.currentTimeMillis()
        val fromMs = nextTime(from, now)
        var toMs = nextTime(to, now)
        if (toMs < fromMs) toMs += 24 * 3600_000L
        if (toMs - fromMs > 2 * 3600_000L) return JSONObject().put("ok", false).put("error", "window")

        prefs(c).edit().clear()
            .putBoolean("active", true).putLong("startMs", now)
            .putLong("fromMs", fromMs).putLong("toMs", toMs)
            .putString("buckets", "[]").apply()

        setSystemAlarm(c, toMs, REASON_END)   // the guaranteed alarm
        ContextCompat.startForegroundService(c, Intent(c, SleepService::class.java).setAction(SleepService.ACTION_MONITOR))
        startSleepApi(c)
        return JSONObject().put("ok", true).put("fromMs", fromMs).put("toMs", toMs)
    }

    fun cancel(c: Context) {
        cancelSystemAlarm(c)
        stopSleepApi(c)
        c.stopService(Intent(c, SleepService::class.java))
        prefs(c).edit().putBoolean("active", false).putBoolean("ringing", false).apply()
    }

    fun snooze(c: Context) {
        prefs(c).edit().putBoolean("ringing", false).apply()
        setSystemAlarm(c, System.currentTimeMillis() + SNOOZE_MS, REASON_SNOOZE)
    }

    /** "I'm up": the night is over. Its summary is kept until the web page saves it. */
    fun finish(c: Context) {
        val p = prefs(c)
        val summary = JSONObject()
            .put("startMs", p.getLong("startMs", 0))
            .put("wakeMs", System.currentTimeMillis())
            .put("fromMs", p.getLong("fromMs", 0))
            .put("toMs", p.getLong("toMs", 0))
            .put("reason", p.getString("reason", REASON_END))
            .put("bucketMs", BUCKET_MS)
            .put("movement", JSONArray(p.getString("buckets", "[]")))
            .put("sleepApi", JSONArray(p.getString("sleepApi", "[]")))
        cancelSystemAlarm(c)
        stopSleepApi(c)
        p.edit().putBoolean("active", false).putBoolean("ringing", false)
            .putString("lastNight", summary.toString()).apply()
    }

    /** Puts the alarm volume at 70 % (it was at 0). */
    fun fixVolume(c: Context) {
        val audio = c.getSystemService(android.media.AudioManager::class.java)
        val max = audio.getStreamMaxVolume(android.media.AudioManager.STREAM_ALARM)
        audio.setStreamVolume(android.media.AudioManager.STREAM_ALARM, (max * 0.7).toInt().coerceAtLeast(1), android.media.AudioManager.FLAG_SHOW_UI)
    }

    fun lastNight(c: Context): String? = prefs(c).getString("lastNight", null)
    fun clearLastNight(c: Context) = prefs(c).edit().remove("lastNight").apply()

    fun markRinging(c: Context, reason: String) {
        val p = prefs(c)
        // Keep the FIRST reason of the morning (a snooze does not erase why it rang).
        val keep = if (reason == REASON_SNOOZE) p.getString("reason", reason) else reason
        p.edit().putBoolean("ringing", true).putString("reason", keep).apply()
    }

    fun addBucket(c: Context, moves: Int) {
        val p = prefs(c)
        val arr = JSONArray(p.getString("buckets", "[]")).put(moves)
        p.edit().putString("buckets", arr.toString()).apply()
    }

    fun addSleepApi(c: Context, timeMs: Long, confidence: Int) {
        val p = prefs(c)
        val arr = JSONArray(p.getString("sleepApi", "[]")).put(JSONObject().put("t", timeMs).put("c", confidence))
        p.edit().putString("sleepApi", arr.toString()).apply()
    }

    // ---------- system alarm (rings even if the app is killed) ----------
    private fun ringIntent(c: Context, reason: String) = PendingIntent.getBroadcast(
        c, 1, Intent(c, AlarmReceiver::class.java).putExtra("reason", reason),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    private fun setSystemAlarm(c: Context, atMs: Long, reason: String) {
        prefs(c).edit().putLong("nextRingMs", atMs).putString("nextRingReason", reason).apply()
        val am = c.getSystemService(AlarmManager::class.java)
        val show = PendingIntent.getActivity(c, 2, Intent(c, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        am.setAlarmClock(AlarmManager.AlarmClockInfo(atMs, show), ringIntent(c, reason))
    }

    private fun cancelSystemAlarm(c: Context) {
        c.getSystemService(AlarmManager::class.java).cancel(ringIntent(c, REASON_END))
    }

    /**
     * After a restart or an app update, Android forgets alarms and stops services: set them again.
     * If the ring time has already passed (the phone was off), ring now.
     */
    fun restore(c: Context) {
        if (!isActive(c)) return
        val p = prefs(c)
        val at = p.getLong("nextRingMs", toMs(c))
        val reason = p.getString("nextRingReason", REASON_END) ?: REASON_END
        val now = System.currentTimeMillis()
        if (at <= now) {
            ContextCompat.startForegroundService(c, Intent(c, SleepService::class.java)
                .setAction(SleepService.ACTION_RING).putExtra("reason", reason))
            return
        }
        setSystemAlarm(c, at, reason)
        if (!isRinging(c) && reason != REASON_SNOOZE) {
            ContextCompat.startForegroundService(c, Intent(c, SleepService::class.java).setAction(SleepService.ACTION_MONITOR))
            startSleepApi(c)
        }
    }

    // ---------- Google Sleep API (Play services) ----------
    private fun sleepApiIntent(c: Context) = PendingIntent.getBroadcast(
        c, 3, Intent(c, SleepApiReceiver::class.java),
        PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0))

    fun hasActivityPermission(c: Context) = Build.VERSION.SDK_INT < 29 ||
        ContextCompat.checkSelfPermission(c, android.Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED

    private fun startSleepApi(c: Context) {
        if (!hasActivityPermission(c)) return
        try {
            ActivityRecognition.getClient(c).requestSleepSegmentUpdates(
                sleepApiIntent(c), SleepSegmentRequest(SleepSegmentRequest.CLASSIFY_EVENTS_ONLY))
        } catch (_: Exception) { /* no Play services: the motion sensor still works */ }
    }

    private fun stopSleepApi(c: Context) {
        try { ActivityRecognition.getClient(c).removeSleepSegmentUpdates(sleepApiIntent(c)) } catch (_: Exception) {}
    }

    // ---------- what may stop the alarm from working ----------
    fun problems(c: Context): JSONArray {
        val list = JSONArray()
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(c, android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            list.put("notifications")
        if (Build.VERSION.SDK_INT >= 34 && !c.getSystemService(NotificationManager::class.java).canUseFullScreenIntent())
            list.put("fullscreen")
        if (Build.VERSION.SDK_INT >= 31 && !c.getSystemService(AlarmManager::class.java).canScheduleExactAlarms())
            list.put("exact")
        if (!hasActivityPermission(c)) list.put("activity")
        val audio = c.getSystemService(android.media.AudioManager::class.java)
        if (audio.getStreamVolume(android.media.AudioManager.STREAM_ALARM) == 0) list.put("volume")
        return list
    }
}
