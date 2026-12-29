package com.amazfit.tvremote

import android.content.Context
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.File
import java.io.OutputStream
import java.math.BigInteger
import java.net.InetSocketAddress
import java.security.KeyFactory
import java.security.KeyPair
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.MessageDigest
import java.security.PrivateKey
import java.security.SecureRandom
import java.security.Signature
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate
import java.security.interfaces.RSAPublicKey
import java.security.spec.PKCS8EncodedKeySpec
import java.util.concurrent.Executors
import java.net.Socket
import java.security.Principal
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.X509ExtendedKeyManager
import javax.net.ssl.X509TrustManager

class AndroidTvRemoteClient(private val context: Context) {

    private val executor = Executors.newCachedThreadPool()

    private val writeLock = Any()
    private val sessionEpoch = java.util.concurrent.atomic.AtomicInteger(0)

    @Volatile private var remoteSocket: SSLSocket? = null
    @Volatile private var remoteOut: OutputStream? = null
    @Volatile private var pairingSocket: SSLSocket? = null
    @Volatile private var pairingOut: OutputStream? = null
    private var pairingServerCert: X509Certificate? = null
    private var pairingIp: String = ""
    @Volatile private var lastIp: String = ""
    @Volatile private var manualDisconnect: Boolean = false
    @Volatile private var lastOnState: ((Boolean, String) -> Unit)? = null

    @Volatile var isConnected: Boolean = false
        private set

    fun hasTarget(): Boolean = lastIp.isNotBlank()

    private val identity: Pair<PrivateKey, X509Certificate> by lazy { loadOrCreateIdentity() }

    private fun buildSslContext(): SSLContext {
        val (privKey, cert) = identity
        // Custom X509ExtendedKeyManager guarantees client cert is ALWAYS sent during mTLS
        // regardless of server CertificateRequest issuer list!
        val keyManager = object : X509ExtendedKeyManager() {
            override fun getClientAliases(keyType: String?, issuers: Array<out Principal>?): Array<String> = arrayOf("atv")
            override fun chooseClientAlias(keyType: Array<out String>?, issuers: Array<out Principal>?, socket: Socket?): String = "atv"
            override fun chooseEngineClientAlias(keyType: Array<out String>?, issuers: Array<out Principal>?, engine: javax.net.ssl.SSLEngine?): String = "atv"
            override fun getServerAliases(keyType: String?, issuers: Array<out Principal>?): Array<String> = emptyArray()
            override fun chooseServerAlias(keyType: String?, issuers: Array<out Principal>?, socket: Socket?): String? = null
            override fun getCertificateChain(alias: String?): Array<X509Certificate> = arrayOf(cert)
            override fun getPrivateKey(alias: String?): PrivateKey = privKey
        }
        val trustAll = object : X509TrustManager {
            override fun checkClientTrusted(c: Array<out X509Certificate>?, a: String?) {}
            override fun checkServerTrusted(c: Array<out X509Certificate>?, a: String?) {}
            override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
        }
        return SSLContext.getInstance("TLS").apply {
            init(arrayOf(keyManager), arrayOf(trustAll), SecureRandom())
        }
    }

    private fun openTlsSocket(ip: String, port: Int, timeoutMs: Int, forceTls12: Boolean = false): SSLSocket {
        // Connect plain TCP first so we distinguish TCP refused vs TLS handshake rejection
        val plain = Socket()
        plain.connect(InetSocketAddress(ip, port), timeoutMs)
        plain.soTimeout = timeoutMs

        val ssl = buildSslContext()
        val sock = ssl.socketFactory.createSocket(plain, ip, port, true) as SSLSocket
        sock.useClientMode = true
        if (forceTls12) {
            val supported = sock.supportedProtocols.toSet()
            if (supported.contains("TLSv1.2")) {
                sock.enabledProtocols = arrayOf("TLSv1.2")
            }
        }
        sock.startHandshake()
        sock.soTimeout = 0
        return sock
    }

    private fun probePortOpen(ip: String, port: Int): Boolean = try {
        Socket().use { s ->
            s.connect(InetSocketAddress(ip, port), 1500)
            true
        }
    } catch (_: Exception) {
        false
    }

    fun disconnect() {
        manualDisconnect = true
        sessionEpoch.incrementAndGet()
        isConnected = false
        lastIp = ""
        try { remoteSocket?.close() } catch (_: Exception) {}
        try { pairingSocket?.close() } catch (_: Exception) {}
        remoteSocket = null
        remoteOut = null
        pairingSocket = null
        pairingOut = null
    }

    fun connect(ip: String, onNeedsPairing: () -> Unit, onState: (Boolean, String) -> Unit) {
        manualDisconnect = false
        lastIp = ip
        lastOnState = onState
        val epoch = sessionEpoch.incrementAndGet()
        isConnected = false
        try { remoteSocket?.close() } catch (_: Exception) {}
        try { pairingSocket?.close() } catch (_: Exception) {}
        remoteSocket = null
        remoteOut = null

        executor.execute {
            var everConnected = false
            var dropReason = "Koneksi terputus"
            try {
                val sock = openTlsSocket(ip, 6466, 5000)
                if (epoch != sessionEpoch.get() || manualDisconnect) {
                    try { sock.close() } catch (_: Exception) {}
                    return@execute
                }
                remoteSocket = sock
                remoteOut = sock.outputStream

                val inp = DataInputStream(sock.inputStream)
                while (epoch == sessionEpoch.get() && !manualDisconnect && !sock.isClosed) {
                    val frame = readVarintFrame(inp) ?: break
                    val fields = parseTopFields(frame)
                    when {
                        fields.containsKey(1) -> {
                            val devInfo = pbBytes(1, "Amazfit Watch".toByteArray()) +
                                pbBytes(2, "Amazfit".toByteArray()) +
                                pbVarint(3, 1) +
                                pbBytes(4, "1".toByteArray()) +
                                pbBytes(5, "com.amazfit.tvremote".toByteArray()) +
                                pbBytes(6, "1.0.4".toByteArray())
                            val cfg = pbVarint(1, 622) + pbBytes(2, devInfo)
                            synchronized(writeLock) {
                                sendVarintFrame(sock.outputStream, pbBytes(1, cfg))
                            }
                        }
                        fields.containsKey(2) -> {
                            synchronized(writeLock) {
                                sendVarintFrame(sock.outputStream, pbBytes(2, pbVarint(1, 622)))
                            }
                            everConnected = true
                            isConnected = true
                            onState(true, "Android TV terhubung ($ip)!")
                        }
                        fields.containsKey(8) -> {
                            val pingVal = parseFirstVarint(fields[8]!!)
                            synchronized(writeLock) {
                                sendVarintFrame(sock.outputStream, pbBytes(9, pbVarint(1, pingVal)))
                            }
                        }
                        fields.containsKey(40) -> {
                            everConnected = true
                            isConnected = true
                            onState(true, "Android TV siap dikontrol!")
                        }
                    }
                }
                dropReason = "TV menutup koneksi (EOF)"
            } catch (e: Exception) {
                dropReason = e.message ?: e.javaClass.simpleName
            } finally {
                if (epoch == sessionEpoch.get() && !manualDisconnect) {
                    isConnected = false
                    remoteSocket = null
                    remoteOut = null
                    if (!everConnected) {
                        onNeedsPairing()
                    } else {
                        onState(false, "Android TV terputus ($dropReason) — siap sambung ulang otomatis")
                    }
                }
            }
        }
    }

    fun startPairing(ip: String, onPinReady: (String) -> Unit, onError: (String) -> Unit) {
        try { pairingSocket?.close() } catch (_: Exception) {}
        pairingIp = ip
        executor.execute {
            var step = "TLS"
            try {
                // Brief pause after port 6466 close so TV remote service resets cleanly
                Thread.sleep(400)
                val sock = try {
                    openTlsSocket(ip, 6467, 6000, forceTls12 = false)
                } catch (_: Exception) {
                    Thread.sleep(250)
                    openTlsSocket(ip, 6467, 6000, forceTls12 = true)
                }
                pairingSocket = sock
                pairingOut = sock.outputStream
                pairingServerCert = sock.session.peerCertificates.firstOrNull() as? X509Certificate

                val inp = DataInputStream(sock.inputStream)

                step = "REQ"
                val reqPayload = pbBytes(1, "com.amazfit.tvremote".toByteArray()) +
                    pbBytes(2, "Amazfit TV Remote".toByteArray())
                val msg1 = pbVarint(1, 2) + pbVarint(2, 200) + pbBytes(10, reqPayload)
                sendVarintFrame(sock.outputStream, msg1)
                readVarintFrame(inp) ?: throw Exception("TV menutup pairing request")

                step = "OPT"
                val enc = pbVarint(1, 3) + pbVarint(2, 6)
                val optPayload = pbBytes(1, enc) + pbVarint(3, 1)
                val msg2 = pbVarint(1, 2) + pbVarint(2, 200) + pbBytes(20, optPayload)
                sendVarintFrame(sock.outputStream, msg2)
                readVarintFrame(inp) ?: throw Exception("TV menutup pairing option")

                step = "CFG"
                val cfgPayload = pbBytes(1, enc) + pbVarint(2, 1)
                val msg3 = pbVarint(1, 2) + pbVarint(2, 200) + pbBytes(30, cfgPayload)
                sendVarintFrame(sock.outputStream, msg3)
                readVarintFrame(inp) ?: throw Exception("TV menutup pairing configuration")

                onPinReady("Masukkan kode 6 karakter yang muncul di layar TV")
            } catch (e: Exception) {
                val p6467 = probePortOpen(ip, 6467)
                val p6091 = probePortOpen(ip, 6091)
                onError("Gagal pairing [$step]: ${e.javaClass.simpleName}: ${e.message} (6467=$p6467, 6091=$p6091)")
            }
        }
    }

    fun submitPairingPin(pinHex: String, onSuccess: () -> Unit, onError: (String) -> Unit) {
        val clean = pinHex.trim().uppercase()
        if (clean.length != 6) {
            onError("Kode PIN harus 6 karakter (contoh: A1B2C3)")
            return
        }
        executor.execute {
            try {
                val sock = pairingSocket ?: throw Exception("Sesi pairing tidak aktif")
                val out = pairingOut ?: throw Exception("Stream pairing kosong")
                val serverCert = pairingServerCert ?: throw Exception("Sertifikat TV tidak terbaca")
                val clientPub = identity.second.publicKey as RSAPublicKey
                val serverPub = serverCert.publicKey as RSAPublicKey

                val pinBytes = hexToBytes(clean)
                val md = MessageDigest.getInstance("SHA-256")
                md.update(stripLeadingZero(clientPub.modulus.toByteArray()))
                md.update(stripLeadingZero(clientPub.publicExponent.toByteArray()))
                md.update(stripLeadingZero(serverPub.modulus.toByteArray()))
                md.update(stripLeadingZero(serverPub.publicExponent.toByteArray()))
                md.update(pinBytes, 1, 2) // last 2 bytes of 6-char hex code
                val hash = md.digest()

                if (hash[0] != pinBytes[0]) {
                    onError("Kode PIN salah — cek kembali huruf/angka di layar TV")
                    return@execute
                }

                // Send PairingSecret (field 40 -> field 1 = hash)
                val secPayload = pbBytes(1, hash)
                val msg4 = pbVarint(1, 2) + pbVarint(2, 200) + pbBytes(40, secPayload)
                sendVarintFrame(out, msg4)

                val ack = readVarintFrame(DataInputStream(sock.inputStream))
                try { sock.close() } catch (_: Exception) {}
                if (ack != null) {
                    onSuccess()
                } else {
                    onError("Pairing ditolak oleh TV")
                }
            } catch (e: Exception) {
                onError("Pairing gagal: ${e.message}")
            }
        }
    }

    fun sendKey(code: String): Boolean {
        val ip = lastIp
        if (ip.isBlank() || manualDisconnect) return false
        val keyCode = mapAndroidKeyCode(code) ?: return false
        executor.execute {
            val keyMsg = pbVarint(1, keyCode.toLong()) + pbVarint(2, 3)
            val payload = pbBytes(10, keyMsg)
            val out = remoteOut
            val sock = remoteSocket
            if (isConnected && out != null && sock != null && !sock.isClosed) {
                try {
                    synchronized(writeLock) {
                        sendVarintFrame(out, payload)
                    }
                    return@execute
                } catch (e: Exception) {
                    isConnected = false
                    lastOnState?.invoke(false, "Android TV terputus (${e.message ?: e.javaClass.simpleName}) — menyambung ulang...")
                }
            }
            // Reconnect once in the background and resend the queued key
            val cb = lastOnState ?: return@execute
            connect(ip, onNeedsPairing = {
                cb(false, "Perlu pairing ulang dengan Android TV ($ip)")
            }, onState = { ok, msg ->
                cb(ok, msg)
                if (ok) {
                    val freshOut = remoteOut
                    if (freshOut != null) {
                        try {
                            synchronized(writeLock) {
                                sendVarintFrame(freshOut, payload)
                            }
                        } catch (_: Exception) {}
                    }
                }
            })
        }
        return true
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

    // =========================================================================
    // Minimal Protobuf Varint Framing Helpers
    // =========================================================================
    private fun encodeVarint(value: Long): ByteArray {
        val baos = ByteArrayOutputStream()
        var v = value
        while (true) {
            if ((v and 0x7FL.inv()) == 0L) {
                baos.write(v.toInt())
                break
            } else {
                baos.write(((v and 0x7F) or 0x80).toInt())
                v = v ushr 7
            }
        }
        return baos.toByteArray()
    }

    private fun pbVarint(fieldNum: Int, value: Long): ByteArray {
        return encodeVarint(((fieldNum shl 3) or 0).toLong()) + encodeVarint(value)
    }

    private fun pbBytes(fieldNum: Int, payload: ByteArray): ByteArray {
        return encodeVarint(((fieldNum shl 3) or 2).toLong()) + encodeVarint(payload.size.toLong()) + payload
    }

    private fun sendVarintFrame(out: OutputStream, msg: ByteArray) {
        out.write(encodeVarint(msg.size.toLong()))
        out.write(msg)
        out.flush()
    }

    private fun readVarintFrame(inp: DataInputStream): ByteArray? {
        var len = 0
        var shift = 0
        while (true) {
            val b = inp.read()
            if (b < 0) return null
            len = len or ((b and 0x7F) shl shift)
            if ((b and 0x80) == 0) break
            shift += 7
            if (shift > 28) return null
        }
        if (len <= 0 || len > 1_000_000) return ByteArray(0)
        val buf = ByteArray(len)
        inp.readFully(buf)
        return buf
    }

    private fun parseTopFields(buf: ByteArray): Map<Int, ByteArray> {
        val res = mutableMapOf<Int, ByteArray>()
        var i = 0
        while (i < buf.size) {
            val (tag, next1) = readVarintFromBuf(buf, i)
            i = next1
            val field = (tag ushr 3).toInt()
            val wire = (tag and 0x7).toInt()
            when (wire) {
                0 -> {
                    val (v, next2) = readVarintFromBuf(buf, i)
                    i = next2
                    res[field] = encodeVarint(v)
                }
                2 -> {
                    val (len, next2) = readVarintFromBuf(buf, i)
                    i = next2
                    val end = (i + len.toInt()).coerceAtMost(buf.size)
                    res[field] = buf.copyOfRange(i, end)
                    i = end
                }
                5 -> i += 4
                1 -> i += 8
                else -> break
            }
        }
        return res
    }

    private fun parseFirstVarint(buf: ByteArray): Long {
        if (buf.isEmpty()) return 0L
        val (_, n1) = readVarintFromBuf(buf, 0)
        if (n1 >= buf.size) return 0L
        val (v, _) = readVarintFromBuf(buf, n1)
        return v
    }

    private fun readVarintFromBuf(buf: ByteArray, start: Int): Pair<Long, Int> {
        var res = 0L
        var shift = 0
        var idx = start
        while (idx < buf.size) {
            val b = buf[idx++].toInt() and 0xFF
            res = res or ((b and 0x7F).toLong() shl shift)
            if ((b and 0x80) == 0) break
            shift += 7
        }
        return Pair(res, idx)
    }

    private fun hexToBytes(hex: String): ByteArray {
        val out = ByteArray(hex.length / 2)
        for (i in out.indices) {
            out[i] = hex.substring(i * 2, i * 2 + 2).toInt(16).toByte()
        }
        return out
    }

    private fun stripLeadingZero(b: ByteArray): ByteArray {
        return if (b.size > 1 && b[0] == 0.toByte()) b.copyOfRange(1, b.size) else b
    }

    // =========================================================================
    // Pure-JDK Persistent RSA-2048 Self-Signed X.509 DER Certificate
    // =========================================================================
    private fun loadOrCreateIdentity(): Pair<PrivateKey, X509Certificate> {
        val keyFile = File(context.filesDir, "atv_client_key_v2.der")
        val certFile = File(context.filesDir, "atv_client_cert_v2.der")
        if (keyFile.exists() && certFile.exists()) {
            try {
                val kf = KeyFactory.getInstance("RSA")
                val priv = kf.generatePrivate(PKCS8EncodedKeySpec(keyFile.readBytes()))
                val cf = CertificateFactory.getInstance("X.509")
                val cert = cf.generateCertificate(ByteArrayInputStream(certFile.readBytes())) as X509Certificate
                return Pair(priv, cert)
            } catch (_: Exception) {}
        }

        val kpg = KeyPairGenerator.getInstance("RSA").apply { initialize(2048) }
        val kp: KeyPair = kpg.generateKeyPair()
        val certBytes = generateSelfSignedX509Der(kp)
        keyFile.writeBytes(kp.private.encoded)
        certFile.writeBytes(certBytes)
        val cert = CertificateFactory.getInstance("X.509")
            .generateCertificate(ByteArrayInputStream(certBytes)) as X509Certificate
        return Pair(kp.private, cert)
    }

    private fun derTag(tag: Int, content: ByteArray): ByteArray {
        val len = content.size
        val lenBytes = when {
            len < 128 -> byteArrayOf(len.toByte())
            len < 256 -> byteArrayOf(0x81.toByte(), len.toByte())
            else -> byteArrayOf(0x82.toByte(), (len shr 8).toByte(), (len and 0xFF).toByte())
        }
        return byteArrayOf(tag.toByte()) + lenBytes + content
    }

    private fun derSeq(vararg items: ByteArray): ByteArray {
        val baos = ByteArrayOutputStream()
        for (it in items) baos.write(it)
        return derTag(0x30, baos.toByteArray())
    }

    private fun derSet(vararg items: ByteArray): ByteArray {
        val baos = ByteArrayOutputStream()
        for (it in items) baos.write(it)
        return derTag(0x31, baos.toByteArray())
    }

    private fun generateSelfSignedX509Der(kp: KeyPair): ByteArray {
        val sigAlg = derSeq(
            derTag(0x06, byteArrayOf(0x2A, 0x86.toByte(), 0x48, 0x86.toByte(), 0xF7.toByte(), 0x0D, 0x01, 0x01, 0x0B)),
            derTag(0x05, ByteArray(0))
        )
        val cOid = derTag(0x06, byteArrayOf(0x55, 0x04, 0x06))
        val oOid = derTag(0x06, byteArrayOf(0x55, 0x04, 0x0A))
        val cnOid = derTag(0x06, byteArrayOf(0x55, 0x04, 0x03))
        val name = derSeq(
            derSet(derSeq(cOid, derTag(0x13, "US".toByteArray()))),
            derSet(derSeq(oOid, derTag(0x0C, "Amazfit".toByteArray()))),
            derSet(derSeq(cnOid, derTag(0x0C, "atvremote".toByteArray())))
        )
        val validity = derSeq(
            derTag(0x17, "200101000000Z".toByteArray()),
            derTag(0x17, "450101000000Z".toByteArray())
        )
        val version = derTag(0xA0, derTag(0x02, byteArrayOf(0x02)))
        val serial = derTag(0x02, BigInteger(63, SecureRandom()).add(BigInteger.ONE).toByteArray())
        val spki = kp.public.encoded

        // X.509 v3 Extensions: BasicConstraints(CA:FALSE), KeyUsage, ExtendedKeyUsage(clientAuth)
        val extBc = derSeq(
            derTag(0x06, byteArrayOf(0x55, 0x1D, 0x13)),
            derTag(0x01, byteArrayOf(0xFF.toByte())),
            derTag(0x04, derSeq())
        )
        val extKu = derSeq(
            derTag(0x06, byteArrayOf(0x55, 0x1D, 0x0F)),
            derTag(0x01, byteArrayOf(0xFF.toByte())),
            derTag(0x04, derTag(0x03, byteArrayOf(0x05, 0xA0.toByte())))
        )
        val extEku = derSeq(
            derTag(0x06, byteArrayOf(0x55, 0x1D, 0x25)),
            derTag(0x04, derSeq(derTag(0x06, byteArrayOf(0x2B, 0x06, 0x01, 0x05, 0x05, 0x07, 0x03, 0x02))))
        )
        val extensions = derTag(0xA3, derSeq(extBc, extKu, extEku))

        val tbs = derSeq(version, serial, sigAlg, name, validity, name, spki, extensions)
        val sig = Signature.getInstance("SHA256withRSA").apply {
            initSign(kp.private)
            update(tbs)
        }.sign()
        val sigBitString = derTag(0x03, byteArrayOf(0x00) + sig)
        return derSeq(tbs, sigAlg, sigBitString)
    }
}
