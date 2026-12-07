package fr.ouqlani.whyamitired

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import java.text.DateFormat
import java.util.Date
import kotlin.math.sqrt

/**
 * Runs all night as a foreground service (a notification is shown, Android does not kill it).
 *
 * 1. MONITOR: reads the accelerometer. The phone lies on the mattress, so it feels the body moving.
 *    Every 30 s we count the "moves" (shakes clearly above the sensor noise).
 *    People move more in light sleep and when close to waking, and very little in deep sleep.
 *    Inside the wake-up window, a restless moment = ring now (earlier than the end of the window).
 * 2. RING: plays the alarm sound (getting louder), vibrates, and shows the alarm screen over the lock screen.
 *
 * This is an estimate from movement, like other smart-alarm apps, not a medical measurement of sleep phases.
 */
class SleepService : Service(), SensorEventListener {

    companion object {
        const val ACTION_MONITOR = "monitor"
        const val ACTION_RING = "ring"
        const val ACTION_SMART = "smart"     // a sign of light sleep from the Sleep API
        const val ACTION_STOP_SOUND = "stopSound"

        private const val CH_NIGHT = "night"
        private const val CH_ALARM = "alarm"
        private const val NOTIF_ID = 7

        private const val EPOCH_MS = 30_000L
        private const val MOVE_THRESHOLD = 0.25f   // m/s² above gravity = a move (sensor noise is about 0.05)
        private const val MIN_ACTIVE_MOVES = 4     // an epoch with at least this many moves is "restless"…
        private const val RESTLESS_EPOCHS = 2      // …and 2 restless epochs in the last 2 minutes = wake up
        private const val LOOKBACK = 4             // epochs (4 × 30 s = 2 min)
        private const val MAX_LIMIT = 30
        private const val RING_MAX_MS = 15 * 60_000L
        private const val RAMP_MS = 90_000L        // volume goes from quiet to full in 90 s
    }

    private val handler = Handler(Looper.getMainLooper())
    private var sensors: SensorManager? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var player: MediaPlayer? = null

    // movement measurement
    private val gravity = FloatArray(3)
    private var gravityReady = false
    private var movesThisEpoch = 0
    private var bucketMoves = 0
    private val recentEpochs = ArrayDeque<Int>()
    private val allEpochs = ArrayList<Int>()
    private var bucketStart = 0L

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        createChannels()
        when (intent?.action) {
            ACTION_RING -> ring(intent.getStringExtra("reason") ?: Night.REASON_END)
            ACTION_SMART -> if (inWindow() && !Night.isRinging(this)) ring(Night.REASON_SLEEPAPI)
            ACTION_STOP_SOUND -> { stopSound(); if (!Night.isActive(this) || !Night.isRinging(this)) stopSelf() }
            else -> monitor()
        }
        return START_STICKY
    }

    // ---------- monitoring ----------
    private fun monitor() {
        if (!Night.isActive(this)) { stopSelf(); return }
        goForeground(nightNotification())
        if (sensors == null) {
            wakeLock = getSystemService(PowerManager::class.java)
                .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "whyamitired:night")
                .apply { acquire(14 * 3600_000L) }
            sensors = getSystemService(SensorManager::class.java).also { sm ->
                sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)?.let {
                    sm.registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL)  // about 5 readings per second
                }
            }
            bucketStart = System.currentTimeMillis()
            handler.postDelayed(epochTick, EPOCH_MS)
        }
    }

    override fun onSensorChanged(e: SensorEvent) {
        // Low-pass filter = gravity; what is left is the movement.
        val a = 0.9f
        if (!gravityReady) { e.values.copyInto(gravity); gravityReady = true; return }
        for (i in 0..2) gravity[i] = a * gravity[i] + (1 - a) * e.values[i]
        val x = e.values[0] - gravity[0]; val y = e.values[1] - gravity[1]; val z = e.values[2] - gravity[2]
        if (sqrt(x * x + y * y + z * z) > MOVE_THRESHOLD) movesThisEpoch++
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

    private val epochTick = object : Runnable {
        override fun run() {
            val moves = movesThisEpoch
            movesThisEpoch = 0
            bucketMoves += moves
            allEpochs += moves
            recentEpochs.addLast(moves)
            while (recentEpochs.size > LOOKBACK) recentEpochs.removeFirst()

            val now = System.currentTimeMillis()
            if (now - bucketStart >= Night.BUCKET_MS) {
                Night.addBucket(this@SleepService, bucketMoves)
                bucketMoves = 0; bucketStart = now
            }
            if (inWindow() && !Night.isRinging(this@SleepService) && isRestless()) {
                ring(Night.REASON_MOVEMENT); return
            }
            handler.postDelayed(this, EPOCH_MS)
        }
    }

    /** Restless = several epochs in the last 2 minutes clearly above this person's usual night level. */
    private fun isRestless(): Boolean {
        val sorted = allEpochs.sorted()
        val median = if (sorted.isEmpty()) 0 else sorted[sorted.size / 2]
        // At ~5 readings/s an epoch has ~150 readings: cap the limit so a very agitated night can still trigger it.
        val limit = maxOf(MIN_ACTIVE_MOVES, minOf(median * 3, MAX_LIMIT))
        return recentEpochs.count { it >= limit } >= RESTLESS_EPOCHS
    }

    private fun inWindow(): Boolean {
        val now = System.currentTimeMillis()
        return Night.isActive(this) && now >= Night.fromMs(this) && now < Night.toMs(this)
    }

    private fun stopMonitoring() {
        handler.removeCallbacks(epochTick)
        sensors?.unregisterListener(this); sensors = null
        if (bucketMoves > 0) { Night.addBucket(this, bucketMoves); bucketMoves = 0 }
    }

    // ---------- ringing ----------
    private fun ring(reason: String) {
        if (!Night.isActive(this)) { stopSelf(); return }
        stopMonitoring()
        Night.markRinging(this, reason)
        goForeground(alarmNotification(reason))
        startActivitySafely(reason)
        playSound()
        handler.postDelayed({ stopSound() }, RING_MAX_MS)
    }

    private fun startActivitySafely(reason: String) {
        // Android normally shows the full-screen notification; starting it directly also works when allowed.
        try { startActivity(alarmIntent(reason).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (_: Exception) {}
    }

    private fun playSound() {
        stopSound()
        val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
        player = MediaPlayer().apply {
            setAudioAttributes(AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
            setDataSource(this@SleepService, uri)
            isLooping = true
            setVolume(0.05f, 0.05f)
            prepare(); start()
        }
        val began = System.currentTimeMillis()
        handler.post(object : Runnable {
            override fun run() {
                val p = player ?: return
                val v = (0.05f + 0.95f * ((System.currentTimeMillis() - began).toFloat() / RAMP_MS)).coerceAtMost(1f)
                p.setVolume(v, v)
                if (v < 1f) handler.postDelayed(this, 1000)
            }
        })
        val vib = getSystemService(Vibrator::class.java)
        vib?.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 400, 1600), 0))
    }

    private fun stopSound() {
        player?.run { try { stop() } catch (_: Exception) {}; release() }
        player = null
        getSystemService(Vibrator::class.java)?.cancel()
    }

    override fun onDestroy() {
        stopMonitoring()
        stopSound()
        handler.removeCallbacksAndMessages(null)
        wakeLock?.let { if (it.isHeld) it.release() }
        super.onDestroy()
    }

    // ---------- notifications ----------
    private fun createChannels() {
        val nm = getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CH_NIGHT, getString(R.string.channel_night), NotificationManager.IMPORTANCE_LOW))
        nm.createNotificationChannel(NotificationChannel(CH_ALARM, getString(R.string.channel_alarm), NotificationManager.IMPORTANCE_HIGH).apply {
            setSound(null, null)  // the service plays the sound itself (with a rising volume)
        })
    }

    private fun goForeground(n: Notification) {
        val type = if (Build.VERSION.SDK_INT >= 34) ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH else 0
        ServiceCompat.startForeground(this, NOTIF_ID, n, type)
    }

    private fun fmt(ms: Long) = DateFormat.getTimeInstance(DateFormat.SHORT).format(Date(ms))

    private fun nightNotification(): Notification {
        val open = PendingIntent.getActivity(this, 10, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        return NotificationCompat.Builder(this, CH_NIGHT)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(getString(R.string.night_title))
            .setContentText(getString(R.string.night_text, fmt(Night.fromMs(this)), fmt(Night.toMs(this))))
            .setOngoing(true).setContentIntent(open).build()
    }

    private fun alarmIntent(reason: String) = Intent(this, AlarmActivity::class.java).putExtra("reason", reason)

    private fun alarmNotification(reason: String): Notification {
        val full = PendingIntent.getActivity(this, 11, alarmIntent(reason), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        return NotificationCompat.Builder(this, CH_ALARM)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(getString(R.string.ring_title))
            .setContentText(getString(R.string.ring_text))
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setFullScreenIntent(full, true)
            .setContentIntent(full)
            .setOngoing(true).build()
    }
}

/** Fired by the system alarm clock (end of window or end of snooze). */
class AlarmReceiver : android.content.BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (!Night.isActive(c)) return
        val s = Intent(c, SleepService::class.java).setAction(SleepService.ACTION_RING)
            .putExtra("reason", i.getStringExtra("reason") ?: Night.REASON_END)
        androidx.core.content.ContextCompat.startForegroundService(c, s)
    }
}
