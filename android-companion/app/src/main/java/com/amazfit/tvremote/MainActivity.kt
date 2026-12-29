package com.amazfit.tvremote

import android.content.Context
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import com.google.android.gms.wearable.MessageClient
import com.google.android.gms.wearable.MessageEvent
import com.google.android.gms.wearable.Wearable
import org.json.JSONObject
import kotlin.math.roundToInt

class MainActivity : AppCompatActivity(), MessageClient.OnMessageReceivedListener {

    private lateinit var prefs: android.content.SharedPreferences
    private lateinit var discovery: TvDiscoveryManager
    private lateinit var atvClient: AndroidTvRemoteClient
    private lateinit var miLinkClient: MiLinkClient
    private lateinit var samLgClient: SamsungLgTvClient
    private lateinit var irClient: IrBlasterClient
    private lateinit var bridgeServer: TvRemoteBridgeServer

    private lateinit var tvConnStatus: TextView
    private lateinit var tvBridgeStatus: TextView
    private lateinit var tvLastKey: TextView
    private lateinit var etIp: EditText
    private lateinit var btnMode: Button
    private lateinit var listDiscovered: LinearLayout

    private val modes = arrayOf("ANDROID_TV", "SAMSUNG", "LG", "IR_BLASTER")
    private val modeLabels = arrayOf(
        "Android TV / Google TV / Mi TV",
        "Samsung Smart TV (Tizen)",
        "LG Smart TV (webOS)",
        "IR Blaster HP (Xiaomi/Redmi)"
    )
    private var modeIdx = 0
    private var irBrandIdx = 0

    @Volatile private var activeTvName = ""
    @Volatile private var activeTvType = "ANDROID_TV"
    @Volatile private var connected = false
    @Volatile private var lastKeySent = "-"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = getSharedPreferences("amazfit_tv_remote", Context.MODE_PRIVATE)
        discovery = TvDiscoveryManager(this)
        atvClient = AndroidTvRemoteClient(this)
        miLinkClient = MiLinkClient().apply {
            setStateCallbacks(
                onReconnect = { msg ->
                    connected = true
                    runOnUiThread { updateStatus(msg, true) }
                },
                onDisconnect = { msg ->
                    connected = false
                    runOnUiThread { updateStatus(msg, false) }
                }
            )
        }
        samLgClient = SamsungLgTvClient(this)
        irClient = IrBlasterClient(this)

        modeIdx = prefs.getInt("mode_idx", 0).coerceIn(modes.indices)
        irBrandIdx = prefs.getInt("ir_brand_idx", 0).coerceIn(irClient.supportedBrands.indices)
        activeTvType = modes[modeIdx]

        setContentView(buildUi())

        val savedIp = prefs.getString("tv_ip", "") ?: ""
        if (savedIp.isNotBlank()) etIp.setText(savedIp)

        bridgeServer = TvRemoteBridgeServer(
            port = 18802,
            getStatus = {
                JSONObject()
                    .put("bridgeOk", true)
                    .put("connected", isAnyTvReady())
                    .put("tvName", activeTvName.ifBlank { modeLabels[modeIdx] })
                    .put("tvType", activeTvType)
                    .put("lastKey", lastKeySent)
            },
            onKey = { code ->
                val ok = dispatchKey(code)
                JSONObject()
                    .put("ok", ok)
                    .put("tvName", activeTvName.ifBlank { modeLabels[modeIdx] })
                    .put("error", if (ok) "" else "TV belum terhubung")
            }
        )
        bridgeServer.start()

        try {
            Wearable.getMessageClient(this).addListener(this)
        } catch (_: Exception) {}

        refreshModeUi()
        if (activeTvType == "IR_BLASTER" && irClient.isAvailable()) {
            connected = true
            activeTvName = "IR ${irClient.supportedBrands[irBrandIdx]}"
            updateStatus("IR Blaster aktif (${irClient.supportedBrands[irBrandIdx]}) — arahkan HP ke TV!", true)
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        discovery.stop()
        atvClient.disconnect()
        miLinkClient.disconnect()
        samLgClient.disconnect()
        bridgeServer.stop()
        try {
            Wearable.getMessageClient(this).removeListener(this)
        } catch (_: Exception) {}
    }

    override fun onMessageReceived(event: MessageEvent) {
        if (event.path == "/tv_key") {
            val code = String(event.data, Charsets.UTF_8).uppercase()
            dispatchKey(code)
        }
    }

    private fun isAnyTvReady(): Boolean = when (activeTvType) {
        "ANDROID_TV" -> miLinkClient.isConnected || atvClient.isConnected
        "SAMSUNG", "LG" -> samLgClient.isConnected
        "IR_BLASTER" -> irClient.isAvailable()
        else -> false
    }

    private fun dispatchKey(code: String): Boolean {
        if (code.isBlank()) return false
        lastKeySent = code
        runOnUiThread { tvLastKey.text = "Tombol terakhir: $code" }
        return when (activeTvType) {
            "ANDROID_TV" -> when {
                miLinkClient.isConnected || miLinkClient.hasTarget() -> miLinkClient.sendKey(code)
                atvClient.isConnected || atvClient.hasTarget() -> atvClient.sendKey(code)
                else -> false
            }
            "SAMSUNG", "LG" -> if (samLgClient.isConnected || samLgClient.hasTarget()) samLgClient.sendKey(code) else false
            "IR_BLASTER" -> irClient.sendKey(irClient.supportedBrands[irBrandIdx], code)
            else -> false
        }
    }

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).roundToInt()

    private fun pill(hex: String, r: Int = 16): GradientDrawable = GradientDrawable().apply {
        setColor(Color.parseColor(hex))
        cornerRadius = dp(r).toFloat()
    }

    private fun buildUi(): View {
        val scroll = ScrollView(this).apply {
            setBackgroundColor(Color.parseColor("#060D17"))
            isFillViewport = true
        }
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(22), dp(18), dp(28))
        }

        root.addView(TextView(this).apply {
            text = "📺 AMAZFIT SMART TV REMOTE"
            textSize = 20f
            setTextColor(Color.parseColor("#00D4FF"))
            gravity = Gravity.CENTER
            paint.isFakeBoldText = true
        })

        tvBridgeStatus = TextView(this).apply {
            text = "⌚ Bridge Jam Aktif (Port 18802 • Amazfit & Wear OS)"
            textSize = 12f
            setTextColor(Color.parseColor("#88E5FF"))
            gravity = Gravity.CENTER
            setPadding(dp(12), dp(6), dp(12), dp(6))
            background = pill("#0E2233", 12)
        }
        root.addView(tvBridgeStatus, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = dp(8) })

        tvConnStatus = TextView(this).apply {
            text = "Status: Belum terhubung ke TV"
            textSize = 14f
            setTextColor(Color.parseColor("#FFCC44"))
            gravity = Gravity.CENTER
            setPadding(dp(12), dp(10), dp(12), dp(10))
            background = pill("#131E2E", 14)
        }
        root.addView(tvConnStatus, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = dp(10) })

        // 1-Tap Wi-Fi TV Scan
        val btnScan = Button(this).apply {
            text = "🔍 CARI SMART TV DI WI-FI"
            isAllCaps = false
            textSize = 15f
            setTextColor(Color.parseColor("#041320"))
            paint.isFakeBoldText = true
            background = pill("#00D4FF", 22)
            setOnClickListener { startTvScan() }
        }
        root.addView(btnScan, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, dp(50)
        ).apply { topMargin = dp(12) })

        listDiscovered = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
        }
        root.addView(listDiscovered, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = dp(6) })

        // Mode & Manual IP Box
        btnMode = Button(this).apply {
            isAllCaps = false
            textSize = 14f
            setTextColor(Color.WHITE)
            background = pill("#14263B", 14)
            setOnClickListener {
                modeIdx = (modeIdx + 1) % modes.size
                prefs.edit().putInt("mode_idx", modeIdx).apply()
                activeTvType = modes[modeIdx]
                refreshModeUi()
            }
        }
        root.addView(btnMode, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, dp(46)
        ).apply { topMargin = dp(12) })

        val ipRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
        }
        etIp = EditText(this).apply {
            hint = "IP TV (misal 192.168.1.15)"
            setHintTextColor(Color.parseColor("#6C859C"))
            setTextColor(Color.WHITE)
            textSize = 15f
            background = pill("#0F1D2E", 14)
            setPadding(dp(14), dp(10), dp(14), dp(10))
            inputType = InputType.TYPE_CLASS_TEXT
        }
        val btnConnect = Button(this).apply {
            text = "HUBUNGKAN"
            isAllCaps = false
            textSize = 13f
            setTextColor(Color.parseColor("#041320"))
            paint.isFakeBoldText = true
            background = pill("#00E59B", 14)
            setOnClickListener { connectCurrentSelection() }
        }
        ipRow.addView(etIp, LinearLayout.LayoutParams(0, dp(48), 1.4f).apply { marginEnd = dp(8) })
        ipRow.addView(btnConnect, LinearLayout.LayoutParams(0, dp(48), 0.9f))
        root.addView(ipRow, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = dp(10) })

        // Quick Phone Remote Pad (for instant testing!)
        tvLastKey = TextView(this).apply {
            text = "Tes Tombol Remote (HP & Jam sinkron):"
            textSize = 13f
            setTextColor(Color.parseColor("#8CA6BE"))
            gravity = Gravity.CENTER
        }
        root.addView(tvLastKey, LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = dp(18) })

        root.addView(makeKeyRow(listOf("POWER" to "POWER", "▲ UP" to "UP", "🔇 MUTE" to "MUTE")))
        root.addView(makeKeyRow(listOf("◀ LEFT" to "LEFT", "● OK" to "OK", "▶ RIGHT" to "RIGHT")))
        root.addView(makeKeyRow(listOf("↩ BACK" to "BACK", "▼ DOWN" to "DOWN", "⌂ HOME" to "HOME")))
        root.addView(makeKeyRow(listOf("🔉 VOL -" to "VOL_DOWN", "⏯ PLAY" to "PLAY_PAUSE", "🔊 VOL +" to "VOL_UP")))

        scroll.addView(root)
        return scroll
    }

    private fun makeKeyRow(keys: List<Pair<String, String>>): View {
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            weightSum = keys.size.toFloat()
        }
        val lpRow = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply { topMargin = dp(8) }
        row.layoutParams = lpRow

        for ((label, code) in keys) {
            val isOk = code == "OK"
            val isPower = code == "POWER"
            val bg = when {
                isOk -> "#00C8FF"
                isPower -> "#7A1622"
                else -> "#142233"
            }
            val fg = if (isOk) Color.parseColor("#041320") else Color.WHITE
            val btn = Button(this).apply {
                text = label
                isAllCaps = false
                textSize = 13f
                setTextColor(fg)
                paint.isFakeBoldText = isOk
                background = pill(bg, 14)
                setOnClickListener {
                    val ok = dispatchKey(code)
                    if (!ok) {
                        Toast.makeText(this@MainActivity, "Hubungkan ke TV dulu ya!", Toast.LENGTH_SHORT).show()
                    }
                }
            }
            row.addView(btn, LinearLayout.LayoutParams(0, dp(48), 1f).apply {
                marginStart = dp(4)
                marginEnd = dp(4)
            })
        }
        return row
    }

    private fun refreshModeUi() {
        val m = modes[modeIdx]
        if (m == "IR_BLASTER") {
            val brand = irClient.supportedBrands[irBrandIdx]
            btnMode.text = "Mode: IR Blaster ($brand) — Tap ganti"
            etIp.hint = if (irClient.isAvailable()) "IR Blaster SIAP (tanpa IP!)" else "HP ini tidak punya IR Blaster"
        } else {
            btnMode.text = "Mode: ${modeLabels[modeIdx]} — Tap ganti"
            etIp.hint = "IP TV (misal 192.168.1.15)"
        }
    }

    private fun startTvScan() {
        listDiscovered.removeAllViews()
        updateStatus("Mencari Smart TV di Wi-Fi yang sama...", false)
        discovery.scan { tvs ->
            runOnUiThread {
                listDiscovered.removeAllViews()
                if (tvs.isEmpty()) return@runOnUiThread
                updateStatus("Ditemukan ${tvs.size} Smart TV — tap untuk hubungkan!", false)
                for (tv in tvs) {
                    val b = Button(this).apply {
                        text = "📺 ${tv.name}  •  ${tv.ip}  [${tv.type}]"
                        isAllCaps = false
                        textSize = 13f
                        setTextColor(Color.parseColor("#00F5A0"))
                        background = pill("#0E2D26", 12)
                        setOnClickListener {
                            etIp.setText(tv.ip)
                            modeIdx = modes.indexOf(tv.type).coerceAtLeast(0)
                            activeTvType = tv.type
                            activeTvName = tv.name
                            prefs.edit().putInt("mode_idx", modeIdx).putString("tv_ip", tv.ip).apply()
                            refreshModeUi()
                            connectCurrentSelection()
                        }
                    }
                    listDiscovered.addView(b, LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT, dp(44)
                    ).apply { topMargin = dp(6) })
                }
            }
        }
    }

    private fun connectCurrentSelection() {
        activeTvType = modes[modeIdx]
        if (activeTvType == "IR_BLASTER") {
            if (!irClient.isAvailable()) {
                updateStatus("HP ini tidak memiliki sensor IR Blaster", false)
                return
            }
            irBrandIdx = (irBrandIdx + 1) % irClient.supportedBrands.size
            prefs.edit().putInt("ir_brand_idx", irBrandIdx).apply()
            val brand = irClient.supportedBrands[irBrandIdx]
            activeTvName = "IR $brand"
            connected = true
            refreshModeUi()
            updateStatus("IR Blaster aktif: $brand (Arahkan HP ke TV)", true)
            return
        }

        val ip = etIp.text.toString().trim()
        if (ip.isBlank()) {
            Toast.makeText(this, "Scan Wi-Fi atau ketik IP TV dulu", Toast.LENGTH_SHORT).show()
            return
        }
        prefs.edit().putString("tv_ip", ip).apply()
        if (activeTvName.isBlank()) activeTvName = "$activeTvType ($ip)"

        atvClient.disconnect()
        miLinkClient.disconnect()
        samLgClient.disconnect()

        when (activeTvType) {
            "ANDROID_TV" -> {
                updateStatus("Menghubungkan ke $activeTvName ($ip)...", false)
                // Try Xiaomi MiLink (TCP 6091, zero pairing!) first; fallback to Android TV Remote v2
                miLinkClient.connect(
                    ip = ip,
                    onSuccess = {
                        connected = true
                        runOnUiThread {
                            updateStatus("TERHUBUNG via MiLink ($ip) — Tanpa PIN, siap dikontrol!", true)
                        }
                    },
                    onUnavailable = {
                        atvClient.connect(
                            ip = ip,
                            onNeedsPairing = {
                                runOnUiThread { startAndroidTvPairing(ip) }
                            },
                            onState = { ok, msg ->
                                connected = ok
                                runOnUiThread { updateStatus(msg, ok) }
                            }
                        )
                    }
                )
            }
            "SAMSUNG" -> {
                updateStatus("Menghubungkan ke Samsung TV $ip...", false)
                samLgClient.connectSamsung(ip) { ok, msg ->
                    connected = ok
                    runOnUiThread { updateStatus(msg, ok) }
                }
            }
            "LG" -> {
                updateStatus("Menghubungkan ke LG webOS TV $ip...", false)
                samLgClient.connectLg(ip) { ok, msg ->
                    connected = ok
                    runOnUiThread { updateStatus(msg, ok) }
                }
            }
        }
    }

    private fun startAndroidTvPairing(ip: String) {
        updateStatus("Meminta kode pairing 6 digit di layar TV...", false)
        atvClient.startPairing(
            ip = ip,
            onPinReady = { msg ->
                runOnUiThread {
                    val input = EditText(this).apply {
                        hint = "Contoh: A1B2C3"
                        inputType = InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS
                    }
                    AlertDialog.Builder(this)
                        .setTitle("Pairing Android TV")
                        .setMessage(msg)
                        .setView(input)
                        .setPositiveButton("Pasangkan") { _, _ ->
                            val pin = input.text.toString().trim()
                            atvClient.submitPairingPin(
                                pinHex = pin,
                                onSuccess = {
                                    runOnUiThread {
                                        Toast.makeText(this, "Pairing berhasil! Menghubungkan...", Toast.LENGTH_SHORT).show()
                                        connectCurrentSelection()
                                    }
                                },
                                onError = { err ->
                                    runOnUiThread { updateStatus(err, false) }
                                }
                            )
                        }
                        .setNegativeButton("Batal", null)
                        .show()
                }
            },
            onError = { err ->
                runOnUiThread { updateStatus(err, false) }
            }
        )
    }

    private fun updateStatus(text: String, ok: Boolean) {
        tvConnStatus.text = text
        tvConnStatus.setTextColor(Color.parseColor(if (ok) "#00F5A0" else "#FFCC44"))
    }
}
