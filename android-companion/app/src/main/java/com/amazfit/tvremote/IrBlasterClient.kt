package com.amazfit.tvremote

import android.content.Context
import android.hardware.ConsumerIrManager

class IrBlasterClient(context: Context) {

    private val irManager = context.getSystemService(Context.CONSUMER_IR_SERVICE) as? ConsumerIrManager

    fun isAvailable(): Boolean = try {
        irManager?.hasIrEmitter() == true
    } catch (_: Exception) {
        false
    }

    val supportedBrands = listOf("SAMSUNG", "LG", "XIAOMI / MI TV", "SONY", "POLYTRON / TCL")

    fun sendKey(brand: String, key: String): Boolean {
        val mgr = irManager ?: return false
        if (!isAvailable()) return false
        return try {
            when (brand.uppercase()) {
                "SAMSUNG" -> sendSamsung32(mgr, samsungCode(key) ?: return false)
                "LG" -> sendNec(mgr, 0x04, lgCode(key) ?: return false)
                "XIAOMI / MI TV" -> sendNec(mgr, 0x86, xiaomiCode(key) ?: return false)
                "SONY" -> sendSony12(mgr, 0x01, sonyCode(key) ?: return false)
                else -> sendNec(mgr, 0x00, polytronCode(key) ?: return false)
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    private fun samsungCode(key: String): Int? = when (key) {
        "POWER" -> 0x02
        "VOL_UP" -> 0x07
        "VOL_DOWN" -> 0x0B
        "MUTE" -> 0x0F
        "CH_UP" -> 0x12
        "CH_DOWN" -> 0x10
        "UP" -> 0x60
        "DOWN" -> 0x61
        "LEFT" -> 0x65
        "RIGHT" -> 0x62
        "OK" -> 0x68
        "BACK" -> 0x58
        "HOME" -> 0x79
        "PLAY_PAUSE" -> 0x47
        "PREV" -> 0x45
        "NEXT" -> 0x48
        "MENU" -> 0x1A
        "INPUT" -> 0x01
        else -> null
    }

    private fun lgCode(key: String): Int? = when (key) {
        "POWER" -> 0x08
        "VOL_UP" -> 0x02
        "VOL_DOWN" -> 0x03
        "MUTE" -> 0x09
        "CH_UP" -> 0x00
        "CH_DOWN" -> 0x01
        "UP" -> 0x40
        "DOWN" -> 0x41
        "LEFT" -> 0x07
        "RIGHT" -> 0x06
        "OK" -> 0x44
        "BACK" -> 0x28
        "HOME" -> 0x7C
        "PLAY_PAUSE" -> 0xB0
        "PREV" -> 0x8F
        "NEXT" -> 0x8E
        "MENU" -> 0x43
        "INPUT" -> 0x0B
        else -> null
    }

    private fun xiaomiCode(key: String): Int? = when (key) {
        "POWER" -> 0x0A
        "VOL_UP" -> 0x1A
        "VOL_DOWN" -> 0x1E
        "MUTE" -> 0x0F
        "UP" -> 0x06
        "DOWN" -> 0x07
        "LEFT" -> 0x08
        "RIGHT" -> 0x09
        "OK" -> 0x05
        "BACK" -> 0x04
        "HOME" -> 0x03
        "PLAY_PAUSE" -> 0x05
        "CH_UP" -> 0x06
        "CH_DOWN" -> 0x07
        else -> null
    }

    private fun sonyCode(key: String): Int? = when (key) {
        "POWER" -> 0x15
        "VOL_UP" -> 0x12
        "VOL_DOWN" -> 0x13
        "MUTE" -> 0x14
        "CH_UP" -> 0x10
        "CH_DOWN" -> 0x11
        "UP" -> 0x74
        "DOWN" -> 0x75
        "LEFT" -> 0x34
        "RIGHT" -> 0x33
        "OK" -> 0x65
        "BACK" -> 0x62
        "HOME" -> 0x60
        "PLAY_PAUSE" -> 0x32
        "INPUT" -> 0x25
        else -> null
    }

    private fun polytronCode(key: String): Int? = when (key) {
        "POWER" -> 0x12
        "VOL_UP" -> 0x1A
        "VOL_DOWN" -> 0x1E
        "MUTE" -> 0x10
        "CH_UP" -> 0x1B
        "CH_DOWN" -> 0x1F
        "UP" -> 0x42
        "DOWN" -> 0x43
        "LEFT" -> 0x44
        "RIGHT" -> 0x45
        "OK" -> 0x46
        "BACK" -> 0x47
        "HOME" -> 0x48
        "PLAY_PAUSE" -> 0x49
        else -> null
    }

    // Standard NEC 38 kHz encoding
    private fun sendNec(mgr: ConsumerIrManager, addr: Int, cmd: Int) {
        val pulses = ArrayList<Int>(68)
        pulses.add(9000)
        pulses.add(4500)
        val bytes = intArrayOf(addr and 0xFF, (addr.inv()) and 0xFF, cmd and 0xFF, (cmd.inv()) and 0xFF)
        for (b in bytes) {
            for (bit in 0 until 8) {
                pulses.add(560)
                pulses.add(if (((b shr bit) and 1) == 1) 1690 else 560)
            }
        }
        pulses.add(560)
        mgr.transmit(38000, pulses.toIntArray())
    }

    // Samsung 32-bit 38 kHz encoding (addr=0x07, addr=0x07, cmd, ~cmd)
    private fun sendSamsung32(mgr: ConsumerIrManager, cmd: Int) {
        val pulses = ArrayList<Int>(68)
        pulses.add(4500)
        pulses.add(4500)
        val bytes = intArrayOf(0x07, 0x07, cmd and 0xFF, (cmd.inv()) and 0xFF)
        for (b in bytes) {
            for (bit in 0 until 8) {
                pulses.add(560)
                pulses.add(if (((b shr bit) and 1) == 1) 1690 else 560)
            }
        }
        pulses.add(560)
        mgr.transmit(38000, pulses.toIntArray())
    }

    // Sony SIRC 12-bit 40 kHz encoding
    private fun sendSony12(mgr: ConsumerIrManager, addr: Int, cmd: Int) {
        val frame = ((addr and 0x1F) shl 7) or (cmd and 0x7F)
        val pulses = ArrayList<Int>(26)
        pulses.add(2400)
        for (bit in 0 until 12) {
            pulses.add(600)
            pulses.add(if (((frame shr bit) and 1) == 1) 1200 else 600)
        }
        mgr.transmit(40000, pulses.toIntArray())
    }
}
