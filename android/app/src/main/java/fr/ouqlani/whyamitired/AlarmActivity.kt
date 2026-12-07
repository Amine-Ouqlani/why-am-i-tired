package fr.ouqlani.whyamitired

import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.os.Bundle
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import java.text.DateFormat
import java.util.Date

/** The ringing screen, shown over the lock screen: "I'm up" or "Snooze 5 min". */
class AlarmActivity : AppCompatActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (android.os.Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true) }
        else @Suppress("DEPRECATION") window.addFlags(
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        // Back does nothing: the alarm must be answered with a button.
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) { override fun handleOnBackPressed() {} })
        draw(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        draw(intent)
    }

    private fun draw(i: Intent) {
        val reason = when (i.getStringExtra("reason")) {
            Night.REASON_MOVEMENT -> R.string.reason_movement
            Night.REASON_SLEEPAPI -> R.string.reason_sleepapi
            Night.REASON_SNOOZE -> R.string.reason_snooze
            else -> R.string.reason_end
        }
        val dp = resources.displayMetrics.density
        fun text(s: String, size: Float, bold: Boolean = false) = TextView(this).apply {
            text = s; textSize = size; setTextColor(Color.WHITE); gravity = Gravity.CENTER
            if (bold) typeface = Typeface.DEFAULT_BOLD
            setPadding(0, (8 * dp).toInt(), 0, (8 * dp).toInt())
        }
        fun button(label: Int, primary: Boolean, onClick: () -> Unit) = Button(this).apply {
            text = getString(label); textSize = 20f; isAllCaps = false
            setTextColor(if (primary) Color.parseColor("#11161D") else Color.WHITE)
            setBackgroundColor(if (primary) Color.parseColor("#F6B26B") else Color.parseColor("#33FFFFFF"))
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (64 * dp).toInt())
                .apply { topMargin = (14 * dp).toInt() }
            setOnClickListener { onClick() }
        }
        setContentView(LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.parseColor("#2A1A0A"))
            setPadding((32 * dp).toInt(), 0, (32 * dp).toInt(), 0)
            addView(text(DateFormat.getTimeInstance(DateFormat.SHORT).format(Date()), 64f))
            addView(text(getString(R.string.ring_title), 26f, true))
            addView(text(getString(reason), 17f))
            addView(button(R.string.up, true) { up() })
            addView(button(R.string.snooze, false) { snooze() })
        })
    }

    private fun up() {
        Night.finish(this)
        stopService(Intent(this, SleepService::class.java))
        // Open the app: the web page saves the night as sleep and shows the movement chart.
        startActivity(Intent(this, MainActivity::class.java).putExtra("route", "#/alarm")
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP))
        finish()
    }

    private fun snooze() {
        Night.snooze(this)
        startService(Intent(this, SleepService::class.java).setAction(SleepService.ACTION_STOP_SOUND))
        finish()
    }
}
