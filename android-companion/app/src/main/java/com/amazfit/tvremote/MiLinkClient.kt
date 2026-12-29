package com.amazfit.tvremote

import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.Socket
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

/**
 * Xiaomi MiLink Remote Protocol (com.mitv.milinkservice, TCP port 6091).
 * Works on Xiaomi Mi Box 4 / Mi Box S / Mi TV with ZERO pairing & ZERO TLS!
 */
class MiLinkClient {

    private val executor = Executors.newSingleThreadExecutor()
    private var heartbeatExec: ScheduledExecutorService? = null
    private var socket: Socket? = null
    private var out: OutputStream? = null
    private val seqId = AtomicInteger(1)

    @Volatile var isConnected: Boolean = false
        private set

    fun disconnect() {
        isConnected = false
        try { heartbeatExec?.shutdownNow() } catch (_: Exception) {}
        heartbeatExec = null
        try { socket?.close() } catch (_: Exception) {}
        socket = null
        out = null
    }

    fun connect(ip: String, onSuccess: () -> Unit, onUnavailable: () -> Unit) {
        disconnect()
        executor.execute {
            try {
                val s = Socket()
                s.tcpNoDelay = true
                s.keepAlive = true
                s.connect(InetSocketAddress(ip, 6091), 2500)
                socket = s
                out = s.outputStream
                isConnected = true

                // Send initial heartbeat [type=2, len=0, 0]
                sendRaw(byteArrayOf(2, 0, 0))

                // Periodic heartbeat every 5 seconds to keep MiLink alive
                val hb = Executors.newSingleThreadScheduledExecutor()
                heartbeatExec = hb
                hb.scheduleAtFixedRate({
                    if (isConnected) {
                        try {
                            sendRaw(byteArrayOf(2, 0, 0))
                        } catch (_: Exception) {
                            isConnected = false
                        }
                    }
                }, 5, 5, TimeUnit.SECONDS)

                // Drain TV responses in background
                Executors.newSingleThreadExecutor().execute {
                    try {
                        val buf = ByteArray(1024)
                        val inp = s.inputStream
                        while (isConnected && !s.isClosed) {
                            val n = inp.read(buf)
                            if (n < 0) break
                        }
                    } catch (_: Exception) {
                    } finally {
                        isConnected = false
                    }
                }

                onSuccess()
            } catch (_: Exception) {
                disconnect()
                onUnavailable()
            }
        }
    }

    fun sendKey(code: String): Boolean {
        if (!isConnected || out == null) return false
        val keyCode = mapAndroidKeyCode(code) ?: return false
        executor.execute {
            try {
                sendRaw(buildKeyFrame(seqId.getAndIncrement(), keyCode, action = 0)) // ACTION_DOWN
                Thread.sleep(40)
                sendRaw(buildKeyFrame(seqId.getAndIncrement(), keyCode, action = 1)) // ACTION_UP
            } catch (_: Exception) {
                isConnected = false
            }
        }
        return true
    }

    @Synchronized
    private fun sendRaw(bytes: ByteArray) {
        val os = out ?: return
        os.write(bytes)
        os.flush()
    }

    private fun buildKeyFrame(id: Int, keyCode: Int, action: Int): ByteArray {
        val tlvBaos = ByteArrayOutputStream()
        val tlv = DataOutputStream(tlvBaos)
        // TLV tags: 1=meta, 2=action, 3=keycode, 4=scancode, 5=repeat, 6=flags (i32)
        //           7=downTime, 8=eventTime (i64, MUST BE 0!), 10=deviceId (-1), 11=source (0x101)
        tlv.writeByte(1); tlv.writeInt(0)
        tlv.writeByte(2); tlv.writeInt(action)
        tlv.writeByte(3); tlv.writeInt(keyCode)
        tlv.writeByte(4); tlv.writeInt(0)
        tlv.writeByte(5); tlv.writeInt(0)
        tlv.writeByte(6); tlv.writeInt(0)
        tlv.writeByte(7); tlv.writeLong(0L)
        tlv.writeByte(8); tlv.writeLong(0L)
        tlv.writeByte(10); tlv.writeInt(-1)
        tlv.writeByte(11); tlv.writeInt(0x101)
        val data = tlvBaos.toByteArray()

        val bodyBaos = ByteArrayOutputStream()
        val body = DataOutputStream(bodyBaos)
        body.writeByte(1) // code = 1 (send)
        body.writeInt(id)
        body.writeShort(data.size)
        body.write(data)
        val bodyBytes = bodyBaos.toByteArray()

        val frameBaos = ByteArrayOutputStream()
        val frame = DataOutputStream(frameBaos)
        frame.writeByte(4) // FRAME_KEY = 4
        frame.writeShort(bodyBytes.size)
        frame.write(bodyBytes)
        return frameBaos.toByteArray()
    }

    private fun mapAndroidKeyCode(code: String): Int? = when (code) {
        "UP" -> 19
        "DOWN" -> 20
        "LEFT" -> 21
        "RIGHT" -> 22
        "OK" -> 23
        "BACK" -> 4
        "HOME" -> 3
        "VOL_UP" -> 24
        "VOL_DOWN" -> 25
        "MUTE" -> 164
        "POWER" -> 26
        "CH_UP" -> 166
        "CH_DOWN" -> 167
        "PLAY_PAUSE" -> 85
        "PREV" -> 88
        "NEXT" -> 87
        "MENU" -> 82
        "INPUT" -> 178
        else -> null
    }
}
