package com.amazfit.tvremote

import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.util.concurrent.Executors

/**
 * Sends a standard Wake-on-LAN (WoL) magic packet over UDP port 9
 * to wake Smart TVs from deep standby over Wi-Fi/Ethernet.
 */
object WakeOnLan {
    private val executor = Executors.newSingleThreadExecutor()

    fun isValidMac(mac: String): Boolean {
        val clean = mac.trim().replace("-", ":")
        return Regex("^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$").matches(clean)
    }

    fun send(
        macAddress: String,
        broadcastIp: String = "255.255.255.255",
        port: Int = 9,
        onResult: (Boolean, String) -> Unit
    ) {
        val clean = macAddress.trim().replace("-", ":")
        if (!isValidMac(clean)) {
            onResult(false, "Format MAC tidak valid (contoh: AA:BB:CC:DD:EE:FF)")
            return
        }
        executor.execute {
            try {
                val macBytes = clean.split(":").map { it.toInt(16).toByte() }.toByteArray()
                val packetBytes = ByteArray(6 + 16 * macBytes.size)
                for (i in 0 until 6) {
                    packetBytes[i] = 0xFF.toByte()
                }
                for (i in 6 until packetBytes.size step macBytes.size) {
                    System.arraycopy(macBytes, 0, packetBytes, i, macBytes.size)
                }
                val address = InetAddress.getByName(broadcastIp)
                val packet = DatagramPacket(packetBytes, packetBytes.size, address, port)
                DatagramSocket().use { socket ->
                    socket.broadcast = true
                    socket.send(packet)
                }
                onResult(true, "Magic packet WoL dikirim ke $clean")
            } catch (e: Exception) {
                onResult(false, "Gagal kirim WoL: ${e.message}")
            }
        }
    }
}
