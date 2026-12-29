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
 *
 * Includes session-epoch guards against stale reader/heartbeat threads and
 * transparent auto-reconnect if a TV firmware closes the socket after a command.
 */
class MiLinkClient {

    private val sendExec = Executors.newSingleThreadExecutor()
    private val readerExec = Executors.newCachedThreadPool()
    private var heartbeatExec: ScheduledExecutorService? = null

    private val sessionEpoch = AtomicInteger(0)
    private val seqId = AtomicInteger(1)
    private val writeLock = Any()

    @Volatile private var socket: Socket? = null
    @Volatile private var out: OutputStream? = null
    @Volatile private var targetIp: String = ""
    @Volatile private var manualDisconnect: Boolean = false
    @Volatile private var onDisconnectCallback: ((String) -> Unit)? = null
    @Volatile private var onReconnectCallback: ((String) -> Unit)? = null

    @Volatile var isConnected: Boolean = false
        private set

    fun hasTarget(): Boolean = targetIp.isNotBlank()

    fun setStateCallbacks(
        onReconnect: (String) -> Unit,
        onDisconnect: (String) -> Unit
    ) {
        onReconnectCallback = onReconnect
        onDisconnectCallback = onDisconnect
    }

    fun disconnect() {
        manualDisconnect = true
        sessionEpoch.incrementAndGet()
        isConnected = false
        targetIp = ""
        closeCurrentSocket()
    }

    private fun closeCurrentSocket() {
        try { heartbeatExec?.shutdownNow() } catch (_: Exception) {}
        heartbeatExec = null
        val oldSock = socket
        socket = null
        out = null
        try { oldSock?.close() } catch (_: Exception) {}
    }

    fun connect(ip: String, onSuccess: () -> Unit, onUnavailable: () -> Unit) {
        manualDisconnect = false
        targetIp = ip
        val epoch = sessionEpoch.incrementAndGet()
        closeCurrentSocket()

        sendExec.execute {
            if (epoch != sessionEpoch.get()) return@execute
            val ok = openSocketSync(ip, epoch)
            if (ok) {
                onSuccess()
            } else if (epoch == sessionEpoch.get()) {
                isConnected = false
                targetIp = ""
                onUnavailable()
            }
        }
    }

    private fun openSocketSync(ip: String, epoch: Int): Boolean {
        return try {
            closeCurrentSocket()
            val s = Socket()
            s.tcpNoDelay = true
            s.keepAlive = true
            s.connect(InetSocketAddress(ip, 6091), 2500)

            if (epoch != sessionEpoch.get() || manualDisconnect) {
                try { s.close() } catch (_: Exception) {}
                return false
            }

            synchronized(writeLock) {
                socket = s
                out = s.outputStream
                isConnected = true
                // Initial heartbeat [type=2, len=0, 0]
                sendRawLocked(s.outputStream, byteArrayOf(2, 0, 0))
            }

            // Periodic heartbeat every 4 seconds (guards epoch so stale timers never kill new sockets)
            val hb = Executors.newSingleThreadScheduledExecutor()
            heartbeatExec = hb
            hb.scheduleAtFixedRate({
                if (epoch != sessionEpoch.get() || manualDisconnect) {
                    hb.shutdownNow()
                    return@scheduleAtFixedRate
                }
                val activeOut = out
                if (isConnected && activeOut != null) {
                    try {
                        synchronized(writeLock) {
                            sendRawLocked(activeOut, byteArrayOf(2, 0, 0))
                        }
                    } catch (e: Exception) {
                        handleSocketDrop(epoch, s, "Heartbeat gagal: ${e.message ?: e.javaClass.simpleName}")
                    }
                }
            }, 4, 4, TimeUnit.SECONDS)

            // Drain TV responses in background (tracks epoch so old sockets never clobber new state)
            readerExec.execute {
                var reason = "TV menutup koneksi (EOF)"
                try {
                    val buf = ByteArray(1024)
                    val inp = s.inputStream
                    while (epoch == sessionEpoch.get() && !manualDisconnect && !s.isClosed) {
                        val n = inp.read(buf)
                        if (n < 0) {
                            reason = "TV menutup koneksi (EOF)"
                            break
                        }
                    }
                } catch (e: Exception) {
                    reason = e.message ?: e.javaClass.simpleName
                } finally {
                    handleSocketDrop(epoch, s, reason)
                }
            }

            true
        } catch (_: Exception) {
            false
        }
    }

    private fun handleSocketDrop(epoch: Int, droppedSocket: Socket, reason: String) {
        if (epoch != sessionEpoch.get() || manualDisconnect) return
        if (socket !== droppedSocket) return
        isConnected = false
        try { heartbeatExec?.shutdownNow() } catch (_: Exception) {}
        heartbeatExec = null
        try { droppedSocket.close() } catch (_: Exception) {}
        socket = null
        out = null
        onDisconnectCallback?.invoke("MiLink terputus ($reason) — siap sambung ulang otomatis")
    }

    fun sendKey(code: String): Boolean {
        val ip = targetIp
        if (ip.isBlank() || manualDisconnect) return false
        val keyCode = mapAndroidKeyCode(code) ?: return false

        sendExec.execute {
            val downFrame = buildKeyFrame(seqId.getAndIncrement(), keyCode, action = 0, flags = 0)
            val upFrame = buildKeyFrame(seqId.getAndIncrement(), keyCode, action = 1, flags = 0)

            var sent = tryWriteKeyPair(downFrame, upFrame)
            if (!sent && !manualDisconnect && targetIp.isNotBlank()) {
                // Transparently reconnect and resend once if the TV closed the previous socket
                val epoch = sessionEpoch.incrementAndGet()
                if (openSocketSync(targetIp, epoch)) {
                    onReconnectCallback?.invoke("TERHUBUNG ulang via MiLink ($targetIp)")
                    try { Thread.sleep(35) } catch (_: InterruptedException) {}
                    sent = tryWriteKeyPair(downFrame, upFrame)
                }
            }
            if (!sent && !manualDisconnect) {
                onDisconnectCallback?.invoke("MiLink gagal kirim ($code) — cek Wi-Fi/TV")
            }
        }
        return true
    }

    private fun tryWriteKeyPair(downFrame: ByteArray, upFrame: ByteArray): Boolean {
        val activeSock = socket ?: return false
        val activeOut = out ?: return false
        if (!isConnected || activeSock.isClosed) return false
        val epoch = sessionEpoch.get()
        return try {
            synchronized(writeLock) {
                sendRawLocked(activeOut, downFrame)
            }
            Thread.sleep(45)
            synchronized(writeLock) {
                if (socket !== activeSock || activeSock.isClosed) return false
                sendRawLocked(activeOut, upFrame)
            }
            true
        } catch (e: Exception) {
            handleSocketDrop(epoch, activeSock, e.message ?: e.javaClass.simpleName)
            false
        }
    }

    private fun sendRawLocked(os: OutputStream, bytes: ByteArray) {
        os.write(bytes)
        os.flush()
    }

    private fun buildKeyFrame(id: Int, keyCode: Int, action: Int, flags: Int): ByteArray {
        val tlvBaos = ByteArrayOutputStream()
        val tlv = DataOutputStream(tlvBaos)
        // TLV tags: 1=meta, 2=action, 3=keycode, 4=scancode, 5=repeat, 6=flags (i32)
        //           7=downTime, 8=eventTime (i64, MUST BE 0!), 10=deviceId (-1), 11=source (0x101)
        tlv.writeByte(1); tlv.writeInt(0)
        tlv.writeByte(2); tlv.writeInt(action)
        tlv.writeByte(3); tlv.writeInt(keyCode)
        tlv.writeByte(4); tlv.writeInt(0)
        tlv.writeByte(5); tlv.writeInt(0)
        tlv.writeByte(6); tlv.writeInt(flags)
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
