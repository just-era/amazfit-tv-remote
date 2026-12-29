package com.amazfit.tvremote

import android.content.Context
import android.util.Base64
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONArray
import org.json.JSONObject
import java.security.SecureRandom
import java.security.cert.X509Certificate
import java.util.concurrent.TimeUnit
import javax.net.ssl.SSLContext
import javax.net.ssl.X509TrustManager

class SamsungLgTvClient(private val context: Context) {

    private val prefs = context.getSharedPreferences("tv_tokens", Context.MODE_PRIVATE)
    private val client: OkHttpClient = buildTrustAllClient()

    private var activeWs: WebSocket? = null
    private var lgPointerWs: WebSocket? = null
    private var activeType: String = ""
    private var activeIp: String = ""
    @Volatile private var lgMuted: Boolean = false
    @Volatile var isConnected: Boolean = false
        private set

    private var onStateChange: ((Boolean, String) -> Unit)? = null

    private fun buildTrustAllClient(): OkHttpClient {
        val tm = object : X509TrustManager {
            override fun checkClientTrusted(chain: Array<out X509Certificate>?, authType: String?) {}
            override fun checkServerTrusted(chain: Array<out X509Certificate>?, authType: String?) {}
            override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
        }
        val ssl = SSLContext.getInstance("TLS").apply {
            init(null, arrayOf(tm), SecureRandom())
        }
        return OkHttpClient.Builder()
            .sslSocketFactory(ssl.socketFactory, tm)
            .hostnameVerifier { _, _ -> true }
            .connectTimeout(5, TimeUnit.SECONDS)
            .readTimeout(0, TimeUnit.MILLISECONDS)
            .pingInterval(15, TimeUnit.SECONDS)
            .build()
    }

    fun disconnect() {
        isConnected = false
        try { activeWs?.close(1000, "bye") } catch (_: Exception) {}
        try { lgPointerWs?.close(1000, "bye") } catch (_: Exception) {}
        activeWs = null
        lgPointerWs = null
    }

    fun connectSamsung(ip: String, onState: (Boolean, String) -> Unit) {
        disconnect()
        activeType = "SAMSUNG"
        activeIp = ip
        onStateChange = onState

        val nameB64 = Base64.encodeToString("Amazfit TV Remote".toByteArray(), Base64.NO_WRAP)
        val token = prefs.getString("samsung_token_$ip", "") ?: ""
        val tokenParam = if (token.isNotBlank()) "&token=$token" else ""

        // Try secure port 8002 first (2018+ Tizen), fallback to 8001 on failure
        openSamsungSocket("wss://$ip:8002/api/v2/channels/samsung.remote.control?name=$nameB64$tokenParam", fallbackUrl = "ws://$ip:8001/api/v2/channels/samsung.remote.control?name=$nameB64")
    }

    private fun openSamsungSocket(url: String, fallbackUrl: String?) {
        val req = Request.Builder().url(url).build()
        activeWs = client.newWebSocket(req, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                isConnected = true
                onStateChange?.invoke(true, "Terhubung ke Samsung TV ($activeIp) — klik Izinkan di TV jika muncul")
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                try {
                    val obj = JSONObject(text)
                    val ev = obj.optString("event")
                    if (ev == "ms.channel.connect") {
                        val tok = obj.optJSONObject("data")?.optString("token")
                        if (!tok.isNullOrBlank()) {
                            prefs.edit().putString("samsung_token_$activeIp", tok).apply()
                        }
                        isConnected = true
                        onStateChange?.invoke(true, "Samsung TV siap dikontrol!")
                    } else if (ev == "ms.channel.unauthorized") {
                        onStateChange?.invoke(false, "Klik 'Izinkan / Allow' di layar Samsung TV")
                    }
                } catch (_: Exception) {}
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                if (fallbackUrl != null) {
                    openSamsungSocket(fallbackUrl, null)
                } else {
                    isConnected = false
                    onStateChange?.invoke(false, "Gagal konek Samsung TV: ${t.message}")
                }
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                isConnected = false
            }
        })
    }

    fun connectLg(ip: String, onState: (Boolean, String) -> Unit) {
        disconnect()
        activeType = "LG"
        activeIp = ip
        onStateChange = onState

        val req = Request.Builder().url("ws://$ip:3000").build()
        activeWs = client.newWebSocket(req, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                val clientKey = prefs.getString("lg_key_$ip", "") ?: ""
                val perms = JSONArray(listOf(
                    "LAUNCH", "LAUNCH_WEBAPP", "CONTROL_AUDIO", "CONTROL_DISPLAY",
                    "CONTROL_INPUT_JOYSTICK", "CONTROL_INPUT_MEDIA_PLAYBACK",
                    "CONTROL_INPUT_TV", "CONTROL_POWER", "CONTROL_INPUT_MEDIA_RECORDING"
                ))
                val manifest = JSONObject().put("manifestVersion", 1).put("permissions", perms)
                val payload = JSONObject()
                    .put("forcePairing", false)
                    .put("pairingType", "PROMPT")
                    .put("manifest", manifest)
                if (clientKey.isNotBlank()) payload.put("client-key", clientKey)

                val reg = JSONObject()
                    .put("type", "register")
                    .put("id", "reg_1")
                    .put("payload", payload)
                webSocket.send(reg.toString())
                onStateChange?.invoke(false, "Menunggu izin di layar LG TV...")
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                try {
                    val obj = JSONObject(text)
                    val type = obj.optString("type")
                    val id = obj.optString("id")
                    if (type == "registered") {
                        val key = obj.optJSONObject("payload")?.optString("client-key")
                        if (!key.isNullOrBlank()) {
                            prefs.edit().putString("lg_key_$activeIp", key).apply()
                        }
                        isConnected = true
                        onStateChange?.invoke(true, "LG webOS TV siap dikontrol!")
                        // Request pointer input socket for D-Pad buttons
                        val ptrReq = JSONObject()
                            .put("type", "request")
                            .put("id", "ptr_1")
                            .put("uri", "ssap://com.webos.service.networkinput/getPointerInputSocket")
                        webSocket.send(ptrReq.toString())
                    } else if (id == "ptr_1") {
                        val sockPath = obj.optJSONObject("payload")?.optString("socketPath")
                        if (!sockPath.isNullOrBlank()) {
                            lgPointerWs = client.newWebSocket(Request.Builder().url(sockPath).build(), object : WebSocketListener() {})
                        }
                    }
                } catch (_: Exception) {}
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                isConnected = false
                onStateChange?.invoke(false, "Gagal konek LG TV: ${t.message}")
            }
        })
    }

    fun sendKey(code: String): Boolean {
        val ws = activeWs ?: return false
        if (!isConnected) return false
        return if (activeType == "SAMSUNG") {
            val sKey = mapSamsungKey(code) ?: return false
            val msg = JSONObject()
                .put("method", "ms.remote.control")
                .put("params", JSONObject()
                    .put("Cmd", "Click")
                    .put("DataOfCmd", sKey)
                    .put("Option", "false")
                    .put("TypeOfRemote", "SendRemoteKey"))
            ws.send(msg.toString())
        } else if (activeType == "LG") {
            sendLgKey(ws, code)
        } else {
            false
        }
    }

    private fun mapSamsungKey(code: String): String? = when (code) {
        "UP" -> "KEY_UP"
        "DOWN" -> "KEY_DOWN"
        "LEFT" -> "KEY_LEFT"
        "RIGHT" -> "KEY_RIGHT"
        "OK" -> "KEY_ENTER"
        "BACK" -> "KEY_RETURN"
        "HOME" -> "KEY_HOME"
        "VOL_UP" -> "KEY_VOLUP"
        "VOL_DOWN" -> "KEY_VOLDOWN"
        "MUTE" -> "KEY_MUTE"
        "POWER" -> "KEY_POWER"
        "CH_UP" -> "KEY_CHUP"
        "CH_DOWN" -> "KEY_CHDOWN"
        "PLAY_PAUSE" -> "KEY_PLAY_PAUSE"
        "PREV" -> "KEY_REWIND"
        "NEXT" -> "KEY_FF"
        "MENU" -> "KEY_MENU"
        "INPUT" -> "KEY_SOURCE"
        else -> null
    }

    private fun sendLgKey(ws: WebSocket, code: String): Boolean {
        val ssapUri = when (code) {
            "VOL_UP" -> "ssap://audio/volumeUp"
            "VOL_DOWN" -> "ssap://audio/volumeDown"
            "MUTE" -> "ssap://audio/setMute"
            "POWER" -> "ssap://system/turnOff"
            "CH_UP" -> "ssap://tv/channelUp"
            "CH_DOWN" -> "ssap://tv/channelDown"
            "PLAY_PAUSE" -> "ssap://media.controls/play"
            "PREV" -> "ssap://media.controls/rewind"
            "NEXT" -> "ssap://media.controls/fastForward"
            else -> null
        }
        if (ssapUri != null) {
            val obj = JSONObject().put("type", "request").put("id", "k_${System.currentTimeMillis()}").put("uri", ssapUri)
            if (code == "MUTE") {
                lgMuted = !lgMuted
                obj.put("payload", JSONObject().put("mute", lgMuted))
            }
            return ws.send(obj.toString())
        }
        val ptrBtn = when (code) {
            "UP" -> "UP"
            "DOWN" -> "DOWN"
            "LEFT" -> "LEFT"
            "RIGHT" -> "RIGHT"
            "OK" -> "ENTER"
            "BACK" -> "BACK"
            "HOME" -> "HOME"
            "MENU" -> "MENU"
            "INPUT" -> "LIST"
            else -> return false
        }
        return lgPointerWs?.send("type:button\nname:$ptrBtn\n\n") ?: false
    }

    fun launchApp(appKey: String): Boolean {
        val ws = activeWs ?: return false
        if (!isConnected) return false
        val normalized = appKey.uppercase()
        return if (activeType == "SAMSUNG") {
            val appId = when (normalized) {
                "YOUTUBE" -> "111299001912"
                "NETFLIX" -> "3201907018807"
                "SPOTIFY" -> "3201606009684"
                "PRIME" -> "3201512006785"
                else -> return false
            }
            val msg = JSONObject()
                .put("method", "ms.channel.emit")
                .put("params", JSONObject()
                    .put("event", "ed.apps.launch")
                    .put("to", "host")
                    .put("data", JSONObject()
                        .put("appId", appId)
                        .put("action_type", "DEEP_LINK")))
            ws.send(msg.toString())
        } else if (activeType == "LG") {
            val appId = when (normalized) {
                "YOUTUBE" -> "youtube.leanback.v4"
                "NETFLIX" -> "netflix"
                "SPOTIFY" -> "spotify-beehive"
                "PRIME" -> "amazon"
                "INPUT" -> "com.webos.app.hdmi1"
                else -> return false
            }
            val obj = JSONObject()
                .put("type", "request")
                .put("id", "app_${System.currentTimeMillis()}")
                .put("uri", "ssap://system.launcher/launch")
                .put("payload", JSONObject().put("id", appId))
            ws.send(obj.toString())
        } else {
            false
        }
    }
}
