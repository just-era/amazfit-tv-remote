package com.amazfit.tvremote

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

data class DiscoveredTv(
    val name: String,
    val ip: String,
    val type: String // "ANDROID_TV", "SAMSUNG", "LG"
)

class TvDiscoveryManager(private val context: Context) {

    private val nsdManager = context.getSystemService(Context.NSD_SERVICE) as NsdManager
    private val executor = Executors.newSingleThreadExecutor()
    private val found = ConcurrentHashMap<String, DiscoveredTv>()
    private var activeListener: NsdManager.DiscoveryListener? = null

    fun scan(onFound: (List<DiscoveredTv>) -> Unit) {
        stop()
        found.clear()

        // 1. mDNS scan for Android TV / Google TV / Mi TV (_androidtvremote2._tcp.)
        val listener = object : NsdManager.DiscoveryListener {
            override fun onDiscoveryStarted(regType: String) {}
            override fun onServiceFound(service: NsdServiceInfo) {
                try {
                    nsdManager.resolveService(service, object : NsdManager.ResolveListener {
                        override fun onResolveFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {}
                        override fun onServiceResolved(serviceInfo: NsdServiceInfo) {
                            val ip = serviceInfo.host?.hostAddress ?: return
                            val name = serviceInfo.serviceName.ifBlank { "Android TV" }
                            found[ip] = DiscoveredTv(name, ip, "ANDROID_TV")
                            onFound(found.values.toList())
                        }
                    })
                } catch (_: Exception) {}
            }
            override fun onServiceLost(service: NsdServiceInfo) {}
            override fun onDiscoveryStopped(serviceType: String) {}
            override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {}
            override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {}
        }
        activeListener = listener
        try {
            nsdManager.discoverServices("_androidtvremote2._tcp.", NsdManager.PROTOCOL_DNS_SD, listener)
        } catch (_: Exception) {}

        // 2. SSDP UDP multicast scan for Samsung Tizen & LG WebOS
        executor.execute {
            try {
                val query = (
                    "M-SEARCH * HTTP/1.1\r\n" +
                    "HOST: 239.255.255.250:1900\r\n" +
                    "MAN: \"ssdp:discover\"\r\n" +
                    "MX: 2\r\n" +
                    "ST: ssdp:all\r\n\r\n"
                ).toByteArray()

                DatagramSocket().use { socket ->
                    socket.soTimeout = 3000
                    val group = InetAddress.getByName("239.255.255.250")
                    socket.send(DatagramPacket(query, query.size, group, 1900))

                    val end = System.currentTimeMillis() + 3200
                    val buf = ByteArray(2048)
                    while (System.currentTimeMillis() < end) {
                        val pkt = DatagramPacket(buf, buf.size)
                        try {
                            socket.receive(pkt)
                        } catch (_: Exception) {
                            break
                        }
                        val resp = String(pkt.data, 0, pkt.length)
                        val ip = pkt.address?.hostAddress ?: continue
                        val upper = resp.uppercase()
                        when {
                            upper.contains("SAMSUNG") || upper.contains(":8001/") || upper.contains("TIZEN") -> {
                                if (!found.containsKey(ip)) {
                                    found[ip] = DiscoveredTv("Samsung Smart TV ($ip)", ip, "SAMSUNG")
                                    onFound(found.values.toList())
                                }
                            }
                            upper.contains("WEBOS") || upper.contains("LGE") || upper.contains(":3000/") -> {
                                if (!found.containsKey(ip)) {
                                    found[ip] = DiscoveredTv("LG webOS TV ($ip)", ip, "LG")
                                    onFound(found.values.toList())
                                }
                            }
                        }
                    }
                }
            } catch (_: Exception) {}
        }
    }

    fun stop() {
        activeListener?.let {
            try {
                nsdManager.stopServiceDiscovery(it)
            } catch (_: Exception) {}
        }
        activeListener = null
    }
}
