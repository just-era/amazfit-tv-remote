package com.amazfit.tvremote

import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.Executors

class TvRemoteBridgeServer(
    private val port: Int = 18802,
    private val getStatus: () -> JSONObject,
    private val onKey: (String) -> JSONObject
) {
    private val executor = Executors.newCachedThreadPool()
    @Volatile private var running = false
    private var serverSocket: ServerSocket? = null

    fun start() {
        if (running) return
        running = true
        executor.execute {
            try {
                val ss = ServerSocket(port, 16, InetAddress.getByName("127.0.0.1"))
                serverSocket = ss
                while (running) {
                    val client = ss.accept()
                    executor.execute { handle(client) }
                }
            } catch (_: Exception) {
                running = false
            }
        }
    }

    fun stop() {
        running = false
        try { serverSocket?.close() } catch (_: Exception) {}
        serverSocket = null
    }

    private fun handle(socket: Socket) {
        try {
            socket.soTimeout = 3000
            val reader = BufferedReader(InputStreamReader(socket.getInputStream()))
            val reqLine = reader.readLine() ?: return
            val parts = reqLine.split(" ")
            val pathWithQuery = if (parts.size >= 2) parts[1] else "/"

            // Drain headers
            while (true) {
                val h = reader.readLine()
                if (h.isNullOrEmpty()) break
            }

            val respObj = when {
                pathWithQuery.startsWith("/status") -> getStatus()
                pathWithQuery.startsWith("/key") -> {
                    val code = pathWithQuery.substringAfter("code=", "").substringBefore("&").uppercase()
                    onKey(code)
                }
                else -> JSONObject().put("ok", true).put("service", "amazfit-tv-remote")
            }

            val body = respObj.toString().toByteArray(Charsets.UTF_8)
            val resp = (
                "HTTP/1.1 200 OK\r\n" +
                "Content-Type: application/json\r\n" +
                "Content-Length: ${body.size}\r\n" +
                "Connection: close\r\n\r\n"
            ).toByteArray(Charsets.UTF_8)

            socket.getOutputStream().apply {
                write(resp)
                write(body)
                flush()
            }
        } catch (_: Exception) {
        } finally {
            try { socket.close() } catch (_: Exception) {}
        }
    }
}
