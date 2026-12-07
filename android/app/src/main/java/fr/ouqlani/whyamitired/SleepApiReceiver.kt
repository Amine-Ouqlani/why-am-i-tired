package fr.ouqlani.whyamitired

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.google.android.gms.location.SleepClassifyEvent

/**
 * Google Sleep API (Play services): about every 10 minutes, Android sends a "confidence that the
 * user is asleep" (0–100), estimated from motion, light and phone use.
 * It arrives too rarely to decide alone, so it is a second signal next to our own motion sensor:
 * inside the wake-up window, a low confidence (≤ 30) means light sleep or already awake → ring.
 */
class SleepApiReceiver : BroadcastReceiver() {
    companion object { const val LIGHT_SLEEP_CONFIDENCE = 30 }

    override fun onReceive(c: Context, intent: Intent) {
        if (!Night.isActive(c) || !SleepClassifyEvent.hasEvents(intent)) return
        val events = SleepClassifyEvent.extractEvents(intent)
        events.forEach { Night.addSleepApi(c, it.timestampMillis, it.confidence) }
        val last = events.maxByOrNull { it.timestampMillis } ?: return
        val now = System.currentTimeMillis()
        val inWindow = now >= Night.fromMs(c) && now < Night.toMs(c)
        if (inWindow && last.confidence <= LIGHT_SLEEP_CONFIDENCE && !Night.isRinging(c)) {
            try {
                c.startService(Intent(c, SleepService::class.java).setAction(SleepService.ACTION_SMART))
            } catch (_: Exception) { /* service not running: the system alarm still rings at the end of the window */ }
        }
    }
}
