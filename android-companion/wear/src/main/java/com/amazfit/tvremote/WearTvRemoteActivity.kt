package com.amazfit.tvremote

import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import com.google.android.gms.wearable.Wearable
import kotlin.math.roundToInt

class WearTvRemoteActivity : AppCompatActivity() {

    private var mediaTab = false
    private lateinit var tvStatus: TextView
    private lateinit var container: LinearLayout

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(Color.BLACK)
            setPadding(dp(18), dp(14), dp(18), dp(14))
        }
        setContentView(container)
        render()
    }

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).roundToInt()

    private fun pill(hex: String, r: Int = 14): GradientDrawable = GradientDrawable().apply {
        setColor(Color.parseColor(hex))
        cornerRadius = dp(r).toFloat()
    }

    private fun render() {
        container.removeAllViews()
        tvStatus = TextView(this).apply {
            text = "📺 TV REMOTE"
            textSize = 11f
            setTextColor(Color.parseColor("#00D4FF"))
            gravity = Gravity.CENTER
        }
        container.addView(tvStatus)

        if (!mediaTab) {
            container.addView(row(listOf("⏻" to "POWER", "▲" to "UP", "VOL" to "_TAB")))
            container.addView(row(listOf("◀" to "LEFT", "OK" to "OK", "▶" to "RIGHT")))
            container.addView(row(listOf("↩" to "BACK", "▼" to "DOWN", "⌂" to "HOME")))
        } else {
            container.addView(row(listOf("⏻" to "POWER", "MUTE" to "MUTE", "PAD" to "_TAB")))
            container.addView(row(listOf("VOL-" to "VOL_DOWN", "⏯" to "PLAY_PAUSE", "VOL+" to "VOL_UP")))
            container.addView(row(listOf("CH-" to "CH_DOWN", "⏮" to "PREV", "CH+" to "CH_UP")))
        }
    }

    private fun row(items: List<Pair<String, String>>): View {
        val r = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            weightSum = items.size.toFloat()
        }
        r.layoutParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, dp(38)
        ).apply { topMargin = dp(5) }

        for ((label, code) in items) {
            val bg = when (code) {
                "OK", "PLAY_PAUSE" -> "#00C8FF"
                "POWER" -> "#7A1622"
                "_TAB" -> "#103044"
                else -> "#152333"
            }
            val fg = if (code == "OK" || code == "PLAY_PAUSE") Color.parseColor("#041320") else Color.WHITE
            val b = Button(this).apply {
                text = label
                isAllCaps = false
                textSize = 11f
                setTextColor(fg)
                background = pill(bg, 14)
                setPadding(0, 0, 0, 0)
                setOnClickListener {
                    if (code == "_TAB") {
                        mediaTab = !mediaTab
                        render()
                    } else {
                        sendKeyToPhone(code)
                    }
                }
            }
            r.addView(b, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1f).apply {
                marginStart = dp(3)
                marginEnd = dp(3)
            })
        }
        return r
    }

    private fun sendKeyToPhone(code: String) {
        tvStatus.text = "Kirim: $code"
        Wearable.getNodeClient(this).connectedNodes.addOnSuccessListener { nodes ->
            for (n in nodes) {
                Wearable.getMessageClient(this).sendMessage(n.id, "/tv_key", code.toByteArray(Charsets.UTF_8))
            }
        }
    }
}
